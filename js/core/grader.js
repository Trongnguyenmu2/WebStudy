// Hàm phụ: Chuẩn hóa chuỗi về chữ thường và xóa dấu cách thừa 2 đầu
function normalize(str) {
  return String(str || "").trim().toLowerCase();
}

// Hàm chính: Chấm điểm 1 câu hỏi
export function gradeQuestion(question, userAnswer) {
  const correct = question.answer;

  switch (question.type) {
    case "abcd":
    case "true_false": {
      const isCorrect = normalize(userAnswer) === normalize(correct);
      return { isCorrect, correctAnswer: correct };
    }

    case "fill":
    case "short_answer": {
      const validAnswers = correct.split("|").map(ans => normalize(ans));
      const isCorrect = validAnswers.includes(normalize(userAnswer));
      return { isCorrect, correctAnswer: correct };
    }

    case "multi_choice": {
      // 1. Biến chuỗi "A, C" trong JSON thành mảng ["a", "c"]
      const correctArr = correct.split(",").map(s => normalize(s)).sort();

      // 2. Chuẩn hóa và sắp xếp mảng đáp án người dùng đã chọn
      const userArr = (Array.isArray(userAnswer) ? userAnswer : [])
        .map(s => normalize(s))
        .sort();

      // 3. Ghép lại thành chuỗi để so sánh
      const isCorrect = correctArr.join(",") === userArr.join(",");
      return { isCorrect, correctAnswer: correct };
    }

    case "ordering": {
      // Xóa sạch mọi dấu cách để "2, 1, 3" và "2,1,3" giống hệt nhau
      const cleanUser = normalize(userAnswer).replace(/\s+/g, "");
      const cleanCorrect = normalize(correct).replace(/\s+/g, "");
      return { isCorrect: cleanUser === cleanCorrect, correctAnswer: correct };
    }

    case "flashcard": {
      return { isCorrect: Boolean(userAnswer), correctAnswer: correct };
    }

    default:
      return { isCorrect: false, correctAnswer: correct };
  }
}