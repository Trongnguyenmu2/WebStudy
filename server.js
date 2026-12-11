import "dotenv/config";
import express from "express";
import multer from "multer";
import { google } from "googleapis";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { Readable } from "node:stream";
import { fileURLToPath } from "node:url";
import { registerRecognizeRoute } from "./ai-recognizer.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.join(__dirname, "data");
const VAULT_CACHE_DIR = path.join(DATA_DIR, "vault_cache");
const DB_PATH = path.join(DATA_DIR, "accounts.db");
const ENV_PATH = path.join(__dirname, ".env");

const SESSION_COOKIE = "study_web_sid";
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

// Hạn mức lưu trữ theo vai trò (tính theo Byte)
const GB = 1024 * 1024 * 1024;
const ROLE_QUOTA_BYTES = {
  member: 3 * GB, // 3 GB
  pro: 5 * GB,    // 5 GB
  admin: null,    // Không giới hạn
};

function getQuotaBytesForRole(role) {
  if (role === "admin") return null;
  if (role === "pro") return ROLE_QUOTA_BYTES.pro;
  return ROLE_QUOTA_BYTES.member;
}

function formatBytes(bytes) {
  if (bytes === null || bytes === undefined) return "Không giới hạn";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let value = Number(bytes) || 0;
  let idx = 0;
  while (value >= 1024 && idx < units.length - 1) {
    value /= 1024;
    idx++;
  }
  return `${value >= 10 || idx === 0 ? value.toFixed(1) : value.toFixed(2)} ${units[idx]}`;
}

if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(VAULT_CACHE_DIR)) fs.mkdirSync(VAULT_CACHE_DIR, { recursive: true });

// ===== 1. CẤU HÌNH GOOGLE DRIVE API =====
const driveConfig = {
  clientId: process.env.GOOGLE_CLIENT_ID || "",
  clientSecret: process.env.GOOGLE_CLIENT_SECRET || "",
  redirectUri: process.env.GOOGLE_REDIRECT_URI || `http://localhost:${PORT}/api/drive/callback`,
  refreshToken: process.env.GOOGLE_REFRESH_TOKEN || "",
  rootFolderId: process.env.GOOGLE_DRIVE_FOLDER_ID || "",
};

function createOAuthClient() {
  if (!driveConfig.clientId || !driveConfig.clientSecret) return null;
  const client = new google.auth.OAuth2(
    driveConfig.clientId,
    driveConfig.clientSecret,
    driveConfig.redirectUri
  );
  if (driveConfig.refreshToken) {
    client.setCredentials({ refresh_token: driveConfig.refreshToken });
  }
  return client;
}

function getDriveService() {
  if (!driveConfig.clientId || !driveConfig.clientSecret || !driveConfig.refreshToken) {
    return null;
  }
  const auth = createOAuthClient();
  return google.drive({ version: "v3", auth });
}

async function ensureDriveRootFolder(drive) {
  if (driveConfig.rootFolderId) return driveConfig.rootFolderId;

  const q = "name = 'StudyWeb_Data' and mimeType = 'application/vnd.google-apps.folder' and trashed = false";
  const found = await drive.files.list({ q, fields: "files(id, name)", spaces: "drive" });
  if (found.data.files && found.data.files.length > 0) {
    driveConfig.rootFolderId = found.data.files[0].id;
    return driveConfig.rootFolderId;
  }

  const created = await drive.files.create({
    requestBody: {
      name: "StudyWeb_Data",
      mimeType: "application/vnd.google-apps.folder",
    },
    fields: "id",
  });
  driveConfig.rootFolderId = created.data.id;
  return driveConfig.rootFolderId;
}

async function ensureUserDriveFolder(drive, userId) {
  const rootId = await ensureDriveRootFolder(drive);
  const folderName = `user_${userId}`;
  const safeName = folderName.replace(/'/g, "\\'");
  const q = `name = '${safeName}' and '${rootId}' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;

  const found = await drive.files.list({ q, fields: "files(id, name)", spaces: "drive" });
  if (found.data.files && found.data.files.length > 0) {
    return found.data.files[0].id;
  }

  const created = await drive.files.create({
    requestBody: {
      name: folderName,
      mimeType: "application/vnd.google-apps.folder",
      parents: [rootId],
    },
    fields: "id",
  });
  return created.data.id;
}

async function restoreDatabaseFromDrive() {
  const drive = getDriveService();
  if (!drive) return;

  try {
    const rootId = await ensureDriveRootFolder(drive);
    const q = `name = 'accounts.db' and '${rootId}' in parents and trashed = false`;
    const listRes = await drive.files.list({
      q,
      fields: "files(id, name, modifiedTime)",
      orderBy: "modifiedTime desc",
    });

    const remoteDb = listRes.data.files?.[0];
    if (!remoteDb) return;

    const remoteTime = new Date(remoteDb.modifiedTime).getTime();
    const localTime = fs.existsSync(DB_PATH) ? fs.statSync(DB_PATH).mtimeMs : 0;

    if (!fs.existsSync(DB_PATH) || remoteTime > localTime + 2000) {
      const fileRes = await drive.files.get(
        { fileId: remoteDb.id, alt: "media" },
        { responseType: "arraybuffer" }
      );
      fs.writeFileSync(DB_PATH, Buffer.from(fileRes.data));
      console.log("[Google Drive] Đã khôi phục accounts.db mới nhất từ Google Drive.");
    }
  } catch (err) {
    console.warn("[Google Drive] Không thể kiểm tra/khôi phục accounts.db:", err.message);
  }
}

let dbSyncTimer = null;
let dbSyncRunning = false;

async function uploadDatabaseNow() {
  const drive = getDriveService();
  if (!drive || !fs.existsSync(DB_PATH) || dbSyncRunning) return;

  dbSyncRunning = true;
  try {
    const rootId = await ensureDriveRootFolder(drive);
    const q = `name = 'accounts.db' and '${rootId}' in parents and trashed = false`;
    const listRes = await drive.files.list({ q, fields: "files(id)" });
    const existing = listRes.data.files?.[0];

    const media = {
      mimeType: "application/x-sqlite3",
      body: fs.createReadStream(DB_PATH),
    };

    if (existing) {
      await drive.files.update({ fileId: existing.id, media });
    } else {
      await drive.files.create({
        requestBody: { name: "accounts.db", parents: [rootId] },
        media,
      });
    }
  } catch (err) {
    console.warn("[Google Drive] Lỗi đồng bộ accounts.db:", err.message);
  } finally {
    dbSyncRunning = false;
  }
}

function scheduleDbSyncToDrive() {
  if (!getDriveService()) return;
  if (dbSyncTimer) clearTimeout(dbSyncTimer);
  dbSyncTimer = setTimeout(() => {
    uploadDatabaseNow();
  }, 1200);
}

await restoreDatabaseFromDrive();

// ===== 2. KHỞI TẠO SQLITE =====
async function initDatabase(filePath) {
  try {
    const sqlite = await import("node:sqlite");
    const rawDb = new sqlite.DatabaseSync(filePath);
    rawDb.exec("PRAGMA journal_mode = DELETE;");
    rawDb.exec("PRAGMA foreign_keys = ON;");

    return {
      exec(sql) {
        rawDb.exec(sql);
        scheduleDbSyncToDrive();
      },
      get(sql, params = []) {
        return rawDb.prepare(sql).get(...params);
      },
      all(sql, params = []) {
        return rawDb.prepare(sql).all(...params);
      },
      run(sql, params = []) {
        const res = rawDb.prepare(sql).run(...params);
        scheduleDbSyncToDrive();
        return res;
      },
    };
  } catch {
    const initSqlJs = (await import("sql.js")).default;
    const SQL = await initSqlJs();
    const initialBuffer = fs.existsSync(filePath) ? fs.readFileSync(filePath) : null;
    const rawDb = initialBuffer ? new SQL.Database(initialBuffer) : new SQL.Database();

    const persist = () => {
      const binary = rawDb.export();
      fs.writeFileSync(filePath, Buffer.from(binary));
      scheduleDbSyncToDrive();
    };

    return {
      exec(sql) {
        rawDb.run(sql);
        persist();
      },
      get(sql, params = []) {
        const stmt = rawDb.prepare(sql);
        stmt.bind(params);
        const row = stmt.step() ? stmt.getAsObject() : undefined;
        stmt.free();
        return row;
      },
      all(sql, params = []) {
        const stmt = rawDb.prepare(sql);
        stmt.bind(params);
        const rows = [];
        while (stmt.step()) {
          rows.push(stmt.getAsObject());
        }
        stmt.free();
        return rows;
      },
      run(sql, params = []) {
        const stmt = rawDb.prepare(sql);
        stmt.bind(params);
        stmt.step();
        stmt.free();
        persist();
      },
    };
  }
}

const db = await initDatabase(DB_PATH);

db.exec(`
  CREATE TABLE IF NOT EXISTS accounts (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    displayName TEXT NOT NULL,
    passwordHash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'pro', 'member')),
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'warning', 'locked')),
    note TEXT NOT NULL DEFAULT '',
    createdAt TEXT NOT NULL,
    lastLogin TEXT
  );
  
  CREATE TABLE IF NOT EXISTS user_vocab (
    id TEXT PRIMARY KEY,
    userId TEXT NOT NULL,
    lang TEXT NOT NULL DEFAULT 'en',
    word TEXT NOT NULL,
    phonetic TEXT NOT NULL DEFAULT '',
    pos TEXT NOT NULL DEFAULT '',
    meaning TEXT NOT NULL DEFAULT '',
    example TEXT NOT NULL DEFAULT '',
    level TEXT NOT NULL DEFAULT 'A1-A2',
    status TEXT NOT NULL DEFAULT 'saved' CHECK (status IN ('saved', 'learned', 'mastered')),
    reviewCount INTEGER NOT NULL DEFAULT 0,
    lastReviewedAt TEXT,
    createdAt TEXT NOT NULL,
    UNIQUE(userId, lang, word)
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    userId TEXT NOT NULL,
    expiresAt INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS user_files (
    id TEXT PRIMARY KEY,
    ownerId TEXT NOT NULL,
    driveFileId TEXT NOT NULL,
    name TEXT NOT NULL,
    mimeType TEXT NOT NULL,
    size INTEGER NOT NULL,
    source TEXT NOT NULL DEFAULT 'upload',
    createdAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS user_decks (
    id TEXT PRIMARY KEY,
    ownerId TEXT NOT NULL,
    subjectId TEXT NOT NULL DEFAULT 'general',
    title TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'Chung',
    questionCount INTEGER NOT NULL DEFAULT 0,
    driveFileId TEXT NOT NULL DEFAULT '',
    size INTEGER NOT NULL DEFAULT 0,
    contentJson TEXT NOT NULL,
    createdAt TEXT NOT NULL,
    updatedAt TEXT NOT NULL
  );
`);

// Nâng cấp ràng buộc CHECK của bảng accounts cũ (nếu trước đây chỉ cho phép 'admin', 'member')
const accountsSchema = db.get("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'accounts'");
if (accountsSchema?.sql && !accountsSchema.sql.includes("'pro'")) {
  db.exec(`
    PRAGMA foreign_keys = OFF;
    BEGIN TRANSACTION;
    CREATE TABLE accounts_new (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      displayName TEXT NOT NULL,
      passwordHash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'pro', 'member')),
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'warning', 'locked')),
      note TEXT NOT NULL DEFAULT '',
      createdAt TEXT NOT NULL,
      lastLogin TEXT
    );
    INSERT INTO accounts_new SELECT * FROM accounts;
    DROP TABLE accounts;
    ALTER TABLE accounts_new RENAME TO accounts;
    COMMIT;
    PRAGMA foreign_keys = ON;
  `);
}

function getUserStorageStats(user) {
  const fileRow = db.get("SELECT COALESCE(SUM(size), 0) AS usedBytes FROM user_files WHERE ownerId = ?", [
    user.id,
  ]);
  const deckRow = db.get("SELECT COALESCE(SUM(size), 0) AS usedBytes FROM user_decks WHERE ownerId = ?", [
    user.id,
  ]);
  const usedBytes = Number(fileRow?.usedBytes || 0) + Number(deckRow?.usedBytes || 0);
  const quotaBytes = getQuotaBytesForRole(user.role);
  const remainingBytes = quotaBytes === null ? null : Math.max(0, quotaBytes - usedBytes);
  return {
    usedBytes,
    quotaBytes,
    remainingBytes,
    unlimited: quotaBytes === null,
    usedFormatted: formatBytes(usedBytes),
    quotaFormatted: formatBytes(quotaBytes),
  };
}

// ===== 3. MÃ HÓA & PHIÊN ĐĂNG NHẬP =====
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

function verifyPassword(password, storedHash) {
  if (!storedHash) return false;
  if (storedHash.startsWith("scrypt$")) {
    const [, salt, originalHex] = storedHash.split("$");
    if (!salt || !originalHex) return false;
    const derivedHex = crypto.scryptSync(password, salt, 64).toString("hex");
    const a = Buffer.from(originalHex, "hex");
    const b = Buffer.from(derivedHex, "hex");
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
  if (/^[a-f0-9]{64}$/i.test(storedHash)) {
    const shaHex = crypto.createHash("sha256").update(password).digest("hex");
    return shaHex.toLowerCase() === storedHash.toLowerCase();
  }
  return false;
}

function getRootAdminId() {
  const row = db.get("SELECT id FROM accounts WHERE role = 'admin' ORDER BY createdAt ASC, rowid ASC LIMIT 1");
  return row?.id || null;
}

function sanitizeUser(row, rootAdminId = getRootAdminId()) {
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    displayName: row.displayName,
    role: row.role,
    isRootAdmin: row.id === rootAdminId && row.role === "admin",
    status: row.status,
    note: row.note || "",
    createdAt: row.createdAt,
    lastLogin: row.lastLogin || null,
    storage: getUserStorageStats(row),
  };
}

function parseCookies(req) {
  const header = req.headers.cookie || "";
  const cookies = {};
  header.split(";").forEach((part) => {
    const idx = part.indexOf("=");
    if (idx > -1) {
      const k = part.slice(0, idx).trim();
      const v = decodeURIComponent(part.slice(idx + 1).trim());
      cookies[k] = v;
    }
  });
  return cookies;
}

function setSessionCookie(res, token) {
  const maxAgeSec = Math.floor(SESSION_TTL_MS / 1000);
  res.setHeader(
    "Set-Cookie",
    `${SESSION_COOKIE}=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Strict; Max-Age=${maxAgeSec}`
  );
}

function clearSessionCookie(res) {
  res.setHeader(
    "Set-Cookie",
    `${SESSION_COOKIE}=; HttpOnly; Path=/; SameSite=Strict; Max-Age=0`
  );
}

function createSession(res, userId) {
  db.run("DELETE FROM sessions WHERE expiresAt <= ?", [Date.now()]);
  const token = crypto.randomBytes(32).toString("hex");
  const expiresAt = Date.now() + SESSION_TTL_MS;
  db.run("INSERT INTO sessions (token, userId, expiresAt) VALUES (?, ?, ?)", [
    token,
    userId,
    expiresAt,
  ]);
  setSessionCookie(res, token);
}

function getSessionUser(req) {
  const cookies = parseCookies(req);
  const token = cookies[SESSION_COOKIE];
  if (!token) return null;

  const session = db.get("SELECT token, userId, expiresAt FROM sessions WHERE token = ?", [token]);
  if (!session) return null;

  if (session.expiresAt <= Date.now()) {
    db.run("DELETE FROM sessions WHERE token = ?", [token]);
    return null;
  }

  const user = db.get("SELECT * FROM accounts WHERE id = ?", [session.userId]);
  if (!user || user.status === "locked") {
    db.run("DELETE FROM sessions WHERE token = ?", [token]);
    return null;
  }

  return user;
}

// ===== 4. EXPRESS & BẢO MẬT ĐƯỜNG DẪN =====
const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "25mb" }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 100 * 1024 * 1024 }, // Tối đa 100MB mỗi lần tải lên
});

app.use((req, res, next) => {
  const reqPath = decodeURIComponent(req.path || "");
  if (
    /\.db(-wal|-shm)?$/i.test(reqPath) ||
    /^\/data\/accounts\.db/i.test(reqPath) ||
    /^\/data\/vault_cache/i.test(reqPath)
  ) {
    return res.status(403).json({ error: "Không được phép truy cập trực tiếp dữ liệu nội bộ." });
  }
  next();
});

app.get(["/account/admin.html", "/account/admin"], (req, res, next) => {
  const user = getSessionUser(req);
  if (!user) {
    return res.redirect(`/account/login.html?redirect=${encodeURIComponent(req.originalUrl)}`);
  }
  if (user.role !== "admin") {
    return res.redirect("/index.html");
  }
  next();
});

function requireAuth(req, res, next) {
  const user = getSessionUser(req);
  if (!user) {
    clearSessionCookie(res);
    return res.status(401).json({ error: "Phiên đăng nhập đã hết hạn hoặc tài khoản bị khóa." });
  }
  req.user = user;
  next();
}

function requireAdmin(req, res, next) {
  requireAuth(req, res, () => {
    if (req.user.role !== "admin") {
      return res.status(403).json({ error: "Chỉ tài khoản Admin mới có quyền thực hiện thao tác này." });
    }
    next();
  });
}

// ===== 5. TIỆN ÍCH KẾT NỐI GOOGLE DRIVE OAUTH2 (CHỈ ADMIN ĐƯỢC PHÉP) =====
app.get("/api/drive/status", requireAuth, (req, res) => {
  const isAdmin = req.user.role === "admin";
  res.json({
    connected: Boolean(getDriveService()),
    canManageDrive: isAdmin,
    hasClient: isAdmin ? Boolean(driveConfig.clientId && driveConfig.clientSecret) : false,
    folderId: isAdmin ? (driveConfig.rootFolderId || "(Tự động tạo StudyWeb_Data)") : undefined,
  });
});

app.get("/api/drive/connect", requireAdmin, (req, res) => {
  const oauth2 = createOAuthClient();
  if (!oauth2) {
    return res.status(400).send("Chưa điền GOOGLE_CLIENT_ID và GOOGLE_CLIENT_SECRET trong tệp .env");
  }
  const url = oauth2.generateAuthUrl({
    access_type: "offline",
    prompt: "consent",
    scope: ["https://www.googleapis.com/auth/drive.file"],
  });
  res.redirect(url);
});

app.get("/api/drive/callback", requireAdmin, async (req, res) => {
  const code = String(req.query?.code || "");
  const oauth2 = createOAuthClient();
  if (!code || !oauth2) {
    return res.status(400).send("Thiếu mã xác thực hoặc cấu hình OAuth2.");
  }

  try {
    const { tokens } = await oauth2.getToken(code);
    if (!tokens.refresh_token) {
      return res.status(400).send("Không nhận được refresh_token. Hãy thu hồi quyền ứng dụng trong Google Account rồi thử lại.");
    }

    driveConfig.refreshToken = tokens.refresh_token;

    if (fs.existsSync(ENV_PATH)) {
      let envText = fs.readFileSync(ENV_PATH, "utf8");
      if (/^GOOGLE_REFRESH_TOKEN=.*$/m.test(envText)) {
        envText = envText.replace(/^GOOGLE_REFRESH_TOKEN=.*$/m, `GOOGLE_REFRESH_TOKEN=${tokens.refresh_token}`);
      } else {
        envText += `\nGOOGLE_REFRESH_TOKEN=${tokens.refresh_token}\n`;
      }
      fs.writeFileSync(ENV_PATH, envText, "utf8");
    }

    await uploadDatabaseNow();

    res.send(`
      <div style="font-family:sans-serif;max-width:640px;margin:40px auto;padding:24px;border:1px solid #cbd5e1;border-radius:12px;">
        <h2 style="color:#15803d;">Kết nối Google Drive thành công!</h2>
        <p>Hệ thống đã tự lưu mã <code>GOOGLE_REFRESH_TOKEN</code> vào tệp <code>.env</code> và đồng bộ <code>accounts.db</code> lên Google Drive.</p>
        <p><strong>Mã Refresh Token (sao chép để dán lên Render nếu triển khai online):</strong></p>
        <textarea rows="3" style="width:100%;padding:8px;font-family:monospace;">${tokens.refresh_token}</textarea>
        <p style="margin-top:16px;"><a href="/account/vault.html">← Quay lại Kho lưu trữ cá nhân</a></p>
      </div>
    `);
  } catch (err) {
    res.status(500).send("Lỗi trao đổi mã Google OAuth: " + err.message);
  }
});

// ===== 6. API XÁC THỰC TÀI KHOẢN (/api/auth/*) =====
app.get("/api/auth/me", (req, res) => {
  const user = getSessionUser(req);
  if (!user) {
    clearSessionCookie(res);
    return res.status(401).json({ user: null });
  }
  res.json({ user: sanitizeUser(user) });
});

app.post("/api/auth/register", (req, res) => {
  const displayName = String(req.body?.displayName || "").normalize("NFC").trim();
  const username = String(req.body?.username || "").trim().toLowerCase();
  const password = String(req.body?.password || "");

  if (!displayName || displayName.length < 2) {
    return res.status(400).json({ error: "Tên hiển thị phải có ít nhất 2 ký tự." });
  }
  if (!/^[a-z0-9_]{3,24}$/.test(username)) {
    return res.status(400).json({
      error: "Tên đăng nhập dài 3–24 ký tự, chỉ gồm chữ thường, số và dấu gạch dưới (_).",
    });
  }
  if (password.length < 4) {
    return res.status(400).json({ error: "Mật khẩu phải có ít nhất 4 ký tự." });
  }

  const existed = db.get("SELECT id FROM accounts WHERE username = ?", [username]);
  if (existed) {
    return res.status(409).json({ error: "Tên đăng nhập này đã có người sử dụng." });
  }

  const countRow = db.get("SELECT COUNT(*) AS total FROM accounts");
  const role = Number(countRow?.total || 0) === 0 ? "admin" : "member";
  const nowIso = new Date().toISOString();
  const id = "usr_" + Date.now() + "_" + crypto.randomBytes(2).toString("hex");
  const passwordHash = hashPassword(password);

  db.run(
    `INSERT INTO accounts (id, username, displayName, passwordHash, role, status, note, createdAt, lastLogin)
     VALUES (?, ?, ?, ?, ?, 'active', '', ?, ?)`,
    [id, username, displayName, passwordHash, role, nowIso, nowIso]
  );

  const created = db.get("SELECT * FROM accounts WHERE id = ?", [id]);
  createSession(res, created.id);
  res.status(201).json({ user: sanitizeUser(created) });
});

app.post("/api/auth/login", (req, res) => {
  const username = String(req.body?.username || "").trim().toLowerCase();
  const password = String(req.body?.password || "");

  if (!username || !password) {
    return res.status(400).json({ error: "Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu." });
  }

  const user = db.get("SELECT * FROM accounts WHERE username = ?", [username]);
  if (!user || !verifyPassword(password, user.passwordHash)) {
    return res.status(401).json({ error: "Sai tên đăng nhập hoặc mật khẩu." });
  }

  if (user.status === "locked") {
    const reason = user.note ? ` Lý do: ${user.note}` : "";
    return res.status(403).json({
      error: `Tài khoản của bạn đã bị khóa bởi quản trị viên.${reason}`,
    });
  }

  const nowIso = new Date().toISOString();
  if (!user.passwordHash.startsWith("scrypt$")) {
    const upgradedHash = hashPassword(password);
    db.run("UPDATE accounts SET passwordHash = ?, lastLogin = ? WHERE id = ?", [
      upgradedHash,
      nowIso,
      user.id,
    ]);
  } else {
    db.run("UPDATE accounts SET lastLogin = ? WHERE id = ?", [nowIso, user.id]);
  }

  const updated = db.get("SELECT * FROM accounts WHERE id = ?", [user.id]);
  createSession(res, updated.id);
  res.json({ user: sanitizeUser(updated) });
});

app.post("/api/auth/logout", (req, res) => {
  const cookies = parseCookies(req);
  const token = cookies[SESSION_COOKIE];
  if (token) {
    db.run("DELETE FROM sessions WHERE token = ?", [token]);
  }
  clearSessionCookie(res);
  res.json({ ok: true });
});

app.patch("/api/auth/profile", requireAuth, (req, res) => {
  const displayName = String(req.body?.displayName || "").normalize("NFC").trim();
  if (!displayName || displayName.length < 2) {
    return res.status(400).json({ error: "Tên hiển thị phải có ít nhất 2 ký tự." });
  }
  db.run("UPDATE accounts SET displayName = ? WHERE id = ?", [displayName, req.user.id]);
  const updated = db.get("SELECT * FROM accounts WHERE id = ?", [req.user.id]);
  res.json({ user: sanitizeUser(updated) });
});

app.post("/api/auth/change-password", requireAuth, (req, res) => {
  const oldPassword = String(req.body?.oldPassword || "");
  const newPassword = String(req.body?.newPassword || "");

  if (!verifyPassword(oldPassword, req.user.passwordHash)) {
    return res.status(400).json({ error: "Mật khẩu hiện tại không chính xác." });
  }
  if (newPassword.length < 4) {
    return res.status(400).json({ error: "Mật khẩu mới tối thiểu 4 ký tự." });
  }

  const newHash = hashPassword(newPassword);
  db.run("UPDATE accounts SET passwordHash = ? WHERE id = ?", [newHash, req.user.id]);
  res.json({ ok: true });
});

app.post("/api/auth/migrate", (req, res) => {
  const legacyUsers = Array.isArray(req.body?.users) ? req.body.users : [];
  let imported = 0;

  for (const item of legacyUsers) {
    const username = String(item?.username || "").trim().toLowerCase();
    const displayName = String(item?.displayName || username).trim();
    const passwordHash = String(item?.passwordHash || "").trim();
    if (!username || !passwordHash) continue;

    const exists = db.get("SELECT id FROM accounts WHERE username = ?", [username]);
    if (exists) continue;

    const id = String(item?.id || `usr_${Date.now()}_${crypto.randomBytes(2).toString("hex")}`);
    const role = ["admin", "pro"].includes(item?.role) ? item.role : "member";
    const createdAt = item?.createdAt || new Date().toISOString();

    db.run(
      `INSERT INTO accounts (id, username, displayName, passwordHash, role, status, note, createdAt, lastLogin)
       VALUES (?, ?, ?, ?, ?, 'active', 'Chuyển từ localStorage', ?, NULL)`,
      [id, username, displayName, passwordHash, role, createdAt]
    );
    imported++;
  }

  const adminRow = db.get("SELECT id FROM accounts WHERE role = 'admin'");
  if (!adminRow) {
    const firstUser = db.get("SELECT id FROM accounts ORDER BY createdAt ASC LIMIT 1");
    if (firstUser) {
      db.run("UPDATE accounts SET role = 'admin' WHERE id = ?", [firstUser.id]);
    }
  }

  res.json({ ok: true, imported });
});

app.post("/api/auth/request-pro", requireAuth, (req, res) => {
  if (req.user.role === "admin") {
    return res.json({ ok: true, message: "Tài khoản Admin đã có dung lượng không giới hạn." });
  }
  if (req.user.role === "pro") {
    return res.json({ ok: true, message: "Tài khoản của bạn đang ở gói Pro (5GB) rồi!" });
  }

  const contact = String(req.body?.contact || "").trim();
  if (!contact || contact.length < 3) {
    return res.status(400).json({ error: "Vui lòng nhập Email, SĐT/Zalo hoặc lời nhắn (ít nhất 3 ký tự)." });
  }

  const stamp = new Date().toLocaleDateString("vi-VN");
  const requestTag = `[Xin lên Pro 5GB - ${stamp}]: ${contact}`;
  const mergedNote = req.user.note ? `${req.user.note} | ${requestTag}` : requestTag;

  db.run("UPDATE accounts SET note = ? WHERE id = ?", [mergedNote.slice(0, 300), req.user.id]);
  res.json({
    ok: true,
    message: "Đã gửi yêu cầu nâng cấp Pro (5GB) thành công! Admin sẽ duyệt tài khoản của bạn.",
  });
});

// ===== 7. API KHO TỆP GOOGLE DRIVE (CHỈ ADMIN ĐƯỢC PHÉP - /api/vault/*) =====
function checkUserQuota(user, incomingBytes) {
  const stats = getUserStorageStats(user);
  if (stats.quotaBytes === null) return null; // Admin không giới hạn

  if (stats.usedBytes + incomingBytes > stats.quotaBytes) {
    const planLabel = user.role === "pro" ? "Pro (5 GB)" : "Thường (3 GB)";
    return (
      `Vượt quá hạn mức lưu trữ gói ${planLabel}. ` +
      `Đã dùng ${stats.usedFormatted}/${stats.quotaFormatted}, ` +
      `còn trống ${formatBytes(stats.remainingBytes)} nhưng tệp này nặng ${formatBytes(incomingBytes)}.`
    );
  }
  return null;
}

async function storeUserBinaryFile({ user, originalName, mimeType, buffer, source }) {
  const quotaError = checkUserQuota(user, buffer.length);
  if (quotaError) {
    const err = new Error(quotaError);
    err.statusCode = 413;
    throw err;
  }

  const ownerId = user.id;
  const fileId = "file_" + Date.now() + "_" + crypto.randomBytes(3).toString("hex");
  const nowIso = new Date().toISOString();
  const drive = getDriveService();
  let driveFileId = `local_${fileId}`;

  if (drive) {
    const userFolderId = await ensureUserDriveFolder(drive, ownerId);
    const created = await drive.files.create({
      requestBody: {
        name: originalName,
        parents: [userFolderId],
        appProperties: {
          ownerId: String(ownerId),
          studyFileId: fileId,
        },
      },
      media: {
        mimeType,
        body: Readable.from(buffer),
      },
      fields: "id",
    });
    driveFileId = created.data.id;
  } else {
    const userLocalDir = path.join(VAULT_CACHE_DIR, ownerId);
    if (!fs.existsSync(userLocalDir)) fs.mkdirSync(userLocalDir, { recursive: true });
    fs.writeFileSync(path.join(userLocalDir, fileId), buffer);
  }

  db.run(
    `INSERT INTO user_files (id, ownerId, driveFileId, name, mimeType, size, source, createdAt)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [fileId, ownerId, driveFileId, originalName, mimeType, buffer.length, source, nowIso]
  );

  return db.get("SELECT * FROM user_files WHERE id = ? AND ownerId = ?", [fileId, ownerId]);
}

app.get("/api/vault/files", requireAdmin, (req, res) => {
  const rows = db.all(
    "SELECT id, ownerId, name, mimeType, size, source, createdAt FROM user_files WHERE ownerId = ? ORDER BY createdAt DESC",
    [req.user.id]
  );
  res.json({
    ownerId: req.user.id,
    role: req.user.role,
    driveConnected: Boolean(getDriveService()),
    storage: getUserStorageStats(req.user),
    files: rows,
  });
});

app.post("/api/vault/files", requireAdmin, upload.single("file"), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "Chưa chọn tệp để tải lên." });
    }
    const decodedName = Buffer.from(req.file.originalname, "latin1").toString("utf8");
    const saved = await storeUserBinaryFile({
      user: req.user,
      originalName: decodedName,
      mimeType: req.file.mimetype || "application/octet-stream",
      buffer: req.file.buffer,
      source: "upload",
    });
    res.status(201).json({
      file: saved,
      storage: getUserStorageStats(req.user),
    });
  } catch (err) {
    const status = err.statusCode || 500;
    res.status(status).json({ error: status === 413 ? err.message : "Lỗi tải tệp lên Google Drive: " + err.message });
  }
});

app.post("/api/vault/files/create", requireAdmin, async (req, res) => {
  try {
    const rawName = String(req.body?.name || "").trim();
    const content = String(req.body?.content ?? "");
    const mimeType = String(req.body?.mimeType || "text/plain; charset=utf-8");

    if (!rawName) {
      return res.status(400).json({ error: "Vui lòng nhập tên tệp." });
    }

    const safeName = rawName.replace(/[\\/:*?"<>|]/g, "_");
    const buffer = Buffer.from(content, "utf8");
    const saved = await storeUserBinaryFile({
      user: req.user,
      originalName: safeName,
      mimeType,
      buffer,
      source: "created",
    });
    res.status(201).json({
      file: saved,
      storage: getUserStorageStats(req.user),
    });
  } catch (err) {
    const status = err.statusCode || 500;
    res.status(status).json({ error: status === 413 ? err.message : "Lỗi tạo tệp trên Google Drive: " + err.message });
  }
});

app.get("/api/vault/files/:fileId/download", requireAdmin, async (req, res) => {
  try {
    const row = db.get(
      "SELECT * FROM user_files WHERE id = ? AND ownerId = ?",
      [req.params.fileId, req.user.id]
    );

    if (!row) {
      return res.status(403).json({
        error: "Không tìm thấy tệp hoặc tài khoản của bạn không có quyền truy cập tệp này.",
      });
    }

    const disposition = req.query.inline === "1" ? "inline" : "attachment";
    const asciiFallback = row.name.replace(/[^\x20-\x7E]/g, "_");
    const encodedName = encodeURIComponent(row.name);

    res.setHeader("Content-Type", row.mimeType || "application/octet-stream");
    res.setHeader(
      "Content-Disposition",
      `${disposition}; filename="${asciiFallback}"; filename*=UTF-8''${encodedName}`
    );

    if (row.driveFileId.startsWith("local_")) {
      const localPath = path.join(VAULT_CACHE_DIR, req.user.id, row.id);
      if (!fs.existsSync(localPath)) {
        return res.status(404).json({ error: "Không tìm thấy dữ liệu tệp cục bộ." });
      }
      return fs.createReadStream(localPath).pipe(res);
    }

    const drive = getDriveService();
    if (!drive) {
      return res.status(503).json({ error: "Máy chủ chưa kết nối Google Drive để tải tệp này." });
    }

    const meta = await drive.files.get({
      fileId: row.driveFileId,
      fields: "id, appProperties",
    });
    const driveOwner = meta.data.appProperties?.ownerId;
    if (driveOwner && driveOwner !== String(req.user.id)) {
      return res.status(403).json({ error: "Từ chối truy cập: ID chủ sở hữu trên Drive không khớp." });
    }

    const streamRes = await drive.files.get(
      { fileId: row.driveFileId, alt: "media" },
      { responseType: "stream" }
    );
    streamRes.data.pipe(res);
  } catch (err) {
    res.status(500).json({ error: "Không thể tải tệp từ Google Drive: " + err.message });
  }
});

app.delete("/api/vault/files/:fileId", requireAdmin, async (req, res) => {
  try {
    const row = db.get(
      "SELECT * FROM user_files WHERE id = ? AND ownerId = ?",
      [req.params.fileId, req.user.id]
    );

    if (!row) {
      return res.status(403).json({
        error: "Không tìm thấy tệp hoặc bạn không có quyền xóa tệp này.",
      });
    }

    if (row.driveFileId.startsWith("local_")) {
      const localPath = path.join(VAULT_CACHE_DIR, req.user.id, row.id);
      if (fs.existsSync(localPath)) fs.unlinkSync(localPath);
    } else {
      const drive = getDriveService();
      if (drive) {
        await drive.files.delete({ fileId: row.driveFileId }).catch(() => { });
      }
    }

    db.run("DELETE FROM user_files WHERE id = ? AND ownerId = ?", [row.id, req.user.id]);
    res.json({
      ok: true,
      storage: getUserStorageStats(req.user),
    });
  } catch (err) {
    res.status(500).json({ error: "Lỗi khi xóa tệp: " + err.message });
  }
});

// ===== 7B. API SỔ TAY TỪ VỰNG CÁ NHÂN THEO TÀI KHOẢN (/api/vocab/*) =====
app.get("/api/vocab", requireAuth, (req, res) => {
  const lang = String(req.query?.lang || "en").trim().toLowerCase();
  const rows = db.all(
    `SELECT id, lang, word, phonetic, pos, meaning, example, level, status, reviewCount, lastReviewedAt, createdAt
     FROM user_vocab
     WHERE userId = ? AND lang = ?
     ORDER BY createdAt DESC`,
    [req.user.id, lang]
  );
  res.json({ items: rows });
});

app.post("/api/vocab", requireAuth, (req, res) => {
  const lang = String(req.body?.lang || "en").trim().toLowerCase();
  const rawWord = String(req.body?.word || "").trim();
  const normalizedWord = rawWord.toLowerCase();

  if (!normalizedWord || normalizedWord.length > 100) {
    return res.status(400).json({ error: "Từ vựng không hợp lệ." });
  }

  const phonetic = String(req.body?.phonetic || "").trim();
  const pos = String(req.body?.pos || "").trim();
  const meaning = String(req.body?.meaning || "").trim();
  const example = String(req.body?.example || "").trim();
  const level = String(req.body?.level || "A1-A2").trim();
  const requestedStatus = ["saved", "learned", "mastered"].includes(req.body?.status)
    ? req.body.status
    : "saved";
  const nowIso = new Date().toISOString();

  const existing = db.get(
    "SELECT * FROM user_vocab WHERE userId = ? AND lang = ? AND word = ?",
    [req.user.id, lang, normalizedWord]
  );

  if (existing) {
    const rank = { saved: 1, learned: 2, mastered: 3 };
    const nextStatus =
      rank[requestedStatus] >= rank[existing.status] ? requestedStatus : existing.status;

    db.run(
      `UPDATE user_vocab
       SET phonetic = COALESCE(NULLIF(?, ''), phonetic),
           pos = COALESCE(NULLIF(?, ''), pos),
           meaning = COALESCE(NULLIF(?, ''), meaning),
           example = COALESCE(NULLIF(?, ''), example),
           level = COALESCE(NULLIF(?, ''), level),
           status = ?
       WHERE id = ? AND userId = ?`,
      [phonetic, pos, meaning, example, level, nextStatus, existing.id, req.user.id]
    );

    const updated = db.get("SELECT * FROM user_vocab WHERE id = ?", [existing.id]);
    return res.json({ item: updated, isNew: false });
  }

  const id = "voc_" + Date.now() + "_" + crypto.randomBytes(2).toString("hex");
  db.run(
    `INSERT INTO user_vocab (id, userId, lang, word, phonetic, pos, meaning, example, level, status, reviewCount, lastReviewedAt, createdAt)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?)`,
    [id, req.user.id, lang, normalizedWord, phonetic, pos, meaning, example, level, requestedStatus, nowIso]
  );

  const created = db.get("SELECT * FROM user_vocab WHERE id = ?", [id]);
  res.status(201).json({ item: created, isNew: true });
});

app.patch("/api/vocab/:id/review", requireAuth, (req, res) => {
  const row = db.get(
    "SELECT * FROM user_vocab WHERE id = ? AND userId = ?",
    [req.params.id, req.user.id]
  );
  if (!row) {
    return res.status(404).json({ error: "Không tìm thấy từ vựng trong kho của bạn." });
  }

  const remembered = Boolean(req.body?.remembered);
  const nextCount = remembered ? Number(row.reviewCount || 0) + 1 : 0;
  const nextStatus = remembered ? (nextCount >= 3 ? "mastered" : "learned") : "saved";
  const nowIso = new Date().toISOString();

  db.run(
    `UPDATE user_vocab
     SET reviewCount = ?, status = ?, lastReviewedAt = ?
     WHERE id = ? AND userId = ?`,
    [nextCount, nextStatus, nowIso, row.id, req.user.id]
  );

  const updated = db.get("SELECT * FROM user_vocab WHERE id = ?", [row.id]);
  res.json({ item: updated });
});

app.delete("/api/vocab/:id", requireAuth, (req, res) => {
  const row = db.get(
    "SELECT id FROM user_vocab WHERE id = ? AND userId = ?",
    [req.params.id, req.user.id]
  );
  if (!row) {
    return res.status(404).json({ error: "Không tìm thấy từ vựng cần xóa." });
  }

  db.run("DELETE FROM user_vocab WHERE id = ? AND userId = ?", [row.id, req.user.id]);
  res.json({ ok: true });
});

// ===== 7C. API THƯ VIỆN BỘ ĐỀ RIÊNG THEO TÀI KHOẢN + ĐỒNG BỘ GOOGLE DRIVE (/api/decks/*) =====
async function syncDeckJsonToUserStorage({ user, deckId, title, jsonString, existingDriveFileId = "" }) {
  const buffer = Buffer.from(jsonString, "utf8");
  const safeTitle = String(title || deckId)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .replace(/[^a-zA-Z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48) || deckId;
  const fileName = `deck_${safeTitle}_${deckId}.json`;
  const drive = getDriveService();

  if (drive) {
    try {
      const userFolderId = await ensureUserDriveFolder(drive, user.id);
      const media = {
        mimeType: "application/json",
        body: Readable.from(buffer),
      };

      if (existingDriveFileId && !existingDriveFileId.startsWith("local_")) {
        await drive.files.update({
          fileId: existingDriveFileId,
          requestBody: { name: fileName },
          media,
        });
        return { driveFileId: existingDriveFileId, size: buffer.length };
      }

      const created = await drive.files.create({
        requestBody: {
          name: fileName,
          parents: [userFolderId],
          appProperties: {
            ownerId: String(user.id),
            studyDeckId: String(deckId),
          },
        },
        media,
        fields: "id",
      });
      return { driveFileId: created.data.id, size: buffer.length };
    } catch (err) {
      console.warn("[Google Drive] Lỗi lưu bộ đề lên Drive, chuyển sang cache cục bộ:", err.message);
    }
  }

  const userDeckDir = path.join(VAULT_CACHE_DIR, user.id, "decks");
  if (!fs.existsSync(userDeckDir)) fs.mkdirSync(userDeckDir, { recursive: true });
  fs.writeFileSync(path.join(userDeckDir, `${deckId}.json`), buffer);
  return { driveFileId: `local_deck_${deckId}`, size: buffer.length };
}

function formatDeckRow(row) {
  let parsed = {};
  try {
    parsed = JSON.parse(row.contentJson || "{}");
  } catch {
    parsed = {};
  }
  return {
    id: row.id,
    ownerId: row.ownerId,
    subjectId: row.subjectId || parsed.subjectId || "general",
    title: row.title,
    category: row.category,
    questions: Array.isArray(parsed.questions) ? parsed.questions : [],
    questionCount: Number(row.questionCount || 0),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

app.get("/api/decks", requireAuth, (req, res) => {
  const subjectFilter = String(req.query?.subject || "").trim().toLowerCase();
  const rows = subjectFilter
    ? db.all(
        "SELECT * FROM user_decks WHERE ownerId = ? AND LOWER(subjectId) = ? ORDER BY updatedAt DESC",
        [req.user.id, subjectFilter]
      )
    : db.all("SELECT * FROM user_decks WHERE ownerId = ? ORDER BY updatedAt DESC", [req.user.id]);

  res.json({ decks: rows.map(formatDeckRow) });
});

app.post("/api/decks", requireAuth, async (req, res) => {
  try {
    const rawId = String(req.body?.id || "").trim();
    const title = String(req.body?.title || "").normalize("NFC").trim() || "Bộ đề mới";
    const category = String(req.body?.category || "").normalize("NFC").trim() || "Chung";
    const subjectId = String(req.body?.subjectId || "general").trim().toLowerCase() || "general";
    const questions = Array.isArray(req.body?.questions) ? req.body.questions : [];

    if (questions.length === 0) {
      return res.status(400).json({ error: "Bộ đề phải có ít nhất 1 câu hỏi." });
    }

    const existing = rawId
      ? db.get("SELECT * FROM user_decks WHERE id = ? AND ownerId = ?", [rawId, req.user.id])
      : null;

    const deckId = existing ? existing.id : (rawId || `deck_${Date.now()}_${crypto.randomBytes(2).toString("hex")}`);
    const nowIso = new Date().toISOString();
    const createdAt = existing?.createdAt || req.body?.createdAt || nowIso;

    const deckPayload = {
      id: deckId,
      subjectId,
      title,
      category,
      questions,
      createdAt,
      updatedAt: nowIso,
    };
    const jsonString = JSON.stringify(deckPayload, null, 2);
    const incomingBytes = Buffer.byteLength(jsonString, "utf8");
    const deltaBytes = Math.max(0, incomingBytes - Number(existing?.size || 0));

    const quotaError = checkUserQuota(req.user, deltaBytes);
    if (quotaError) {
      return res.status(413).json({ error: quotaError });
    }

    // Bộ đề đã nằm trong DB (contentJson) nên lưu DB và trả kết quả NGAY.
    // Việc đẩy bản sao lên Google Drive chạy nền ở cuối route (không bắt người dùng chờ).
    const synced = {
      driveFileId: existing?.driveFileId || `local_deck_${deckId}`,
      size: incomingBytes,
    };

    if (existing) {
      db.run(
        `UPDATE user_decks
         SET subjectId = ?, title = ?, category = ?, questionCount = ?, driveFileId = ?, size = ?, contentJson = ?, updatedAt = ?
         WHERE id = ? AND ownerId = ?`,
        [
          subjectId,
          title,
          category,
          questions.length,
          synced.driveFileId,
          synced.size,
          jsonString,
          nowIso,
          deckId,
          req.user.id,
        ]
      );
    } else {
      db.run(
        `INSERT INTO user_decks (id, ownerId, subjectId, title, category, questionCount, driveFileId, size, contentJson, createdAt, updatedAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          deckId,
          req.user.id,
          subjectId,
          title,
          category,
          questions.length,
          synced.driveFileId,
          synced.size,
          jsonString,
          createdAt,
          nowIso,
        ]
      );
    }

    const saved = db.get("SELECT * FROM user_decks WHERE id = ? AND ownerId = ?", [deckId, req.user.id]);
    res.status(existing ? 200 : 201).json({
      deck: formatDeckRow(saved),
      storage: getUserStorageStats(req.user),
    });

    // ----- Chạy nền: đồng bộ bản sao lên Drive / cache cục bộ -----
    const ownerId = req.user.id;
    syncDeckJsonToUserStorage({
      user: req.user,
      deckId,
      title,
      jsonString,
      existingDriveFileId: existing?.driveFileId || "",
    })
      .then((result) => {
        const stillThere = db.get("SELECT id FROM user_decks WHERE id = ? AND ownerId = ?", [deckId, ownerId]);
        if (!stillThere) {
          // Bộ đề đã bị xóa trong lúc đang tải lên -> dọn tệp vừa tạo trên Drive
          if (result.driveFileId && !result.driveFileId.startsWith("local_")) {
            getDriveService()?.files.delete({ fileId: result.driveFileId }).catch(() => {});
          }
          return;
        }
        if (result.driveFileId !== synced.driveFileId || result.size !== synced.size) {
          db.run("UPDATE user_decks SET driveFileId = ?, size = ? WHERE id = ? AND ownerId = ?", [
            result.driveFileId,
            result.size,
            deckId,
            ownerId,
          ]);
        }
      })
      .catch((err) => console.warn("[Deck] Đồng bộ nền thất bại:", err.message));
  } catch (err) {
    res.status(500).json({ error: "Không thể lưu bộ đề: " + err.message });
  }
});

app.delete("/api/decks/:deckId", requireAuth, async (req, res) => {
  try {
    const row = db.get("SELECT * FROM user_decks WHERE id = ? AND ownerId = ?", [
      req.params.deckId,
      req.user.id,
    ]);
    if (!row) {
      return res.status(404).json({ error: "Không tìm thấy bộ đề hoặc bạn không có quyền xóa bộ đề này." });
    }

    if (row.driveFileId && row.driveFileId.startsWith("local_")) {
      const localPath = path.join(VAULT_CACHE_DIR, req.user.id, "decks", `${row.id}.json`);
      if (fs.existsSync(localPath)) fs.unlinkSync(localPath);
    } else if (row.driveFileId) {
      const drive = getDriveService();
      if (drive) {
        await drive.files.delete({ fileId: row.driveFileId }).catch(() => {});
      }
    }

    db.run("DELETE FROM user_decks WHERE id = ? AND ownerId = ?", [row.id, req.user.id]);
    res.json({ ok: true, storage: getUserStorageStats(req.user) });
  } catch (err) {
    res.status(500).json({ error: "Lỗi khi xóa bộ đề: " + err.message });
  }
});

// ===== 8. API QUẢN TRỊ ADMIN (/api/admin/*) =====
app.get("/api/admin/users", requireAdmin, (req, res) => {
  const rootAdminId = getRootAdminId();
  const rows = db.all("SELECT * FROM accounts ORDER BY createdAt ASC");
  res.json({ users: rows.map((row) => sanitizeUser(row, rootAdminId)) });
});

app.patch("/api/admin/users/:id", requireAdmin, (req, res) => {
  const targetId = req.params.id;
  const target = db.get("SELECT * FROM accounts WHERE id = ?", [targetId]);
  if (!target) return res.status(404).json({ error: "Không tìm thấy tài khoản." });
  if (target.id === req.user.id) {
    return res.status(400).json({ error: "Không thể tự thay đổi trạng thái hoặc vai trò của chính mình." });
  }

  const rootAdminId = getRootAdminId();
  if (target.id === rootAdminId) {
    return res.status(403).json({ error: "Không thể chỉnh sửa trạng thái hoặc hạ quyền của Admin gốc (Admin đầu tiên)." });
  }

  const nextStatus = req.body?.status !== undefined ? String(req.body.status) : target.status;
  const nextNote = req.body?.note !== undefined ? String(req.body.note).normalize("NFC").trim() : target.note;
  const nextRole = req.body?.role !== undefined ? String(req.body.role) : target.role;

  if (!["active", "warning", "locked"].includes(nextStatus)) {
    return res.status(400).json({ error: "Trạng thái không hợp lệ." });
  }
  if (!["admin", "pro", "member"].includes(nextRole)) {
    return res.status(400).json({ error: "Vai trò không hợp lệ (chỉ chấp nhận admin, pro, member)." });
  }
  if ((nextRole === "admin" || target.role === "admin") && req.user.id !== rootAdminId) {
    return res.status(403).json({ error: "Chỉ Admin gốc (Admin đầu tiên) mới có quyền cấp hoặc thu hồi quyền Admin." });
  }

  db.run("UPDATE accounts SET status = ?, note = ?, role = ? WHERE id = ?", [
    nextStatus,
    nextNote,
    nextRole,
    targetId,
  ]);

  if (nextStatus === "locked") {
    db.run("DELETE FROM sessions WHERE userId = ?", [targetId]);
  }

  const updated = db.get("SELECT * FROM accounts WHERE id = ?", [targetId]);
  res.json({ user: sanitizeUser(updated, rootAdminId) });
});

app.post("/api/admin/users/:id/reset-password", requireAdmin, (req, res) => {
  const targetId = req.params.id;
  const newPassword = String(req.body?.newPassword || "");
  if (newPassword.length < 4) {
    return res.status(400).json({ error: "Mật khẩu mới tối thiểu 4 ký tự." });
  }

  const target = db.get("SELECT id FROM accounts WHERE id = ?", [targetId]);
  if (!target) return res.status(404).json({ error: "Không tìm thấy tài khoản." });

  const rootAdminId = getRootAdminId();
  if (target.id === rootAdminId && req.user.id !== rootAdminId) {
    return res.status(403).json({ error: "Không thể đặt lại mật khẩu của Admin gốc (Admin đầu tiên)." });
  }

  const newHash = hashPassword(newPassword);
  db.run("UPDATE accounts SET passwordHash = ? WHERE id = ?", [newHash, targetId]);
  res.json({ ok: true });
});

app.delete("/api/admin/users/:id", requireAdmin, (req, res) => {
  const targetId = req.params.id;
  if (targetId === req.user.id) {
    return res.status(400).json({ error: "Không thể tự xóa tài khoản Admin đang đăng nhập." });
  }
  const rootAdminId = getRootAdminId();
  if (targetId === rootAdminId) {
    return res.status(403).json({ error: "Không thể xóa tài khoản Admin gốc (Admin đầu tiên)." });
  }

  db.run("DELETE FROM sessions WHERE userId = ?", [targetId]);
  db.run("DELETE FROM user_files WHERE ownerId = ?", [targetId]);
  db.run("DELETE FROM user_decks WHERE ownerId = ?", [targetId]);
  db.run("DELETE FROM user_vocab WHERE ownerId = ?", [targetId]);
  db.run("DELETE FROM accounts WHERE id = ?", [targetId]);
  res.json({ ok: true });
});

// ===== 9. API AI NHẬN DIỆN & PHÂN LOẠI CÂU HỎI (chỉ phân loại, không giải đáp) =====
registerRecognizeRoute(app);

app.use(express.static(__dirname, { index: "index.html" }));

app.listen(PORT, () => {
  console.log(`Study Web đang chạy tại: http://localhost:${PORT}`);
  console.log(`Google Drive Sync: ${getDriveService() ? "ĐÃ KẾT NỐI" : "Chưa cấu hình (đang dùng bộ nhớ đệm cục bộ)"}`);
});