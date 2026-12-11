// ============================================================
// VOCAB-TRAINER.JS
// Không gian học Tiếng Anh 2 cột:
// - Lần đầu vào: màn hình chọn trình độ (lưu theo tài khoản, chỉnh lại trong Cài đặt)
// - Cột trái: Học từ mới, Ôn tập, Nghe, Nói, Đọc, Viết, Tải & Phân tích đề
// - Cột phải (sticky): Tra từ theo ngữ cảnh & Sổ tay từ vựng cá nhân
// ============================================================

import { getCurrentUser } from "../../account/auth.js";
import { extractDocxText, parseTextToQuestions } from "./parser.js";
import {
  createDeck,
  fetchAccountDecks,
  saveAccountDeck,
  deleteAccountDeck,
  setActiveDeck
} from "./storage.js";
import {
  analyzeEnglishContent,
  extractDeckQuestionBlocks
} from "./english-analyzer.js";

const PREFS_KEY_PREFIX = "study_web_en_prefs_";

const LEVEL_LABELS = {
  ALL: "Tất cả trình độ",
  "A1-A2": "Cơ bản (A1–A2)",
  "B1-B2": "Trung cấp (B1–B2)",
  "B2+": "Nâng cao (B2 trở lên)"
};

const LEVEL_DESCS = {
  ALL: "Toàn bộ kho từ vựng, 4 kỹ năng và phân tích từ mức trung cấp trở lên",
  "A1-A2": "Từ vựng & mẫu câu giao tiếp nền tảng — đánh dấu từ B1 trở lên",
  "B1-B2": "Từ vựng học thuật, công việc — đánh dấu từ nâng cao B2+",
  "B2+": "Tư duy phản biện, học thuật chuyên sâu (B2–C2)"
};

const POS_VI_LABELS = {
  noun: "Danh từ",
  verb: "Động từ",
  adjective: "Tính từ",
  adverb: "Trạng từ",
  preposition: "Giới từ",
  conjunction: "Liên từ",
  pronoun: "Đại từ",
  interjection: "Thán từ",
  determiner: "Từ hạn định"
};

const MODES = [
  { id: "learn", label: "Học từ mới", icon: "ri-flashlight-line" },
  { id: "review", label: "Ôn tập", icon: "ri-repeat-line" },
  { id: "dictation", label: "Nghe", icon: "ri-headphone-line" },
  { id: "speaking", label: "Nói", icon: "ri-mic-line" },
  { id: "reading", label: "Đọc", icon: "ri-book-read-line" },
  { id: "writing", label: "Viết", icon: "ri-quill-pen-line" },
  { id: "analyzer", label: "Đề & Phân tích", icon: "ri-file-search-line" }
];

const SPEED_OPTIONS = [
  { rate: 0.75, label: "0.75x" },
  { rate: 1.0, label: "1.0x" },
  { rate: 1.2, label: "1.2x" }
];

const STATUS_META = {
  saved: { label: "Mới lưu", color: "#9a6700", bg: "#fffbd1", border: "#eab308" },
  learned: { label: "Đang ôn", color: "#1f6feb", bg: "#eff6ff", border: "#93c5fd" },
  mastered: { label: "Đã thuộc", color: "#1a7f37", bg: "#f3faf0", border: "#86efac" }
};

let state = {
  subject: null,
  bankData: null,
  optionTabs: null,
  toolContainer: null,
  controlBar: null,
  callbacks: null,

  userKey: "guest",
  hasStarted: false,
  showSettingsPanel: false,
  autoSpeak: false,
  listeningRate: 1.0,

  activeLevel: "ALL",
  activeMode: "learn",
  sideTab: "lookup", // "lookup" | "notebook"

  userVocab: [],
  isAuthenticated: true,
  isLoadingVocab: false,

  // Bộ đề Tiếng Anh của riêng tài khoản đang đăng nhập
  accountDecks: [],
  isLoadingDecks: false,
  selectedDeckId: "",
  showDeckUploader: false,
  quickRawText: "",
  quickDeckTitle: "",
  analyzerQuickText: "",
  analyzerSource: "deck", // "deck" | "text"
  showGrammarHints: true,
  uploadStatusMsg: "",
  uploadBusy: false,

  lookupResult: null,
  lookupLoading: false,
  lookupError: "",
  lookupExpanded: false,
  lookupActivePos: "ALL",
  notebookFilter: "ALL",

  learnIndex: 0,
  learnFlipped: false,

  reviewMode: "flashcard",
  reviewFilter: "DUE",
  reviewIndex: 0,
  reviewFlipped: false,

  dictationIndex: 0,
  dictationDraft: "",
  dictationReport: null,

  speakingIndex: 0,

  readingIndex: 0,
  readingAnswers: {},
  readingSubmitted: false,

  writingIndex: 0,
  writingDraft: "",
  writingChecked: false,
  writingShowSample: false
};

export function isEnglishOption(optionId) {
  return [
    "en_vocab_hub",
    "en_skills_hub",
    "en_vocab",
    "en_vocab_learn",
    "en_vocab_review",
    "en_dictation",
    "en_speaking",
    "en_reading",
    "en_writing",
    "en_analyzer"
  ].includes(optionId);
}

export function cleanupEnglishWorkspace() {
  if (state.controlBar) {
    state.controlBar.style.display = "none";
    state.controlBar.innerHTML = "";
  }
  if (state.optionTabs) {
    state.optionTabs.style.display = "";
  }
  if (state.toolContainer) {
    state.toolContainer.classList.remove("en-workspace-host");
  }
  state.hasStarted = false;
  state.showSettingsPanel = false;
  state.lookupResult = null;
  state.lookupError = "";
  state.lookupExpanded = false;
}

function getPrefsStorageKey() {
  return `${PREFS_KEY_PREFIX}${state.userKey || "guest"}`;
}

function loadUserPrefs() {
  try {
    const raw = localStorage.getItem(getPrefsStorageKey());
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveUserPrefs(extra = {}) {
  try {
    const prev = loadUserPrefs() || {};
    const next = {
      ...prev,
      activeLevel: state.activeLevel,
      activeMode: state.activeMode,
      autoSpeak: state.autoSpeak,
      ...extra
    };
    localStorage.setItem(getPrefsStorageKey(), JSON.stringify(next));
  } catch {
    // Bỏ qua lỗi bộ nhớ trình duyệt
  }
}

async function vocabApi(url, options = {}) {
  const res = await fetch(url, {
    credentials: "include",
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Lỗi máy chủ (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

async function fetchUserVocab() {
  state.isLoadingVocab = true;
  try {
    const data = await vocabApi("/api/vocab?lang=en");
    state.userVocab = Array.isArray(data.items) ? data.items : [];
    state.isAuthenticated = true;
  } catch (err) {
    if (err.status === 401) {
      state.isAuthenticated = false;
      state.userVocab = [];
    }
  } finally {
    state.isLoadingVocab = false;
  }
}

async function fetchEnglishDecks() {
  state.isLoadingDecks = true;
  try {
    const res = await fetchAccountDecks({ subjectId: "english" });
    state.accountDecks = res.decks || [];
    if (!state.selectedDeckId && state.accountDecks.length > 0) {
      state.selectedDeckId = state.accountDecks[0].id;
    } else if (
      state.selectedDeckId &&
      !state.accountDecks.some((d) => d.id === state.selectedDeckId)
    ) {
      state.selectedDeckId = state.accountDecks[0]?.id || "";
    }
  } catch {
    state.accountDecks = [];
  } finally {
    state.isLoadingDecks = false;
  }
}

function findUserVocabEntry(word) {
  const norm = String(word || "").trim().toLowerCase();
  return state.userVocab.find((item) => item.word === norm) || null;
}

function filterByActiveLevel(list) {
  if (!Array.isArray(list)) return [];
  if (state.activeLevel === "ALL") return list;
  return list.filter((item) => (item.level || "A1-A2") === state.activeLevel);
}

function countLevelItems(levelId) {
  const vocabList = state.bankData?.exercises?.en_vocab || [];
  const dicList = state.bankData?.exercises?.en_dictation || [];
  const spkList = state.bankData?.exercises?.en_speaking || [];
  const readList = state.bankData?.exercises?.en_reading || [];
  const writeList = state.bankData?.exercises?.en_writing || [];

  const match = (arr) =>
    levelId === "ALL" ? arr.length : arr.filter((i) => (i.level || "A1-A2") === levelId).length;

  return {
    vocab: match(vocabList),
    skills: match(dicList) + match(spkList) + match(readList) + match(writeList)
  };
}

function formatPosLabel(pos) {
  const key = String(pos || "").trim().toLowerCase();
  if (!key) return "";
  const vi = POS_VI_LABELS[key];
  return vi ? `${vi} (${key})` : key;
}

function renderClickableWords(sentence, classifyFn = null) {
  const { escapeHtml } = state.callbacks;
  return String(sentence || "")
    .split(/([A-Za-z]+(?:['-][A-Za-z]+)*)/g)
    .map((part) => {
      if (/^[A-Za-z]+(?:['-][A-Za-z]+)*$/.test(part)) {
        if (classifyFn) {
          const info = classifyFn(part);
          if (info.kind === "hard") {
            return `<span class="en-word-token is-level-hard" data-lookup-word="${escapeHtml(part)}" title="Từ mức ${escapeHtml(info.level)} — bấm để tra & lưu">${escapeHtml(part)}</span>`;
          }
          if (info.kind === "learning") {
            return `<span class="en-word-token is-level-learning" data-lookup-word="${escapeHtml(part)}" title="Đang có trong Sổ tay (${escapeHtml(info.nb?.meaning || "")})">${escapeHtml(part)}</span>`;
          }
          if (info.kind === "mastered") {
            return `<span class="en-word-token is-level-mastered" data-lookup-word="${escapeHtml(part)}" title="Đã thuộc trong Sổ tay">${escapeHtml(part)}</span>`;
          }
        }
        return `<span class="en-word-token" data-lookup-word="${escapeHtml(part)}" title="Bấm để tra từ '${escapeHtml(part)}'">${escapeHtml(part)}</span>`;
      }
      return escapeHtml(part);
    })
    .join("");
}

function extractContextSentence(tokenEl) {
  const sourceBox = tokenEl.closest(".en-context-source");
  if (!sourceBox) return "";

  let offset = 0;
  const walker = document.createTreeWalker(sourceBox, NodeFilter.SHOW_TEXT, null);
  let node = walker.nextNode();
  while (node) {
    if (tokenEl.contains(node)) break;
    offset += node.textContent.length;
    node = walker.nextNode();
  }

  const fullText = sourceBox.textContent || "";
  const sentenceRegex = /[^.!?]+[.!?]*/g;
  let match;
  while ((match = sentenceRegex.exec(fullText)) !== null) {
    const start = match.index;
    const end = start + match[0].length;
    if (offset >= start && offset <= end) {
      return match[0].replace(/^["'\s]+|["'\s]+$/g, "").trim();
    }
  }
  return fullText.trim();
}

function bindClickableWordEvents(container) {
  if (!container) return;
  container.querySelectorAll("[data-lookup-word]").forEach((el) => {
    el.addEventListener("click", (e) => {
      e.stopPropagation();
      const word = el.dataset.lookupWord;
      if (!word) return;
      const contextSentence = extractContextSentence(el);
      state.sideTab = "lookup";
      lookupWord(word, { contextSentence });
    });
  });
}

function renderInlineSpeedControl() {
  const pills = SPEED_OPTIONS.map(
    (sp) => `
    <button type="button" class="en-speed-pill ${state.listeningRate === sp.rate ? "active" : ""}" data-audio-rate="${sp.rate}">
      ${sp.label}
    </button>
  `
  ).join("");

  return `
    <div class="en-inline-speed" title="Chỉnh tốc độ phát âm thanh">
      <span>Tốc độ:</span>
      ${pills}
    </div>
  `;
}

function bindInlineSpeedControl(scopeEl) {
  (scopeEl || state.toolContainer).querySelectorAll("[data-audio-rate]").forEach((btn) => {
    btn.onclick = () => {
      state.listeningRate = Number(btn.dataset.audioRate);
      renderMainPane();
    };
  });
}

function mapTargetOption(targetOptionId, targetExerciseIdx) {
  if (!targetOptionId) return;
  if (
    targetOptionId === "en_vocab_learn" ||
    targetOptionId === "en_vocab" ||
    targetOptionId === "en_vocab_hub"
  ) {
    state.activeMode = "learn";
    state.learnIndex = targetExerciseIdx;
  } else if (targetOptionId === "en_vocab_review") {
    state.activeMode = "review";
  } else if (targetOptionId === "en_dictation" || targetOptionId === "en_skills_hub") {
    state.activeMode = "dictation";
    state.dictationIndex = targetExerciseIdx;
  } else if (targetOptionId === "en_speaking") {
    state.activeMode = "speaking";
    state.speakingIndex = targetExerciseIdx;
  } else if (targetOptionId === "en_reading") {
    state.activeMode = "reading";
    state.readingIndex = targetExerciseIdx;
  } else if (targetOptionId === "en_writing") {
    state.activeMode = "writing";
    state.writingIndex = targetExerciseIdx;
  } else if (targetOptionId === "en_analyzer") {
    state.activeMode = "analyzer";
  }
}

// ============================================================
// 1. KHỞI TẠO KHÔNG GIAN TIẾNG ANH
// ============================================================
export async function initEnglishWorkspace({
  subject,
  bankData,
  optionTabs,
  toolContainer,
  controlBar,
  targetOptionId = null,
  targetExerciseIdx = 0,
  callbacks
}) {
  state.subject = subject;
  state.bankData = bankData;
  state.optionTabs = optionTabs;
  state.toolContainer = toolContainer;
  state.controlBar = controlBar;
  state.callbacks = callbacks;

  const currentUser = getCurrentUser();
  state.userKey = currentUser?.id || "guest";

  const savedPrefs = loadUserPrefs();

  state.activeLevel = savedPrefs?.activeLevel || "ALL";
  state.activeMode = savedPrefs?.activeMode || "learn";
  state.autoSpeak = Boolean(savedPrefs?.autoSpeak);

  // Chỉ hiện màn hình thiết lập vào LẦN ĐẦU TIÊN (nếu chưa onboarded),
  // trừ khi người dùng bấm thẳng từ thanh tìm kiếm.
  state.hasStarted = Boolean(targetOptionId) || Boolean(savedPrefs?.onboarded);
  state.showSettingsPanel = false;
  state.sideTab = "lookup";

  state.learnIndex = 0;
  state.learnFlipped = false;
  state.reviewIndex = 0;
  state.reviewFlipped = false;
  state.dictationIndex = 0;
  state.dictationDraft = "";
  state.dictationReport = null;
  state.speakingIndex = 0;
  state.readingIndex = 0;
  state.readingAnswers = {};
  state.readingSubmitted = false;
  state.writingIndex = 0;
  state.writingDraft = "";
  state.writingChecked = false;
  state.writingShowSample = false;

  state.lookupResult = null;
  state.lookupError = "";
  state.lookupExpanded = false;
  state.lookupActivePos = "ALL";
  state.showDeckUploader = false;
  state.uploadStatusMsg = "";

  if (targetOptionId) {
    mapTargetOption(targetOptionId, targetExerciseIdx);
  }

  await Promise.all([fetchUserVocab(), fetchEnglishDecks()]);
  renderWorkspaceView();
}

function renderWorkspaceView() {
  if (!state.hasStarted) {
    renderPreStudySetup();
    return;
  }

  if (state.optionTabs) state.optionTabs.style.display = "flex";
  if (state.toolContainer) state.toolContainer.classList.add("en-workspace-host");

  renderCompactControlBar();
  renderEnglishModeTabs();
  renderSplitShell();
}

// ============================================================
// 1B. MÀN HÌNH CHỜ CHỌN TRÌNH ĐỘ (CHỈ HIỆN LẦN ĐẦU HOẶC MỞ TỪ CÀI ĐẶT)
// ============================================================
function renderPreStudySetup() {
  const { escapeHtml } = state.callbacks;

  if (state.controlBar) {
    state.controlBar.style.display = "none";
    state.controlBar.innerHTML = "";
  }
  if (state.optionTabs) {
    state.optionTabs.style.display = "none";
    state.optionTabs.innerHTML = "";
  }
  if (state.toolContainer) {
    state.toolContainer.classList.remove("en-workspace-host");
  }

  const levels = state.subject.levels || [
    { id: "ALL", label: "Tất cả trình độ" },
    { id: "A1-A2", label: "Cơ bản (A1–A2)" },
    { id: "B1-B2", label: "Trung cấp (B1–B2)" },
    { id: "B2+", label: "Nâng cao (B2 trở lên)" }
  ];

  const dueCount = state.userVocab.filter((w) => w.status !== "mastered").length;

  const levelCardsHtml = levels
    .map((lv) => {
      const counts = countLevelItems(lv.id);
      const active = state.activeLevel === lv.id;
      return `
      <button type="button" class="en-setup-choice ${active ? "active" : ""}" data-setup-level="${escapeHtml(lv.id)}">
        <div class="en-setup-choice-top">
          <strong>${escapeHtml(lv.label)}</strong>
          <span class="en-setup-check"><i class="${active ? "ri-checkbox-circle-fill" : "ri-checkbox-blank-circle-line"}"></i></span>
        </div>
        <p>${escapeHtml(LEVEL_DESCS[lv.id] || "")}</p>
        <small>${counts.vocab} từ vựng • ${counts.skills} bài 4 kỹ năng</small>
      </button>
    `;
    })
    .join("");

  const startOptions = [
    {
      id: "learn",
      label: "Từ vựng & Ôn tập",
      icon: "ri-book-open-line",
      desc: "Học từ mới bằng Flashcard và ôn lại từ đã lưu trong Sổ tay",
      tag: dueCount > 0 ? `${dueCount} cần ôn` : ""
    },
    {
      id: "reading",
      label: "Luyện 4 Kỹ năng (Nghe · Nói · Đọc · Viết)",
      icon: "ri-apps-2-line",
      desc: "Rèn luyện đọc hiểu, nghe chép chính tả, phát âm & viết đoạn văn",
      tag: ""
    },
    {
      id: "analyzer",
      label: "Tải & Phân tích đề theo trình độ",
      icon: "ri-file-search-line",
      desc: "Đánh giá độ khó đề tải lên, đánh dấu từ vựng vượt cấp & chú thích ngữ pháp",
      tag: state.accountDecks.length > 0 ? `${state.accountDecks.length} đề` : ""
    }
  ];

  const modeCardsHtml = startOptions
    .map((opt) => {
      const active = state.activeMode === opt.id || (opt.id === "reading" && ["dictation", "speaking", "reading", "writing"].includes(state.activeMode));
      return `
      <button type="button" class="en-setup-choice ${active ? "active" : ""}" data-setup-mode="${escapeHtml(opt.id)}">
        <div class="en-setup-choice-top">
          <strong><i class="${opt.icon}"></i> ${escapeHtml(opt.label)}</strong>
          ${opt.tag ? `<span class="en-setup-tag">${escapeHtml(opt.tag)}</span>` : ""}
        </div>
        <p>${escapeHtml(opt.desc)}</p>
      </button>
    `;
    })
    .join("");

  const authNoticeHtml = !state.isAuthenticated
    ? `<div class="en-auth-banner" style="margin-bottom:14px;">
         <span><i class="ri-information-line"></i> Chưa đăng nhập — bạn vẫn có thể học thử, đăng nhập để lưu Sổ tay &amp; đề thi vào tài khoản Drive.</span>
         <a href="./account/login.html?redirect=${encodeURIComponent(window.location.href)}" class="en-mini-link">Đăng nhập →</a>
       </div>`
    : "";

  state.toolContainer.innerHTML = `
    <div class="en-setup-wrap">
      ${authNoticeHtml}
      <div class="en-setup-header">
        <div>
          <h3 style="margin:0;">Thiết lập mục tiêu Tiếng Anh</h3>
          <p class="en-muted" style="margin:4px 0 0;">Chỉ hỏi lần đầu tiên vào mục Tiếng Anh — bạn luôn có thể đổi lại trong <strong>Cài đặt</strong>.</p>
        </div>
      </div>

      <div class="en-setup-section">
        <div class="en-setup-step-title">1. Chọn trình độ mục tiêu của bạn</div>
        <div class="en-setup-grid">${levelCardsHtml}</div>
      </div>

      <div class="en-setup-section">
        <div class="en-setup-step-title">2. Chọn phần muốn bắt đầu</div>
        <div class="en-setup-grid is-three">${modeCardsHtml}</div>
      </div>

      <div class="en-setup-section en-setup-prefs">
        <label class="en-pref-check">
          <input type="checkbox" id="setupAutoSpeakChk" ${state.autoSpeak ? "checked" : ""}>
          <span>Tự động đọc phát âm khi mở thẻ từ vựng mới</span>
        </label>
      </div>

      <div class="en-setup-footer">
        <span class="en-muted">
          Trình độ đã chọn: <strong>${escapeHtml(LEVEL_LABELS[state.activeLevel] || state.activeLevel)}</strong>
        </span>
        <button type="button" id="startEnglishSessionBtn" class="en-start-btn">
          Lưu &amp; Vào không gian học <i class="ri-arrow-right-line"></i>
        </button>
      </div>
    </div>
  `;

  state.toolContainer.querySelectorAll("[data-setup-level]").forEach((btn) => {
    btn.onclick = () => {
      state.activeLevel = btn.dataset.setupLevel;
      renderPreStudySetup();
    };
  });

  state.toolContainer.querySelectorAll("[data-setup-mode]").forEach((btn) => {
    btn.onclick = () => {
      state.activeMode = btn.dataset.setupMode;
      renderPreStudySetup();
    };
  });

  document.getElementById("setupAutoSpeakChk").onchange = (e) => {
    state.autoSpeak = e.target.checked;
  };

  document.getElementById("startEnglishSessionBtn").onclick = () => {
    saveUserPrefs({ onboarded: true });
    state.hasStarted = true;
    state.showSettingsPanel = false;
    renderWorkspaceView();
  };
}

// ============================================================
// 2. THANH ĐIỀU KHIỂN GỌN & THANH TAB CHẾ ĐỘ
// ============================================================
function renderCompactControlBar() {
  if (!state.controlBar) return;
  const { escapeHtml } = state.callbacks;

  const authNoticeHtml = !state.isAuthenticated
    ? `<div class="en-auth-banner">
         <span><i class="ri-information-line"></i> Bạn đang ở chế độ khách — đăng nhập để đồng bộ Sổ tay từ vựng &amp; Bộ đề riêng lên tài khoản.</span>
         <a href="./account/login.html?redirect=${encodeURIComponent(window.location.href)}" class="en-mini-link">Đăng nhập ngay →</a>
       </div>`
    : "";

  state.controlBar.style.display = "block";
  state.controlBar.innerHTML = `
    <div class="en-control-shell is-compact">
      ${authNoticeHtml}
      <div class="en-control-top">
        <div class="en-level-group">
          <span class="en-active-level-badge">
            <i class="ri-bar-chart-grouped-line"></i> Trình độ: ${escapeHtml(LEVEL_LABELS[state.activeLevel] || state.activeLevel)}
          </span>
          <button type="button" id="toggleSettingsBtn" class="en-settings-btn ${state.showSettingsPanel ? "active" : ""}">
            <i class="ri-settings-3-line"></i> Cài đặt
          </button>
        </div>

        <div class="en-level-group">
          <button type="button" id="quickJumpAnalyzerBtn" class="en-settings-btn ${state.activeMode === "analyzer" ? "active" : ""}">
            <i class="ri-upload-cloud-2-line"></i> Tải &amp; Phân tích đề (${state.accountDecks.length})
          </button>
        </div>
      </div>

      <div id="enSettingsDrawer"></div>
    </div>
  `;

  document.getElementById("toggleSettingsBtn").onclick = () => {
    state.showSettingsPanel = !state.showSettingsPanel;
    renderCompactControlBar();
  };

  document.getElementById("quickJumpAnalyzerBtn").onclick = () => {
    state.activeMode = "analyzer";
    state.showDeckUploader = state.accountDecks.length === 0;
    saveUserPrefs();
    renderCompactControlBar();
    renderEnglishModeTabs();
    renderMainPane();
  };

  renderSettingsDrawer();
}

function renderSettingsDrawer() {
  const drawer = document.getElementById("enSettingsDrawer");
  if (!drawer) return;
  if (!state.showSettingsPanel) {
    drawer.innerHTML = "";
    return;
  }

  const { escapeHtml } = state.callbacks;
  const levels = state.subject.levels || [
    { id: "ALL", label: "Tất cả trình độ" },
    { id: "A1-A2", label: "Cơ bản (A1–A2)" },
    { id: "B1-B2", label: "Trung cấp (B1–B2)" },
    { id: "B2+", label: "Nâng cao (B2 trở lên)" }
  ];

  const levelPillsHtml = levels
    .map(
      (lv) => `
    <button type="button" class="en-level-btn ${state.activeLevel === lv.id ? "active" : ""}" data-cfg-level="${escapeHtml(lv.id)}">
      ${escapeHtml(lv.label)}
    </button>
  `
    )
    .join("");

  drawer.innerHTML = `
    <div class="en-settings-panel">
      <div class="en-nb-header" style="margin-bottom:10px;">
        <strong><i class="ri-settings-3-line"></i> Cài đặt học Tiếng Anh</strong>
        <button type="button" id="backToSetupBtn" class="en-icon-btn">
          <i class="ri-arrow-left-up-line"></i> Mở lại màn hình chọn ban đầu
        </button>
      </div>

      <div class="en-settings-row">
        <span class="en-control-label">Trình độ mục tiêu:</span>
        <div class="en-level-pills">${levelPillsHtml}</div>
      </div>

      <div class="en-settings-row" style="margin-top:10px;">
        <label class="en-pref-check">
          <input type="checkbox" id="cfgAutoSpeakChk" ${state.autoSpeak ? "checked" : ""}>
          <span>Tự động phát âm khi chuyển thẻ từ vựng</span>
        </label>
      </div>
    </div>
  `;

  drawer.querySelectorAll("[data-cfg-level]").forEach((btn) => {
    btn.onclick = () => {
      state.activeLevel = btn.dataset.cfgLevel;
      state.learnIndex = 0;
      state.learnFlipped = false;
      state.dictationIndex = 0;
      state.speakingIndex = 0;
      state.readingIndex = 0;
      state.readingAnswers = {};
      state.readingSubmitted = false;
      state.writingIndex = 0;
      state.writingDraft = "";
      state.writingChecked = false;
      saveUserPrefs();
      renderCompactControlBar();
      renderMainPane();
    };
  });

  document.getElementById("cfgAutoSpeakChk").onchange = (e) => {
    state.autoSpeak = e.target.checked;
    saveUserPrefs();
  };

  document.getElementById("backToSetupBtn").onclick = () => {
    state.hasStarted = false;
    state.showSettingsPanel = false;
    renderWorkspaceView();
  };
}

function renderEnglishModeTabs() {
  const { escapeHtml } = state.callbacks;
  const dueCount = state.userVocab.filter((w) => w.status !== "mastered").length;

  state.optionTabs.innerHTML = "";
  MODES.forEach((m) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "option-btn" + (m.id === state.activeMode ? " active" : "");

    let badge = "";
    if (m.id === "review" && dueCount > 0) {
      badge = ` <span class="en-tab-count">${dueCount}</span>`;
    } else if (m.id === "analyzer" && state.accountDecks.length > 0) {
      badge = ` <span class="en-tab-count">${state.accountDecks.length}</span>`;
    }

    btn.innerHTML = `<i class="${m.icon}"></i> ${escapeHtml(m.label)}${badge}`;
    btn.onclick = () => {
      state.activeMode = m.id;
      state.learnFlipped = false;
      state.reviewFlipped = false;
      saveUserPrefs();
      renderCompactControlBar();
      renderEnglishModeTabs();
      renderMainPane();
    };
    state.optionTabs.appendChild(btn);
  });
}

// ============================================================
// 3. KHUNG BỐ CỤC 2 CỘT (TRÁI: HỌC / PHÂN TÍCH | PHẢI: TRA TỪ & SỔ TAY)
// ============================================================
function renderSplitShell() {
  state.toolContainer.innerHTML = `
    <div class="en-split-layout">
      <div id="enMainPane" class="en-main-pane card"></div>
      <aside id="enSidePane" class="en-side-pane card"></aside>
    </div>
  `;

  renderMainPane();
  renderSidePane();
}

function getMainPane() {
  return document.getElementById("enMainPane");
}

function getSidePane() {
  return document.getElementById("enSidePane");
}

function renderMainPane() {
  const pane = getMainPane();
  if (!pane) return;
  state.callbacks.stopListening();

  switch (state.activeMode) {
    case "review":
      renderVocabReviewTool(pane);
      break;
    case "dictation":
      renderEnglishDictationTool(pane);
      break;
    case "speaking":
      renderEnglishSpeakingTool(pane);
      break;
    case "reading":
      renderEnglishReadingTool(pane);
      break;
    case "writing":
      renderEnglishWritingTool(pane);
      break;
    case "analyzer":
      renderEnglishAnalyzerTool(pane);
      break;
    case "learn":
    default:
      renderVocabLearnTool(pane);
      break;
  }
}

function renderSidePane() {
  const side = getSidePane();
  if (!side) return;
  const { escapeHtml } = state.callbacks;

  side.innerHTML = `
    <div class="en-side-tabs">
      <button type="button" class="en-side-tab ${state.sideTab === "lookup" ? "active" : ""}" data-sidetab="lookup">
        <i class="ri-search-2-line"></i> Tra từ nhanh
      </button>
      <button type="button" class="en-side-tab ${state.sideTab === "notebook" ? "active" : ""}" data-sidetab="notebook">
        <i class="ri-bookmark-3-line"></i> Sổ tay (${state.userVocab.length})
      </button>
    </div>

    <div class="en-dict-search" style="max-width:none;margin-bottom:10px;">
      <i class="ri-search-2-line"></i>
      <input type="text" id="enDictSearchInput" placeholder="Gõ hoặc bấm vào từ bất kỳ bên trái..." value="${escapeHtml(state.lookupResult?.word || "")}">
      <button type="button" id="enDictSearchBtn">Tra</button>
    </div>

    <div id="enSideBody"></div>
  `;

  side.querySelectorAll("[data-sidetab]").forEach((btn) => {
    btn.onclick = () => {
      state.sideTab = btn.dataset.sidetab;
      renderSidePane();
    };
  });

  const searchInput = document.getElementById("enDictSearchInput");
  const searchBtn = document.getElementById("enDictSearchBtn");

  const runSearch = () => {
    const q = searchInput.value.trim();
    state.sideTab = "lookup";
    if (q) {
      lookupWord(q, { contextSentence: "" });
    } else {
      clearLookupState();
    }
  };

  searchBtn.onclick = runSearch;
  searchInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      runSearch();
    }
  });
  searchInput.addEventListener("input", () => {
    if (searchInput.value.trim() === "" && state.sideTab === "lookup") {
      clearLookupState();
    }
  });

  if (state.sideTab === "notebook") {
    renderNotebookSideBody();
  } else {
    renderLookupSideBody();
  }
}

// ============================================================
// 4. TRA TỪ ĐIỂN THEO NGỮ CẢNH & SỔ TAY CÁ NHÂN (CỘT PHẢI)
// ============================================================
function clearLookupState() {
  state.lookupResult = null;
  state.lookupError = "";
  state.lookupLoading = false;
  state.lookupExpanded = false;
  state.lookupActivePos = "ALL";
  renderLookupSideBody();
}

async function translateEnToVi(text) {
  const clean = String(text || "").trim();
  if (!clean) return "";
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 3600);
    const res = await fetch(
      `https://api.mymemory.translated.net/get?q=${encodeURIComponent(clean.slice(0, 320))}&langpair=en|vi`,
      { signal: ctrl.signal }
    );
    clearTimeout(timer);
    if (!res.ok) return "";
    const data = await res.json();
    const translated = String(data?.responseData?.translatedText || "").trim();
    if (!translated || translated.toLowerCase() === clean.toLowerCase()) return "";
    return translated;
  } catch {
    return "";
  }
}

function inferContextualPos(word, contextSentence, availablePosList) {
  if (!contextSentence) return availablePosList[0] || "";
  const lowerSent = contextSentence.toLowerCase();
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp(
    `(?:([a-z']+)[\\s,;"'“”(-]+)?\\b${escaped}\\b(?:[\\s,;"'”)-]+([a-z']+))?`,
    "i"
  ).exec(lowerSent);

  const prev = match?.[1] || "";
  const next = match?.[2] || "";

  const nounTriggers = new Set([
    "a", "an", "the", "this", "that", "these", "those",
    "my", "your", "his", "her", "its", "our", "their",
    "some", "any", "many", "much", "few", "several", "every", "each", "no",
    "in", "on", "at", "for", "with", "about", "of", "from", "by", "into", "through", "without"
  ]);
  const verbTriggers = new Set([
    "to", "can", "could", "will", "would", "shall", "should", "may", "might", "must",
    "do", "does", "did", "don't", "doesn't", "didn't", "have", "has", "had",
    "i", "you", "he", "she", "it", "we", "they", "who", "which", "that", "let", "help"
  ]);
  const adjTriggers = new Set([
    "am", "is", "are", "was", "were", "be", "been", "being",
    "very", "quite", "too", "so", "extremely", "more", "most", "seem", "seems", "feel", "feels", "become", "becomes"
  ]);

  let guessed = "";
  if (word.endsWith("ly") && availablePosList.includes("adverb")) {
    guessed = "adverb";
  } else if (verbTriggers.has(prev) && availablePosList.includes("verb")) {
    guessed = "verb";
  } else if (nounTriggers.has(prev)) {
    if (
      next &&
      !["and", "or", "but", "in", "on", "at", "of", "for", "with", "to", "is", "are", "was", "were", "that", "which"].includes(next) &&
      availablePosList.includes("adjective")
    ) {
      guessed = "adjective";
    } else if (availablePosList.includes("noun")) {
      guessed = "noun";
    }
  } else if (adjTriggers.has(prev) && availablePosList.includes("adjective")) {
    guessed = "adjective";
  }

  if (guessed && availablePosList.includes(guessed)) return guessed;
  return availablePosList[0] || "";
}

function selectBestDefinitionForContext(contextSentence, meanings, preferredPos) {
  if (!meanings.length) return null;
  const targetGroup = meanings.find((m) => m.pos === preferredPos) || meanings[0];
  const defs = targetGroup.definitions || [];
  if (!defs.length) return null;

  if (!contextSentence) {
    return { pos: targetGroup.pos, ...defs[0] };
  }

  const contextTokens = new Set(
    contextSentence.toLowerCase().split(/[^a-z]+/).filter((t) => t.length > 3)
  );

  let bestDef = defs[0];
  let bestScore = -1;
  defs.forEach((d, idx) => {
    const sampleWords = `${d.definition} ${d.example || ""}`.toLowerCase().split(/[^a-z]+/);
    let overlap = 0;
    sampleWords.forEach((w) => {
      if (contextTokens.has(w)) overlap += 2;
    });
    const score = overlap - idx * 0.15;
    if (score > bestScore) {
      bestScore = score;
      bestDef = d;
    }
  });

  return { pos: targetGroup.pos, ...bestDef };
}

function playDictionaryAudio(audioUrl, word, lang = "en-US", rate = 1.0) {
  const { playSample } = state.callbacks;
  if (audioUrl && rate === 1.0) {
    try {
      const audio = new Audio(audioUrl);
      audio.play().catch(() => playSample(word, lang, rate));
      return;
    } catch {
      // Fallback sang giọng đọc hệ thống
    }
  }
  playSample(word, lang, rate);
}

async function lookupWord(rawWord, { contextSentence = "" } = {}) {
  const cleanWord = String(rawWord || "").trim().toLowerCase().replace(/^[^a-z]+|[^a-z-]+$/gi, "");
  if (!cleanWord) {
    clearLookupState();
    return;
  }

  state.sideTab = "lookup";
  state.lookupLoading = true;
  state.lookupError = "";
  state.lookupExpanded = false;
  state.lookupActivePos = "ALL";
  renderSidePane();

  const searchInput = document.getElementById("enDictSearchInput");
  if (searchInput) searchInput.value = cleanWord;

  const savedItem = findUserVocabEntry(cleanWord);
  const bankItem = (state.bankData.exercises.en_vocab || []).find(
    (v) => v.word.toLowerCase() === cleanWord
  );

  let phonetic = savedItem?.phonetic || bankItem?.phonetic || "";
  let usAudio = "";
  let ukAudio = "";
  const meaningsMap = new Map();

  try {
    const dictRes = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(cleanWord)}`);
    if (dictRes.ok) {
      const entries = await dictRes.json();
      for (const entry of entries) {
        if (!phonetic) {
          phonetic = entry.phonetic || (entry.phonetics || []).find((p) => p.text)?.text || "";
        }
        for (const p of entry.phonetics || []) {
          if (!p.audio) continue;
          const fullAudio = p.audio.startsWith("//") ? `https:${p.audio}` : p.audio;
          if (/(-us|us\.mp3)/i.test(fullAudio) && !usAudio) usAudio = fullAudio;
          else if (/(-uk|uk\.mp3)/i.test(fullAudio) && !ukAudio) ukAudio = fullAudio;
          else if (!usAudio) usAudio = fullAudio;
        }

        for (const m of entry.meanings || []) {
          const posKey = String(m.partOfSpeech || "other").toLowerCase();
          if (!meaningsMap.has(posKey)) {
            meaningsMap.set(posKey, {
              pos: posKey,
              definitions: [],
              synonyms: new Set(),
              antonyms: new Set()
            });
          }
          const group = meaningsMap.get(posKey);
          (m.synonyms || []).forEach((s) => group.synonyms.add(s));
          (m.antonyms || []).forEach((a) => group.antonyms.add(a));

          for (const d of m.definitions || []) {
            if (!d.definition) continue;
            if (!group.definitions.some((existing) => existing.definition === d.definition)) {
              group.definitions.push({
                definition: d.definition,
                example: d.example || "",
                synonyms: d.synonyms || [],
                antonyms: d.antonyms || []
              });
            }
            (d.synonyms || []).forEach((s) => group.synonyms.add(s));
            (d.antonyms || []).forEach((a) => group.antonyms.add(a));
          }
        }
      }
    }
  } catch {
    // Bỏ qua nếu mất kết nối từ điển ngoài
  }

  const meanings = Array.from(meaningsMap.values()).map((g) => ({
    pos: g.pos,
    definitions: g.definitions,
    synonyms: Array.from(g.synonyms).slice(0, 10),
    antonyms: Array.from(g.antonyms).slice(0, 8)
  }));

  const basicHighlights = [];
  if (meanings.length > 0) {
    for (const g of meanings) {
      if (basicHighlights.length >= 3) break;
      if (g.definitions[0]) {
        basicHighlights.push({
          pos: g.pos,
          definition: g.definitions[0].definition,
          example: g.definitions[0].example || ""
        });
      }
    }
    if (basicHighlights.length < 3 && meanings[0].definitions.length > 1) {
      for (let i = 1; i < meanings[0].definitions.length && basicHighlights.length < 3; i++) {
        basicHighlights.push({
          pos: meanings[0].pos,
          definition: meanings[0].definitions[i].definition,
          example: meanings[0].definitions[i].example || ""
        });
      }
    }
  }

  const availablePosList = meanings.map((m) => m.pos);
  const contextPos = contextSentence
    ? inferContextualPos(cleanWord, contextSentence, availablePosList)
    : savedItem?.pos || bankItem?.pos || availablePosList[0] || "";

  const contextDefObj = contextSentence
    ? selectBestDefinitionForContext(contextSentence, meanings, contextPos)
    : null;

  const [generalVi, contextDefVi, contextSentenceVi] = await Promise.all([
    savedItem?.meaning || bankItem?.meaning
      ? Promise.resolve(savedItem?.meaning || bankItem?.meaning)
      : translateEnToVi(cleanWord),
    contextDefObj?.definition ? translateEnToVi(contextDefObj.definition) : Promise.resolve(""),
    contextSentence && contextSentence.length <= 260 ? translateEnToVi(contextSentence) : Promise.resolve("")
  ]);

  const defaultExample =
    contextSentence ||
    savedItem?.example ||
    bankItem?.example ||
    basicHighlights.find((h) => h.example)?.example ||
    "";

  const defaultMeaningInput = contextSentence
    ? contextDefVi || generalVi || ""
    : generalVi || "";

  state.lookupLoading = false;

  if (!phonetic && meanings.length === 0 && !generalVi && !contextSentence) {
    state.lookupResult = {
      word: cleanWord,
      phonetic: "",
      usAudio: "",
      ukAudio: "",
      selectedPos: "",
      meaning: "",
      meanings: [],
      basicHighlights: [],
      example: "",
      contextInfo: null
    };
    state.lookupError = "Không tìm thấy trên từ điển trực tuyến. Bạn có thể tự nhập nghĩa bên dưới để lưu vào Sổ tay.";
  } else {
    state.lookupResult = {
      word: cleanWord,
      phonetic,
      usAudio,
      ukAudio,
      selectedPos: contextPos,
      meaning: defaultMeaningInput,
      generalVi,
      meanings,
      basicHighlights,
      example: defaultExample,
      contextInfo: contextSentence
        ? {
            sentence: contextSentence,
            sentenceVi: contextSentenceVi,
            pos: contextPos,
            definitionEn: contextDefObj?.definition || "",
            definitionVi: contextDefVi || generalVi || ""
          }
        : null
    };
  }

  renderLookupSideBody();
}

function renderLookupSideBody() {
  const box = document.getElementById("enSideBody");
  if (!box) return;
  const { escapeHtml } = state.callbacks;

  if (state.lookupLoading) {
    box.innerHTML = `<div class="en-side-empty"><i class="ri-loader-4-line"></i> Đang tra cứu từ vựng...</div>`;
    return;
  }

  if (!state.lookupResult) {
    box.innerHTML = `
      <div class="en-side-empty">
        <i class="ri-translate-2" style="font-size:1.6rem;color:#6b7280;display:block;margin-bottom:6px;"></i>
        <strong>Tra từ tức thì ngay bên cạnh</strong>
        <p class="en-muted" style="margin:6px 0 0;">Bấm vào bất kỳ từ tiếng Anh nào trong bài đọc, thẻ từ vựng hay đề thi bên trái để xem nghĩa theo ngữ cảnh và lưu vào Sổ tay mà không bị trôi trang.</p>
      </div>
    `;
    return;
  }

  const item = state.lookupResult;
  const saved = findUserVocabEntry(item.word);
  const statusInfo = saved ? STATUS_META[saved.status] : null;
  const hasMoreContent = item.meanings.length > 0 || Boolean(item.usAudio || item.ukAudio);

  const contextHtml = item.contextInfo
    ? `
      <div class="en-context-box">
        <div class="en-context-badge">
          <i class="ri-focus-3-line"></i> Theo ngữ cảnh câu
          ${item.contextInfo.pos ? `<span class="chip">${escapeHtml(formatPosLabel(item.contextInfo.pos))}</span>` : ""}
        </div>
        <p class="en-context-quote">"${escapeHtml(item.contextInfo.sentence)}"</p>
        ${item.contextInfo.sentenceVi ? `<p class="en-context-trans">↳ ${escapeHtml(item.contextInfo.sentenceVi)}</p>` : ""}
        ${
          item.contextInfo.definitionVi || item.contextInfo.definitionEn
            ? `<p class="en-context-meaning">
                 <strong>Nghĩa:</strong>
                 ${item.contextInfo.definitionVi ? `<span>${escapeHtml(item.contextInfo.definitionVi)}</span>` : ""}
                 ${item.contextInfo.definitionEn ? `<small class="en-muted"> — ${escapeHtml(item.contextInfo.definitionEn)}</small>` : ""}
               </p>`
            : ""
        }
      </div>
    `
    : "";

  const basicMeaningsHtml =
    item.basicHighlights.length > 0
      ? `
      <div class="en-basic-meanings">
        ${item.basicHighlights
          .map(
            (h, idx) => `
          <div class="en-meaning-row" data-pick-basic="${idx}" title="Bấm để dùng nghĩa này lưu vào Sổ tay">
            <span class="chip">${escapeHtml(h.pos)}</span>
            <span class="en-meaning-text">${escapeHtml(h.definition)}</span>
          </div>
        `
          )
          .join("")}
      </div>
    `
      : "";

  let morePanelHtml = "";
  if (state.lookupExpanded && hasMoreContent) {
    const posTabsHtml =
      item.meanings.length > 1
        ? `
        <div class="en-nb-filters" style="margin-bottom:8px;">
          <button type="button" class="en-nb-tab ${state.lookupActivePos === "ALL" ? "active" : ""}" data-lookup-pos="ALL">
            Tất cả (${item.meanings.length})
          </button>
          ${item.meanings
            .map(
              (m) => `
            <button type="button" class="en-nb-tab ${state.lookupActivePos === m.pos ? "active" : ""}" data-lookup-pos="${escapeHtml(m.pos)}">
              ${escapeHtml(formatPosLabel(m.pos))} (${m.definitions.length})
            </button>
          `
            )
            .join("")}
        </div>
      `
        : "";

    const visibleGroups =
      state.lookupActivePos === "ALL"
        ? item.meanings
        : item.meanings.filter((m) => m.pos === state.lookupActivePos);

    const groupsHtml = visibleGroups
      .map((g) => {
        const defsHtml = g.definitions
          .map(
            (d, dIdx) => `
        <li class="en-full-def-item" data-pick-full-pos="${escapeHtml(g.pos)}" data-pick-full-idx="${dIdx}">
          <div>${escapeHtml(d.definition)}</div>
          ${d.example ? `<small class="en-muted"><em>VD: "${escapeHtml(d.example)}"</em></small>` : ""}
        </li>
      `
          )
          .join("");

        const synHtml =
          g.synonyms.length > 0
            ? `<div class="en-rel-words"><small class="en-muted">Đồng nghĩa:</small>${g.synonyms
                .map((s) => `<button type="button" class="en-syn-chip" data-jump-word="${escapeHtml(s)}">${escapeHtml(s)}</button>`)
                .join("")}</div>`
            : "";

        const antHtml =
          g.antonyms.length > 0
            ? `<div class="en-rel-words"><small class="en-muted">Trái nghĩa:</small>${g.antonyms
                .map((a) => `<button type="button" class="en-syn-chip is-ant" data-jump-word="${escapeHtml(a)}">${escapeHtml(a)}</button>`)
                .join("")}</div>`
            : "";

        return `
        <div class="en-full-pos-group">
          <div class="en-full-pos-title"><strong>${escapeHtml(formatPosLabel(g.pos))}</strong></div>
          <ol class="en-full-def-list">${defsHtml}</ol>
          ${synHtml}${antHtml}
        </div>
      `;
      })
      .join("");

    morePanelHtml = `
      <div class="en-more-panel">
        <div class="en-more-audio-row">
          <button type="button" id="lookupSpeakUsBtn" class="en-icon-btn"><i class="ri-volume-up-line"></i> US</button>
          <button type="button" id="lookupSpeakUkBtn" class="en-icon-btn"><i class="ri-volume-up-line"></i> UK</button>
          <button type="button" id="lookupSpeakSlowBtn" class="en-icon-btn"><i class="ri-speed-line"></i> 0.75x</button>
        </div>
        ${posTabsHtml}
        <div class="en-full-groups-wrap">${groupsHtml}</div>
      </div>
    `;
  }

  box.innerHTML = `
    <div class="en-lookup-card" style="margin-top:0;">
      <div class="en-lookup-header">
        <div class="en-lookup-title">
          <strong>${escapeHtml(item.word)}</strong>
          ${item.phonetic ? `<span class="en-phonetic">${escapeHtml(item.phonetic)}</span>` : ""}
          ${item.selectedPos ? `<span class="chip">${escapeHtml(item.selectedPos)}</span>` : ""}
          <button type="button" id="lookupSpeakBtn" class="en-icon-btn" title="Nghe phát âm"><i class="ri-volume-up-line"></i></button>
          ${statusInfo ? `<span class="en-status-pill" style="color:${statusInfo.color};background:${statusInfo.bg};border-color:${statusInfo.border};">${statusInfo.label}</span>` : ""}
        </div>

        <div style="display:flex;align-items:center;gap:4px;">
          ${
            hasMoreContent
              ? `<button type="button" id="toggleLookupMoreBtn" class="en-more-toggle-btn ${state.lookupExpanded ? "active" : ""}">
                   ${state.lookupExpanded ? `Thu gọn` : `Chi tiết`}
                 </button>`
              : ""
          }
          <button type="button" id="closeLookupBtn" class="en-icon-btn" title="Đóng"><i class="ri-close-line"></i></button>
        </div>
      </div>

      ${state.lookupError ? `<p class="en-warn-text">${escapeHtml(state.lookupError)}</p>` : ""}
      ${contextHtml}
      ${basicMeaningsHtml}
      ${morePanelHtml}

      <div class="en-lookup-edit-row">
        <label for="lookupMeaningInput"><strong>Nghĩa tiếng Việt lưu Sổ tay:</strong></label>
        <input type="text" id="lookupMeaningInput" placeholder="Nhập hoặc sửa nghĩa tiếng Việt..." value="${escapeHtml(item.meaning)}">
      </div>

      <div class="en-lookup-actions">
        <button type="button" id="saveLookupWordBtn" style="flex:1;">
          <i class="ri-bookmark-add-line"></i> ${saved ? "Cập nhật Sổ tay" : "Lưu vào Sổ tay"}
        </button>
      </div>
      <div id="lookupSaveFeedback" class="en-feedback-msg" style="margin-top:6px;"></div>
    </div>
  `;

  document.getElementById("lookupSpeakBtn").onclick = () =>
    playDictionaryAudio(item.usAudio, item.word, "en-US", 1.0);

  document.getElementById("closeLookupBtn").onclick = () => {
    const input = document.getElementById("enDictSearchInput");
    if (input) input.value = "";
    clearLookupState();
  };

  document.getElementById("toggleLookupMoreBtn")?.addEventListener("click", () => {
    state.lookupExpanded = !state.lookupExpanded;
    renderLookupSideBody();
  });

  document.getElementById("lookupSpeakUsBtn")?.addEventListener("click", () =>
    playDictionaryAudio(item.usAudio, item.word, "en-US", 1.0)
  );
  document.getElementById("lookupSpeakUkBtn")?.addEventListener("click", () =>
    playDictionaryAudio(item.ukAudio, item.word, "en-GB", 1.0)
  );
  document.getElementById("lookupSpeakSlowBtn")?.addEventListener("click", () =>
    playDictionaryAudio("", item.word, "en-US", 0.75)
  );

  box.querySelectorAll("[data-lookup-pos]").forEach((btn) => {
    btn.onclick = () => {
      state.lookupActivePos = btn.dataset.lookupPos;
      renderLookupSideBody();
    };
  });

  box.querySelectorAll("[data-jump-word]").forEach((btn) => {
    btn.onclick = () => {
      lookupWord(btn.dataset.jumpWord, { contextSentence: "" });
    };
  });

  box.querySelectorAll("[data-pick-basic]").forEach((row) => {
    row.onclick = async () => {
      const chosen = item.basicHighlights[Number(row.dataset.pickBasic)];
      if (!chosen) return;
      item.selectedPos = chosen.pos;
      if (chosen.example) item.example = chosen.example;
      const vi = await translateEnToVi(chosen.definition);
      item.meaning = vi || chosen.definition;
      renderLookupSideBody();
    };
  });

  box.querySelectorAll("[data-pick-full-pos]").forEach((li) => {
    li.onclick = async () => {
      const posKey = li.dataset.pickFullPos;
      const dIdx = Number(li.dataset.pickFullIdx);
      const chosen = item.meanings.find((m) => m.pos === posKey)?.definitions?.[dIdx];
      if (!chosen) return;
      item.selectedPos = posKey;
      if (chosen.example) item.example = chosen.example;
      const vi = await translateEnToVi(chosen.definition);
      item.meaning = vi || chosen.definition;
      renderLookupSideBody();
    };
  });

  document.getElementById("saveLookupWordBtn").onclick = async () => {
    const meaningVal = document.getElementById("lookupMeaningInput").value.trim();
    const feedback = document.getElementById("lookupSaveFeedback");
    try {
      await saveVocabToServer({
        word: item.word,
        phonetic: item.phonetic,
        pos: item.selectedPos,
        meaning: meaningVal || item.basicHighlights[0]?.definition || "(Chưa ghi nghĩa)",
        example: item.example,
        level: state.activeLevel === "ALL" ? "A1-A2" : state.activeLevel,
        status: saved ? saved.status : "saved"
      });
      state.lookupResult.meaning = meaningVal;
      feedback.style.color = "#1a7f37";
      feedback.textContent = "✓ Đã lưu vào Sổ tay tài khoản!";
      renderEnglishModeTabs();
      renderSidePane();
      if (["learn", "review", "analyzer"].includes(state.activeMode)) {
        renderMainPane();
      }
    } catch (err) {
      feedback.style.color = "#c93b2b";
      feedback.textContent = err.status === 401
        ? "Bạn cần đăng nhập để lưu từ vào tài khoản."
        : err.message;
    }
  };
}

async function saveVocabToServer(payload) {
  const res = await vocabApi("/api/vocab", {
    method: "POST",
    body: JSON.stringify({ lang: "en", ...payload })
  });
  await fetchUserVocab();
  return res.item;
}

function renderNotebookSideBody() {
  const box = document.getElementById("enSideBody");
  if (!box) return;
  const { escapeHtml, playSample } = state.callbacks;

  if (!state.isAuthenticated) {
    box.innerHTML = `
      <div class="en-side-empty">
        <p style="margin:0;">Bạn cần <a href="./account/login.html?redirect=${encodeURIComponent(window.location.href)}">đăng nhập</a> để xem Sổ tay từ vựng riêng của tài khoản.</p>
      </div>
    `;
    return;
  }

  const filtered = state.userVocab.filter((item) => {
    if (state.notebookFilter === "ALL") return true;
    return item.status === state.notebookFilter;
  });

  const rowsHtml =
    filtered.length === 0
      ? `<p class="en-muted" style="margin:10px 0 0;">Chưa có từ vựng nào trong mục này.</p>`
      : filtered
          .map((w) => {
            const st = STATUS_META[w.status] || STATUS_META.saved;
            return `
          <div class="en-nb-item">
            <div class="en-nb-main" style="min-width:0;cursor:pointer;" data-nb-lookup="${escapeHtml(w.word)}">
              <div class="en-nb-top">
                <strong>${escapeHtml(w.word)}</strong>
                ${w.phonetic ? `<span class="en-phonetic">${escapeHtml(w.phonetic)}</span>` : ""}
                <span class="en-status-pill" style="color:${st.color};background:${st.bg};border-color:${st.border};">${st.label}</span>
              </div>
              <div class="en-nb-meaning">${escapeHtml(w.meaning || "(Chưa có nghĩa)")}</div>
            </div>
            <div class="en-nb-actions">
              <button type="button" class="en-icon-btn nb-speak-btn" data-word="${escapeHtml(w.word)}" title="Nghe phát âm"><i class="ri-volume-up-line"></i></button>
              <button type="button" class="en-icon-btn danger nb-del-btn" data-id="${escapeHtml(w.id)}" title="Xóa"><i class="ri-delete-bin-line"></i></button>
            </div>
          </div>
        `;
          })
          .join("");

  box.innerHTML = `
    <div class="en-nb-filters">
      <button type="button" class="en-nb-tab ${state.notebookFilter === "ALL" ? "active" : ""}" data-filter="ALL">Tất cả (${state.userVocab.length})</button>
      <button type="button" class="en-nb-tab ${state.notebookFilter === "saved" ? "active" : ""}" data-filter="saved">Mới lưu</button>
      <button type="button" class="en-nb-tab ${state.notebookFilter === "learned" ? "active" : ""}" data-filter="learned">Đang ôn</button>
      <button type="button" class="en-nb-tab ${state.notebookFilter === "mastered" ? "active" : ""}" data-filter="mastered">Đã thuộc</button>
    </div>
    <div class="en-nb-list is-tall">${rowsHtml}</div>
  `;

  box.querySelectorAll(".en-nb-tab").forEach((btn) => {
    btn.onclick = () => {
      state.notebookFilter = btn.dataset.filter;
      renderNotebookSideBody();
    };
  });

  box.querySelectorAll("[data-nb-lookup]").forEach((el) => {
    el.onclick = () => lookupWord(el.dataset.nbLookup, { contextSentence: "" });
  });

  box.querySelectorAll(".nb-speak-btn").forEach((btn) => {
    btn.onclick = () => playSample(btn.dataset.word, "en-US", 1.0);
  });

  box.querySelectorAll(".nb-del-btn").forEach((btn) => {
    btn.onclick = async () => {
      await vocabApi(`/api/vocab/${encodeURIComponent(btn.dataset.id)}`, { method: "DELETE" });
      await fetchUserVocab();
      renderEnglishModeTabs();
      renderSidePane();
      if (["learn", "review", "analyzer"].includes(state.activeMode)) renderMainPane();
    };
  });
}

// ============================================================
// 5A. HỌC TỪ VỰNG MỚI
// ============================================================
function renderVocabLearnTool(pane) {
  const { escapeHtml, playSample } = state.callbacks;
  const list = filterByActiveLevel(state.bankData.exercises.en_vocab || []);

  if (list.length === 0) {
    pane.innerHTML = `<p class="en-muted">Chưa có bộ từ vựng mẫu cho trình độ <strong>${escapeHtml(LEVEL_LABELS[state.activeLevel] || state.activeLevel)}</strong>. Hãy đổi trình độ trong <strong>Cài đặt</strong>.</p>`;
    return;
  }

  if (state.learnIndex >= list.length) state.learnIndex = 0;
  const item = list[state.learnIndex];
  const saved = findUserVocabEntry(item.word);
  const st = saved ? STATUS_META[saved.status] : null;

  pane.innerHTML = `
    <div class="en-tool-topbar">
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
        <span class="chip">${escapeHtml(LEVEL_LABELS[item.level] || item.level)}</span>
        <span class="en-muted">Thẻ ${state.learnIndex + 1} / ${list.length}</span>
        ${st ? `<span class="en-status-pill" style="color:${st.color};background:${st.bg};border-color:${st.border};">${st.label}</span>` : ""}
      </div>
      <div style="display:flex;gap:8px;">
        <button type="button" id="prevVocabBtn" class="ghost">← Trước</button>
        <button type="button" id="nextVocabBtn" class="ghost">Tiếp →</button>
      </div>
    </div>

    <div id="vocabFlashcard" class="en-flashcard ${state.learnFlipped ? "is-flipped" : ""}">
      <div class="en-fc-hint">
        <span>${state.learnFlipped ? "Mặt sau • Nghĩa & Ví dụ" : "Mặt trước • Bấm vào thẻ để xem nghĩa"}</span>
        <button type="button" id="fcSpeakBtn" class="en-icon-btn" title="Nghe phát âm">
          <i class="ri-volume-up-line"></i> Nghe
        </button>
      </div>

      ${
        !state.learnFlipped
          ? `<div class="en-fc-front">
               <div class="en-fc-word">${escapeHtml(item.word)}</div>
               <div class="en-fc-phonetic">${escapeHtml(item.phonetic)} • <em>${escapeHtml(item.pos)}</em></div>
             </div>`
          : `<div class="en-fc-back">
               <div class="en-fc-meaning">${escapeHtml(item.meaning)}</div>
               <div class="en-fc-example">
                 <p class="en-context-source">"${renderClickableWords(item.example)}"</p>
                 ${item.exampleVi ? `<small>${escapeHtml(item.exampleVi)}</small>` : ""}
               </div>
             </div>`
      }
    </div>

    <div class="en-fc-actions">
      <button type="button" id="flipVocabBtn" class="ghost">
        <i class="ri-refresh-line"></i> ${state.learnFlipped ? "Lật lại mặt trước" : "Xem nghĩa & Ví dụ"}
      </button>
      <button type="button" id="saveCardBtn" class="ghost">
        <i class="ri-bookmark-line"></i> ${saved ? "Đã lưu trong Sổ tay" : "Lưu từ này"}
      </button>
      <button type="button" id="markLearnedBtn">
        <i class="ri-check-double-line"></i> ${saved && saved.status !== "saved" ? "Đã đưa vào mục ôn tập" : "Đánh dấu đã học"}
      </button>
    </div>
    <div id="learnActionMsg" class="en-feedback-msg" style="margin-top:8px;"></div>
  `;

  bindClickableWordEvents(pane);

  document.getElementById("fcSpeakBtn").onclick = (e) => {
    e.stopPropagation();
    playSample(item.word, "en-US", 1.0);
  };

  const toggleFlip = () => {
    state.learnFlipped = !state.learnFlipped;
    renderVocabLearnTool(pane);
  };

  document.getElementById("vocabFlashcard").onclick = toggleFlip;
  document.getElementById("flipVocabBtn").onclick = toggleFlip;

  document.getElementById("prevVocabBtn").onclick = () => {
    state.learnIndex = (state.learnIndex - 1 + list.length) % list.length;
    state.learnFlipped = false;
    renderVocabLearnTool(pane);
    if (state.autoSpeak) playSample(list[state.learnIndex].word, "en-US", 1.0);
  };

  document.getElementById("nextVocabBtn").onclick = () => {
    state.learnIndex = (state.learnIndex + 1) % list.length;
    state.learnFlipped = false;
    renderVocabLearnTool(pane);
    if (state.autoSpeak) playSample(list[state.learnIndex].word, "en-US", 1.0);
  };

  const handleSaveCard = async (targetStatus) => {
    const msgEl = document.getElementById("learnActionMsg");
    try {
      await saveVocabToServer({
        word: item.word,
        phonetic: item.phonetic,
        pos: item.pos,
        meaning: item.meaning,
        example: item.example,
        level: item.level,
        status: targetStatus
      });
      renderEnglishModeTabs();
      renderSidePane();
      renderVocabLearnTool(pane);
    } catch (err) {
      msgEl.style.color = "#c93b2b";
      msgEl.textContent = err.status === 401
        ? "Vui lòng đăng nhập để lưu tiến độ học từ vựng vào tài khoản."
        : err.message;
    }
  };

  document.getElementById("saveCardBtn").onclick = () => handleSaveCard("saved");
  document.getElementById("markLearnedBtn").onclick = () => handleSaveCard("learned");
}

// ============================================================
// 5B. ÔN TẬP TỪ ĐÃ LƯU
// ============================================================
function renderVocabReviewTool(pane) {
  const { escapeHtml, playSample } = state.callbacks;

  if (!state.isAuthenticated) {
    pane.innerHTML = `
      <div style="text-align:center;padding:28px 12px;">
        <h3>Đăng nhập để ôn tập Sổ tay cá nhân</h3>
        <p class="en-muted" style="margin:8px 0 16px;">Mỗi tài khoản có Sổ tay từ vựng riêng lưu trên cơ sở dữ liệu.</p>
        <a href="./account/login.html?redirect=${encodeURIComponent(window.location.href)}" class="btn">Đăng nhập ngay</a>
      </div>
    `;
    return;
  }

  let pool = [...state.userVocab];
  if (state.reviewFilter === "DUE") {
    pool = pool.filter((w) => w.status !== "mastered");
  } else if (state.reviewFilter === "LEVEL" && state.activeLevel !== "ALL") {
    pool = pool.filter((w) => w.level === state.activeLevel);
  }

  const filterBarHtml = `
    <div class="en-tool-topbar">
      <div style="display:flex;gap:6px;flex-wrap:wrap;">
        <button type="button" class="en-nb-tab ${state.reviewFilter === "DUE" ? "active" : ""}" data-rfilter="DUE">Cần ôn (${state.userVocab.filter((w) => w.status !== "mastered").length})</button>
        <button type="button" class="en-nb-tab ${state.reviewFilter === "ALL" ? "active" : ""}" data-rfilter="ALL">Tất cả (${state.userVocab.length})</button>
        <button type="button" class="en-nb-tab ${state.reviewFilter === "LEVEL" ? "active" : ""}" data-rfilter="LEVEL">Theo trình độ</button>
      </div>
      <div style="display:flex;gap:6px;">
        <button type="button" class="en-nb-tab ${state.reviewMode === "flashcard" ? "active" : ""}" data-rmode="flashcard">
          <i class="ri-stack-line"></i> Lật thẻ
        </button>
        <button type="button" class="en-nb-tab ${state.reviewMode === "quiz" ? "active" : ""}" data-rmode="quiz">
          <i class="ri-edit-2-line"></i> Gõ lại từ
        </button>
      </div>
    </div>
  `;

  const bindReviewHeader = () => {
    pane.querySelectorAll("[data-rfilter]").forEach((btn) => {
      btn.onclick = () => {
        state.reviewFilter = btn.dataset.rfilter;
        state.reviewIndex = 0;
        state.reviewFlipped = false;
        renderVocabReviewTool(pane);
      };
    });
    pane.querySelectorAll("[data-rmode]").forEach((btn) => {
      btn.onclick = () => {
        state.reviewMode = btn.dataset.rmode;
        state.reviewFlipped = false;
        renderVocabReviewTool(pane);
      };
    });
  };

  if (pool.length === 0) {
    pane.innerHTML = `
      ${filterBarHtml}
      <div style="text-align:center;padding:28px 12px;">
        <p class="en-muted">Chưa có từ vựng nào trong nhóm ôn tập này. Hãy tra từ ở khung bên phải hoặc học thẻ từ mới để lưu vào Sổ tay!</p>
      </div>
    `;
    bindReviewHeader();
    return;
  }

  if (state.reviewIndex >= pool.length) state.reviewIndex = 0;
  const current = pool[state.reviewIndex];
  const st = STATUS_META[current.status] || STATUS_META.saved;

  const submitReviewResult = async (vocabId, remembered) => {
    await vocabApi(`/api/vocab/${encodeURIComponent(vocabId)}/review`, {
      method: "PATCH",
      body: JSON.stringify({ remembered })
    });
    await fetchUserVocab();
    state.reviewFlipped = false;
    state.reviewIndex = (state.reviewIndex + 1) % Math.max(1, pool.length);
    renderEnglishModeTabs();
    renderSidePane();
    renderVocabReviewTool(pane);
  };

  if (state.reviewMode === "flashcard") {
    pane.innerHTML = `
      ${filterBarHtml}
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
        <div>
          <span class="en-status-pill" style="color:${st.color};background:${st.bg};border-color:${st.border};">${st.label} (ôn ${current.reviewCount}/3 lần)</span>
          <span class="en-muted" style="margin-left:8px;">Từ ${state.reviewIndex + 1}/${pool.length}</span>
        </div>
        <button type="button" id="revSpeakBtn" class="en-icon-btn"><i class="ri-volume-up-line"></i> Nghe</button>
      </div>

      <div id="reviewCardBox" class="en-flashcard ${state.reviewFlipped ? "is-flipped" : ""}">
        ${
          !state.reviewFlipped
            ? `<div class="en-fc-front">
                 <div class="en-fc-word">${escapeHtml(current.word)}</div>
                 <div class="en-fc-phonetic">${escapeHtml(current.phonetic || "Bấm vào thẻ để kiểm tra nghĩa")}</div>
               </div>`
            : `<div class="en-fc-back">
                 <div class="en-fc-meaning">${escapeHtml(current.meaning)}</div>
                 ${current.example ? `<div class="en-fc-example"><p class="en-context-source">"${renderClickableWords(current.example)}"</p></div>` : ""}
               </div>`
        }
      </div>

      <div class="en-fc-actions">
        ${
          !state.reviewFlipped
            ? `<button type="button" id="revealReviewBtn"><i class="ri-eye-line"></i> Hiện đáp án để tự chấm</button>`
            : `<button type="button" id="forgotReviewBtn" class="ghost" style="border-color:#c93b2b;color:#c93b2b;">
                 <i class="ri-close-line"></i> Chưa nhớ (Ôn lại)
               </button>
               <button type="button" id="rememberedReviewBtn">
                 <i class="ri-check-line"></i> Đã nhớ (+1 lần ôn)
               </button>`
        }
      </div>
    `;

    bindReviewHeader();
    bindClickableWordEvents(pane);
    document.getElementById("revSpeakBtn").onclick = () => playSample(current.word, "en-US", 1.0);
    document.getElementById("reviewCardBox").onclick = () => {
      state.reviewFlipped = !state.reviewFlipped;
      renderVocabReviewTool(pane);
    };
    document.getElementById("revealReviewBtn")?.addEventListener("click", () => {
      state.reviewFlipped = true;
      renderVocabReviewTool(pane);
    });
    document.getElementById("forgotReviewBtn")?.addEventListener("click", () => submitReviewResult(current.id, false));
    document.getElementById("rememberedReviewBtn")?.addEventListener("click", () => submitReviewResult(current.id, true));
    return;
  }

  pane.innerHTML = `
    ${filterBarHtml}
    <div style="margin-bottom:10px;">
      <span class="en-status-pill" style="color:${st.color};background:${st.bg};border-color:${st.border};">${st.label} (ôn ${current.reviewCount}/3 lần)</span>
      <span class="en-muted" style="margin-left:8px;">Câu ${state.reviewIndex + 1}/${pool.length}</span>
    </div>

    <div class="en-quiz-prompt">
      <small class="en-muted">Nghĩa tiếng Việt ${current.pos ? `(${escapeHtml(current.pos)})` : ""}:</small>
      <p style="font-size:1.15rem;font-weight:600;margin:6px 0;">${escapeHtml(current.meaning)}</p>
      <button type="button" id="quizHintAudioBtn" class="en-icon-btn"><i class="ri-volume-up-line"></i> Nghe phát âm gợi ý</button>
    </div>

    <div style="display:flex;gap:8px;margin-top:12px;">
      <input type="text" id="reviewTypeInput" placeholder="Gõ từ tiếng Anh tương ứng..." autocomplete="off">
      <button type="button" id="checkReviewTypeBtn">Kiểm tra</button>
    </div>
    <div id="reviewTypeOut" style="margin-top:12px;"></div>
  `;

  bindReviewHeader();
  document.getElementById("quizHintAudioBtn").onclick = () => playSample(current.word, "en-US", 1.0);

  const checkTyped = async () => {
    const val = document.getElementById("reviewTypeInput").value.trim().toLowerCase();
    if (!val) return;
    const isCorrect = val === current.word.toLowerCase();
    const out = document.getElementById("reviewTypeOut");

    out.innerHTML = isCorrect
      ? `<p style="color:#1a7f37;"><i class="ri-checkbox-circle-fill"></i> <strong>Chính xác!</strong> Từ chuẩn là <code>${escapeHtml(current.word)}</code> ${escapeHtml(current.phonetic)}.</p>
         <button type="button" id="nextQuizWordBtn" style="margin-top:8px;">Từ tiếp theo →</button>`
      : `<p style="color:#c93b2b;"><i class="ri-close-circle-fill"></i> Chưa đúng. Đáp án chuẩn là <strong>${escapeHtml(current.word)}</strong> ${escapeHtml(current.phonetic)}.</p>
         <button type="button" id="nextQuizWordBtn" class="ghost" style="margin-top:8px;">Tiếp tục →</button>`;

    await vocabApi(`/api/vocab/${encodeURIComponent(current.id)}/review`, {
      method: "PATCH",
      body: JSON.stringify({ remembered: isCorrect })
    });
    await fetchUserVocab();
    renderEnglishModeTabs();
    renderSidePane();

    document.getElementById("nextQuizWordBtn").onclick = () => {
      state.reviewIndex = (state.reviewIndex + 1) % Math.max(1, pool.length);
      renderVocabReviewTool(pane);
    };
  };

  document.getElementById("checkReviewTypeBtn").onclick = checkTyped;
  document.getElementById("reviewTypeInput").addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      checkTyped();
    }
  });
}

// ============================================================
// 6A. NGHE & CHÉP CHÍNH TẢ (GIỮ NHÁP KHI CHUYỂN TAB)
// ============================================================
function renderEnglishDictationTool(pane) {
  const { escapeHtml, playSample, showSpeechNotes, gradeSpeechText, renderDiffHtml } = state.callbacks;
  const list = filterByActiveLevel(state.bankData.exercises.en_dictation || []);

  if (list.length === 0) {
    pane.innerHTML = `<p class="en-muted">Chưa có bài nghe cho trình độ này.</p>`;
    return;
  }

  if (state.dictationIndex >= list.length) state.dictationIndex = 0;
  const item = list[state.dictationIndex];

  const renderResultHtml = (rep) => {
    if (!rep) return "";
    return `
      <p><strong>Độ chính xác: ${rep.accuracy}%</strong>${rep.isExact ? " 🎉 Chính xác hoàn toàn!" : ""}</p>
      <p style="margin-top:8px;"><strong>Bài của bạn:</strong></p>
      ${renderDiffHtml(rep, " ")}
      <p style="margin-top:8px;">
        <strong>Đáp án chuẩn</strong> <small class="en-muted">(bấm vào từ để tra &amp; lưu)</small>:
        <span class="en-context-source" style="display:block;margin-top:4px;font-size:1.02rem;">${renderClickableWords(item.text)}</span>
      </p>
    `;
  };

  pane.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;gap:8px;flex-wrap:wrap;">
      <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
        <span class="chip">${escapeHtml(LEVEL_LABELS[item.level] || item.level)}</span>
        <span class="chip">${escapeHtml(item.hint)} (${state.dictationIndex + 1}/${list.length})</span>
      </div>
      <button id="nextDicBtn" class="ghost">Câu tiếp theo →</button>
    </div>

    <div style="display:flex;align-items:center;gap:10px;margin-bottom:12px;flex-wrap:wrap;">
      <button id="playNormBtn"><i class="ri-volume-up-line"></i> Nghe câu mẫu (${state.listeningRate}x)</button>
      ${renderInlineSpeedControl()}
    </div>

    <div id="speechNote" style="display:none;margin-bottom:12px;"></div>
    <input type="text" id="dicInput" placeholder="Gõ lại chính xác câu bạn vừa nghe được (nhấn Enter để chấm)..." value="${escapeHtml(state.dictationDraft)}">
    <button id="checkDicBtn" style="margin-top:10px;"><i class="ri-check-line"></i> Kiểm tra chính tả</button>
    <div id="dicOut" style="margin-top:12px;">${renderResultHtml(state.dictationReport)}</div>
  `;

  bindInlineSpeedControl(pane);
  bindClickableWordEvents(pane);
  showSpeechNotes(item.lang, false);

  const dicInput = document.getElementById("dicInput");
  dicInput.addEventListener("input", () => {
    state.dictationDraft = dicInput.value;
  });

  const runCheck = () => {
    const rep = gradeSpeechText(dicInput.value, item.text);
    state.dictationReport = rep;
    const out = document.getElementById("dicOut");
    out.innerHTML = renderResultHtml(rep);
    bindClickableWordEvents(out);
  };

  dicInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      runCheck();
    }
  });
  document.getElementById("checkDicBtn").onclick = runCheck;
  document.getElementById("playNormBtn").onclick = () => playSample(item.text, item.lang, state.listeningRate);
  document.getElementById("nextDicBtn").onclick = () => {
    state.dictationIndex = (state.dictationIndex + 1) % list.length;
    state.dictationDraft = "";
    state.dictationReport = null;
    renderEnglishDictationTool(pane);
  };
}

// ============================================================
// 6B. PHÁT ÂM (MICRO)
// ============================================================
function renderEnglishSpeakingTool(pane) {
  const { escapeHtml, playSample, showSpeechNotes, listenSpeech, gradeSpeechText, renderDiffHtml } = state.callbacks;
  const list = filterByActiveLevel(state.bankData.exercises.en_speaking || []);

  if (list.length === 0) {
    pane.innerHTML = `<p class="en-muted">Chưa có bài luyện phát âm cho trình độ này.</p>`;
    return;
  }

  if (state.speakingIndex >= list.length) state.speakingIndex = 0;
  const item = list[state.speakingIndex];

  pane.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;gap:8px;flex-wrap:wrap;">
      <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
        <span class="chip">${escapeHtml(LEVEL_LABELS[item.level] || item.level)}</span>
        <span class="chip">${escapeHtml(item.hint)} (${state.speakingIndex + 1}/${list.length})</span>
      </div>
      <button id="nextSpkBtn" class="ghost">Câu tiếp theo →</button>
    </div>
    <div style="font-size:1.12rem;padding:14px;background:#f8f9fc;border-radius:8px;border:1px dashed #aab1c0;">
      <strong>Đọc câu sau</strong> <small class="en-muted">(bấm vào từ để tra ở cột phải)</small>:
      <div class="en-context-source" style="margin-top:6px;">${renderClickableWords(item.text)}</div>
    </div>
    <div style="display:flex;align-items:center;gap:10px;margin-top:10px;flex-wrap:wrap;">
      <button id="listenSampleBtn" class="ghost"><i class="ri-volume-up-line"></i> Nghe mẫu (${state.listeningRate}x)</button>
      ${renderInlineSpeedControl()}
      <button id="startMicBtn"><i class="ri-mic-fill"></i> Bấm để nói</button>
    </div>
    <div id="speechNote" style="display:none;margin-top:10px;"></div>
    <div id="spkOut" style="margin-top:12px;"></div>
  `;

  bindInlineSpeedControl(pane);
  bindClickableWordEvents(pane);
  showSpeechNotes(item.lang, true);
  document.getElementById("listenSampleBtn").onclick = () => playSample(item.text, item.lang, state.listeningRate);
  document.getElementById("nextSpkBtn").onclick = () => {
    state.speakingIndex = (state.speakingIndex + 1) % list.length;
    renderEnglishSpeakingTool(pane);
  };

  document.getElementById("startMicBtn").onclick = async () => {
    const btn = document.getElementById("startMicBtn");
    const out = document.getElementById("spkOut");
    btn.disabled = true;
    out.innerHTML = `<i class="ri-record-circle-line" style="color:#c93b2b;"></i> Đang thu âm... Hãy đọc to câu mẫu (tối đa 12 giây).`;

    try {
      const spoken = await listenSpeech(item.lang);
      const rep = gradeSpeechText(spoken, item.text);
      out.innerHTML = `
        <p>Hệ thống nghe được: "<em>${escapeHtml(spoken)}</em>"</p>
        <p><strong>Độ khớp phát âm: ${rep.accuracy}%</strong>${rep.isExact ? " 🎉" : ""}</p>
        ${renderDiffHtml(rep, " ")}
      `;
    } catch (err) {
      out.textContent = err.message;
    } finally {
      btn.disabled = false;
    }
  };
}

// ============================================================
// 6C. ĐỌC HIỂU (READING)
// ============================================================
function renderEnglishReadingTool(pane) {
  const { escapeHtml, playSample } = state.callbacks;
  const list = filterByActiveLevel(state.bankData.exercises.en_reading || []);

  if (list.length === 0) {
    pane.innerHTML = `<p class="en-muted">Chưa có bài đọc hiểu cho trình độ này.</p>`;
    return;
  }

  if (state.readingIndex >= list.length) state.readingIndex = 0;
  const item = list[state.readingIndex];

  const questionsHtml = (item.questions || [])
    .map((qObj, qIdx) => {
      const chosen = state.readingAnswers[qIdx];
      const optsHtml = (qObj.options || [])
        .map((opt) => {
          const isSelected = chosen === opt;
          let extraClass = "";
          if (state.readingSubmitted) {
            if (opt === qObj.answer) extraClass = "is-correct";
            else if (isSelected && opt !== qObj.answer) extraClass = "is-wrong";
          } else if (isSelected) {
            extraClass = "is-selected";
          }

          return `
        <button type="button" class="en-rw-opt ${extraClass}" data-qidx="${qIdx}" data-opt="${escapeHtml(opt)}">
          ${escapeHtml(opt)}
        </button>
      `;
        })
        .join("");

      const explainHtml = state.readingSubmitted
        ? `<div class="en-rw-explain">
           ${
             chosen === qObj.answer
               ? `<span style="color:#1a7f37;font-weight:600;">✓ Chính xác!</span>`
               : `<span style="color:#c93b2b;font-weight:600;">✗ Đáp án đúng: ${escapeHtml(qObj.answer)}.</span>`
           }
           ${qObj.explain ? ` ${escapeHtml(qObj.explain)}` : ""}
         </div>`
        : "";

      return `
      <div class="en-rw-qbox">
        <p style="margin:0 0 8px;"><strong>Câu ${qIdx + 1}:</strong> ${escapeHtml(qObj.q)}</p>
        <div class="en-rw-opts">${optsHtml}</div>
        ${explainHtml}
      </div>
    `;
    })
    .join("");

  pane.innerHTML = `
    <div class="en-tool-topbar">
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
        <span class="chip">${escapeHtml(LEVEL_LABELS[item.level] || item.level)}</span>
        <span class="en-muted">Bài đọc ${state.readingIndex + 1} / ${list.length}</span>
      </div>
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
        <button type="button" id="readAloudBtn" class="ghost">
          <i class="ri-volume-up-line"></i> Nghe đọc (${state.listeningRate}x)
        </button>
        ${renderInlineSpeedControl()}
        <button type="button" id="nextReadingBtn" class="ghost">Bài tiếp →</button>
      </div>
    </div>

    <div class="en-reading-passage">
      <h4 style="margin:0 0 8px;">${escapeHtml(item.title)}</h4>
      <p class="en-reading-text en-context-source">${renderClickableWords(item.passage)}</p>
      <small class="en-muted"><i class="ri-cursor-line"></i> Mẹo: Bấm vào từ bất kỳ trong đoạn văn để tra nghĩa theo ngữ cảnh ở cột bên phải.</small>
      ${
        state.readingSubmitted && item.passageVi
          ? `<div class="en-reading-trans"><strong>Dịch nghĩa tham khảo:</strong> ${escapeHtml(item.passageVi)}</div>`
          : ""
      }
    </div>

    <div style="margin-top:14px;">${questionsHtml}</div>

    <div class="en-fc-actions">
      <button type="button" id="submitReadingBtn"><i class="ri-check-double-line"></i> Kiểm tra đáp án</button>
      ${state.readingSubmitted ? `<button type="button" id="retryReadingBtn" class="ghost">Làm lại bài này</button>` : ""}
    </div>
  `;

  bindInlineSpeedControl(pane);
  bindClickableWordEvents(pane);

  document.getElementById("readAloudBtn").onclick = () => playSample(item.passage, "en-US", state.listeningRate);
  document.getElementById("nextReadingBtn").onclick = () => {
    state.readingIndex = (state.readingIndex + 1) % list.length;
    state.readingAnswers = {};
    state.readingSubmitted = false;
    renderEnglishReadingTool(pane);
  };

  pane.querySelectorAll(".en-rw-opt").forEach((btn) => {
    btn.onclick = () => {
      if (state.readingSubmitted) return;
      state.readingAnswers[Number(btn.dataset.qidx)] = btn.dataset.opt;
      renderEnglishReadingTool(pane);
    };
  });

  document.getElementById("submitReadingBtn").onclick = () => {
    state.readingSubmitted = true;
    renderEnglishReadingTool(pane);
  };

  document.getElementById("retryReadingBtn")?.addEventListener("click", () => {
    state.readingAnswers = {};
    state.readingSubmitted = false;
    renderEnglishReadingTool(pane);
  });
}

// ============================================================
// 6D. LUYỆN VIẾT (WRITING)
// ============================================================
function renderEnglishWritingTool(pane) {
  const { escapeHtml, playSample } = state.callbacks;
  const list = filterByActiveLevel(state.bankData.exercises.en_writing || []);

  if (list.length === 0) {
    pane.innerHTML = `<p class="en-muted">Chưa có đề luyện viết cho trình độ này.</p>`;
    return;
  }

  if (state.writingIndex >= list.length) state.writingIndex = 0;
  const item = list[state.writingIndex];

  const words = state.writingDraft.trim().split(/\s+/).filter(Boolean);
  const wordCount = words.length;
  const lowerDraft = state.writingDraft.toLowerCase();

  const keywordChipsHtml = (item.suggestedWords || [])
    .map((kw) => {
      const used = new RegExp(`\\b${kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(lowerDraft);
      return `
      <span class="en-kw-chip ${used ? "used" : ""}" data-lookup-word="${escapeHtml(kw)}" title="Bấm để tra từ '${escapeHtml(kw)}'">
        ${used ? "✓ " : ""}${escapeHtml(kw)}
      </span>
    `;
    })
    .join("");

  let feedbackHtml = "";
  if (state.writingChecked) {
    const usedCount = (item.suggestedWords || []).filter((kw) =>
      new RegExp(`\\b${kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(lowerDraft)
    ).length;
    const minOk = wordCount >= (item.minWords || 20);
    feedbackHtml = `
      <div class="en-lookup-card" style="margin-top:12px;">
        <p style="margin:0;">
          <strong>Đánh giá nhanh:</strong>
          <span style="color:${minOk ? "#1a7f37" : "#9a6700"};">
            ${wordCount}/${item.minWords || 20} từ ${minOk ? "(Đạt độ dài tối thiểu)" : "(Nên viết thêm cho đủ ý)"}
          </span>
          • Đã dùng <strong>${usedCount}/${(item.suggestedWords || []).length}</strong> từ khóa gợi ý.
        </p>
      </div>
    `;
  }

  const sampleHtml = state.writingShowSample
    ? `
      <div class="en-reading-passage" style="margin-top:12px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;flex-wrap:wrap;">
          <strong>Bài mẫu tham khảo</strong>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <button type="button" id="writingSampleSpeakBtn" class="en-icon-btn">
              <i class="ri-volume-up-line"></i> Nghe bài mẫu (${state.listeningRate}x)
            </button>
            ${renderInlineSpeedControl()}
          </div>
        </div>
        <p class="en-reading-text en-context-source" style="margin:0;">${renderClickableWords(item.sampleAnswer)}</p>
        ${item.sampleVi ? `<div class="en-reading-trans">${escapeHtml(item.sampleVi)}</div>` : ""}
      </div>
    `
    : "";

  pane.innerHTML = `
    <div class="en-tool-topbar">
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
        <span class="chip">${escapeHtml(LEVEL_LABELS[item.level] || item.level)}</span>
        <span class="en-muted">Đề viết ${state.writingIndex + 1} / ${list.length}</span>
      </div>
      <button type="button" id="nextWritingBtn" class="ghost">Đề tiếp theo →</button>
    </div>

    <div class="en-quiz-prompt">
      <h4 style="margin:0 0 6px;">${escapeHtml(item.title)}</h4>
      <p style="margin:0 0 10px;">${escapeHtml(item.prompt)}</p>
      <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
        <small class="en-muted">Từ khóa nên dùng (bấm để tra):</small>
        ${keywordChipsHtml}
      </div>
    </div>

    <div style="margin-top:12px;">
      <textarea id="writingArea" rows="5" placeholder="Nhập bài viết tiếng Anh của bạn tại đây...">${escapeHtml(state.writingDraft)}</textarea>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:6px;">
        <small id="writingWordCounter" class="en-muted">Số từ: ${wordCount} / tối thiểu ${item.minWords || 20} từ</small>
      </div>
    </div>

    <div class="en-fc-actions">
      <button type="button" id="checkWritingBtn"><i class="ri-check-line"></i> Kiểm tra độ dài &amp; từ khóa</button>
      <button type="button" id="toggleSampleWritingBtn" class="ghost">
        <i class="ri-file-text-line"></i> ${state.writingShowSample ? "Ẩn bài mẫu" : "Xem bài mẫu tham khảo"}
      </button>
    </div>

    ${feedbackHtml}
    ${sampleHtml}
  `;

  bindInlineSpeedControl(pane);
  bindClickableWordEvents(pane);

  const area = document.getElementById("writingArea");
  area.addEventListener("input", () => {
    state.writingDraft = area.value;
    const cnt = state.writingDraft.trim().split(/\s+/).filter(Boolean).length;
    const counterEl = document.getElementById("writingWordCounter");
    if (counterEl) counterEl.textContent = `Số từ: ${cnt} / tối thiểu ${item.minWords || 20} từ`;
  });

  document.getElementById("nextWritingBtn").onclick = () => {
    state.writingIndex = (state.writingIndex + 1) % list.length;
    state.writingDraft = "";
    state.writingChecked = false;
    state.writingShowSample = false;
    renderEnglishWritingTool(pane);
  };

  document.getElementById("checkWritingBtn").onclick = () => {
    state.writingChecked = true;
    renderEnglishWritingTool(pane);
  };

  document.getElementById("toggleSampleWritingBtn").onclick = () => {
    state.writingShowSample = !state.writingShowSample;
    renderEnglishWritingTool(pane);
  };

  document.getElementById("writingSampleSpeakBtn")?.addEventListener("click", () => {
    playSample(item.sampleAnswer, "en-US", state.listeningRate);
  });
}

// ============================================================
// 7. TẢI ĐỀ TIẾNG ANH & PHÂN TÍCH THEO TRÌNH ĐỘ ĐÃ CHỌN
// ============================================================
async function saveEnglishQuickDeck({ title, rawText, useAi }) {
  state.uploadBusy = true;
  state.uploadStatusMsg = useAi ? "AI đang nhận diện câu hỏi..." : "Đang tách đề cục bộ...";
  renderMainPane();

  try {
    let questions = [];
    let resolvedTitle = title.trim();

    if (useAi) {
      const res = await fetch("/api/ai/recognize-questions", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rawText })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Lỗi AI (${res.status})`);
      if (!resolvedTitle && data.suggestedTitle) resolvedTitle = data.suggestedTitle;

      const tplRes = await fetch("./data/form.json");
      const tplJson = await tplRes.json();
      const templates = tplJson.templates || [];
      const { buildQuestionFromRecognized } = await import("./recognized-builder.js");
      questions = (data.questions || []).map((item, i) =>
        buildQuestionFromRecognized(item, templates, i + 1)
      );
    } else {
      const tplRes = await fetch("./data/form.json");
      const tplJson = await tplRes.json();
      questions = parseTextToQuestions(rawText, tplJson.templates || []);

      // Nếu không khớp regex trắc nghiệm chuẩn, lưu thành 1 khối đọc/tự luận để vẫn phân tích được
      if (questions.length === 0) {
        const paragraphs = rawText
          .split(/\n\s*\n/)
          .map((p) => p.trim())
          .filter(Boolean);
        questions = paragraphs.map((p, idx) => ({
          id: idx + 1,
          type: "short_answer",
          render: {},
          prompt: p,
          options: [],
          answer: "",
          explanation: ""
        }));
      }
    }

    if (questions.length === 0) {
      throw new Error("Không trích xuất được câu hỏi hoặc đoạn văn nào từ nội dung trên.");
    }

    const deck = createDeck(
      resolvedTitle || "Đề Tiếng Anh mới",
      "Tiếng Anh",
      questions,
      "english"
    );

    const saved = await saveAccountDeck(deck);
    await fetchEnglishDecks();
    state.selectedDeckId = (saved.deck || deck).id;
    state.analyzerSource = "deck";
    state.showDeckUploader = false;
    state.quickRawText = "";
    state.quickDeckTitle = "";
    state.uploadStatusMsg = saved.authenticated
      ? "✓ Đã lưu bộ đề Tiếng Anh riêng vào tài khoản của bạn!"
      : "✓ Đã lưu tạm bộ đề (đăng nhập để đồng bộ lên tài khoản & Drive).";
  } catch (err) {
    state.uploadStatusMsg = "Lỗi: " + err.message;
  } finally {
    state.uploadBusy = false;
    renderCompactControlBar();
    renderEnglishModeTabs();
    renderMainPane();
  }
}

function renderEnglishAnalyzerTool(pane) {
  const { escapeHtml } = state.callbacks;

  const selectedDeck =
    state.accountDecks.find((d) => d.id === state.selectedDeckId) ||
    state.accountDecks[0] ||
    null;

  const deckOptionsHtml =
    state.accountDecks.length > 0
      ? state.accountDecks
          .map(
            (d) =>
              `<option value="${escapeHtml(d.id)}" ${selectedDeck && d.id === selectedDeck.id ? "selected" : ""}>${escapeHtml(d.title)} (${(d.questions || []).length} câu)</option>`
          )
          .join("")
      : `<option value="">Chưa có bộ đề Tiếng Anh nào trong tài khoản</option>`;

  const uploaderHtml = state.showDeckUploader
    ? `
      <div class="en-uploader-box">
        <div class="en-nb-header" style="margin-bottom:8px;">
          <strong><i class="ri-upload-2-line"></i> Tải đề Tiếng Anh vào thư viện riêng của tài khoản</strong>
          <button type="button" id="closeQuickUploadBtn" class="en-icon-btn"><i class="ri-close-line"></i></button>
        </div>
        <p class="en-muted" style="margin:0 0 8px;">Đề tải lên tại đây được gắn môn <strong>Tiếng Anh</strong> và đồng bộ chung với mục Thư viện đề của riêng bạn.</p>
        <input type="file" id="enQuickFileInput" accept=".txt,.docx,.md" style="margin-bottom:8px;">
        <input type="text" id="enQuickDeckTitle" placeholder="Tên bộ đề (VD: Đọc hiểu IELTS Test 1)..." value="${escapeHtml(state.quickDeckTitle)}" style="margin-bottom:8px;">
        <textarea id="enQuickRawInput" rows="5" placeholder="Dán đề trắc nghiệm hoặc đoạn văn Tiếng Anh tại đây...">${escapeHtml(state.quickRawText)}</textarea>
        <div class="en-fc-actions" style="margin-top:8px;">
          <button type="button" id="enQuickSaveFastBtn" ${state.uploadBusy ? "disabled" : ""}>
            <i class="ri-save-line"></i> Lưu nhanh &amp; Phân tích
          </button>
          <button type="button" id="enQuickSaveAiBtn" class="ghost" ${state.uploadBusy ? "disabled" : ""}>
            <i class="ri-sparkling-2-line"></i> Nhận diện bằng AI rồi lưu
          </button>
        </div>
        ${state.uploadStatusMsg ? `<p class="en-feedback-msg" style="margin-top:8px;">${escapeHtml(state.uploadStatusMsg)}</p>` : ""}
      </div>
    `
    : "";

  let blocks = [];
  if (state.analyzerSource === "text") {
    blocks = state.analyzerQuickText
      .split(/\n\s*\n/)
      .map((p) => p.trim())
      .filter(Boolean)
      .map((p, i) => ({
        index: i + 1,
        type: "passage",
        prompt: p,
        options: [],
        answer: "",
        explanation: "",
        combinedText: p
      }));
  } else if (selectedDeck) {
    blocks = extractDeckQuestionBlocks(selectedDeck);
  }

  let analysisHtml = "";
  if (state.analyzerSource === "text" && blocks.length === 0) {
    analysisHtml = `<p class="en-muted">Dán đoạn văn hoặc vài câu đề Tiếng Anh ở ô trên rồi bấm <strong>Phân tích ngay</strong>.</p>`;
  } else if (state.analyzerSource === "deck" && !selectedDeck) {
    analysisHtml = `
      <div class="en-side-empty" style="margin-top:12px;">
        <strong>Chưa có bộ đề Tiếng Anh nào trong tài khoản của bạn</strong>
        <p class="en-muted" style="margin:6px 0 12px;">Bấm <strong>+ Tải đề Tiếng Anh lên</strong> ở trên (hoặc thêm ở trang chủ và phân loại môn Tiếng Anh) để bắt đầu phân tích.</p>
        <button type="button" id="openUploaderEmptyBtn"><i class="ri-upload-cloud-2-line"></i> Tải đề lên ngay</button>
      </div>
    `;
  } else {
    const report = analyzeEnglishContent({
      blocks,
      targetLevel: state.activeLevel,
      bankVocab: state.bankData?.exercises?.en_vocab || [],
      userVocab: state.userVocab
    });

    const toneClass = `is-${report.stats.fitTone}`;
    const chalHtml =
      report.challengingWords.length > 0
        ? report.challengingWords
            .map(
              (w) => `
          <button type="button" class="en-an-word-chip" data-an-word="${escapeHtml(w.word)}" data-an-ctx="${escapeHtml(w.context)}" title="Bấm để tra & lưu từ '${escapeHtml(w.word)}'">
            <strong>${escapeHtml(w.word)}</strong>
            <span>${escapeHtml(w.level)}</span>
          </button>
        `
            )
            .join("")
        : `<span class="en-muted">Không phát hiện từ vựng nào vượt mức ${escapeHtml(LEVEL_LABELS[state.activeLevel] || state.activeLevel)}.</span>`;

    const blocksHtml = report.annotatedBlocks
      .map((blk) => {
        const optsHtml =
          blk.options.length > 0
            ? `<ul class="en-an-opts">${blk.options
                .map((o, oIdx) => {
                  const letter = String.fromCharCode(65 + oIdx);
                  return `<li class="en-context-source"><strong>${letter}.</strong> ${renderClickableWords(o, report.classifyToken)}</li>`;
                })
                .join("")}</ul>`
            : "";

        const grammarHtml =
          state.showGrammarHints && blk.grammarNotes.length > 0
            ? `<div class="en-grammar-notes">
                 ${blk.grammarNotes
                   .map(
                     (g) => `<span class="en-grammar-pill" title="${escapeHtml(g.hint)}"><i class="ri-sparkling-line"></i> ${escapeHtml(g.label)}: ${escapeHtml(g.hint)}</span>`
                   )
                   .join("")}
               </div>`
            : "";

        return `
          <div class="en-an-block">
            <div class="en-an-block-head">
              <span class="chip">Mục ${blk.index}</span>
              ${blk.answer ? `<span class="en-muted">Đáp án: <strong>${escapeHtml(blk.answer)}</strong></span>` : ""}
            </div>
            <p class="en-an-prompt en-context-source">${renderClickableWords(blk.prompt, report.classifyToken)}</p>
            ${optsHtml}
            ${grammarHtml}
          </div>
        `;
      })
      .join("");

    analysisHtml = `
      <div class="en-an-summary ${toneClass}">
        <div class="en-an-summary-top">
          <div>
            <span class="en-an-fit-badge">${escapeHtml(report.stats.fitLabel)}</span>
            <p style="margin:6px 0 0;font-size:.9rem;">${escapeHtml(report.stats.fitDesc)}</p>
          </div>
          ${
            selectedDeck && state.analyzerSource === "deck"
              ? `<div style="display:flex;gap:6px;flex-wrap:wrap;">
                   <button type="button" id="studyAnalyzedDeckBtn"><i class="ri-play-circle-line"></i> Làm bài thi</button>
                   <button type="button" id="deleteAnalyzedDeckBtn" class="en-icon-btn danger" title="Xóa bộ đề này"><i class="ri-delete-bin-line"></i></button>
                 </div>`
              : ""
          }
        </div>

        <div class="en-an-metrics">
          <div><strong>${report.stats.blockCount}</strong><span>Câu / Đoạn</span></div>
          <div><strong>${report.stats.uniqueContentWords}</strong><span>Từ nội dung</span></div>
          <div><strong>${report.stats.levelCounts["A1-A2"]}</strong><span>Cơ bản (A1–A2)</span></div>
          <div><strong>${report.stats.levelCounts["B1-B2"]}</strong><span>Trung cấp (B1–B2)</span></div>
          <div><strong>${report.stats.levelCounts["B2+"]}</strong><span>Nâng cao (B2+)</span></div>
        </div>
      </div>

      <div class="en-an-section">
        <div class="en-nb-header" style="margin-bottom:8px;">
          <strong><i class="ri-focus-2-line"></i> Từ vựng đáng chú ý theo trình độ ${escapeHtml(LEVEL_LABELS[state.activeLevel] || state.activeLevel)}</strong>
          <small class="en-muted">Bấm từ để tra nghĩa ở cột phải</small>
        </div>
        <div class="en-an-word-cloud">${chalHtml}</div>
      </div>

      <div class="en-an-section">
        <div class="en-nb-header" style="margin-bottom:10px;">
          <strong><i class="ri-mark-pen-line"></i> Văn bản đề kèm chú thích</strong>
          <label class="en-pref-check" style="font-size:.82rem;">
            <input type="checkbox" id="toggleGrammarNotesChk" ${state.showGrammarHints ? "checked" : ""}>
            <span>Hiện chú thích ngữ pháp</span>
          </label>
        </div>
        <div class="en-an-legend">
          <span class="is-hard">■ Từ vượt trình độ / cần chú ý</span>
          <span class="is-learning">■ Đang ôn trong Sổ tay</span>
          <span class="is-mastered">■ Đã thuộc</span>
        </div>
        <div class="en-an-blocks">${blocksHtml}</div>
      </div>
    `;
  }

  pane.innerHTML = `
    <div class="en-tool-topbar">
      <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
        <button type="button" class="en-nb-tab ${state.analyzerSource === "deck" ? "active" : ""}" data-ansrc="deck">
          <i class="ri-folder-user-line"></i> Đề của tài khoản (${state.accountDecks.length})
        </button>
        <button type="button" class="en-nb-tab ${state.analyzerSource === "text" ? "active" : ""}" data-ansrc="text">
          <i class="ri-file-text-line"></i> Dán nhanh văn bản
        </button>
      </div>
      <button type="button" id="toggleQuickUploadBtn" class="${state.showDeckUploader ? "" : "ghost"}">
        <i class="ri-upload-cloud-2-line"></i> + Tải đề Tiếng Anh lên
      </button>
    </div>

    ${uploaderHtml}

    ${
      state.analyzerSource === "deck"
        ? `<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:12px;">
             <select id="enAnalyzerDeckSelect" style="flex:1;min-width:220px;">${deckOptionsHtml}</select>
           </div>`
        : `<div style="margin-bottom:12px;">
             <textarea id="enAnalyzerQuickText" rows="4" placeholder="Dán một đoạn văn hoặc câu hỏi Tiếng Anh bất kỳ để phân tích ngay theo trình độ ${escapeHtml(LEVEL_LABELS[state.activeLevel] || state.activeLevel)}...">${escapeHtml(state.analyzerQuickText)}</textarea>
             <button type="button" id="runQuickTextAnalyzeBtn" style="margin-top:6px;"><i class="ri-sparkling-line"></i> Phân tích ngay</button>
           </div>`
    }

    ${analysisHtml}
  `;

  bindClickableWordEvents(pane);

  pane.querySelectorAll("[data-ansrc]").forEach((btn) => {
    btn.onclick = () => {
      state.analyzerSource = btn.dataset.ansrc;
      renderEnglishAnalyzerTool(pane);
    };
  });

  document.getElementById("toggleQuickUploadBtn").onclick = () => {
    state.showDeckUploader = !state.showDeckUploader;
    renderEnglishAnalyzerTool(pane);
  };
  document.getElementById("closeQuickUploadBtn")?.addEventListener("click", () => {
    state.showDeckUploader = false;
    renderEnglishAnalyzerTool(pane);
  });
  document.getElementById("openUploaderEmptyBtn")?.addEventListener("click", () => {
    state.showDeckUploader = true;
    renderEnglishAnalyzerTool(pane);
  });

  document.getElementById("enAnalyzerDeckSelect")?.addEventListener("change", (e) => {
    state.selectedDeckId = e.target.value;
    renderEnglishAnalyzerTool(pane);
  });

  const quickTextEl = document.getElementById("enAnalyzerQuickText");
  quickTextEl?.addEventListener("input", () => {
    state.analyzerQuickText = quickTextEl.value;
  });
  document.getElementById("runQuickTextAnalyzeBtn")?.addEventListener("click", () => {
    renderEnglishAnalyzerTool(pane);
  });

  // Upload nhanh file .txt/.docx
  const fileIn = document.getElementById("enQuickFileInput");
  fileIn?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = file.name.toLowerCase().endsWith(".docx")
        ? await extractDocxText(file)
        : await file.text();
      state.quickRawText = text;
      if (!state.quickDeckTitle) {
        state.quickDeckTitle = file.name.replace(/\.[^.]+$/, "");
      }
      renderEnglishAnalyzerTool(pane);
    } catch (err) {
      state.uploadStatusMsg = "Không đọc được tệp: " + err.message;
      renderEnglishAnalyzerTool(pane);
    }
  });

  const titleIn = document.getElementById("enQuickDeckTitle");
  const rawIn = document.getElementById("enQuickRawInput");
  titleIn?.addEventListener("input", () => { state.quickDeckTitle = titleIn.value; });
  rawIn?.addEventListener("input", () => { state.quickRawText = rawIn.value; });

  document.getElementById("enQuickSaveFastBtn")?.addEventListener("click", () => {
    if (!state.quickRawText.trim()) {
      state.uploadStatusMsg = "Vui lòng chọn tệp hoặc dán nội dung đề trước.";
      renderEnglishAnalyzerTool(pane);
      return;
    }
    saveEnglishQuickDeck({ title: state.quickDeckTitle, rawText: state.quickRawText, useAi: false });
  });

  document.getElementById("enQuickSaveAiBtn")?.addEventListener("click", () => {
    if (!state.quickRawText.trim()) {
      state.uploadStatusMsg = "Vui lòng chọn tệp hoặc dán nội dung đề trước.";
      renderEnglishAnalyzerTool(pane);
      return;
    }
    saveEnglishQuickDeck({ title: state.quickDeckTitle, rawText: state.quickRawText, useAi: true });
  });

  pane.querySelectorAll("[data-an-word]").forEach((btn) => {
    btn.onclick = () => {
      lookupWord(btn.dataset.anWord, { contextSentence: btn.dataset.anCtx || "" });
    };
  });

  document.getElementById("toggleGrammarNotesChk")?.addEventListener("change", (e) => {
    state.showGrammarHints = e.target.checked;
    renderEnglishAnalyzerTool(pane);
  });

  document.getElementById("studyAnalyzedDeckBtn")?.addEventListener("click", () => {
    if (!selectedDeck) return;
    setActiveDeck(selectedDeck);
    window.location.href = "./study.html";
  });

  document.getElementById("deleteAnalyzedDeckBtn")?.addEventListener("click", async () => {
    if (!selectedDeck) return;
    if (!confirm(`Xóa bộ đề "${selectedDeck.title}" khỏi tài khoản của bạn?`)) return;
    await deleteAccountDeck(selectedDeck.id);
    await fetchEnglishDecks();
    renderCompactControlBar();
    renderEnglishModeTabs();
    renderEnglishAnalyzerTool(pane);
  });
}
