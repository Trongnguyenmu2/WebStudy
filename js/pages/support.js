import { getSuggestions, saveSuggestion, deleteSuggestion } from "../core/storage.js";
import { initSidebar } from "../core/sidebar.js";
initSidebar(false);

const sugType = document.getElementById("sugType");
const sugInput = document.getElementById("sugInput");
const sendSugBtn = document.getElementById("sendSugBtn");
const sugList = document.getElementById("sugList");

function escapeHtml(text) {
  return String(text || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function renderSuggestions() {
  const list = getSuggestions();
  if (list.length === 0) {
    sugList.innerHTML = "<p style='color:#64748b;'>Chưa có đề xuất nào được gửi.</p>";
    return;
  }

  sugList.innerHTML = "";
  list.forEach(item => {
    const row = document.createElement("div");
    row.className = "sug-item";
    row.innerHTML = `
      <div>
        <span class="chip">${escapeHtml(item.type)}</span>
        <small style="color:#64748b;margin-left:6px;">${item.createdAt}</small>
        <p style="margin:6px 0 0;">${escapeHtml(item.content)}</p>
      </div>
    `;

    const delBtn = document.createElement("button");
    delBtn.className = "del";
    delBtn.textContent = "Xóa";
    delBtn.onclick = () => {
      deleteSuggestion(item.id);
      renderSuggestions();
    };

    row.appendChild(delBtn);
    sugList.appendChild(row);
  });
}

sendSugBtn.addEventListener("click", () => {
  if (!sugInput.value.trim()) return;
  saveSuggestion(sugType.value, sugInput.value);
  sugInput.value = "";
  renderSuggestions();
});

renderSuggestions();