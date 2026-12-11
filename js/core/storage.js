const GUEST_LIBRARY_KEY = "study_web_library_guest";
const ACTIVE_DECK_KEY = "active_deck";

export const SUBJECT_OPTIONS = [
  { id: "general", label: "Chung / Môn khác" },
  { id: "english", label: "Tiếng Anh" },
  { id: "cpp", label: "Lập trình C++" },
  { id: "js", label: "JavaScript" },
  { id: "physics", label: "Vật lý" },
  { id: "chemistry", label: "Hóa học" },
  { id: "biology", label: "Sinh học" },
  { id: "chinese", label: "Tiếng Trung" },
  { id: "japanese", label: "Tiếng Nhật" }
];

const SUBJECT_KEYWORDS = [
  {
    id: "cpp",
    label: "Lập trình C++",
    patterns: [/\bc\+\+\b/i, /\bcpp\b/i, /#include/i, /\bcout\b/i, /\bcin\b/i, /con trỏ/i, /\bpointer\b/i, /\bvector</i]
  },
  {
    id: "js",
    label: "JavaScript",
    patterns: [/\bjavascript\b/i, /\bnode\.?js\b/i, /\bconst\s+\w+\s*=/i, /\basync\s+function\b/i, /\bpromise\b/i, /\bdom\b/i]
  },
  {
    id: "physics",
    label: "Vật lý",
    patterns: [/vật\s*l[ýí]/i, /\bphysics\b/i, /\bnewton\b/i, /\bohm\b/i, /điện trở/i, /vận tốc/i, /gia tốc/i, /cường độ dòng/i, /dao động/i]
  },
  {
    id: "chemistry",
    label: "Hóa học",
    patterns: [/h[óo]a\s*h[ọo]c/i, /\bchemistry\b/i, /\bh2so4\b/i, /\bnaoh\b/i, /\bhcl\b/i, /\bmol\b/i, /nguyên tử khối/i, /oxi hóa/i, /phản ứng hóa học/i]
  },
  {
    id: "biology",
    label: "Sinh học",
    patterns: [/sinh\s*h[ọo]c/i, /\bbiology\b/i, /\badn\b/i, /\bdna\b/i, /\bmarn\b/i, /\bprotein\b/i, /nguyên phân/i, /giảm phân/i, /di truyền/i, /tế bào/i]
  },
  {
    id: "japanese",
    label: "Tiếng Nhật",
    patterns: [/tiếng\s*nhật/i, /\bjapanese\b/i, /\bjlpt\b/i, /[\u3040-\u30ff]/]
  },
  {
    id: "chinese",
    label: "Tiếng Trung",
    patterns: [/tiếng\s*trung/i, /\bchinese\b/i, /\bhsk\b/i, /\bpinyin\b/i, /[\u4e00-\u9fff]/]
  },
  {
    id: "english",
    label: "Tiếng Anh",
    patterns: [/tiếng\s*anh/i, /\benglish\b/i, /\bielts\b/i, /\btoeic\b/i, /\btoefl\b/i, /\bgrammar\b/i, /\bvocabulary\b/i, /\breading\b/i, /choose the (?:correct|best)/i, /fill in the blank/i]
  }
];

export function getSubjectLabel(subjectId) {
  return SUBJECT_OPTIONS.find((s) => s.id === subjectId)?.label || "Chung";
}

export function detectSubjectMeta({ title = "", category = "", rawText = "", questions = [] } = {}) {
  const sampleQ = (Array.isArray(questions) ? questions.slice(0, 6) : [])
    .map((q) => `${q.prompt || ""} ${(q.options || []).join(" ")}`)
    .join(" ");
  const fullText = `${category} ${title} ${rawText.slice(0, 1500)} ${sampleQ}`.trim();

  if (category) {
    const lowerCat = category.trim().toLowerCase();
    const direct = SUBJECT_OPTIONS.find((s) => s.id === lowerCat || s.label.toLowerCase() === lowerCat);
    if (direct && direct.id !== "general") {
      return { subjectId: direct.id, category: direct.label };
    }
  }

  for (const rule of SUBJECT_KEYWORDS) {
    let hits = 0;
    for (const pat of rule.patterns) {
      if (pat.test(fullText)) hits++;
    }
    if (hits >= 1) {
      return { subjectId: rule.id, category: category.trim() || rule.label };
    }
  }

  // Fallback nhận diện Tiếng Anh khi đoạn đề đa số là chữ cái Latin không dấu tiếng Việt
  if (fullText.length >= 25) {
    const asciiLetters = (fullText.match(/[A-Za-z]/g) || []).length;
    const viChars = (fullText.match(/[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/gi) || []).length;
    if (asciiLetters > 40 && viChars / Math.max(1, asciiLetters) < 0.03) {
      return { subjectId: "english", category: category.trim() || "Tiếng Anh" };
    }
  }

  return { subjectId: "general", category: category.trim() || "Chung" };
}

// 1. Tạo object bộ đề chuẩn (không tự động tải file)
export function createDeck(title, category, questions, subjectId = "") {
  const cleanTitle = String(title || "").trim() || "Bộ đề mới";
  const detected = subjectId
    ? { subjectId, category: String(category || "").trim() || getSubjectLabel(subjectId) }
    : detectSubjectMeta({ title: cleanTitle, category, questions });

  return {
    id: "deck_" + Date.now(),
    subjectId: detected.subjectId,
    title: cleanTitle,
    category: detected.category,
    questions: questions
  };
}

// 2. Xuất 1 bộ đề ra file .json khi người dùng bấm nút sao lưu
export function exportDeckToFile(deck) {
  const jsonString = JSON.stringify(deck, null, 2);
  const blob = new Blob([jsonString], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const safeName = deck.title.toLowerCase().replace(/\s+/g, "-");

  const link = document.createElement("a");
  link.href = url;
  link.download = `${safeName}.json`;
  link.click();

  URL.revokeObjectURL(url);
}

// 3. Đặt bộ đề đang chọn để chuyển sang trang làm bài
export function setActiveDeck(deck) {
  sessionStorage.setItem(ACTIVE_DECK_KEY, JSON.stringify(deck));
}

export function getActiveDeck() {
  const rawData = sessionStorage.getItem(ACTIVE_DECK_KEY);
  return rawData ? JSON.parse(rawData) : null;
}

// 4. Đọc file .json từ máy tính
export async function loadDeckFromFile(file) {
  const jsonText = await file.text();
  const deck = JSON.parse(jsonText);
  if (!deck.id) deck.id = "deck_" + Date.now();
  setActiveDeck(deck);
  return deck;
}

// 5. Lưu tạm cho khách chưa đăng nhập (localStorage tách biệt khỏi tài khoản server)
export function getLibraryDecks() {
  const raw = localStorage.getItem(GUEST_LIBRARY_KEY);
  return raw ? JSON.parse(raw) : [];
}

export function saveDeckToLibrary(deck) {
  const library = getLibraryDecks();
  const existingIndex = library.findIndex(item => item.id === deck.id || item.title === deck.title);

  if (existingIndex !== -1) {
    library[existingIndex] = deck;
  } else {
    library.unshift(deck);
  }

  localStorage.setItem(GUEST_LIBRARY_KEY, JSON.stringify(library));
}

export function deleteLibraryDeck(deckId) {
  const updated = getLibraryDecks().filter(item => item.id !== deckId);
  localStorage.setItem(GUEST_LIBRARY_KEY, JSON.stringify(updated));
}

// 6. API đồng bộ bộ đề theo từng tài khoản (SQLite + Google Drive)
export async function fetchAccountDecks({ subjectId = "" } = {}) {
  const qs = subjectId ? `?subject=${encodeURIComponent(subjectId)}` : "";
  const res = await fetch(`/api/decks${qs}`, { credentials: "include" });

  if (res.status === 401) {
    const guestList = getLibraryDecks();
    const filtered = subjectId
      ? guestList.filter((d) => (d.subjectId || detectSubjectMeta(d).subjectId) === subjectId)
      : guestList;
    return { decks: filtered, authenticated: false };
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Lỗi tải thư viện đề (${res.status})`);
  }
  return { decks: Array.isArray(data.decks) ? data.decks : [], authenticated: true };
}

export async function saveAccountDeck(deck) {
  const res = await fetch("/api/decks", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(deck),
  });

  if (res.status === 401) {
    saveDeckToLibrary(deck);
    return { deck, authenticated: false };
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Không thể lưu bộ đề (${res.status})`);
  }
  return { deck: data.deck, authenticated: true, storage: data.storage };
}

export async function deleteAccountDeck(deckId) {
  const res = await fetch(`/api/decks/${encodeURIComponent(deckId)}`, {
    method: "DELETE",
    credentials: "include",
  });

  if (res.status === 401) {
    deleteLibraryDeck(deckId);
    return { authenticated: false };
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Không thể xóa bộ đề (${res.status})`);
  }
  return { authenticated: true, storage: data.storage };
}

// 5. Quản lý đề xuất & góp ý của người dùng
const SUGGESTION_KEY = "study_web_suggestions";

export function getSuggestions() {
  const raw = localStorage.getItem(SUGGESTION_KEY);
  return raw ? JSON.parse(raw) : [];
}

export function saveSuggestion(type, content) {
  const list = getSuggestions();
  list.unshift({
    id: "sug_" + Date.now(),
    type: type || "Khác",
    content: content.trim(),
    createdAt: new Date().toLocaleString("vi-VN")
  });
  localStorage.setItem(SUGGESTION_KEY, JSON.stringify(list));
}

export function deleteSuggestion(id) {
  const updated = getSuggestions().filter(item => item.id !== id);
  localStorage.setItem(SUGGESTION_KEY, JSON.stringify(updated));
}