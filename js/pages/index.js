import { parseTextToQuestions } from "../core/parser.js";
import { initSidebar } from "../core/sidebar.js";
import { initTopNav } from "../core/topnav.js";
initSidebar(true);
import {
  createDeck,
  exportDeckToFile,
  loadDeckFromFile,
  saveDeckToLibrary,
  getLibraryDecks,
  deleteLibraryDeck,
  setActiveDeck
} from "../core/storage.js";

const startStudyBtn = document.getElementById("startStudyBtn");
const txtInput = document.getElementById("txtInput");
const rawInput = document.getElementById("rawInput");
const deckTitle = document.getElementById("deckTitle");
const deckCategory = document.getElementById("deckCategory");
const createDeckBtn = document.getElementById("createDeckBtn");

const jsonDeckInput = document.getElementById("jsonDeckInput");
const previewOutput = document.getElementById("previewOutput");
const savedDecksList = document.getElementById("savedDecksList");
const deckCount = document.getElementById("deckCount");
const viewLib = document.getElementById("viewLib");
const viewAdd = document.getElementById("viewAdd");
const navLib = document.getElementById("navLib");
const navAdd = document.getElementById("navAdd");

async function loadTemplates() {
  const response = await fetch("./data/form.json");
  const data = await response.json();
  return data.templates;
}

// Vẽ thư viện bộ đề thành lưới thẻ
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

// Chuyển giữa 2 trang (Thư viện / Thêm đề) theo #hash trên địa chỉ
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
  // Kiểm tra chữ ký tệp nén ZIP/DOCX ("PK")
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

txtInput.addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;

  try {
    if (file.name.toLowerCase().endsWith(".docx")) {
      rawInput.value = "Đang đọc nội dung tệp Word (.docx)...";
      rawInput.value = await extractDocxText(file);
    } else {
      rawInput.value = await file.text();
    }
  } catch (err) {
    rawInput.value = "";
    alert("Không thể đọc tệp: " + err.message);
  }
});

// Phân tích text -> lưu luôn vào thư viện trình duyệt
createDeckBtn.addEventListener("click", async () => {
  const rawText = rawInput.value;
  if (!rawText.trim()) return;

  const templates = await loadTemplates();
  const questions = parseTextToQuestions(rawText, templates);

  if (questions.length === 0) {
    alert("Không nhận diện được câu hỏi nào khớp với form.json!");
    return;
  }

  const deck = createDeck(deckTitle.value, deckCategory.value, questions);
  saveDeckToLibrary(deck);
  renderSavedDecks();

  // Xóa trắng ô nhập sau khi lưu xong
  rawInput.value = "";
  deckTitle.value = "";
  deckCategory.value = "";
  location.hash = "#lib";
});

// Nạp file .json từ máy -> lưu luôn vào thư viện trình duyệt
jsonDeckInput.addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;

  const deck = await loadDeckFromFile(file);
  saveDeckToLibrary(deck);
  renderSavedDecks();

  previewOutput.textContent = `Đã nạp: ${deck.title} (${deck.questions.length} câu hỏi)\n` + JSON.stringify(deck, null, 2);
  startStudyBtn.style.display = "inline-block";
});

startStudyBtn.addEventListener("click", () => {
  window.location.href = "./study.html";
});

// Hiển thị danh sách đề và kích hoạt tab mặc định ngay khi mở trang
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

// Thanh điều hướng mới: tên kho cá nhân + nút đăng xuất
initTopNav();