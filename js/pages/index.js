import { parseTextToQuestions } from "../core/parser.js";
import { initSidebar } from "../core/sidebar.js";
import { initTopNav } from "../core/topnav.js";
initSidebar(true);
import {
  createDeck,
  exportDeckToFile,
  saveDeckToLibrary,
  getLibraryDecks,
  deleteLibraryDeck,
  setActiveDeck
} from "../core/storage.js";

const txtInput = document.getElementById("txtInput");
const selectedFileBadge = document.getElementById("selectedFileBadge");
const selectedFileName = document.getElementById("selectedFileName");
const clearFileBtn = document.getElementById("clearFileBtn");

const rawInput = document.getElementById("rawInput");
const deckTitle = document.getElementById("deckTitle");
const deckCategory = document.getElementById("deckCategory");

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

let attachedBinaryFile = null;
let editableSolvedItems = [];
let detectedQuestionSchema = null;

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

async function loadTemplates() {
  const response = await fetch("./data/form.json");
  const data = await response.json();
  return data.templates;
}

// ============================================================
// HIỆU ỨNG LOADING CHỮ KÝ VIẾT TAY "nguyxnzxje" + ĐẾM SỐ CÂU
// ============================================================
function renderSignatureLoader(solvedCount = 0) {
  previewOutput.innerHTML = `
    <div class="ng-loader-stage">
      <svg class="ng-sig-svg" viewBox="0 0 360 96" aria-label="nguyxnzxje">
        <!-- Nét viết tay liền mạch: n - g - u - y - x - n - z - x - j - e -->
        <path class="ng-sig-stroke" style="--d:0s"
          d="M 24 54 C 27 38, 32 35, 34 53 C 38 38, 44 36, 47 52
             C 51 56, 61 54, 62 43 C 62 36, 51 37, 50 46 C 50 54, 61 54, 63 45
             C 64 56, 62 75, 54 76 C 47 76, 53 62, 68 51
             C 71 40, 72 54, 78 53 C 83 52, 85 40, 86 52
             C 90 41, 91 54, 97 53 C 102 52, 104 40, 105 52
             C 106 64, 103 76, 95 76 C 89 76, 95 62, 112 50
             C 118 41, 125 49, 131 54" />
        <!-- Nét gạch chéo chữ x thứ 1 -->
        <path class="ng-sig-stroke" style="--d:0.55s"
          d="M 130 40 C 124 46, 119 52, 115 56" />
        <!-- Tiếp tục: n - z - x -->
        <path class="ng-sig-stroke" style="--d:0.72s"
          d="M 134 53 C 138 38, 143 36, 145 53 C 149 38, 155 36, 158 52
             C 163 41, 174 39, 176 41 C 171 47, 164 52, 161 55 C 167 54, 175 55, 181 51
             C 186 42, 193 49, 199 54" />
        <!-- Nét gạch chéo chữ x thứ 2 -->
        <path class="ng-sig-stroke" style="--d:1.25s"
          d="M 198 40 C 192 46, 187 52, 183 56" />
        <!-- Tiếp tục: j - e + đuôi lượn -->
        <path class="ng-sig-stroke" style="--d:1.42s"
          d="M 203 52 C 208 45, 212 39, 213 38
             C 214 52, 212 75, 204 76 C 198 76, 204 61, 222 50
             C 229 48, 237 45, 236 40 C 235 36, 226 39, 226 47 C 226 55, 238 55, 250 49" />
        <!-- Dấu chấm trên chữ j -->
        <path class="ng-sig-stroke" style="--d:1.85s"
          d="M 213 28 L 214 29" />
        <!-- Nét gạch chân signature dưới tên -->
        <path class="ng-sig-stroke ng-sig-swash" style="--d:1.95s"
          d="M 38 78 Q 152 67, 274 74" />
      </svg>

      <div class="ng-loader-counter">
        <span class="ng-pulse-dot"></span>
        <span>AI đang giải đề... Đã giải được <strong id="aiLiveSolvedCount">${solvedCount}</strong> câu</span>
      </div>
      <div id="aiLiveStage" style="margin-top:10px;font-size:0.85rem;color:#1f6feb;">Đang chuẩn bị gửi tệp cho AI...</div>
      <small class="en-muted">Vui lòng giữ nguyên trang trong vài giây để AI hoàn tất toàn bộ câu hỏi.</small>
    </div>
  `;

  previewOutput.querySelectorAll(".ng-sig-stroke").forEach((path) => {
    const len = Math.ceil(path.getTotalLength() || 100);
    path.style.setProperty("--len", `${len}`);
  });
}

function updateSignatureLoaderProgress(msg) {
  if (!document.getElementById("aiLiveSolvedCount")) renderSignatureLoader(0);
  const setText = (id, value) => {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
  };
  setText("aiLiveSolvedCount", String(msg.count || 0));
  if (msg.stage) setText("aiLiveStage", msg.stage);
}



// ============================================================
// VẼ THƯ VIỆN BỘ ĐỀ
// ============================================================
function renderSavedDecks() {
  const decks = getLibraryDecks();
  deckCount.textContent = `Đã lưu ${decks.length} bộ đề`;
  savedDecksList.innerHTML = "";

  decks.forEach(deck => {
    const card = document.createElement("div");
    card.className = "card deck";

    const chip = document.createElement("span");
    chip.className = "chip";
    chip.textContent = deck.category || "Chung";

    const title = document.createElement("h2");
    title.textContent = deck.title;

    const meta = document.createElement("p");
    meta.textContent = `${deck.questions.length} câu`;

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
    delBtn.onclick = () => {
      deleteLibraryDeck(deck.id);
      renderSavedDecks();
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

// Giải nén và đọc văn bản từ tệp Word (.docx)
async function extractDocxText(file) {
  if (file.size === 0) {
    throw new Error("Tệp đang rỗng (0 KB). Hãy mở tệp bằng Word, nhập nội dung và nhấn Ctrl + S trước khi tải lên.");
  }

  const buffer = await file.arrayBuffer();
  const header = new Uint8Array(buffer.slice(0, 2));
  if (header[0] !== 0x50 || header[1] !== 0x4b) {
    return await file.text();
  }

  const JSZip = (await import("https://esm.sh/jszip@3.10.1")).default;
  const zip = await JSZip.loadAsync(buffer);
  const docXmlFile = zip.file("word/document.xml");
  if (!docXmlFile) throw new Error("Tệp .docx không hợp lệ hoặc bị hỏng.");

  const xmlText = await docXmlFile.async("text");
  const xmlDoc = new DOMParser().parseFromString(xmlText, "application/xml");
  const paragraphs = Array.from(xmlDoc.getElementsByTagName("w:p"));

  return paragraphs
    .map((p) =>
      Array.from(p.getElementsByTagName("w:t"))
        .map((t) => t.textContent)
        .join("")
    )
    .join("\n");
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
    } else if (
      lowerName.endsWith(".pdf") ||
      file.type.startsWith("image/") ||
      /\.(png|jpg|jpeg|webp)$/i.test(lowerName)
    ) {
      attachedBinaryFile = file;
      selectedFileName.textContent = `Tệp đính kèm cho AI: ${file.name}`;
      selectedFileBadge.style.display = "flex";
      aiStatusMsg.style.color = "#1f6feb";
      aiStatusMsg.textContent = "Đã đính kèm tệp. Bấm 'AI tự giải & chuẩn hóa đề' để AI đọc và giải toàn bộ câu hỏi.";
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
// KIỂM TRA ĐÁP ÁN & SỬA TRỰC TIẾP TỪNG CÂU SAU KHI AI GIẢI XONG
// ============================================================
function detectQuestionObjectShape(parsedSample) {
  if (!parsedSample || typeof parsedSample !== "object") {
    return {
      questionKey: "question",
      optionsKey: "options",
      answerKey: "answer",
      explainKey: "explain",
      answerIsIndex: false
    };
  }
  const questionKey = ["question", "q", "text", "prompt"].find(k => k in parsedSample) || "question";
  const optionsKey = ["options", "choices", "answers"].find(k => k in parsedSample) || "options";
  const answerKey = ["answer", "correct", "correctAnswer", "ans"].find(k => k in parsedSample) || "answer";
  const explainKey = ["explain", "explanation", "note"].find(k => k in parsedSample) || "explain";
  const answerIsIndex = typeof parsedSample[answerKey] === "number";

  return { questionKey, optionsKey, answerKey, explainKey, answerIsIndex };
}

function buildFinalQuestionsFromEditable() {
  const shape = detectedQuestionSchema || {
    questionKey: "question",
    optionsKey: "options",
    answerKey: "answer",
    explainKey: "explain",
    answerIsIndex: false
  };

  return editableSolvedItems
    .filter(item => String(item.question || "").trim() !== "")
    .map(item => {
      const cleanOpts = (item.options || []).map(o => String(o || "").trim()).filter(Boolean);
      const ansText = String(item.correctAnswer || cleanOpts[0] || "").trim();
      const ansIdx = Math.max(0, cleanOpts.findIndex(o => o === ansText));

      return {
        [shape.questionKey]: String(item.question || "").trim(),
        [shape.optionsKey]: cleanOpts,
        [shape.answerKey]: shape.answerIsIndex ? ansIdx : ansText,
        [shape.explainKey]: String(item.explanation || "").trim()
      };
    });
}

function syncEditableToRawTextarea() {
  const letters = ["A", "B", "C", "D", "E", "F"];
  rawInput.value = editableSolvedItems
    .map((item, idx) => {
      const qLine = `Câu ${idx + 1}. ${String(item.question || "").trim()}`;
      const optLines = (item.options || []).map((opt, oIdx) => {
        const prefix = letters[oIdx] || String(oIdx + 1);
        const isRight = String(opt).trim() === String(item.correctAnswer).trim();
        return `${isRight ? "*" : ""}${prefix}. ${String(opt).trim()}`;
      });
      const expLine = item.explanation ? `Giải thích: ${String(item.explanation).trim()}` : "";
      return [qLine, ...optLines, expLine].filter(Boolean).join("\n");
    })
    .join("\n\n");
}

function renderEditableReviewList() {
  if (!editableSolvedItems.length) {
    previewOutput.innerHTML = `<p>AI đã chuẩn hóa văn bản vào ô bên trái. Bấm <strong>Lưu vào thư viện</strong> để hoàn tất.</p>`;
    return;
  }

  const letters = ["A", "B", "C", "D", "E", "F"];

  const headerBar = `
    <div class="ai-review-banner">
      <span><i class="ri-edit-box-line"></i> Kiểm tra <strong>${editableSolvedItems.length} câu</strong>: bấm vào chữ cái <strong>A/B/C/D</strong> để đổi đáp án đúng hoặc sửa trực tiếp nội dung bên dưới.</span>
    </div>
  `;

  const cardsHtml = editableSolvedItems.map((item, qIdx) => {
    const optsHtml = (item.options || []).map((opt, oIdx) => {
      const isSelected = String(opt).trim() === String(item.correctAnswer).trim();
      const letter = letters[oIdx] || String(oIdx + 1);
      return `
        <div class="ai-opt-edit-row ${isSelected ? "is-correct" : ""}">
          <button type="button"
            class="ai-opt-pick-btn ${isSelected ? "active" : ""}"
            data-pick-q="${qIdx}"
            data-pick-opt="${oIdx}"
            title="${isSelected ? "Đang chọn làm đáp án đúng" : "Bấm để chọn làm đáp án đúng"}">
            ${isSelected ? `<i class="ri-check-line"></i>` : letter}
          </button>
          <input type="text"
            class="ai-inline-input"
            data-edit-opt-q="${qIdx}"
            data-edit-opt-idx="${oIdx}"
            value="${escapeHtml(opt)}"
            placeholder="Nội dung phương án ${letter}...">
        </div>
      `;
    }).join("");

    return `
      <div class="ai-q-review-card" data-qcard="${qIdx}">
        <div class="ai-q-review-head">
          <span class="chip">Câu ${qIdx + 1}</span>
          <button type="button" class="ai-q-del-btn" data-del-q="${qIdx}" title="Xóa câu này">
            <i class="ri-delete-bin-line"></i> Xóa
          </button>
        </div>

        <textarea class="ai-inline-textarea"
          rows="2"
          data-edit-qtext="${qIdx}"
          placeholder="Nội dung câu hỏi...">${escapeHtml(item.question)}</textarea>

        <div class="ai-opts-edit-list">${optsHtml}</div>

        <div class="ai-explain-edit-box">
          <label><i class="ri-lightbulb-line"></i> Giải thích:</label>
          <input type="text"
            class="ai-inline-input is-explain"
            data-edit-exp="${qIdx}"
            value="${escapeHtml(item.explanation || "")}"
            placeholder="Nhập hoặc sửa lời giải thích...">
        </div>
      </div>
    `;
  }).join("");

  previewOutput.innerHTML = headerBar + cardsHtml;

  // 1. Đổi đáp án đúng khi bấm vào nút chữ cái A/B/C/D
  previewOutput.querySelectorAll("[data-pick-q]").forEach(btn => {
    btn.onclick = () => {
      const qIdx = Number(btn.dataset.pickQ);
      const oIdx = Number(btn.dataset.pickOpt);
      const item = editableSolvedItems[qIdx];
      if (!item || !item.options[oIdx]) return;
      item.correctAnswer = item.options[oIdx];
      syncEditableToRawTextarea();
      renderEditableReviewList();
    };
  });

  // 2. Sửa trực tiếp nội dung câu hỏi
  previewOutput.querySelectorAll("[data-edit-qtext]").forEach(el => {
    el.addEventListener("input", () => {
      const qIdx = Number(el.dataset.editQtext);
      if (editableSolvedItems[qIdx]) {
        editableSolvedItems[qIdx].question = el.value;
        syncEditableToRawTextarea();
      }
    });
  });

  // 3. Sửa trực tiếp nội dung từng đáp án A/B/C/D
  previewOutput.querySelectorAll("[data-edit-opt-q]").forEach(el => {
    el.addEventListener("input", () => {
      const qIdx = Number(el.dataset.editOptQ);
      const oIdx = Number(el.dataset.editOptIdx);
      const item = editableSolvedItems[qIdx];
      if (!item) return;
      const wasCorrect = String(item.options[oIdx]).trim() === String(item.correctAnswer).trim();
      item.options[oIdx] = el.value;
      if (wasCorrect) {
        item.correctAnswer = el.value;
      }
      syncEditableToRawTextarea();
    });
  });

  // 4. Sửa trực tiếp phần giải thích
  previewOutput.querySelectorAll("[data-edit-exp]").forEach(el => {
    el.addEventListener("input", () => {
      const qIdx = Number(el.dataset.editExp);
      if (editableSolvedItems[qIdx]) {
        editableSolvedItems[qIdx].explanation = el.value;
        syncEditableToRawTextarea();
      }
    });
  });

  // 5. Xóa câu dư thừa
  previewOutput.querySelectorAll("[data-del-q]").forEach(btn => {
    btn.onclick = () => {
      const qIdx = Number(btn.dataset.delQ);
      editableSolvedItems.splice(qIdx, 1);
      syncEditableToRawTextarea();
      renderEditableReviewList();
      aiStatusMsg.textContent = `Còn lại ${editableSolvedItems.length} câu hỏi sẵn sàng lưu.`;
    };
  });
}

// ============================================================
// GỌI AI TỰ GIẢI & NHẬN TIẾN ĐỘ STREAMING
// ============================================================
async function runAiSolveAndFormat() {
  const rawText = rawInput.value.trim();
  if (!rawText && !attachedBinaryFile) {
    alert("Vui lòng tải tệp đề hoặc dán nội dung câu hỏi trước.");
    return false;
  }

  aiSolveBtn.disabled = true;
  createDeckBtn.disabled = true;
  saveSolvedDeckBtn.style.display = "none";
  startStudyBtn.style.display = "none";
  aiStatusMsg.style.color = "#1f6feb";
  aiStatusMsg.textContent = "Đang kết nối AI và đọc tài liệu...";

  renderSignatureLoader(0);

  try {
    const templates = await loadTemplates();
    const payload = { rawText, templates };

    if (attachedBinaryFile) {
      payload.fileBase64 = await fileToBase64(attachedBinaryFile);
      payload.mimeType = attachedBinaryFile.type || "application/pdf";
    }

    const res = await fetch("/api/ai/format-exam", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || `Lỗi xử lý AI (${res.status})`);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder("utf-8");
    let sseBuffer = "";
    let finalData = null;

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      sseBuffer += decoder.decode(value, { stream: true });
      const events = sseBuffer.split("\n\n");
      sseBuffer = events.pop() || "";

      for (const evt of events) {
        const line = evt.split("\n").find(l => l.startsWith("data: "));
        if (!line) continue;
        const msg = JSON.parse(line.slice(6));

        if (msg.type === "progress") {
          updateSignatureLoaderProgress(msg);
          const doing = msg.current ? `, đang làm câu ${msg.current}` : "";
          aiStatusMsg.textContent = `AI đang giải đề... Đã giải được ${msg.count || 0} câu${doing}`;
        } else if (msg.type === "error") {
          throw new Error(msg.error || "Lỗi trong quá trình AI giải đề.");
        } else if (msg.type === "done") {
          finalData = msg.data || {};
        }
      }
    }

    if (!finalData) {
      throw new Error("Không nhận được dữ liệu hoàn chỉnh từ AI.");
    }

    if (finalData.formattedText) {
      rawInput.value = finalData.formattedText;
      const sampleParsed = parseTextToQuestions(finalData.formattedText, templates);
      if (sampleParsed.length > 0) {
        detectedQuestionSchema = detectQuestionObjectShape(sampleParsed[0]);
      }
    }

    if (!deckTitle.value.trim() && finalData.suggestedTitle) {
      deckTitle.value = finalData.suggestedTitle;
    }
    if (!deckCategory.value.trim() && finalData.suggestedCategory) {
      deckCategory.value = finalData.suggestedCategory;
    }

    editableSolvedItems = Array.isArray(finalData.solvedItems) ? finalData.solvedItems : [];
    renderEditableReviewList();

    if (editableSolvedItems.length > 0) {
      aiStatusMsg.style.color = "#1a7f37";
      aiStatusMsg.textContent = `✓ Đã giải xong ${editableSolvedItems.length} câu! Kiểm tra hoặc sửa trực tiếp ở khung bên phải rồi bấm Lưu.`;
      saveSolvedDeckBtn.style.display = "inline-block";
      startStudyBtn.style.display = "inline-block";
      return true;
    }

    aiStatusMsg.style.color = "#9a6700";
    aiStatusMsg.textContent = "AI đã xử lý xong văn bản. Bấm 'Phân tích & lưu vào thư viện' để lưu.";
    return false;
  } catch (err) {
    aiStatusMsg.style.color = "#c93b2b";
    aiStatusMsg.textContent = "Lỗi: " + err.message;
    previewOutput.innerHTML = `<p style="color:#c93b2b;">${escapeHtml(err.message)}</p>`;
    return false;
  } finally {
    aiSolveBtn.disabled = false;
    createDeckBtn.disabled = false;
  }
}

aiSolveBtn.addEventListener("click", runAiSolveAndFormat);

function finalizeAndSaveDeck(questions, redirectToStudy = false) {
  const deck = createDeck(
    deckTitle.value.trim() || "Bộ đề mới",
    deckCategory.value.trim() || "Chung",
    questions
  );
  saveDeckToLibrary(deck);
  renderSavedDecks();

  rawInput.value = "";
  deckTitle.value = "";
  deckCategory.value = "";
  editableSolvedItems = [];
  clearAttachedFile();
  aiStatusMsg.textContent = "";
  saveSolvedDeckBtn.style.display = "none";
  startStudyBtn.style.display = "none";
  previewOutput.innerHTML = `Chưa có dữ liệu xem trước. Hãy tải tệp đề hoặc dán câu hỏi rồi bấm <strong>AI tự giải &amp; chuẩn hóa đề</strong>.`;

  if (redirectToStudy) {
    setActiveDeck(deck);
    window.location.href = "./study.html";
  } else {
    location.hash = "#lib";
  }
}

createDeckBtn.addEventListener("click", async () => {
  if (editableSolvedItems.length > 0) {
    const editedQuestions = buildFinalQuestionsFromEditable();
    if (editedQuestions.length > 0) {
      finalizeAndSaveDeck(editedQuestions, false);
      return;
    }
  }

  const rawText = rawInput.value;
  if (!rawText.trim() && !attachedBinaryFile) return;

  const templates = await loadTemplates();
  const questions = rawText.trim() ? parseTextToQuestions(rawText, templates) : [];

  if (questions.length > 0) {
    finalizeAndSaveDeck(questions, false);
    return;
  }

  const ok = await runAiSolveAndFormat();
  if (ok && editableSolvedItems.length > 0) {
    finalizeAndSaveDeck(buildFinalQuestionsFromEditable(), false);
  }
});

saveSolvedDeckBtn.addEventListener("click", () => {
  const questions = buildFinalQuestionsFromEditable();
  if (questions.length > 0) {
    finalizeAndSaveDeck(questions, false);
  }
});

startStudyBtn.addEventListener("click", () => {
  const questions = buildFinalQuestionsFromEditable();
  if (questions.length > 0) {
    finalizeAndSaveDeck(questions, true);
  }
});

renderSavedDecks();
showView();

const deckSearchInput = document.getElementById("deckSearchInput");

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