// ============================================================
// MODULE TIẾNG ANH: TỪ VỰNG (HỌC & ÔN) + 4 KỸ NĂNG (NGHE · NÓI · ĐỌC · VIẾT)
// ============================================================

let state = {
  subject: null,
  bankData: null,
  optionTabs: null,
  toolContainer: null,
  controlBar: null,
  callbacks: null,

  hasStarted: false,
  showSettingsPanel: false,
  autoSpeak: false,
  listeningRate: 1.0, // Chỉ dùng trong các phần có nghe

  activeLevel: "ALL",
  activeHubId: "en_vocab_hub", // "en_vocab_hub" | "en_skills_hub"
  subModes: {
    en_vocab_hub: "learn",      // "learn" | "review"
    en_skills_hub: "dictation"  // "dictation" | "speaking" | "reading" | "writing"
  },

  userVocab: [],
  isAuthenticated: true,
  isLoadingVocab: false,

  lookupResult: null,
  lookupLoading: false,
  lookupError: "",
  lookupExpanded: false,
  lookupActivePos: "ALL",
  showNotebookDrawer: false,
  notebookFilter: "ALL",

  learnIndex: 0,
  learnFlipped: false,

  reviewMode: "flashcard", // "flashcard" | "quiz"
  reviewFilter: "DUE",     // "DUE" | "ALL" | "LEVEL"
  reviewIndex: 0,
  reviewFlipped: false,

  dictationIndex: 0,
  speakingIndex: 0,

  readingIndex: 0,
  readingAnswers: {},
  readingSubmitted: false,

  writingIndex: 0,
  writingDraft: "",
  writingChecked: false,
  writingShowSample: false
};

const LEVEL_LABELS = {
  ALL: "Tất cả trình độ",
  "A1-A2": "Cơ bản (A1–A2)",
  "B1-B2": "Trung cấp (B1–B2)",
  "B2+": "Nâng cao (B2 trở lên)"
};

const LEVEL_DESCS = {
  ALL: "Toàn bộ kho từ vựng và bài luyện 4 kỹ năng",
  "A1-A2": "Từ vựng & mẫu câu giao tiếp nền tảng",
  "B1-B2": "Từ vựng học thuật, công việc & diễn đạt trung cao",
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

const HUB_LIST = [
  {
    id: "en_vocab_hub",
    label: "Từ vựng (Học & Ôn)",
    icon: "ri-book-open-line",
    desc: "Gồm 2 phần: Học từ vựng mới (Flashcard) & Ôn lại từ đã lưu"
  },
  {
    id: "en_skills_hub",
    label: "4 Kỹ năng (Nghe · Nói · Đọc · Viết)",
    icon: "ri-apps-2-line",
    desc: "Gồm 4 phần: Nghe chép chính tả, Phát âm (Micro), Đọc hiểu & Luyện viết"
  }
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

export function isEnglishOption(optionId) {
  return [
    "en_vocab_hub",
    "en_skills_hub",
    "en_vocab_learn",
    "en_vocab_review",
    "en_dictation",
    "en_speaking",
    "en_reading",
    "en_writing"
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
  state.hasStarted = false;
  state.showSettingsPanel = false;
  state.showNotebookDrawer = false;
  state.lookupResult = null;
  state.lookupError = "";
  state.lookupExpanded = false;
}

function hideEmptySiblingCards() {
  const workspace = document.getElementById("practiceWorkspaceView");
  if (!workspace) return;
  workspace.querySelectorAll(".card").forEach(el => {
    if (el.id !== "toolContainer" && el.innerHTML.trim() === "") {
      el.style.display = "none";
    }
  });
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

function findUserVocabEntry(word) {
  const norm = String(word || "").trim().toLowerCase();
  return state.userVocab.find(item => item.word === norm) || null;
}

function filterByActiveLevel(list) {
  if (!Array.isArray(list)) return [];
  if (state.activeLevel === "ALL") return list;
  return list.filter(item => (item.level || "A1-A2") === state.activeLevel);
}

function countLevelItems(levelId) {
  const vocabList = state.bankData?.exercises?.en_vocab || [];
  const dicList = state.bankData?.exercises?.en_dictation || [];
  const spkList = state.bankData?.exercises?.en_speaking || [];
  const readList = state.bankData?.exercises?.en_reading || [];
  const writeList = state.bankData?.exercises?.en_writing || [];

  const match = (arr) =>
    levelId === "ALL" ? arr.length : arr.filter(i => (i.level || "A1-A2") === levelId).length;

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

function renderClickableWords(sentence) {
  const { escapeHtml } = state.callbacks;
  return String(sentence || "")
    .split(/([A-Za-z]+(?:['-][A-Za-z]+)*)/g)
    .map(part => {
      if (/^[A-Za-z]+(?:['-][A-Za-z]+)*$/.test(part)) {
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
  container.querySelectorAll("[data-lookup-word]").forEach(el => {
    el.addEventListener("click", (e) => {
      e.stopPropagation();
      const word = el.dataset.lookupWord;
      if (word) {
        const contextSentence = extractContextSentence(el);
        const input = document.getElementById("enDictSearchInput");
        if (input) input.value = word;
        lookupWord(word, { scrollIntoView: true, contextSentence });
      }
    });
  });
}

// Bộ chọn tốc độ nhỏ gọn đặt riêng bên trong các phần có nghe
function renderInlineSpeedControl() {
  const pills = SPEED_OPTIONS.map(sp => `
    <button type="button" class="en-speed-pill ${state.listeningRate === sp.rate ? "active" : ""}" data-audio-rate="${sp.rate}">
      ${sp.label}
    </button>
  `).join("");

  return `
    <div class="en-inline-speed" title="Chỉnh tốc độ phát âm thanh">
      <span>Tốc độ:</span>
      ${pills}
    </div>
  `;
}

function bindInlineSpeedControl() {
  state.toolContainer.querySelectorAll("[data-audio-rate]").forEach(btn => {
    btn.onclick = () => {
      state.listeningRate = Number(btn.dataset.audioRate);
      renderActiveEnglishHub();
    };
  });
}

function mapTargetOption(targetOptionId, targetExerciseIdx) {
  if (!targetOptionId) return;
  if (targetOptionId === "en_vocab_learn" || targetOptionId === "en_vocab" || targetOptionId === "en_vocab_hub") {
    state.activeHubId = "en_vocab_hub";
    state.subModes.en_vocab_hub = "learn";
    state.learnIndex = targetExerciseIdx;
  } else if (targetOptionId === "en_vocab_review") {
    state.activeHubId = "en_vocab_hub";
    state.subModes.en_vocab_hub = "review";
  } else if (targetOptionId === "en_dictation" || targetOptionId === "en_skills_hub") {
    state.activeHubId = "en_skills_hub";
    state.subModes.en_skills_hub = "dictation";
    state.dictationIndex = targetExerciseIdx;
  } else if (targetOptionId === "en_speaking") {
    state.activeHubId = "en_skills_hub";
    state.subModes.en_skills_hub = "speaking";
    state.speakingIndex = targetExerciseIdx;
  } else if (targetOptionId === "en_reading") {
    state.activeHubId = "en_skills_hub";
    state.subModes.en_skills_hub = "reading";
    state.readingIndex = targetExerciseIdx;
  } else if (targetOptionId === "en_writing") {
    state.activeHubId = "en_skills_hub";
    state.subModes.en_skills_hub = "writing";
    state.writingIndex = targetExerciseIdx;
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

  state.activeLevel = "ALL";
  state.activeHubId = "en_vocab_hub";
  state.subModes = {
    en_vocab_hub: "learn",
    en_skills_hub: "dictation"
  };

  state.hasStarted = Boolean(targetOptionId);
  state.showSettingsPanel = false;
  state.learnIndex = 0;
  state.learnFlipped = false;
  state.reviewIndex = 0;
  state.reviewFlipped = false;
  state.dictationIndex = 0;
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
  state.showNotebookDrawer = false;

  if (targetOptionId) {
    mapTargetOption(targetOptionId, targetExerciseIdx);
  }

  hideEmptySiblingCards();
  await fetchUserVocab();
  renderWorkspaceView();
}

function renderWorkspaceView() {
  hideEmptySiblingCards();
  if (!state.hasStarted) {
    renderPreStudySetup();
    return;
  }

  if (state.optionTabs) state.optionTabs.style.display = "flex";
  renderCompactControlBar();
  renderEnglishHubTabs();
  renderActiveEnglishHub();
}

// ============================================================
// 1B. MÀN HÌNH CHỌN TRƯỚC KHI VÀO HỌC (GỌN, KHÔNG CÓ THANH TỐC ĐỘ)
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

  const levels = state.subject.levels || [
    { id: "ALL", label: "Tất cả trình độ" },
    { id: "A1-A2", label: "Cơ bản (A1–A2)" },
    { id: "B1-B2", label: "Trung cấp (B1–B2)" },
    { id: "B2+", label: "Nâng cao (B2 trở lên)" }
  ];

  const dueCount = state.userVocab.filter(w => w.status !== "mastered").length;

  const levelCardsHtml = levels.map(lv => {
    const counts = countLevelItems(lv.id);
    const active = state.activeLevel === lv.id;
    return `
      <button type="button" class="en-setup-choice ${active ? "active" : ""}" data-setup-level="${escapeHtml(lv.id)}">
        <div class="en-setup-choice-top">
          <strong>${escapeHtml(lv.label)}</strong>
          <span class="en-setup-check"><i class="${active ? "ri-checkbox-circle-fill" : "ri-checkbox-blank-circle-line"}"></i></span>
        </div>
        <p>${escapeHtml(LEVEL_DESCS[lv.id] || "")}</p>
        <small>${counts.vocab} từ vựng • ${counts.skills} bài luyện 4 kỹ năng</small>
      </button>
    `;
  }).join("");

  const hubCardsHtml = HUB_LIST.map(hub => {
    const active = state.activeHubId === hub.id;
    const extraTag = hub.id === "en_vocab_hub" && dueCount > 0
      ? `<span class="en-setup-tag">${dueCount} từ cần ôn</span>`
      : "";
    return `
      <button type="button" class="en-setup-choice ${active ? "active" : ""}" data-setup-hub="${escapeHtml(hub.id)}">
        <div class="en-setup-choice-top">
          <strong><i class="${hub.icon}"></i> ${escapeHtml(hub.label)}</strong>
          ${extraTag}
        </div>
        <p>${escapeHtml(hub.desc)}</p>
      </button>
    `;
  }).join("");

  const authNoticeHtml = !state.isAuthenticated
    ? `<div class="en-auth-banner" style="margin-bottom:14px;">
         <span><i class="ri-information-line"></i> Chưa đăng nhập — bạn vẫn có thể học thử, đăng nhập để lưu từ vựng vào tài khoản.</span>
         <a href="./account/login.html?redirect=${encodeURIComponent(window.location.href)}" class="en-mini-link">Đăng nhập →</a>
       </div>`
    : "";

  const selectedHubObj = HUB_LIST.find(h => h.id === state.activeHubId) || HUB_LIST[0];

  state.toolContainer.innerHTML = `
    <div class="en-setup-wrap">
      ${authNoticeHtml}
      <div class="en-setup-header">
        <div>
          <h3 style="margin:0;">Thiết lập buổi học</h3>
          <p class="en-muted" style="margin:4px 0 0;">Chọn trình độ và nội dung muốn luyện tập trước khi bắt đầu.</p>
        </div>
        <button type="button" id="setupOpenNotebookBtn" class="en-notebook-btn ${state.showNotebookDrawer ? "active" : ""}">
          <i class="ri-bookmark-3-line"></i> Sổ tay đã lưu (${state.userVocab.length})
        </button>
      </div>

      <div id="enNotebookDrawer"></div>

      <div class="en-setup-section">
        <div class="en-setup-step-title">1. Chọn trình độ học</div>
        <div class="en-setup-grid">${levelCardsHtml}</div>
      </div>

      <div class="en-setup-section">
        <div class="en-setup-step-title">2. Chọn phần học bắt đầu</div>
        <div class="en-setup-grid is-two">${hubCardsHtml}</div>
      </div>

      <div class="en-setup-section en-setup-prefs">
        <label class="en-pref-check">
          <input type="checkbox" id="setupAutoSpeakChk" ${state.autoSpeak ? "checked" : ""}>
          <span>Tự động đọc phát âm khi mở thẻ từ vựng mới</span>
        </label>
      </div>

      <div class="en-setup-footer">
        <span class="en-muted">
          Đã chọn: <strong>${escapeHtml(LEVEL_LABELS[state.activeLevel] || state.activeLevel)}</strong> • <strong>${escapeHtml(selectedHubObj.label)}</strong>
        </span>
        <button type="button" id="startEnglishSessionBtn" class="en-start-btn">
          Bắt đầu học ngay <i class="ri-arrow-right-line"></i>
        </button>
      </div>
    </div>
  `;

  renderNotebookDrawer();

  state.toolContainer.querySelectorAll("[data-setup-level]").forEach(btn => {
    btn.onclick = () => {
      state.activeLevel = btn.dataset.setupLevel;
      renderPreStudySetup();
    };
  });

  state.toolContainer.querySelectorAll("[data-setup-hub]").forEach(btn => {
    btn.onclick = () => {
      state.activeHubId = btn.dataset.setupHub;
      renderPreStudySetup();
    };
  });

  document.getElementById("setupAutoSpeakChk").onchange = (e) => {
    state.autoSpeak = e.target.checked;
  };

  document.getElementById("setupOpenNotebookBtn").onclick = () => {
    state.showNotebookDrawer = !state.showNotebookDrawer;
    renderPreStudySetup();
  };

  document.getElementById("startEnglishSessionBtn").onclick = () => {
    state.hasStarted = true;
    state.showNotebookDrawer = false;
    state.showSettingsPanel = false;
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
    state.writingShowSample = false;
    renderWorkspaceView();
  };
}

// ============================================================
// 2. THANH 2 NHÓM CHÍNH + THANH CÀI ĐẶT THU GỌN
// ============================================================
function renderEnglishHubTabs() {
  const { escapeHtml } = state.callbacks;
  const dueCount = state.userVocab.filter(w => w.status !== "mastered").length;

  state.optionTabs.innerHTML = "";
  HUB_LIST.forEach(hub => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "option-btn" + (hub.id === state.activeHubId ? " active" : "");
    const badge = hub.id === "en_vocab_hub" && dueCount > 0
      ? ` <span class="en-tab-count">${dueCount} cần ôn</span>`
      : "";
    btn.innerHTML = `<i class="${hub.icon}"></i> ${escapeHtml(hub.label)}${badge}`;
    btn.onclick = () => {
      state.activeHubId = hub.id;
      state.learnFlipped = false;
      state.reviewFlipped = false;
      renderEnglishHubTabs();
      renderActiveEnglishHub();
    };
    state.optionTabs.appendChild(btn);
  });
}

function renderCompactControlBar() {
  if (!state.controlBar) return;
  const { escapeHtml } = state.callbacks;

  const authNoticeHtml = !state.isAuthenticated
    ? `<div class="en-auth-banner">
         <span><i class="ri-information-line"></i> Bạn chưa đăng nhập — hãy đăng nhập để lưu từ vựng và tiến độ ôn tập vào tài khoản.</span>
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
            <i class="ri-bar-chart-grouped-line"></i> ${escapeHtml(LEVEL_LABELS[state.activeLevel] || state.activeLevel)}
          </span>
          <button type="button" id="toggleSettingsBtn" class="en-settings-btn ${state.showSettingsPanel ? "active" : ""}">
            <i class="ri-settings-3-line"></i> Cài đặt
          </button>
        </div>

        <div class="en-dict-group">
          <div class="en-dict-search">
            <i class="ri-search-2-line"></i>
            <input type="text" id="enDictSearchInput" placeholder="Tra từ tiếng Anh (VD: play, comprehensive)..." value="${escapeHtml(state.lookupResult?.word || "")}">
            <button type="button" id="enDictSearchBtn">Tra từ</button>
          </div>
          <button type="button" id="toggleNotebookBtn" class="en-notebook-btn ${state.showNotebookDrawer ? "active" : ""}">
            <i class="ri-bookmark-3-line"></i> Sổ tay (${state.userVocab.length})
          </button>
        </div>
      </div>

      <div id="enSettingsDrawer"></div>
      <div id="enLookupBox"></div>
      <div id="enNotebookDrawer"></div>
    </div>
  `;

  document.getElementById("toggleSettingsBtn").onclick = () => {
    state.showSettingsPanel = !state.showSettingsPanel;
    if (state.showSettingsPanel) state.showNotebookDrawer = false;
    renderCompactControlBar();
  };

  const searchInput = document.getElementById("enDictSearchInput");
  const searchBtn = document.getElementById("enDictSearchBtn");
  const runSearch = () => {
    const q = searchInput.value.trim();
    if (q) {
      lookupWord(q, { scrollIntoView: false, contextSentence: "" });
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

  // Xóa trống từ trong ô tìm kiếm -> tự động ẩn kết quả tra từ
  searchInput.addEventListener("input", () => {
    if (searchInput.value.trim() === "") {
      clearLookupState();
    }
  });

  document.getElementById("toggleNotebookBtn").onclick = () => {
    state.showNotebookDrawer = !state.showNotebookDrawer;
    if (state.showNotebookDrawer) state.showSettingsPanel = false;
    renderCompactControlBar();
  };

  renderSettingsDrawer();
  renderLookupBox();
  renderNotebookDrawer();
}

function clearLookupState() {
  state.lookupResult = null;
  state.lookupError = "";
  state.lookupLoading = false;
  state.lookupExpanded = false;
  state.lookupActivePos = "ALL";
  renderLookupBox();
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

  const levelPillsHtml = levels.map(lv => `
    <button type="button" class="en-level-btn ${state.activeLevel === lv.id ? "active" : ""}" data-cfg-level="${escapeHtml(lv.id)}">
      ${escapeHtml(lv.label)}
    </button>
  `).join("");

  drawer.innerHTML = `
    <div class="en-settings-panel">
      <div class="en-nb-header" style="margin-bottom:10px;">
        <strong><i class="ri-settings-3-line"></i> Tùy chỉnh buổi học</strong>
        <button type="button" id="backToSetupBtn" class="en-icon-btn">
          <i class="ri-arrow-left-up-line"></i> Về màn hình chọn ban đầu
        </button>
      </div>

      <div class="en-settings-row">
        <span class="en-control-label">Đổi trình độ học:</span>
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

  drawer.querySelectorAll("[data-cfg-level]").forEach(btn => {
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
      renderCompactControlBar();
      renderActiveEnglishHub();
    };
  });

  document.getElementById("cfgAutoSpeakChk").onchange = (e) => {
    state.autoSpeak = e.target.checked;
  };

  document.getElementById("backToSetupBtn").onclick = () => {
    state.hasStarted = false;
    state.showSettingsPanel = false;
    state.showNotebookDrawer = false;
    renderWorkspaceView();
  };
}

// ============================================================
// 3. TRA TỪ ĐIỂN (CƠ BẢN + NGỮ CẢNH + MORE ĐẦY ĐỦ) & SỔ TAY
// ============================================================
async function translateEnToVi(text) {
  const clean = String(text || "").trim();
  if (!clean) return "";
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 3800);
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
  const match = new RegExp(`(?:([a-z']+)[\\s,;"'“”(-]+)?\\b${escaped}\\b(?:[\\s,;"'”)-]+([a-z']+))?`, "i").exec(lowerSent);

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
    // Nếu ngay sau từ đó là một danh từ thông dụng thì từ đang xét thường là tính từ
    if (next && !["and", "or", "but", "in", "on", "at", "of", "for", "with", "to", "is", "are", "was", "were", "that", "which"].includes(next) && availablePosList.includes("adjective")) {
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
  const targetGroup = meanings.find(m => m.pos === preferredPos) || meanings[0];
  const defs = targetGroup.definitions || [];
  if (!defs.length) return null;

  if (!contextSentence) {
    return { pos: targetGroup.pos, ...defs[0] };
  }

  const contextTokens = new Set(
    contextSentence.toLowerCase().split(/[^a-z]+/).filter(t => t.length > 3)
  );

  let bestDef = defs[0];
  let bestScore = -1;
  defs.forEach((d, idx) => {
    const sampleWords = `${d.definition} ${d.example || ""}`.toLowerCase().split(/[^a-z]+/);
    let overlap = 0;
    sampleWords.forEach(w => {
      if (contextTokens.has(w)) overlap += 2;
    });
    // Ưu tiên nhẹ các nghĩa phổ biến đứng đầu nếu độ trùng từ ngang nhau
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

async function lookupWord(rawWord, { scrollIntoView = false, contextSentence = "" } = {}) {
  const cleanWord = String(rawWord || "").trim().toLowerCase().replace(/^[^a-z]+|[^a-z-]+$/gi, "");
  if (!cleanWord) {
    clearLookupState();
    return;
  }

  // Ghi đè từ cũ ngay lập tức (chỉ giữ 1 từ vừa tra)
  state.lookupLoading = true;
  state.lookupError = "";
  state.lookupExpanded = false;
  state.lookupActivePos = "ALL";
  renderLookupBox();

  if (scrollIntoView && state.controlBar) {
    state.controlBar.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  const savedItem = findUserVocabEntry(cleanWord);
  const bankItem = (state.bankData.exercises.en_vocab || []).find(
    v => v.word.toLowerCase() === cleanWord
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
          phonetic = entry.phonetic || (entry.phonetics || []).find(p => p.text)?.text || "";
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
          (m.synonyms || []).forEach(s => group.synonyms.add(s));
          (m.antonyms || []).forEach(a => group.antonyms.add(a));

          for (const d of m.definitions || []) {
            if (!d.definition) continue;
            if (!group.definitions.some(existing => existing.definition === d.definition)) {
              group.definitions.push({
                definition: d.definition,
                example: d.example || "",
                synonyms: d.synonyms || [],
                antonyms: d.antonyms || []
              });
            }
            (d.synonyms || []).forEach(s => group.synonyms.add(s));
            (d.antonyms || []).forEach(a => group.antonyms.add(a));
          }
        }
      }
    }
  } catch {
    // Bỏ qua nếu mất kết nối từ điển ngoài
  }

  const meanings = Array.from(meaningsMap.values()).map(g => ({
    pos: g.pos,
    definitions: g.definitions,
    synonyms: Array.from(g.synonyms).slice(0, 10),
    antonyms: Array.from(g.antonyms).slice(0, 8)
  }));

  // Lấy tối đa 3 nét nghĩa tiêu biểu trải đều qua các từ loại cho phần Cơ bản
  const basicHighlights = [];
  if (meanings.length > 0) {
    // Vòng 1: lấy định nghĩa đầu tiên của mỗi từ loại (tối đa 3 từ loại)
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
    // Vòng 2: nếu từ chỉ có 1 từ loại thì bổ sung thêm nét nghĩa thứ 2, thứ 3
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

  const availablePosList = meanings.map(m => m.pos);
  const contextPos = contextSentence
    ? inferContextualPos(cleanWord, contextSentence, availablePosList)
    : (savedItem?.pos || bankItem?.pos || availablePosList[0] || "");

  const contextDefObj = contextSentence
    ? selectBestDefinitionForContext(contextSentence, meanings, contextPos)
    : null;

  // Dịch song song nghĩa chung, nghĩa định nghĩa theo ngữ cảnh và câu ngữ cảnh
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
    basicHighlights.find(h => h.example)?.example ||
    "";

  const defaultMeaningInput = contextSentence
    ? (contextDefVi || generalVi || "")
    : (generalVi || "");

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
    state.lookupError = "Không tìm thấy từ trên từ điển trực tuyến, bạn có thể tự nhập nghĩa bên dưới để lưu vào sổ tay.";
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

  renderLookupBox();
}

function renderLookupBox() {
  const box = document.getElementById("enLookupBox");
  if (!box) return;
  const { escapeHtml } = state.callbacks;

  if (state.lookupLoading) {
    box.innerHTML = `<div class="en-lookup-card"><i class="ri-loader-4-line"></i> Đang tra cứu từ vựng...</div>`;
    return;
  }

  if (!state.lookupResult) {
    box.innerHTML = "";
    return;
  }

  const item = state.lookupResult;
  const saved = findUserVocabEntry(item.word);
  const statusInfo = saved ? STATUS_META[saved.status] : null;
  const hasMoreContent =
    item.meanings.length > 0 || Boolean(item.usAudio || item.ukAudio);

  // 1. Khối ngữ cảnh bài đang xem (chỉ hiện khi người dùng bấm từ trong bài học)
  const contextHtml = item.contextInfo
    ? `
      <div class="en-context-box">
        <div class="en-context-badge">
          <i class="ri-focus-3-line"></i> Trong ngữ cảnh bài đang xem
          ${item.contextInfo.pos ? `<span class="chip">${escapeHtml(formatPosLabel(item.contextInfo.pos))}</span>` : ""}
        </div>
        <p class="en-context-quote">"${escapeHtml(item.contextInfo.sentence)}"</p>
        ${item.contextInfo.sentenceVi ? `<p class="en-context-trans">↳ Dịch câu: <em>${escapeHtml(item.contextInfo.sentenceVi)}</em></p>` : ""}
        ${
          item.contextInfo.definitionVi || item.contextInfo.definitionEn
            ? `<p class="en-context-meaning">
                 <strong>Nghĩa theo ngữ cảnh:</strong>
                 ${item.contextInfo.definitionVi ? `<span>${escapeHtml(item.contextInfo.definitionVi)}</span>` : ""}
                 ${item.contextInfo.definitionEn ? `<small class="en-muted"> — ${escapeHtml(item.contextInfo.definitionEn)}</small>` : ""}
               </p>`
            : ""
        }
      </div>
    `
    : "";

  // 2. Khối nghĩa cơ bản (2-3 nét nghĩa chính trải đều các từ loại)
  const basicMeaningsHtml = item.basicHighlights.length > 0
    ? `
      <div class="en-basic-meanings">
        ${item.basicHighlights.map((h, idx) => `
          <div class="en-meaning-row" data-pick-basic="${idx}" title="Bấm để chọn từ loại và nghĩa này lưu vào sổ tay">
            <span class="chip">${escapeHtml(h.pos)}</span>
            <span class="en-meaning-text">${escapeHtml(h.definition)}</span>
          </div>
        `).join("")}
      </div>
    `
    : "";

  // 3. Khối mở rộng khi bấm nút "More"
  let morePanelHtml = "";
  if (state.lookupExpanded && hasMoreContent) {
    const posTabsHtml = item.meanings.length > 1
      ? `
        <div class="en-nb-filters" style="margin-bottom:10px;">
          <button type="button" class="en-nb-tab ${state.lookupActivePos === "ALL" ? "active" : ""}" data-lookup-pos="ALL">
            Tất cả từ loại (${item.meanings.length})
          </button>
          ${item.meanings.map(m => `
            <button type="button" class="en-nb-tab ${state.lookupActivePos === m.pos ? "active" : ""}" data-lookup-pos="${escapeHtml(m.pos)}">
              ${escapeHtml(formatPosLabel(m.pos))} (${m.definitions.length})
            </button>
          `).join("")}
        </div>
      `
      : "";

    const visibleGroups = state.lookupActivePos === "ALL"
      ? item.meanings
      : item.meanings.filter(m => m.pos === state.lookupActivePos);

    const groupsHtml = visibleGroups.map(g => {
      const defsHtml = g.definitions.map((d, dIdx) => `
        <li class="en-full-def-item" data-pick-full-pos="${escapeHtml(g.pos)}" data-pick-full-idx="${dIdx}" title="Bấm để dùng nét nghĩa này lưu vào sổ tay">
          <div>${escapeHtml(d.definition)}</div>
          ${d.example ? `<small class="en-muted"><em>VD: "${escapeHtml(d.example)}"</em></small>` : ""}
        </li>
      `).join("");

      const synHtml = g.synonyms.length > 0
        ? `<div class="en-rel-words">
             <small class="en-muted">Đồng nghĩa:</small>
             ${g.synonyms.map(s => `<button type="button" class="en-syn-chip" data-jump-word="${escapeHtml(s)}">${escapeHtml(s)}</button>`).join("")}
           </div>`
        : "";

      const antHtml = g.antonyms.length > 0
        ? `<div class="en-rel-words">
             <small class="en-muted">Trái nghĩa:</small>
             ${g.antonyms.map(a => `<button type="button" class="en-syn-chip is-ant" data-jump-word="${escapeHtml(a)}">${escapeHtml(a)}</button>`).join("")}
           </div>`
        : "";

      return `
        <div class="en-full-pos-group">
          <div class="en-full-pos-title"><strong>${escapeHtml(formatPosLabel(g.pos))}</strong></div>
          <ol class="en-full-def-list">${defsHtml}</ol>
          ${synHtml}
          ${antHtml}
        </div>
      `;
    }).join("");

    morePanelHtml = `
      <div class="en-more-panel">
        <div class="en-more-audio-row">
          <span class="en-control-label">Phát âm chi tiết:</span>
          <button type="button" id="lookupSpeakUsBtn" class="en-icon-btn"><i class="ri-volume-up-line"></i> Giọng US</button>
          <button type="button" id="lookupSpeakUkBtn" class="en-icon-btn"><i class="ri-volume-up-line"></i> Giọng UK</button>
          <button type="button" id="lookupSpeakSlowBtn" class="en-icon-btn"><i class="ri-speed-line"></i> Nghe chậm 0.75x</button>
        </div>
        ${posTabsHtml}
        <div class="en-full-groups-wrap">${groupsHtml}</div>
      </div>
    `;
  }

  box.innerHTML = `
    <div class="en-lookup-card">
      <div class="en-lookup-header">
        <div class="en-lookup-title">
          <strong>${escapeHtml(item.word)}</strong>
          ${item.phonetic ? `<span class="en-phonetic">${escapeHtml(item.phonetic)}</span>` : ""}
          ${item.selectedPos ? `<span class="chip">${escapeHtml(item.selectedPos)}</span>` : ""}
          <button type="button" id="lookupSpeakBtn" class="en-icon-btn" title="Nghe phát âm">
            <i class="ri-volume-up-line"></i>
          </button>
          ${statusInfo ? `<span class="en-status-pill" style="color:${statusInfo.color};background:${statusInfo.bg};border-color:${statusInfo.border};">${statusInfo.label}</span>` : ""}
        </div>

        <div style="display:flex;align-items:center;gap:6px;">
          ${
            hasMoreContent
              ? `<button type="button" id="toggleLookupMoreBtn" class="en-more-toggle-btn ${state.lookupExpanded ? "active" : ""}">
                   ${state.lookupExpanded ? `Thu gọn <i class="ri-arrow-up-s-line"></i>` : `More <i class="ri-arrow-down-s-line"></i>`}
                 </button>`
              : ""
          }
          <button type="button" id="closeLookupBtn" class="en-icon-btn" title="Đóng khung tra từ">
            <i class="ri-close-line"></i>
          </button>
        </div>
      </div>

      ${state.lookupError ? `<p class="en-warn-text">${escapeHtml(state.lookupError)}</p>` : ""}
      ${contextHtml}
      ${basicMeaningsHtml}
      ${morePanelHtml}

      <div class="en-lookup-edit-row">
        <label for="lookupMeaningInput"><strong>Nghĩa tiếng Việt / Ghi chú lưu sổ tay:</strong></label>
        <input type="text" id="lookupMeaningInput" placeholder="Nhập hoặc chỉnh sửa nghĩa tiếng Việt trước khi lưu..." value="${escapeHtml(item.meaning)}">
      </div>

      ${item.example ? `<p class="en-example-line"><em>Ví dụ: "${escapeHtml(item.example)}"</em></p>` : ""}

      <div class="en-lookup-actions">
        <button type="button" id="saveLookupWordBtn">
          <i class="ri-bookmark-add-line"></i> ${saved ? "Cập nhật từ đã lưu" : "Lưu vào sổ tay"}
        </button>
        <span id="lookupSaveFeedback" class="en-feedback-msg"></span>
      </div>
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
    renderLookupBox();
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

  // Chuyển tab từ loại trong phần More
  box.querySelectorAll("[data-lookup-pos]").forEach(btn => {
    btn.onclick = () => {
      state.lookupActivePos = btn.dataset.lookupPos;
      renderLookupBox();
    };
  });

  // Bấm vào từ đồng nghĩa / trái nghĩa để tra tiếp từ đó
  box.querySelectorAll("[data-jump-word]").forEach(btn => {
    btn.onclick = () => {
      const nextWord = btn.dataset.jumpWord;
      const input = document.getElementById("enDictSearchInput");
      if (input) input.value = nextWord;
      lookupWord(nextWord, { scrollIntoView: false, contextSentence: "" });
    };
  });

  // Bấm vào nét nghĩa cơ bản -> dịch & điền vào ô lưu sổ tay
  box.querySelectorAll("[data-pick-basic]").forEach(row => {
    row.onclick = async () => {
      const idx = Number(row.dataset.pickBasic);
      const chosen = item.basicHighlights[idx];
      if (!chosen) return;
      item.selectedPos = chosen.pos;
      if (chosen.example) item.example = chosen.example;
      const vi = await translateEnToVi(chosen.definition);
      item.meaning = vi || chosen.definition;
      renderLookupBox();
    };
  });

  // Bấm vào nét nghĩa chi tiết trong phần More -> dịch & điền vào ô lưu sổ tay
  box.querySelectorAll("[data-pick-full-pos]").forEach(li => {
    li.onclick = async () => {
      const posKey = li.dataset.pickFullPos;
      const dIdx = Number(li.dataset.pickFullIdx);
      const group = item.meanings.find(m => m.pos === posKey);
      const chosen = group?.definitions?.[dIdx];
      if (!chosen) return;
      item.selectedPos = posKey;
      if (chosen.example) item.example = chosen.example;
      const vi = await translateEnToVi(chosen.definition);
      item.meaning = vi || chosen.definition;
      renderLookupBox();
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
      feedback.textContent = "✓ Đã lưu vào tài khoản!";
      renderCompactControlBar();
      renderEnglishHubTabs();
      if (state.activeHubId === "en_vocab_hub") renderActiveEnglishHub();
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

function renderNotebookDrawer() {
  const drawer = document.getElementById("enNotebookDrawer");
  if (!drawer) return;
  if (!state.showNotebookDrawer) {
    drawer.innerHTML = "";
    return;
  }

  const { escapeHtml, playSample } = state.callbacks;

  if (!state.isAuthenticated) {
    drawer.innerHTML = `
      <div class="en-notebook-panel">
        <p style="margin:0;">Bạn cần <a href="./account/login.html?redirect=${encodeURIComponent(window.location.href)}">đăng nhập</a> để xem sổ tay từ vựng cá nhân.</p>
      </div>
    `;
    return;
  }

  const filtered = state.userVocab.filter(item => {
    if (state.notebookFilter === "ALL") return true;
    return item.status === state.notebookFilter;
  });

  const rowsHtml = filtered.length === 0
    ? `<p class="en-muted" style="margin:8px 0 0;">Chưa có từ vựng nào trong mục này.</p>`
    : filtered.map(w => {
        const st = STATUS_META[w.status] || STATUS_META.saved;
        return `
          <div class="en-nb-item">
            <div class="en-nb-main">
              <div class="en-nb-top">
                <strong>${escapeHtml(w.word)}</strong>
                ${w.phonetic ? `<span class="en-phonetic">${escapeHtml(w.phonetic)}</span>` : ""}
                <span class="en-status-pill" style="color:${st.color};background:${st.bg};border-color:${st.border};">${st.label}</span>
                <span class="chip">${escapeHtml(w.level)}</span>
              </div>
              <div class="en-nb-meaning">${escapeHtml(w.meaning || "(Chưa có nghĩa)")}</div>
            </div>
            <div class="en-nb-actions">
              <button type="button" class="en-icon-btn nb-speak-btn" data-word="${escapeHtml(w.word)}" title="Nghe phát âm">
                <i class="ri-volume-up-line"></i>
              </button>
              <button type="button" class="en-icon-btn danger nb-del-btn" data-id="${escapeHtml(w.id)}" title="Xóa khỏi sổ tay">
                <i class="ri-delete-bin-line"></i>
              </button>
            </div>
          </div>
        `;
      }).join("");

  drawer.innerHTML = `
    <div class="en-notebook-panel">
      <div class="en-nb-header">
        <strong><i class="ri-bookmark-3-line"></i> Sổ tay từ vựng của bạn (${state.userVocab.length} từ)</strong>
        <div class="en-nb-filters">
          <button type="button" class="en-nb-tab ${state.notebookFilter === "ALL" ? "active" : ""}" data-filter="ALL">Tất cả (${state.userVocab.length})</button>
          <button type="button" class="en-nb-tab ${state.notebookFilter === "saved" ? "active" : ""}" data-filter="saved">Mới lưu</button>
          <button type="button" class="en-nb-tab ${state.notebookFilter === "learned" ? "active" : ""}" data-filter="learned">Đang ôn</button>
          <button type="button" class="en-nb-tab ${state.notebookFilter === "mastered" ? "active" : ""}" data-filter="mastered">Đã thuộc</button>
        </div>
      </div>
      <div class="en-nb-list">${rowsHtml}</div>
    </div>
  `;

  drawer.querySelectorAll(".en-nb-tab").forEach(btn => {
    btn.onclick = () => {
      state.notebookFilter = btn.dataset.filter;
      renderNotebookDrawer();
    };
  });

  drawer.querySelectorAll(".nb-speak-btn").forEach(btn => {
    btn.onclick = () => playSample(btn.dataset.word, "en-US", 1.0);
  });

  drawer.querySelectorAll(".nb-del-btn").forEach(btn => {
    btn.onclick = async () => {
      await vocabApi(`/api/vocab/${encodeURIComponent(btn.dataset.id)}`, { method: "DELETE" });
      await fetchUserVocab();
      if (!state.hasStarted) {
        renderPreStudySetup();
      } else {
        renderCompactControlBar();
        renderEnglishHubTabs();
        if (state.activeHubId === "en_vocab_hub") renderActiveEnglishHub();
      }
    };
  });
}

// ============================================================
// 4. ĐIỀU PHỐI 2 NHÓM LỚN & CÁC TAB CON BÊN TRONG
// ============================================================
function renderSubModeSwitcher(hubId, tabs) {
  const { escapeHtml } = state.callbacks;
  const activeSub = state.subModes[hubId];
  const buttonsHtml = tabs.map(t => `
    <button type="button" class="en-submode-btn ${activeSub === t.id ? "active" : ""}" data-submode="${escapeHtml(t.id)}">
      <i class="${t.icon}"></i> ${escapeHtml(t.label)}
      ${t.badge ? `<span class="en-submode-badge">${escapeHtml(t.badge)}</span>` : ""}
    </button>
  `).join("");

  return `<div class="en-submode-bar">${buttonsHtml}</div>`;
}

function bindSubModeSwitcher(hubId) {
  state.toolContainer.querySelectorAll("[data-submode]").forEach(btn => {
    btn.onclick = () => {
      state.subModes[hubId] = btn.dataset.submode;
      state.learnFlipped = false;
      state.reviewFlipped = false;
      renderActiveEnglishHub();
    };
  });
}

function renderActiveEnglishHub() {
  state.callbacks.stopListening();

  // NHÓM 1: TỪ VỰNG (HỌC TỪ MỚI + ÔN TỪ ĐÃ LƯU)
  if (state.activeHubId === "en_vocab_hub") {
    const dueCount = state.userVocab.filter(w => w.status !== "mastered").length;
    const subHeader = renderSubModeSwitcher("en_vocab_hub", [
      { id: "learn", label: "Học từ vựng mới", icon: "ri-flashlight-line" },
      { id: "review", label: "Ôn từ đã lưu", icon: "ri-repeat-line", badge: dueCount > 0 ? String(dueCount) : "" }
    ]);

    if (state.subModes.en_vocab_hub === "review") {
      renderVocabReviewTool(subHeader);
    } else {
      renderVocabLearnTool(subHeader);
    }
    bindSubModeSwitcher("en_vocab_hub");
    return;
  }

  // NHÓM 2: 4 KỸ NĂNG (NGHE · NÓI · ĐỌC · VIẾT)
  if (state.activeHubId === "en_skills_hub") {
    const subHeader = renderSubModeSwitcher("en_skills_hub", [
      { id: "dictation", label: "Nghe chép chính tả", icon: "ri-headphone-line" },
      { id: "speaking", label: "Phát âm (Nói)", icon: "ri-mic-line" },
      { id: "reading", label: "Đọc hiểu (Reading)", icon: "ri-book-read-line" },
      { id: "writing", label: "Luyện viết (Writing)", icon: "ri-quill-pen-line" }
    ]);

    const currentSkill = state.subModes.en_skills_hub;
    if (currentSkill === "speaking") {
      renderEnglishSpeakingTool(subHeader);
    } else if (currentSkill === "reading") {
      renderEnglishReadingTool(subHeader);
    } else if (currentSkill === "writing") {
      renderEnglishWritingTool(subHeader);
    } else {
      renderEnglishDictationTool(subHeader);
    }
    bindSubModeSwitcher("en_skills_hub");
  }
}

// ============================================================
// 5A. TỪ VỰNG -> HỌC TỪ VỰNG MỚI
// ============================================================
function renderVocabLearnTool(subHeaderHtml) {
  const { escapeHtml, playSample } = state.callbacks;
  const list = filterByActiveLevel(state.bankData.exercises.en_vocab || []);

  if (list.length === 0) {
    state.toolContainer.innerHTML = `
      ${subHeaderHtml}
      <p class="en-muted">Chưa có bộ từ vựng mẫu cho trình độ <strong>${escapeHtml(LEVEL_LABELS[state.activeLevel] || state.activeLevel)}</strong>. Bạn có thể bấm nút <strong>Cài đặt</strong> phía trên để đổi trình độ hoặc dùng ô tra từ để thêm từ mới!</p>
    `;
    return;
  }

  if (state.learnIndex >= list.length) state.learnIndex = 0;
  const item = list[state.learnIndex];
  const saved = findUserVocabEntry(item.word);
  const st = saved ? STATUS_META[saved.status] : null;

  state.toolContainer.innerHTML = `
    ${subHeaderHtml}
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
        <i class="ri-bookmark-line"></i> ${saved ? "Đã lưu trong sổ tay" : "Lưu từ này"}
      </button>
      <button type="button" id="markLearnedBtn">
        <i class="ri-check-double-line"></i> ${saved && saved.status !== "saved" ? "Đã đưa vào mục ôn tập" : "Đánh dấu đã học"}
      </button>
    </div>
    <div id="learnActionMsg" class="en-feedback-msg" style="margin-top:8px;"></div>
  `;

  bindClickableWordEvents(state.toolContainer);

  document.getElementById("fcSpeakBtn").onclick = (e) => {
    e.stopPropagation();
    playSample(item.word, "en-US", 1.0);
  };

  const toggleFlip = () => {
    state.learnFlipped = !state.learnFlipped;
    renderActiveEnglishHub();
  };

  document.getElementById("vocabFlashcard").onclick = toggleFlip;
  document.getElementById("flipVocabBtn").onclick = toggleFlip;

  document.getElementById("prevVocabBtn").onclick = () => {
    state.learnIndex = (state.learnIndex - 1 + list.length) % list.length;
    state.learnFlipped = false;
    renderActiveEnglishHub();
    if (state.autoSpeak) playSample(list[state.learnIndex].word, "en-US", 1.0);
  };

  document.getElementById("nextVocabBtn").onclick = () => {
    state.learnIndex = (state.learnIndex + 1) % list.length;
    state.learnFlipped = false;
    renderActiveEnglishHub();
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
      renderCompactControlBar();
      renderEnglishHubTabs();
      renderActiveEnglishHub();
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
// 5B. TỪ VỰNG -> ÔN TỪ ĐÃ LƯU
// ============================================================
function renderVocabReviewTool(subHeaderHtml) {
  const { escapeHtml, playSample } = state.callbacks;

  if (!state.isAuthenticated) {
    state.toolContainer.innerHTML = `
      ${subHeaderHtml}
      <div style="text-align:center;padding:28px 12px;">
        <h3>Đăng nhập để ôn tập kho từ vựng của bạn</h3>
        <p class="en-muted" style="margin:8px 0 16px;">Mỗi tài khoản có sổ tay từ vựng riêng lưu trên cơ sở dữ liệu.</p>
        <a href="./account/login.html?redirect=${encodeURIComponent(window.location.href)}" class="btn">Đăng nhập ngay</a>
      </div>
    `;
    return;
  }

  let pool = [...state.userVocab];
  if (state.reviewFilter === "DUE") {
    pool = pool.filter(w => w.status !== "mastered");
  } else if (state.reviewFilter === "LEVEL" && state.activeLevel !== "ALL") {
    pool = pool.filter(w => w.level === state.activeLevel);
  }

  const filterBarHtml = `
    <div class="en-tool-topbar">
      <div style="display:flex;gap:6px;flex-wrap:wrap;">
        <button type="button" class="en-nb-tab ${state.reviewFilter === "DUE" ? "active" : ""}" data-rfilter="DUE">Cần ôn (${state.userVocab.filter(w => w.status !== "mastered").length})</button>
        <button type="button" class="en-nb-tab ${state.reviewFilter === "ALL" ? "active" : ""}" data-rfilter="ALL">Tất cả sổ tay (${state.userVocab.length})</button>
        <button type="button" class="en-nb-tab ${state.reviewFilter === "LEVEL" ? "active" : ""}" data-rfilter="LEVEL">Theo trình độ đang chọn</button>
      </div>
      <div style="display:flex;gap:6px;">
        <button type="button" class="en-nb-tab ${state.reviewMode === "flashcard" ? "active" : ""}" data-rmode="flashcard">
          <i class="ri-stack-line"></i> Lật thẻ nhớ
        </button>
        <button type="button" class="en-nb-tab ${state.reviewMode === "quiz" ? "active" : ""}" data-rmode="quiz">
          <i class="ri-edit-2-line"></i> Gõ lại từ
        </button>
      </div>
    </div>
  `;

  if (pool.length === 0) {
    state.toolContainer.innerHTML = `
      ${subHeaderHtml}
      ${filterBarHtml}
      <div style="text-align:center;padding:28px 12px;">
        <p class="en-muted">Chưa có từ vựng nào trong nhóm ôn tập này. Hãy chuyển sang tab <strong>Học từ vựng mới</strong> hoặc dùng ô <strong>Tra từ</strong> phía trên để lưu thêm từ mới!</p>
      </div>
    `;
    bindReviewHeaderEvents();
    return;
  }

  if (state.reviewIndex >= pool.length) state.reviewIndex = 0;
  const current = pool[state.reviewIndex];
  const st = STATUS_META[current.status] || STATUS_META.saved;

  if (state.reviewMode === "flashcard") {
    state.toolContainer.innerHTML = `
      ${subHeaderHtml}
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
                 ${current.example ? `<div class="en-fc-example"><p>"${escapeHtml(current.example)}"</p></div>` : ""}
               </div>`
        }
      </div>

      <div class="en-fc-actions">
        ${
          !state.reviewFlipped
            ? `<button type="button" id="revealReviewBtn"><i class="ri-eye-line"></i> Hiện đáp án để tự chấm</button>`
            : `<button type="button" id="forgotReviewBtn" class="ghost" style="border-color:#c93b2b;color:#c93b2b;">
                 <i class="ri-close-line"></i> Chưa nhớ (Ôn lại từ đầu)
               </button>
               <button type="button" id="rememberedReviewBtn">
                 <i class="ri-check-line"></i> Đã nhớ (+1 lần ôn)
               </button>`
        }
      </div>
    `;

    bindReviewHeaderEvents();
    document.getElementById("revSpeakBtn").onclick = () => playSample(current.word, "en-US", 1.0);
    document.getElementById("reviewCardBox").onclick = () => {
      state.reviewFlipped = !state.reviewFlipped;
      renderActiveEnglishHub();
    };
    document.getElementById("revealReviewBtn")?.addEventListener("click", () => {
      state.reviewFlipped = true;
      renderActiveEnglishHub();
    });
    document.getElementById("forgotReviewBtn")?.addEventListener("click", () => submitReviewResult(current.id, false, pool.length));
    document.getElementById("rememberedReviewBtn")?.addEventListener("click", () => submitReviewResult(current.id, true, pool.length));
    return;
  }

  state.toolContainer.innerHTML = `
    ${subHeaderHtml}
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

  bindReviewHeaderEvents();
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
    renderCompactControlBar();
    renderEnglishHubTabs();

    document.getElementById("nextQuizWordBtn").onclick = () => {
      state.reviewIndex = (state.reviewIndex + 1) % Math.max(1, pool.length);
      renderActiveEnglishHub();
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

function bindReviewHeaderEvents() {
  state.toolContainer.querySelectorAll("[data-rfilter]").forEach(btn => {
    btn.onclick = () => {
      state.reviewFilter = btn.dataset.rfilter;
      state.reviewIndex = 0;
      state.reviewFlipped = false;
      renderActiveEnglishHub();
    };
  });

  state.toolContainer.querySelectorAll("[data-rmode]").forEach(btn => {
    btn.onclick = () => {
      state.reviewMode = btn.dataset.rmode;
      state.reviewFlipped = false;
      renderActiveEnglishHub();
    };
  });
}

async function submitReviewResult(vocabId, remembered, currentPoolLen) {
  await vocabApi(`/api/vocab/${encodeURIComponent(vocabId)}/review`, {
    method: "PATCH",
    body: JSON.stringify({ remembered })
  });
  await fetchUserVocab();
  state.reviewFlipped = false;
  state.reviewIndex = (state.reviewIndex + 1) % Math.max(1, currentPoolLen);
  renderCompactControlBar();
  renderEnglishHubTabs();
  renderActiveEnglishHub();
}

// ============================================================
// 6A. 4 KỸ NĂNG -> NGHE & CHÉP CHÍNH TẢ (CÓ CHỈNH TỐC ĐỘ NGHE)
// ============================================================
function renderEnglishDictationTool(subHeaderHtml) {
  const { escapeHtml, playSample, showSpeechNotes, gradeSpeechText, renderDiffHtml } = state.callbacks;
  const list = filterByActiveLevel(state.bankData.exercises.en_dictation || []);

  if (list.length === 0) {
    state.toolContainer.innerHTML = `${subHeaderHtml}<p class="en-muted">Chưa có bài nghe cho trình độ này.</p>`;
    return;
  }

  if (state.dictationIndex >= list.length) state.dictationIndex = 0;
  const item = list[state.dictationIndex];

  state.toolContainer.innerHTML = `
    ${subHeaderHtml}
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
    <input type="text" id="dicInput" placeholder="Gõ lại chính xác câu bạn vừa nghe được...">
    <button id="checkDicBtn" style="margin-top:10px;"><i class="ri-check-line"></i> Kiểm tra chính tả</button>
    <div id="dicOut" style="margin-top:12px;"></div>
  `;

  bindInlineSpeedControl();
  showSpeechNotes(item.lang, false);
  document.getElementById("playNormBtn").onclick = () => playSample(item.text, item.lang, state.listeningRate);
  document.getElementById("nextDicBtn").onclick = () => {
    state.dictationIndex = (state.dictationIndex + 1) % list.length;
    renderActiveEnglishHub();
  };

  document.getElementById("checkDicBtn").onclick = () => {
    const userVal = document.getElementById("dicInput").value;
    const rep = gradeSpeechText(userVal, item.text);
    const out = document.getElementById("dicOut");

    out.innerHTML = `
      <p><strong>Độ chính xác: ${rep.accuracy}%</strong>${rep.isExact ? " 🎉 Chính xác hoàn toàn!" : ""}</p>
      <p style="margin-top:8px;"><strong>Bài của bạn:</strong></p>
      ${renderDiffHtml(rep, " ")}
      <p style="margin-top:8px;">
        <strong>Đáp án chuẩn</strong> <small class="en-muted">(bấm vào từ bất kỳ để tra &amp; lưu)</small>:
        <span class="en-context-source" style="display:block;margin-top:4px;font-size:1.02rem;">${renderClickableWords(item.text)}</span>
      </p>
    `;
    bindClickableWordEvents(out);
  };
}

// ============================================================
// 6B. 4 KỸ NĂNG -> PHÁT ÂM (MICRO)
// ============================================================
function renderEnglishSpeakingTool(subHeaderHtml) {
  const { escapeHtml, playSample, showSpeechNotes, listenSpeech, gradeSpeechText, renderDiffHtml } = state.callbacks;
  const list = filterByActiveLevel(state.bankData.exercises.en_speaking || []);

  if (list.length === 0) {
    state.toolContainer.innerHTML = `${subHeaderHtml}<p class="en-muted">Chưa có bài luyện phát âm cho trình độ này.</p>`;
    return;
  }

  if (state.speakingIndex >= list.length) state.speakingIndex = 0;
  const item = list[state.speakingIndex];

  state.toolContainer.innerHTML = `
    ${subHeaderHtml}
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;gap:8px;flex-wrap:wrap;">
      <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
        <span class="chip">${escapeHtml(LEVEL_LABELS[item.level] || item.level)}</span>
        <span class="chip">${escapeHtml(item.hint)} (${state.speakingIndex + 1}/${list.length})</span>
      </div>
      <button id="nextSpkBtn" class="ghost">Câu tiếp theo →</button>
    </div>
    <div style="font-size:1.12rem;padding:14px;background:#f8f9fc;border-radius:8px;border:1px dashed #aab1c0;">
      <strong>Đọc câu sau</strong> <small class="en-muted">(bấm vào từ để tra nghĩa)</small>:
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

  bindInlineSpeedControl();
  bindClickableWordEvents(state.toolContainer);
  showSpeechNotes(item.lang, true);
  document.getElementById("listenSampleBtn").onclick = () => playSample(item.text, item.lang, state.listeningRate);
  document.getElementById("nextSpkBtn").onclick = () => {
    state.speakingIndex = (state.speakingIndex + 1) % list.length;
    renderActiveEnglishHub();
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
// 7A. 4 KỸ NĂNG -> ĐỌC HIỂU (READING)
// ============================================================
function renderEnglishReadingTool(subHeaderHtml) {
  const { escapeHtml, playSample } = state.callbacks;
  const list = filterByActiveLevel(state.bankData.exercises.en_reading || []);

  if (list.length === 0) {
    state.toolContainer.innerHTML = `${subHeaderHtml}<p class="en-muted">Chưa có bài đọc hiểu cho trình độ này.</p>`;
    return;
  }

  if (state.readingIndex >= list.length) state.readingIndex = 0;
  const item = list[state.readingIndex];

  const questionsHtml = (item.questions || []).map((qObj, qIdx) => {
    const chosen = state.readingAnswers[qIdx];
    const optsHtml = (qObj.options || []).map(opt => {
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
    }).join("");

    const explainHtml = state.readingSubmitted
      ? `<div class="en-rw-explain">
           ${chosen === qObj.answer
             ? `<span style="color:#1a7f37;font-weight:600;">✓ Chính xác!</span>`
             : `<span style="color:#c93b2b;font-weight:600;">✗ Đáp án đúng: ${escapeHtml(qObj.answer)}.</span>`}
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
  }).join("");

  state.toolContainer.innerHTML = `
    ${subHeaderHtml}
    <div class="en-tool-topbar">
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
        <span class="chip">${escapeHtml(LEVEL_LABELS[item.level] || item.level)}</span>
        <span class="en-muted">Bài đọc ${state.readingIndex + 1} / ${list.length}</span>
      </div>
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
        <button type="button" id="readAloudBtn" class="ghost">
          <i class="ri-volume-up-line"></i> Nghe đọc bài (${state.listeningRate}x)
        </button>
        ${renderInlineSpeedControl()}
        <button type="button" id="nextReadingBtn" class="ghost">Bài tiếp theo →</button>
      </div>
    </div>

    <div class="en-reading-passage">
      <h4 style="margin:0 0 8px;">${escapeHtml(item.title)}</h4>
      <p class="en-reading-text en-context-source">${renderClickableWords(item.passage)}</p>
      <small class="en-muted"><i class="ri-cursor-line"></i> Mẹo: Bấm vào bất kỳ từ tiếng Anh nào trong bài để xem nghĩa theo đúng ngữ cảnh và lưu vào sổ tay.</small>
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

  bindInlineSpeedControl();
  bindClickableWordEvents(state.toolContainer);

  document.getElementById("readAloudBtn").onclick = () => playSample(item.passage, "en-US", state.listeningRate);

  document.getElementById("nextReadingBtn").onclick = () => {
    state.readingIndex = (state.readingIndex + 1) % list.length;
    state.readingAnswers = {};
    state.readingSubmitted = false;
    renderActiveEnglishHub();
  };

  state.toolContainer.querySelectorAll(".en-rw-opt").forEach(btn => {
    btn.onclick = () => {
      if (state.readingSubmitted) return;
      const qIdx = Number(btn.dataset.qidx);
      state.readingAnswers[qIdx] = btn.dataset.opt;
      renderActiveEnglishHub();
    };
  });

  document.getElementById("submitReadingBtn").onclick = () => {
    state.readingSubmitted = true;
    renderActiveEnglishHub();
  };

  document.getElementById("retryReadingBtn")?.addEventListener("click", () => {
    state.readingAnswers = {};
    state.readingSubmitted = false;
    renderActiveEnglishHub();
  });
}

// ============================================================
// 7B. 4 KỸ NĂNG -> LUYỆN VIẾT (WRITING)
// ============================================================
function renderEnglishWritingTool(subHeaderHtml) {
  const { escapeHtml, playSample } = state.callbacks;
  const list = filterByActiveLevel(state.bankData.exercises.en_writing || []);

  if (list.length === 0) {
    state.toolContainer.innerHTML = `${subHeaderHtml}<p class="en-muted">Chưa có đề luyện viết cho trình độ này.</p>`;
    return;
  }

  if (state.writingIndex >= list.length) state.writingIndex = 0;
  const item = list[state.writingIndex];

  const words = state.writingDraft.trim().split(/\s+/).filter(Boolean);
  const wordCount = words.length;
  const lowerDraft = state.writingDraft.toLowerCase();

  const keywordChipsHtml = (item.suggestedWords || []).map(kw => {
    const used = new RegExp(`\\b${kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(lowerDraft);
    return `
      <span class="en-kw-chip ${used ? "used" : ""}" data-lookup-word="${escapeHtml(kw)}" title="Bấm để tra từ '${escapeHtml(kw)}'">
        ${used ? "✓ " : ""}${escapeHtml(kw)}
      </span>
    `;
  }).join("");

  let feedbackHtml = "";
  if (state.writingChecked) {
    const usedCount = (item.suggestedWords || []).filter(kw =>
      new RegExp(`\\b${kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(lowerDraft)
    ).length;
    const minOk = wordCount >= (item.minWords || 20);
    feedbackHtml = `
      <div class="en-lookup-card" style="margin-top:12px;">
        <p style="margin:0 0 6px;">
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

  state.toolContainer.innerHTML = `
    ${subHeaderHtml}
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

  bindInlineSpeedControl();
  bindClickableWordEvents(state.toolContainer);

  const area = document.getElementById("writingArea");
  area.addEventListener("input", () => {
    state.writingDraft = area.value;
    const cnt = state.writingDraft.trim().split(/\s+/).filter(Boolean).length;
    const counterEl = document.getElementById("writingWordCounter");
    if (counterEl) {
      counterEl.textContent = `Số từ: ${cnt} / tối thiểu ${item.minWords || 20} từ`;
    }
  });

  document.getElementById("nextWritingBtn").onclick = () => {
    state.writingIndex = (state.writingIndex + 1) % list.length;
    state.writingDraft = "";
    state.writingChecked = false;
    state.writingShowSample = false;
    renderActiveEnglishHub();
  };

  document.getElementById("checkWritingBtn").onclick = () => {
    state.writingChecked = true;
    renderActiveEnglishHub();
  };

  document.getElementById("toggleSampleWritingBtn").onclick = () => {
    state.writingShowSample = !state.writingShowSample;
    renderActiveEnglishHub();
  };

  document.getElementById("writingSampleSpeakBtn")?.addEventListener("click", () => {
    playSample(item.sampleAnswer, "en-US", state.listeningRate);
  });
}