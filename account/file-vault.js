// Kho file cá nhân: nói chuyện với server (Express + Google Drive). Khớp với account/vault.html
async function request(url, options = {}) {
  const res = await fetch(url, { credentials: "include", ...options });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Lỗi máy chủ (${res.status})`);
  return data;
}

export function getVaultStatus() {
  return request("/api/drive/status");
}

export async function getUserFiles() {
  const data = await request("/api/vault/files");
  return data.files || [];
}

// userId không cần gửi: server lấy chủ sở hữu từ phiên đăng nhập (cookie)
export async function saveUserFile(_userId, file) {
  const form = new FormData();
  form.append("file", file);
  const data = await request("/api/vault/files", { method: "POST", body: form });
  return data.file;
}

export async function createTextUserFile(name, content, mimeType = "text/plain; charset=utf-8") {
  const data = await request("/api/vault/files/create", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, content, mimeType }),
  });
  return data.file;
}

export function getFileDownloadUrl(fileId, inline = false) {
  return `/api/vault/files/${encodeURIComponent(fileId)}/download${inline ? "?inline=1" : ""}`;
}

export async function deleteUserFile(_userId, fileId) {
  await request(`/api/vault/files/${encodeURIComponent(fileId)}`, { method: "DELETE" });
}

export function formatBytes(bytes) {
  if (!bytes) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / 1024 ** i).toFixed(i ? 1 : 0)} ${units[i]}`;
}