import { extractDocxText as parseDocxFile, parseQuestionsWithReport } from "../core/parser.js";
import { buildQuestionFromRecognized, getItemIssues, isMissingAnswer, TYPE_LABELS, CHOICE_TYPES } from "../core/recognized-builder.js";
import { initSidebar } from "../core/sidebar.js";
import { initTopNav } from "../core/topnav.js";
import {
  SUBJECT_OPTIONS,
  detectSubjectMeta,
  getSubjectLabel,
  createDeck,
  exportDeckToFile,
  fetchAccountDecks,
  saveAccountDeck,
  deleteAccountDeck,
  setActiveDeck
} from "../core/storage.js";

initSidebar(true);

// ---------- DOM ----------
const txtInput = document.getElementById("txtInput");
const selectedFileBadge = document.getElementById("selectedFileBadge");
const selectedFileName = document.getElementById("selectedFileName");
const clearFileBtn = document.getElementById("clearFileBtn");

const rawInput = document.getElementById("rawInput");
const deckTitle = document.getElementById("deckTitle");
const deckCategory = document.getElementById("deckCategory");
const deckSubject = document.getElementById("deckSubject");

const aiSolveBtn = document.getElementById("aiSolveBtn");
const createDeckBtn = document.getElementById("createDeckBtn");
const aiStatusMsg = document.getElementById("aiStatusMsg");

const previewOutput = document.getElementById("previewOutput");
const saveSolvedDeckBtn = document.getElementById("saveSolvedDeckBtn");
const startStudyBtn = document.getElementById("startStudyBtn");

const savedDecksList = document.getElementById("savedDecksList");
const deckCount = document.getElementById("deckCount");
const viewLib = document.getElementById("viewLib");
const viewAdd = document.getElementById("viewAdd");
const navLib = document.getElementById("navLib");
const navAdd = document.getElementById("navAdd");
const deckSearchInput = document.getElementById("deckSearchInput");

// ---------- TRẠNG THÁI ----------
let attachedBinaryFile = null;   // PDF / ảnh gửi cho AI
let reviewItems = null;          // danh sách câu AI đã nhận diện (đang chờ người dùng kiểm tra)
let templatesCache = null;
let subjectManuallyChosen = false;
const LETTERS = ["A", "B", "C", "D", "E", "F"];
const PLACEHOLDER_HTML = `Chưa có dữ liệu xem trước. Tải tệp hoặc dán câu hỏi, rồi bấm <strong>Chuẩn hóa và lưu</strong>.`;

if (deckSubject) {
  deckSubject.innerHTML = SUBJECT_OPTIONS.map(
    (s) => `<option value="${s.id}">Phân loại môn: ${escapeHtml(s.label)}</option>`
  ).join("");
  deckSubject.addEventListener("change", () => {
    subjectManuallyChosen = true;
  });
}

function autoSyncSubjectSelection(extraQuestions = []) {
  if (!deckSubject || subjectManuallyChosen) return;
  const detected = detectSubjectMeta({
    title: deckTitle.value,
    category: deckCategory.value,
    rawText: rawInput.value,
    questions: extraQuestions
  });
  deckSubject.value = detected.subjectId;
}

deckTitle?.addEventListener("input", () => autoSyncSubjectSelection(reviewItems || []));
deckCategory?.addEventListener("input", () => autoSyncSubjectSelection(reviewItems || []));
rawInput?.addEventListener("input", () => autoSyncSubjectSelection(reviewItems || []));

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

async function loadTemplates() {
  if (templatesCache) return templatesCache;
  const response = await fetch("./data/form.json");
  const data = await response.json();
  templatesCache = data.templates;
  return templatesCache;
}

// ============================================================
// HIỆU ỨNG LOADING (chữ ký viết tay + thời gian đã chờ)
// ============================================================
let loaderTimer = null;

function showLoader() {
  const started = Date.now();
  previewOutput.innerHTML = `
    <div class="ng-loader-stage">
      <svg class="ng-sig-svg" viewBox="0 0 360 96" aria-label="nguyxnzxje">
        <path class="ng-sig-stroke" style="--d:0s"
          d="M 24 54 C 27 38, 32 35, 34 53 C 38 38, 44 36, 47 52
             C 51 56, 61 54, 62 43 C 62 36, 51 37, 50 46 C 50 54, 61 54, 63 45
             C 64 56, 62 75, 54 76 C 47 76, 53 62, 68 51
             C 71 40, 72 54, 78 53 C 83 52, 85 40, 86 52
             C 90 41, 91 54, 97 53 C 102 52, 104 40, 105 52
             C 106 64, 103 76, 95 76 C 89 76, 95 62, 112 50
             C 118 41, 125 49, 131 54" />
        <path class="ng-sig-stroke" style="--d:0.55s" d="M 130 40 C 124 46, 119 52, 115 56" />
        <path class="ng-sig-stroke" style="--d:0.72s"
          d="M 134 53 C 138 38, 143 36, 145 53 C 149 38, 155 36, 158 52
             C 163 41, 174 39, 176 41 C 171 47, 164 52, 161 55 C 167 54, 175 55, 181 51
             C 186 42, 193 49, 199 54" />
        <path class="ng-sig-stroke" style="--d:1.25s" d="M 198 40 C 192 46, 187 52, 183 56" />
        <path class="ng-sig-stroke" style="--d:1.42s"
          d="M 203 52 C 208 45, 212 39, 213 38
             C 214 52, 212 75, 204 76 C 198 76, 204 61, 222 50
             C 229 48, 237 45, 236 40 C 235 36, 226 39, 226 47 C 226 55, 238 55, 250 49" />
        <path class="ng-sig-stroke" style="--d:1.85s" d="M 213 28 L 214 29" />
        <path class="ng-sig-stroke ng-sig-swash" style="--d:1.95s" d="M 38 78 Q 152 67, 274 74" />
      </svg>
      <div class="ng-loader-counter">
        <span class="ng-pulse-dot"></span>
        <span id="aiLoaderText">Tool đang nhận diện câu hỏi...</span>
      </div>
      <small class="en-muted">Tool chỉ phân loại và chép lại đề, không tự giải. Vui lòng giữ nguyên trang.</small>
    </div>
  `;

  previewOutput.querySelectorAll(".ng-sig-stroke").forEach((path) => {
    const len = Math.ceil(path.getTotalLength() || 100);
    path.style.setProperty("--len", `${len}`);
  });

  clearInterval(loaderTimer);
  loaderTimer = setInterval(() => {
    const sec = Math.floor((Date.now() - started) / 1000);
    const el = document.getElementById("aiLoaderText");
    if (el) el.textContent = `Tool đang nhận diện câu hỏi... (${sec}s)`;
  }, 1000);
}

function hideLoader() {
  clearInterval(loaderTimer);
  loaderTimer = null;
}

// ============================================================
// THƯ VIỆN BỘ ĐỀ
// ============================================================
async function renderSavedDecks() {
  savedDecksList.innerHTML = `<p style="color:#5a6272;">Đang tải thư viện đề...</p>`;
  let decks = [];
  let authenticated = false;

  try {
    const res = await fetchAccountDecks();
    decks = res.decks;
    authenticated = res.authenticated;
  } catch (err) {
    savedDecksList.innerHTML = `<p style="color:#b42318;">${escapeHtml(err.message)}</p>`;
    return;
  }

  deckCount.textContent = authenticated
    ? `Đã lưu ${decks.length} bộ đề riêng của tài khoản`
    : `Đã lưu ${decks.length} bộ đề (chế độ khách — đăng nhập để đồng bộ Drive)`;
  savedDecksList.innerHTML = "";

  decks.forEach(deck => {
    const card = document.createElement("div");
    card.className = "card deck";

    const chip = document.createElement("span");
    chip.className = "chip";
    chip.textContent = deck.category || getSubjectLabel(deck.subjectId) || "Chung";

    const title = document.createElement("h2");
    title.textContent = deck.title;

    const meta = document.createElement("p");
    const qCount = Array.isArray(deck.questions) ? deck.questions.length : Number(deck.questionCount || 0);
    meta.textContent = `${qCount} câu`;

    const row = document.createElement("div");
    row.className = "row";

    const studyBtn = document.createElement("button");
    studyBtn.textContent = "Làm bài";
    studyBtn.onclick = () => {
      setActiveDeck(deck);
      window.location.href = "./study.html";
    };

    const exportBtn = document.createElement("button");
    exportBtn.className = "ghost";
    exportBtn.textContent = "Tải .json";
    exportBtn.onclick = () => exportDeckToFile(deck);

    const delBtn = document.createElement("button");
    delBtn.className = "del";
    delBtn.textContent = "Xóa";
    delBtn.onclick = async () => {
      if (!confirm(`Xóa bộ đề "${deck.title}"?`)) return;
      try {
        await deleteAccountDeck(deck.id);
        await renderSavedDecks();
      } catch (err) {
        alert(err.message);
      }
    };

    row.append(studyBtn, exportBtn, delBtn);
    card.append(chip, title, meta, row);
    savedDecksList.appendChild(card);
  });

  const addCard = document.createElement("div");
  addCard.className = "card deck new";
  addCard.textContent = "+ Thêm bộ đề mới";
  addCard.onclick = () => { location.hash = "#add"; };
  savedDecksList.appendChild(addCard);
}

function showView() {
  const isAdd = location.hash === "#add";
  viewAdd.classList.toggle("on", isAdd);
  viewLib.classList.toggle("on", !isAdd);
  if (navAdd) navAdd.classList.toggle("on", isAdd);
  navLib.classList.toggle("on", !isAdd);
  window.scrollTo(0, 0);
}
window.addEventListener("hashchange", showView);

// ============================================================
// ĐỌC TỆP
// ============================================================
async function extractDocxText(file) {
  if (file.name.toLowerCase().endsWith(".docx")) {
    return await parseDocxFile(file);
  }
  return await file.text();
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      resolve(result.includes(",") ? result.split(",")[1] : result);
    };
    reader.onerror = () => reject(new Error("Không đọc được tệp đã chọn."));
    reader.readAsDataURL(file);
  });
}

function clearAttachedFile() {
  attachedBinaryFile = null;
  txtInput.value = "";
  if (selectedFileBadge) selectedFileBadge.style.display = "none";
}
clearFileBtn?.addEventListener("click", clearAttachedFile);

txtInput.addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;

  const lowerName = file.name.toLowerCase();
  attachedBinaryFile = null;

  try {
    if (lowerName.endsWith(".docx")) {
      rawInput.value = "Đang đọc nội dung tệp Word (.docx)...";
      rawInput.value = await extractDocxText(file);
      selectedFileName.textContent = `Đã đọc tệp Word: ${file.name}`;
      selectedFileBadge.style.display = "flex";
    } else if (lowerName.endsWith(".pdf") || file.type.startsWith("image/") || /\.(png|jpg|jpeg|webp)$/i.test(lowerName)) {
      attachedBinaryFile = file;
      selectedFileName.textContent = `Tệp đính kèm cho AI: ${file.name}`;
      selectedFileBadge.style.display = "flex";
      aiStatusMsg.style.color = "#1f6feb";
      aiStatusMsg.textContent = "Đã đính kèm tệp. Bấm 'Nhận diện câu hỏi bằng AI' để AI đọc và phân loại.";
    } else {
      rawInput.value = await file.text();
      selectedFileName.textContent = `Đã đọc tệp văn bản: ${file.name}`;
      selectedFileBadge.style.display = "flex";
    }
  } catch (err) {
    rawInput.value = "";
    clearAttachedFile();
    alert("Không thể đọc tệp: " + err.message);
  }
});

// ============================================================
// KIỂM TRA VÀ SỬA CÂU AI ĐÃ NHẬN DIỆN
// ============================================================
function typeOptionsHtml(selected) {
  return Object.entries(TYPE_LABELS).map(([value, label]) =>
    `<option value="${value}" ${value === selected ? "selected" : ""}>${escapeHtml(label)}</option>`
  ).join("");
}

function renderItemBody(item, idx) {
  if (CHOICE_TYPES.includes(item.type)) {
    const isMulti = item.type === "multi_choice";
    const chosen = new Set(String(item.answer || "").split(",").map(s => s.trim()).filter(Boolean));

    const rows = (item.options || []).map((opt, oIdx) => {
      const letter = LETTERS[oIdx] || String(oIdx + 1);
      const selected = chosen.has(letter);
      return `
        <div class="ai-opt-edit-row ${selected ? "is-correct" : ""}">
          <button type="button" class="ai-opt-pick-btn ${selected ? "active" : ""}"
            data-action="pick" data-idx="${idx}" data-opt="${oIdx}"
            title="${isMulti ? "Bấm để chọn/bỏ chọn đáp án đúng" : "Bấm để chọn làm đáp án đúng"}">
            ${selected ? `<i class="ri-check-line"></i>` : letter}
          </button>
          <input type="text" class="ai-inline-input"
            data-field="opt" data-idx="${idx}" data-opt="${oIdx}"
            value="${escapeHtml(opt)}" placeholder="Nội dung phương án ${letter}...">
        </div>`;
    }).join("");

    const addBtn = (item.options || []).length < 6
      ? `<button type="button" class="ghost" data-action="add-opt" data-idx="${idx}" style="margin-top:6px;">+ Thêm phương án</button>`
      : "";

    return `<div class="ai-opts-edit-list">${rows}</div>${addBtn}`;
  }

  if (item.type === "true_false") {
    return `
      <div style="margin:8px 0;">
        <label>Đáp án đúng: </label>
        <select data-field="tf" data-idx="${idx}">
          <option value="" ${!item.answer ? "selected" : ""}>-- Chọn --</option>
          <option value="Đúng" ${item.answer === "Đúng" ? "selected" : ""}>Đúng</option>
          <option value="Sai" ${item.answer === "Sai" ? "selected" : ""}>Sai</option>
        </select>
      </div>`;
  }

  if (item.type === "ordering") {
    return `
      <div style="margin:8px 0;">
        <label>Các mục (mỗi dòng một mục, không đánh số):</label>
        <textarea class="ai-inline-textarea" rows="4" data-field="ordopts" data-idx="${idx}">${escapeHtml((item.options || []).join("\n"))}</textarea>
        <label>Thứ tự đúng (VD: 2, 1, 3):</label>
        <input type="text" class="ai-inline-input" data-field="answer" data-idx="${idx}" value="${escapeHtml(item.answer)}">
      </div>`;
  }

  const hint = item.type === "fill" ? "Nhiều đáp án chấp nhận được, ngăn cách bằng |" : "Đáp án đúng";
  return `
    <div style="margin:8px 0;">
      <label>${hint}:</label>
      <input type="text" class="ai-inline-input" data-field="answer" data-idx="${idx}" value="${escapeHtml(item.answer)}">
    </div>`;
}

function renderReview() {
  if (reviewItems === null) {
    previewOutput.innerHTML = PLACEHOLDER_HTML;
    return;
  }
  if (reviewItems.length === 0) {
    previewOutput.innerHTML = `<p>Không nhận diện được câu hỏi nào. Hãy thử lại với nội dung rõ hơn.</p>`;
    return;
  }

  const withIssues = reviewItems.filter(it => getItemIssues(it).length > 0).length;

  const banner = `
    <div class="ai-review-banner">
      <span><i class="ri-edit-box-line"></i> Đã nhận diện <strong>${reviewItems.length} câu</strong>.
      ${withIssues > 0 ? `<strong>${withIssues} câu</strong> còn thiếu thông tin (xem dòng đỏ). ` : ""}
      Kiểm tra dạng câu, nội dung và đáp án trước khi lưu.</span>
    </div>`;

  const cards = reviewItems.map((item, idx) => {
    const issues = getItemIssues(item);
    const warnings = (item.warnings || []).map(w => `<div class="ai-warn" style="color:#9a6700;font-size:0.82rem;">⚠ ${escapeHtml(w)}</div>`).join("");
    const issueLine = issues.length
      ? `<div style="color:#c93b2b;font-size:0.82rem;">${issues.map(escapeHtml).join(" · ")}</div>`
      : "";

    return `
      <div class="ai-q-review-card" data-qcard="${idx}">
        <div class="ai-q-review-head">
          <span class="chip">Câu ${idx + 1}</span>
          <select data-field="type" data-idx="${idx}">${typeOptionsHtml(item.type)}</select>
          <button type="button" class="ai-q-del-btn" data-action="del" data-idx="${idx}" title="Xóa câu này">
            <i class="ri-delete-bin-line"></i> Xóa
          </button>
        </div>
        ${warnings}${issueLine}
        <textarea class="ai-inline-textarea" rows="2" data-field="prompt" data-idx="${idx}"
          placeholder="Nội dung câu hỏi...">${escapeHtml(item.prompt)}</textarea>
        ${renderItemBody(item, idx)}
        <div class="ai-explain-edit-box">
          <label><i class="ri-lightbulb-line"></i> Giải thích (nếu đề có):</label>
          <input type="text" class="ai-inline-input is-explain" data-field="explain" data-idx="${idx}"
            value="${escapeHtml(item.explanation || "")}" placeholder="Để trống nếu đề không có giải thích">
        </div>
      </div>`;
  }).join("");

  previewOutput.innerHTML = banner + cards;
}

// Đổi dạng câu: giữ lại nội dung, chỉnh cấu trúc cho khớp dạng mới
function convertItemType(item, newType) {
  const wasChoice = CHOICE_TYPES.includes(item.type);
  const willChoice = CHOICE_TYPES.includes(newType);

  if (newType === "true_false") {
    item.options = ["Đúng", "Sai"];
    if (!["Đúng", "Sai"].includes(item.answer)) item.answer = "";
  } else if (willChoice) {
    if (!item.options || item.options.filter(o => String(o).trim()).length < 2) {
      item.options = ["", "", "", ""];
    }
    if (!wasChoice) item.answer = "";
    if (newType === "abcd" && item.answer.includes(",")) item.answer = item.answer.split(",")[0].trim();
  } else if (newType === "ordering") {
    if (wasChoice || item.type === "true_false") item.options = [];
    item.answer = "";
  } else {
    // fill, short_answer, flashcard: không có phương án
    if (wasChoice || item.type === "true_false" || item.type === "ordering") {
      item.options = [];
      item.answer = "";
    }
  }

  item.type = newType;
  item.warnings = [];
}

// ============================================================
// SỰ KIỆN TRONG KHUNG XEM TRƯỚC (uỷ quyền một lần cho cả khung)
// ============================================================
previewOutput.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-action]");
  if (!btn || !reviewItems) return;

  const idx = Number(btn.dataset.idx);
  const item = reviewItems[idx];
  if (!item) return;

  switch (btn.dataset.action) {
    case "pick": {
      const letter = LETTERS[Number(btn.dataset.opt)];
      if (item.type === "multi_choice") {
        const set = new Set(String(item.answer || "").split(",").map(s => s.trim()).filter(Boolean));
        set.has(letter) ? set.delete(letter) : set.add(letter);
        item.answer = [...set].sort().join(", ");
      } else {
        item.answer = letter;
      }
      renderReview();
      break;
    }
    case "add-opt": {
      if (item.options.length < 6) item.options.push("");
      renderReview();
      break;
    }
    case "del": {
      reviewItems.splice(idx, 1);
      renderReview();
      updateSaveButtons();
      break;
    }
  }
});

previewOutput.addEventListener("change", (e) => {
  const el = e.target;
  if (!reviewItems || !el.dataset.field) return;
  const idx = Number(el.dataset.idx);
  const item = reviewItems[idx];
  if (!item) return;

  if (el.dataset.field === "type") {
    convertItemType(item, el.value);
    renderReview();
  } else if (el.dataset.field === "tf") {
    item.answer = el.value;
    renderReview();
  }
});

// Nhập liệu: không vẽ lại toàn bộ khung để không mất con trỏ chuột
previewOutput.addEventListener("input", (e) => {
  const el = e.target;
  if (!reviewItems || !el.dataset.field) return;
  const idx = Number(el.dataset.idx);
  const item = reviewItems[idx];
  if (!item) return;

  switch (el.dataset.field) {
    case "prompt":
      item.prompt = el.value;
      break;
    case "opt": {
      item.options[Number(el.dataset.opt)] = el.value;
      break;
    }
    case "ordopts":
      item.options = el.value.split("\n");
      break;
    case "answer":
      item.answer = el.value;
      break;
    case "explain":
      item.explanation = el.value;
      break;
  }
  updateSaveButtons();
});

// ============================================================
// GỌI AI NHẬN DIỆN
// ============================================================
function setBusy(busy) {
  aiSolveBtn.disabled = busy;
  createDeckBtn.disabled = busy;
}

function updateSaveButtons() {
  const hasItems = Array.isArray(reviewItems) && reviewItems.length > 0;
  saveSolvedDeckBtn.style.display = hasItems ? "inline-block" : "none";
  startStudyBtn.style.display = hasItems ? "inline-block" : "none";
}

async function runAiRecognize() {
  const rawText = rawInput.value.trim();
  if (!rawText && !attachedBinaryFile) {
    alert("Vui lòng tải tệp đề hoặc dán nội dung câu hỏi trước.");
    return;
  }

  setBusy(true);
  updateSaveButtons();
  aiStatusMsg.style.color = "#1f6feb";
  aiStatusMsg.textContent = "Đang gửi nội dung cho Tool nhận diện...";
  showLoader();

  try {
    const payload = { rawText: attachedBinaryFile ? "" : rawText };
    if (attachedBinaryFile) {
      payload.fileBase64 = await fileToBase64(attachedBinaryFile);
      payload.mimeType = attachedBinaryFile.type || "application/pdf";
    }

    const res = await fetch("/api/ai/recognize-questions", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Lỗi xử lý AI (${res.status})`);
    }

    reviewItems = Array.isArray(data.questions) ? data.questions : [];

    if (!deckTitle.value.trim() && data.suggestedTitle) deckTitle.value = data.suggestedTitle;
    if (!deckCategory.value.trim() && data.suggestedCategory) deckCategory.value = data.suggestedCategory;
    autoSyncSubjectSelection(reviewItems);

    hideLoader();
    renderReview();
    updateSaveButtons();

    if (reviewItems.length > 0) {
      const skipNote = data.skipped ? ` (bỏ qua ${data.skipped} khối không đọc được)` : "";
      aiStatusMsg.style.color = "#1a7f37";
      aiStatusMsg.textContent = `✓ Nhận diện ${reviewItems.length} câu${skipNote}. Kiểm tra rồi bấm Lưu.`;
    } else {
      aiStatusMsg.style.color = "#9a6700";
      aiStatusMsg.textContent = "AI không tìm thấy câu hỏi nào trong nội dung này.";
    }
  } catch (err) {
    hideLoader();
    reviewItems = null;
    updateSaveButtons();
    aiStatusMsg.style.color = "#c93b2b";
    aiStatusMsg.textContent = "Lỗi: " + err.message + (rawInput.value.trim() ? " — Có thể bấm 'Giải đề tự động' nếu đề đã đúng định dạng." : "");
    previewOutput.innerHTML = `<p style="color:#c93b2b;">${escapeHtml(err.message)}</p>`;
  } finally {
    setBusy(false);
  }
}

aiSolveBtn.addEventListener("click", runAiRecognize);

// ============================================================
// LƯU BỘ ĐỀ
// ============================================================
async function finalizeAndSaveDeck(questions, redirectToStudy = false) {
  const chosenSubject = deckSubject?.value || "";
  const deck = createDeck(
    deckTitle.value.trim() || "Bộ đề mới",
    deckCategory.value.trim() || (chosenSubject ? getSubjectLabel(chosenSubject) : "Chung"),
    questions,
    chosenSubject
  );

  try {
    const saved = await saveAccountDeck(deck);
    const storedDeck = saved.deck || deck;
    await renderSavedDecks();

    rawInput.value = "";
    deckTitle.value = "";
    deckCategory.value = "";
    subjectManuallyChosen = false;
    if (deckSubject) deckSubject.value = "general";
    reviewItems = null;
    clearAttachedFile();
    aiStatusMsg.textContent = "";
    updateSaveButtons();
    previewOutput.innerHTML = PLACEHOLDER_HTML;

    if (redirectToStudy) {
      setActiveDeck(storedDeck);
      window.location.href = "./study.html";
    } else {
      location.hash = "#lib";
    }
  } catch (err) {
    alert(err.message);
  }
}

async function saveReviewedDeck(redirectToStudy) {
  if (!reviewItems || reviewItems.length === 0) return;

  const templates = await loadTemplates();

  // Câu không có nội dung hoặc thiếu phương án thì không lưu được
  const broken = reviewItems.filter(it => {
    if (!String(it.prompt || "").trim()) return true;
    if (CHOICE_TYPES.includes(it.type)) {
      return (it.options || []).filter(o => String(o || "").trim()).length < 2;
    }
    return false;
  });
  if (broken.length > 0) {
    alert(`Có ${broken.length} câu chưa đủ nội dung (thiếu câu hỏi hoặc thiếu phương án). Hãy bổ sung hoặc xóa các câu đó.`);
    return;
  }

  const missingAnswer = reviewItems.filter(isMissingAnswer).length;
  if (missingAnswer > 0) {
    const ok = confirm(`${missingAnswer} câu chưa có đáp án đúng. Vẫn lưu? (Các câu này sẽ luôn bị chấm sai cho đến khi bạn sửa lại bộ đề.)`);
    if (!ok) return;
  }

  const questions = reviewItems.map((item, i) => buildQuestionFromRecognized(item, templates, i + 1));
  await finalizeAndSaveDeck(questions, redirectToStudy);
}

saveSolvedDeckBtn.addEventListener("click", () => saveReviewedDeck(false));
startStudyBtn.addEventListener("click", () => saveReviewedDeck(true));

// Giải đề tự động (không dùng AI): dùng Smart Parser cục bộ
createDeckBtn.addEventListener("click", async () => {
  const rawText = rawInput.value;
  if (!rawText.trim()) {
    if (attachedBinaryFile) {
      alert("Tệp PDF hoặc ảnh hiện cần AI để đọc. Hãy bấm 'Nhận diện câu hỏi bằng AI'.");
    }
    return;
  }

  const templates = await loadTemplates();
  const report = parseQuestionsWithReport(rawText, templates);
  const questions = report.questions;

  if (questions.length === 0) {
    alert("Không nhận diện được câu hỏi nào theo định dạng cục bộ. Hãy thử 'Nhận diện câu hỏi bằng AI'.");
    return;
  }

  // Nếu có câu thiếu đáp án -> đưa sang khung kiểm tra bên phải để bổ sung trước khi lưu
  if (report.missingAnswerCount > 0) {
    reviewItems = questions.map((q) => ({
      type: q.type,
      prompt: q.prompt || "",
      options: q.type === "ordering"
        ? String(q.options || "").split("\n").map(s => s.replace(/^\d+\.\s*/, "").trim()).filter(Boolean)
        : (Array.isArray(q.options) ? q.options : []),
      answer: q.answer || "",
      explanation: q.explanation || ""
    }));
    aiStatusMsg.style.color = "#b45309";
    aiStatusMsg.textContent = `Đã tách ${questions.length} câu trong ${report.durationMs}ms (còn ${report.missingAnswerCount} câu thiếu đáp án, hãy bổ sung bên phải rồi lưu).`;
    renderReview();
    updateSaveButtons();
    return;
  }

  aiStatusMsg.style.color = "#15803d";
  aiStatusMsg.textContent = `Đã tách đủ ${questions.length} câu trong ${report.durationMs}ms.`;
  await finalizeAndSaveDeck(questions, false);
});

// ============================================================
// KHỞI TẠO
// ============================================================
renderSavedDecks();
showView();
renderReview();
updateSaveButtons();

function normalizeText(str) {
  return String(str || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
}

if (deckSearchInput) {
  deckSearchInput.addEventListener("input", (e) => {
    const keyword = normalizeText(e.target.value);
    const cards = document.querySelectorAll("#savedDecksList > .card:not(.new)");
    cards.forEach(card => {
      const content = normalizeText(card.textContent);
      card.style.display = content.includes(keyword) ? "" : "none";
    });
  });
}

initTopNav();