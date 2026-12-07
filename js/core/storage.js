const LIBRARY_KEY = "study_web_library";
const ACTIVE_DECK_KEY = "active_deck";

// 1. Tạo object bộ đề chuẩn (không tự động tải file)
export function createDeck(title, category, questions) {
  return {
    id: "deck_" + Date.now(),
    title: title.trim() || "bo-de-moi",
    category: category.trim() || "Chung",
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

// 2. Đặt bộ đề đang chọn để chuyển sang trang làm bài
export function setActiveDeck(deck) {
  sessionStorage.setItem(ACTIVE_DECK_KEY, JSON.stringify(deck));
}

export function getActiveDeck() {
  const rawData = sessionStorage.getItem(ACTIVE_DECK_KEY);
  return rawData ? JSON.parse(rawData) : null;
}

// 3. Đọc file .json từ máy tính
export async function loadDeckFromFile(file) {
  const jsonText = await file.text();
  const deck = JSON.parse(jsonText);
  if (!deck.id) deck.id = "deck_" + Date.now();
  setActiveDeck(deck);
  return deck;
}

// 4. Quản lý danh sách bộ đề đã lưu trên trình duyệt (localStorage)
export function getLibraryDecks() {
  const raw = localStorage.getItem(LIBRARY_KEY);
  return raw ? JSON.parse(raw) : [];
}

export function saveDeckToLibrary(deck) {
  const library = getLibraryDecks();
  const existingIndex = library.findIndex(item => item.id === deck.id || item.title === deck.title);

  if (existingIndex !== -1) {
    library[existingIndex] = deck; // Cập nhật nếu trùng tên/ID
  } else {
    library.unshift(deck); // Đưa đề mới lên đầu danh sách
  }

  localStorage.setItem(LIBRARY_KEY, JSON.stringify(library));
}

export function deleteLibraryDeck(deckId) {
  const updated = getLibraryDecks().filter(item => item.id !== deckId);
  localStorage.setItem(LIBRARY_KEY, JSON.stringify(updated));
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