// ============================================================
// RECOGNIZED-BUILDER.JS
// Chuyển câu hỏi AI đã nhận diện thành đúng cấu trúc mà quiz-engine,
// grader và study.js đang dùng (cùng cấu trúc với parser.js).
// Không có bước giải bài nào ở đây: đáp án chỉ được lấy từ dữ liệu đã nhận.
// ============================================================

export const TYPE_LABELS = {
  abcd: "Trắc nghiệm 1 đáp án (A/B/C/D)",
  multi_choice: "Trắc nghiệm nhiều đáp án",
  true_false: "Đúng / Sai",
  ordering: "Sắp xếp thứ tự",
  fill: "Điền khuyết",
  short_answer: "Tự luận ngắn",
  flashcard: "Thẻ ghi nhớ"
};

export const CHOICE_TYPES = ["abcd", "multi_choice"];

// Trả về danh sách vấn đề còn lại của một câu (để hiển thị cảnh báo trước khi lưu)
export function getItemIssues(item) {
  const issues = [];
  if (!String(item.prompt || "").trim()) issues.push("Thiếu nội dung câu hỏi");

  if (CHOICE_TYPES.includes(item.type)) {
    const filled = (item.options || []).filter(o => String(o || "").trim()).length;
    if (filled < 2) issues.push("Cần ít nhất 2 phương án");
    if (!String(item.answer || "").trim()) issues.push("Chưa có đáp án đúng");
  } else if (item.type === "true_false") {
    if (!item.answer) issues.push("Chưa chọn Đúng hoặc Sai");
  } else if (item.type === "ordering") {
    const filled = (item.options || []).filter(o => String(o || "").trim()).length;
    if (filled < 2) issues.push("Cần ít nhất 2 mục để sắp xếp");
    if (!String(item.answer || "").trim()) issues.push("Chưa có thứ tự đúng");
  } else {
    if (!String(item.answer || "").trim()) issues.push("Chưa có đáp án");
  }
  return issues;
}

// Câu thiếu đáp án đúng (dùng để cảnh báo trước khi lưu)
export function isMissingAnswer(item) {
  return !String(item.answer || "").trim();
}

// Bỏ phương án trống và đánh lại chữ cái đáp án cho khớp
function compactChoiceItem(item) {
  const letters = ["A", "B", "C", "D", "E", "F"];
  const kept = (item.options || [])
    .map((text, index) => ({ text: String(text || "").trim(), index }))
    .filter(o => o.text);

  const remap = new Map(kept.map((o, newIdx) => [letters[o.index], letters[newIdx]]));
  const answer = String(item.answer || "")
    .split(",")
    .map(s => s.trim().toUpperCase())
    .map(l => remap.get(l))
    .filter(Boolean)
    .join(", ");

  return { options: kept.map(o => o.text), answer };
}

// Dựng một câu hỏi đúng cấu trúc quiz từ dữ liệu đã nhận diện
export function buildQuestionFromRecognized(item, templates, id) {
  const tpl = (templates || []).find(t => t.type === item.type);
  const render = tpl?.render || {};
  const base = {
    id,
    type: item.type,
    render,
    prompt: String(item.prompt || "").trim(),
    explanation: String(item.explanation || "").trim()
  };

  switch (item.type) {
    case "abcd":
    case "multi_choice": {
      const { options, answer } = compactChoiceItem(item);
      return { ...base, options, answer };
    }

    case "true_false":
      return { ...base, options: ["Đúng", "Sai"], answer: item.answer || "" };

    case "ordering": {
      // quiz-engine hiển thị chuỗi nhiều dòng "1. ...", "2. ..."
      const options = (item.options || [])
        .map(o => String(o || "").trim())
        .filter(Boolean)
        .map((o, i) => `${i + 1}. ${o}`)
        .join("\n");
      return { ...base, options, answer: String(item.answer || "").trim() };
    }

    default:
      return { ...base, answer: String(item.answer || "").trim() };
  }
}