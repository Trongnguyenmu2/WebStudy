import { gradeQuestion } from "./grader.js";

// 1. Xáo trộn thứ tự câu hỏi
export function shuffleQuestions(questions) {
  const copy = [...questions];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// 2. Xáo trộn thứ tự đáp án A, B, C, D và tự động cập nhật lại chữ cái đáp án đúng
export function shuffleOptions(questions) {
  return questions.map((q) => {
    // Chỉ trộn với dạng abcd và multi_choice
    if ((q.type !== "abcd" && q.type !== "multi_choice") || !Array.isArray(q.options)) {
      return q;
    }

    // Bước 1: Gắn kèm vị trí gốc (0, 1, 2, 3) cho từng nội dung đáp án
    const indexedOptions = q.options.map((text, index) => ({
      text,
      originalIndex: index
    }));

    // Bước 2: Trộn ngẫu nhiên mảng indexedOptions
    for (let i = indexedOptions.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [indexedOptions[i], indexedOptions[j]] = [indexedOptions[j], indexedOptions[i]];
    }

    // Bước 3: Chuyển đáp án cũ (VD: "A, C") thành mảng chỉ số gốc ([0, 2])
    const oldAnswerIndices = q.answer
      .split(",")
      .map((letter) => letter.trim().toUpperCase().charCodeAt(0) - 65);

    // Bước 4: Tìm vị trí mới của các đáp án đúng và đổi ngược về chữ cái A, B, C, D
    const newAnswerLetters = oldAnswerIndices
      .map((origIdx) => {
        const newPos = indexedOptions.findIndex((item) => item.originalIndex === origIdx);
        return String.fromCharCode(65 + newPos);
      })
      .sort();

    // Trả về bản sao câu hỏi với danh sách options và answer mới
    return {
      ...q,
      options: indexedOptions.map((item) => item.text),
      answer: newAnswerLetters.join(", ")
    };
  });
}

// 3. Chấm toàn bộ bài làm
export function evaluateQuiz(questions, userAnswers) {
  let correctCount = 0;
  const details = [];
  const wrongQuestions = [];

  for (const q of questions) {
    const userAns = userAnswers[q.id];
    const result = gradeQuestion(q, userAns);

    if (result.isCorrect) {
      correctCount++;
    } else {
      wrongQuestions.push(q);
    }

    details.push({
      question: q,
      userAnswer: userAns ?? "(Chưa trả lời)",
      isCorrect: result.isCorrect,
      correctAnswer: result.correctAnswer
    });
  }

  const total = questions.length;
  const score10 = total > 0 ? Number(((correctCount / total) * 10).toFixed(2)) : 0;

  return {
    total,
    correctCount,
    score10,
    details,
    wrongQuestions
  };
}