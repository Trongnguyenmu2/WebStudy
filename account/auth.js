const SESSION_CACHE_KEY = "study_web_session_cache";
const LEGACY_USERS_KEY = "study_web_users";
const LEGACY_MIGRATED_KEY = "study_web_users_migrated";

function saveSessionCache(user) {
  if (user) {
    sessionStorage.setItem(SESSION_CACHE_KEY, JSON.stringify(user));
  } else {
    sessionStorage.removeItem(SESSION_CACHE_KEY);
  }
}

async function apiRequest(url, options = {}) {
  const res = await fetch(url, {
    credentials: "include",
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Lỗi máy chủ (${res.status})`);
  }
  return data;
}

// 1. Tự động chuyển tài khoản cũ từ localStorage sang SQLite (chạy 1 lần)
async function migrateLegacyLocalUsers() {
  const raw = localStorage.getItem(LEGACY_USERS_KEY);
  if (!raw) return;

  try {
    const users = JSON.parse(raw);
    if (Array.isArray(users) && users.length > 0) {
      await apiRequest("/api/auth/migrate", {
        method: "POST",
        body: JSON.stringify({ users }),
      });
    }
    localStorage.setItem(LEGACY_MIGRATED_KEY, raw);
    localStorage.removeItem(LEGACY_USERS_KEY);
  } catch {
    // Giữ lại để thử lại ở lần tải trang kế tiếp nếu máy chủ chưa sẵn sàng
  }
}

// 2. Đồng bộ phiên đăng nhập thực tế từ cookie HttpOnly trên máy chủ
export async function syncCurrentUser({ redirectOnUnauth = false } = {}) {
  await migrateLegacyLocalUsers();
  try {
    const data = await apiRequest("/api/auth/me");
    saveSessionCache(data.user || null);
    return data.user || null;
  } catch {
    saveSessionCache(null);
    const isInsideAccount = window.location.pathname.includes("/account/");
    const isLoginPage = window.location.pathname.endsWith("/login.html");
    if (redirectOnUnauth && !isLoginPage) {
      const loginPath = isInsideAccount ? "./login.html" : "./account/login.html";
      window.location.replace(`${loginPath}?redirect=${encodeURIComponent(window.location.href)}`);
    }
    return null;
  }
}

export async function getCurrentUserAsync() {
  return syncCurrentUser({ redirectOnUnauth: false });
}

export function getCurrentUser() {
  try {
    const raw = sessionStorage.getItem(SESSION_CACHE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

// 3. Đăng ký / Đăng nhập / Đăng xuất
export async function registerUser(displayName, username, password) {
  await migrateLegacyLocalUsers();
  const data = await apiRequest("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({ displayName, username, password }),
  });
  saveSessionCache(data.user);
  return data.user;
}

export async function loginUser(username, password) {
  await migrateLegacyLocalUsers();
  const data = await apiRequest("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ username, password }),
  });
  saveSessionCache(data.user);
  return data.user;
}

export async function logoutUser(redirectUrl = "./login.html") {
  try {
    await apiRequest("/api/auth/logout", { method: "POST" });
  } catch {
    // Bỏ qua lỗi mạng khi đăng xuất
  }
  saveSessionCache(null);
  window.location.replace(redirectUrl);
}

// 4. Cập nhật thông tin cá nhân trong vault.html
export async function updateDisplayName(newName) {
  const data = await apiRequest("/api/auth/profile", {
    method: "PATCH",
    body: JSON.stringify({ displayName: newName }),
  });
  saveSessionCache(data.user);
  return data.user;
}

export async function changePassword(oldPassword, newPassword) {
  await apiRequest("/api/auth/change-password", {
    method: "POST",
    body: JSON.stringify({ oldPassword, newPassword }),
  });
  return true;
}

export function getAllUsers() {
  const me = getCurrentUser();
  return me ? [me] : [];
}

export async function deleteUserAccount() {
  throw new Error("Vui lòng sử dụng trang Quản trị (Admin) để xóa tài khoản.");
}

// 5. Các hàm dành riêng cho trang account/admin.html
export async function getAdminUsers() {
  const data = await apiRequest("/api/admin/users");
  return data.users || [];
}

export async function adminUpdateUser(userId, payload) {
  const data = await apiRequest(`/api/admin/users/${encodeURIComponent(userId)}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
  return data.user;
}

export async function adminResetPassword(userId, newPassword) {
  if (!newPassword || newPassword.length < 4) {
    throw new Error("Mật khẩu mới tối thiểu 4 ký tự.");
  }
  await apiRequest(`/api/admin/users/${encodeURIComponent(userId)}/reset-password`, {
    method: "POST",
    body: JSON.stringify({ newPassword }),
  });
}

export async function adminDeleteUser(userId) {
  await apiRequest(`/api/admin/users/${encodeURIComponent(userId)}`, {
    method: "DELETE",
  });
}