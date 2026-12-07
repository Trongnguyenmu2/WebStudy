import { getActiveDeck } from "../core/storage.js";
import { shuffleQuestions, shuffleOptions, evaluateQuiz } from "../core/quiz-engine.js";
import { createCountdownTimer } from "../core/timer.js";
import { initSidebar } from "../core/sidebar.js";
initSidebar(false);

const deckTitle = document.getElementById("deckTitle");
const deckMeta = document.getElementById("deckMeta");
const quizContainer = document.getElementById("quizContainer");
const shuffleBtn = document.getElementById("shuffleBtn");
const submitBtn = document.getElementById("submitBtn");
const retryWrongBtn = document.getElementById("retryWrongBtn");
const resultOutput = document.getElementById("resultOutput");
const qNums = document.getElementById("qNums");

const minutesInput = document.getElementById("minutesInput");
const resetTimerBtn = document.getElementById("resetTimerBtn");
const timerDisplay = document.getElementById("timerDisplay");

function escapeHtml(text) {
  return String(text || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

const timer = createCountdownTimer(
  (formattedTime) => {
    timerDisplay.textContent = formattedTime;
    const [m, sec] = formattedTime.split(":").map(Number);
    timerDisplay.classList.toggle("warning", m * 60 + sec <= 60);
  },
  () => {
    alert("Hết thời gian làm bài! Hệ thống tự động nộp bài.");
    submitBtn.click();
  }
);

function startQuizTimer() {
  const mins = Number(minutesInput.value) || 10;
  timer.start(mins);
}

const deck = getActiveDeck();
let currentQuestions = [];
let lastWrongQuestions = [];

if (!deck) {
  deckTitle.textContent = "Chưa có bộ đề nào được nạp!";
  submitBtn.style.display = "none";
  shuffleBtn.style.display = "none";
  resetTimerBtn.style.display = "none";
} else {
  deckTitle.textContent = deck.title;
  deckMeta.textContent = `Môn: ${deck.category} | Tổng số: ${deck.questions.length} câu`;
  currentQuestions = [...deck.questions];
  renderQuestions(currentQuestions);
  startQuizTimer();
}

function renderQuestions(questions) {
  quizContainer.innerHTML = "";
  resultOutput.innerHTML = "";
  retryWrongBtn.style.display = "none";

  questions.forEach((q, index) => {
    const box = document.createElement("div");
    box.className = "card q";

    let inputHtml = "";

    switch (q.type) {
      case "abcd": {
        inputHtml = q.options.map((opt, i) => {
          const letter = String.fromCharCode(65 + i);
          return `<label style="display:block;">
            <input type="radio" name="q_${q.id}" value="${letter}"> ${letter}. ${escapeHtml(opt)}
          </label>`;
        }).join("");
        break;
      }

      case "multi_choice": {
        inputHtml = q.options.map((opt, i) => {
          const letter = String.fromCharCode(65 + i);
          return `<label style="display:block;">
            <input type="checkbox" name="q_${q.id}" value="${letter}"> ${letter}. ${escapeHtml(opt)}
          </label>`;
        }).join("");
        break;
      }

      case "true_false": {
        inputHtml = q.options.map(opt => `
          <label style="margin-right: 15px;">
            <input type="radio" name="q_${q.id}" value="${opt}"> ${opt}
          </label>
        `).join("");
        break;
      }

      case "ordering": {
        inputHtml = `
          <pre>${escapeHtml(q.options)}</pre>
          <input type="text" id="input_${q.id}" placeholder="Nhập thứ tự đúng (VD: 2, 1, 3)">
        `;
        break;
      }

      case "fill":
      case "short_answer": {
        inputHtml = `<input type="text" id="input_${q.id}" size="45" placeholder="Nhập câu trả lời...">`;
        break;
      }

      case "flashcard": {
        inputHtml = `
          <details>
            <summary>Bấm để lật xem mặt sau</summary>
            <p><strong>Đáp án:</strong> ${escapeHtml(q.answer)}</p>
          </details>
          <label><input type="checkbox" id="input_${q.id}"> Đã thuộc thẻ này</label>
        `;
        break;
      }
    }

    box.innerHTML = `
      <p><strong>Câu ${index + 1} [${q.type}]:</strong> ${escapeHtml(q.prompt)}</p>
      <div>${inputHtml}</div>
    `;
    quizContainer.appendChild(box);
  });

  buildNumbers(questions.length);
}

function buildNumbers(count) {
  if (!qNums) return;
  qNums.innerHTML = "";
  for (let i = 0; i < count; i++) {
    const b = document.createElement("button");
    b.textContent = i + 1;
    b.onclick = () => quizContainer.children[i]?.scrollIntoView({ behavior: "smooth" });
    qNums.appendChild(b);
  }
}

function updateNumbers() {
  if (!qNums) return;
  Array.from(quizContainer.children).forEach((card, i) => {
    const done = Array.from(card.querySelectorAll("input")).some(el =>
      el.type === "text" ? el.value.trim() !== "" : el.checked
    );
    qNums.children[i]?.classList.toggle("done", done);
  });
}

quizContainer.addEventListener("input", updateNumbers);

function collectUserAnswers(questions) {
  const answers = {};

  for (const q of questions) {
    if (q.type === "abcd" || q.type === "true_false") {
      const checked = document.querySelector(`input[name="q_${q.id}"]:checked`);
      answers[q.id] = checked ? checked.value : "";
    } else if (q.type === "multi_choice") {
      const checkedList = document.querySelectorAll(`input[name="q_${q.id}"]:checked`);
      answers[q.id] = Array.from(checkedList).map(el => el.value);
    } else if (q.type === "flashcard") {
      const checkbox = document.getElementById(`input_${q.id}`);
      answers[q.id] = checkbox ? checkbox.checked : false;
    } else {
      const input = document.getElementById(`input_${q.id}`);
      answers[q.id] = input ? input.value : "";
    }
  }
  return answers;
}

resetTimerBtn.addEventListener("click", () => {
  startQuizTimer();
});

shuffleBtn.addEventListener("click", () => {
  currentQuestions = shuffleOptions(shuffleQuestions(currentQuestions));
  renderQuestions(currentQuestions);
  startQuizTimer();
});

submitBtn.addEventListener("click", () => {
  timer.stop();
  const userAnswers = collectUserAnswers(currentQuestions);
  const report = evaluateQuiz(currentQuestions, userAnswers);
  lastWrongQuestions = report.wrongQuestions;

  const pct = report.total ? Math.round((report.correctCount / report.total) * 100) : 0;
  let html = `<div class="hero"><div class="ring" style="--p:${pct}%"><b>${report.score10}</b></div>`
    + `<div><h3>Kết quả: ${report.correctCount}/${report.total} câu đúng</h3><p>Điểm: ${report.score10}/10</p></div></div>`;

  html += report.details.map((item, idx) => {
    const status = item.isCorrect
      ? `<i class="ri-checkbox-circle-fill"></i> Đúng`
      : `<i class="ri-close-circle-fill"></i> Sai (Đáp án chuẩn: ${escapeHtml(item.correctAnswer)})`;
    const explainHtml = item.question.explanation
      ? `<br><span class="explain"><i class="ri-lightbulb-flash-line"></i> <em>Giải thích: ${escapeHtml(item.question.explanation)}</em></span>`
      : "";
    return `<p class="res ${item.isCorrect ? "ok" : "no"}"><strong>Câu ${idx + 1}:</strong> Bạn chọn [<em>${escapeHtml(item.userAnswer)}</em>] → ${status}${explainHtml}</p>`;
  }).join("");

  resultOutput.innerHTML = html;
  resultOutput.scrollIntoView({ behavior: "smooth" });

  if (lastWrongQuestions.length > 0) {
    retryWrongBtn.style.display = "inline-block";
  }
});

retryWrongBtn.addEventListener("click", () => {
  currentQuestions = [...lastWrongQuestions];
  renderQuestions(currentQuestions);
  startQuizTimer();
});