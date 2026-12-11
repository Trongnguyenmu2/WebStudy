// ============================================================
// AI-RECOGNIZER.JS - Chỉ dùng AI để NHẬN DIỆN và ĐƯA CÂU HỎI VỀ ĐÚNG DẠNG
// ------------------------------------------------------------
// AI KHÔNG được:
//   - tự giải câu hỏi, tự tính toán, tự chọn đáp án đúng;
//   - tự viết lời giải thích mới.
// AI CHỈ được:
//   - đọc đề (văn bản, PDF, ảnh) và tách từng câu;
//   - gán mỗi câu vào đúng 1 trong 7 dạng của Study Web;
//   - chép lại nguyên văn đề, phương án, đáp án và giải thích
//     NẾU đề đã ghi sẵn (không có thì để trống).
// Phần dựng câu hỏi theo template và chấm điểm là code thường.
// ============================================================

import { GoogleGenAI, Type } from "@google/genai";

export const QUESTION_TYPES = [
  "abcd",
  "multi_choice",
  "true_false",
  "ordering",
  "fill",
  "short_answer",
  "flashcard"
];

const LETTERS = ["A", "B", "C", "D", "E", "F"];
const MAX_OPTIONS = 6;

// ---------- Schema trả về cho Gemini (JSON bắt buộc) ----------
const RECOGNIZE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    suggestedTitle: {
      type: Type.STRING,
      description: "Tên bộ đề nếu đề có tiêu đề rõ ràng, nếu không thì chuỗi rỗng"
    },
    suggestedCategory: {
      type: Type.STRING,
      description: "Môn học nếu đề ghi rõ, nếu không thì chuỗi rỗng"
    },
    questions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          type: {
            type: Type.STRING,
            enum: QUESTION_TYPES,
            description: "Dạng câu hỏi, chọn đúng 1 trong các giá trị cho phép"
          },
          prompt: {
            type: Type.STRING,
            description: "Nội dung câu hỏi, chép nguyên văn, không kèm tiền tố 'Câu N'"
          },
          options: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: "Nội dung các phương án, không kèm chữ A/B/C hay số thứ tự"
          },
          answer: {
            type: Type.STRING,
            description: "Đáp án CHỈ khi đề ghi sẵn; nếu không có thì chuỗi rỗng"
          },
          explanation: {
            type: Type.STRING,
            description: "Giải thích CHỈ khi đề ghi sẵn; nếu không có thì chuỗi rỗng"
          }
        },
        required: ["type", "prompt", "options", "answer", "explanation"]
      }
    }
  },
  required: ["suggestedTitle", "suggestedCategory", "questions"]
};

// ---------- Prompt: chỉ nhận diện, không giải ----------
const RECOGNIZE_PROMPT = [
  "Bạn là bộ NHẬN DIỆN và CHUẨN HÓA CÂU HỎI cho Study Web.",
  "Nhiệm vụ DUY NHẤT: đọc đề, tách từng câu, xác định dạng và đưa về JSON đúng schema.",
  "TUYỆT ĐỐI KHÔNG tự giải bài, không tự tính toán, không tự chọn hay tự viết đáp án, không tự viết giải thích mới.",
  "",
  "QUY TẮC:",
  "1. Giữ đúng thứ tự câu trong đề. Không thêm, bớt, gộp hay tách câu.",
  "2. Chép nguyên văn nội dung câu hỏi và phương án. Không sửa chính tả, không diễn đạt lại.",
  "   Nếu nhiều câu dùng chung một đoạn dữ kiện hoặc bảng số liệu, chép nguyên đoạn đó vào đầu prompt của từng câu liên quan.",
  "3. Chọn 'type' theo bảng sau:",
  "   - abcd: có các phương án A, B, C, D (hoặc tương tự) và chỉ có 1 đáp án đúng.",
  "   - multi_choice: có các phương án và đề yêu cầu chọn nhiều đáp án đúng.",
  "   - true_false: một mệnh đề cần xác định là Đúng hoặc Sai.",
  "   - ordering: danh sách các mục đánh số cần sắp xếp theo thứ tự đúng.",
  "   - fill: câu có chỗ trống (dấu gạch dưới ____ hoặc dấu ...).",
  "   - flashcard: cặp thuật ngữ và định nghĩa để học thuộc.",
  "   - short_answer: câu hỏi tự luận ngắn, không có phương án để chọn.",
  "4. 'options': chỉ ghi nội dung phương án. Bỏ chữ cái A/B/C/D hoặc số thứ tự ở đầu.",
  "   Với true_false để mảng rỗng. Với fill, short_answer, flashcard để mảng rỗng.",
  "5. 'answer': chỉ ghi khi đề có sẵn đáp án (ví dụ 'Đáp án: B', 'ĐA: Đúng', hoặc phương án được đánh dấu *).",
  "   - abcd: một chữ cái, ví dụ 'B'.",
  "   - multi_choice: các chữ cái cách nhau bằng dấu phẩy, ví dụ 'A, C'.",
  "   - true_false: 'Đúng' hoặc 'Sai'.",
  "   - ordering: dãy số, ví dụ '2, 1, 3'.",
  "   - fill: nếu có nhiều cách viết đúng, ngăn cách bằng dấu |.",
  "   - short_answer, flashcard: nội dung đáp án như đề ghi.",
  "   Nếu đề không ghi đáp án thì để chuỗi rỗng. KHÔNG được tự suy ra đáp án.",
  "6. 'explanation': chỉ chép lại nếu đề có phần giải thích hoặc hướng dẫn. Nếu không có thì chuỗi rỗng.",
  "7. Trả về đúng JSON theo schema, không kèm chữ nào khác và không dùng khối markdown."
].join("\n");

// ---------- Client Gemini: tạo lười (lazy) để chắc chắn đã đọc .env ----------
let client = null;
function getClient() {
  if (client) return client;
  if (!process.env.GEMINI_API_KEY) return null;
  client = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  return client;
}

function isOverloadedAiError(err) {
  const msg = String(err?.message || "");
  return err?.status === 503 || err?.status === 429 || /UNAVAILABLE|high demand|overloaded|RESOURCE_EXHAUSTED/i.test(msg);
}

function friendlyAiError(err) {
  if (isOverloadedAiError(err)) {
    return "Máy chủ AI đang quá tải. Hệ thống đã thử lại nhiều lần nhưng chưa được. Bạn đợi vài phút rồi bấm nhận diện lại.";
  }
  const msg = String(err?.message || "");
  if (err?.status === 404 || /not found|not supported for generateContent/i.test(msg)) {
    return "Model AI không còn khả dụng với khóa API hiện tại. Kiểm tra GEMINI_API_KEY hoặc đặt GEMINI_MODEL trong .env.";
  }
  return msg.slice(0, 300) || "AI không thể nhận diện tệp đề này. Vui lòng thử lại.";
}

// ---------- Chọn model Flash ----------
let cachedModelNames = null;
async function getCandidateModels(ai) {
  if (process.env.GEMINI_MODEL) return [process.env.GEMINI_MODEL];
  if (cachedModelNames) return cachedModelNames;

  try {
    const names = [];
    const pager = await ai.models.list();
    for await (const m of pager) {
      const name = String(m.name || "").replace(/^models\//, "");
      const actions = m.supportedActions || m.supported_actions || [];
      const isFlash = /flash/i.test(name) && !/image|tts|live|embedding|audio/i.test(name);
      if (isFlash && actions.includes("generateContent")) names.push(name);
    }
    if (names.length > 0) {
      names.sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
      cachedModelNames = names.slice(0, 3);
      console.log("[AI] Model Flash khả dụng:", cachedModelNames.join(", "));
      return cachedModelNames;
    }
  } catch (err) {
    console.warn("[AI] Không lấy được danh sách model:", err.message);
  }
  return ["gemini-2.5-flash"];
}

// ---------- Gọi Gemini, thử lại khi quá tải ----------
async function generateWithRetry(ai, contents) {
  const models = await getCandidateModels(ai);
  let lastErr = null;

  for (const model of models) {
    for (let attempt = 1; attempt <= 4; attempt++) {
      try {
        return await ai.models.generateContent({
          model,
          contents,
          config: {
            responseMimeType: "application/json",
            responseSchema: RECOGNIZE_SCHEMA,
            temperature: 0
          }
        });
      } catch (err) {
        lastErr = err;
        if (!isOverloadedAiError(err) || attempt === 4) break;
        await new Promise((resolve) => setTimeout(resolve, attempt * 5000));
      }
    }
  }

  throw lastErr || new Error("Không kết nối được tới model Gemini.");
}

// ============================================================
// CHUẨN HÓA KẾT QUẢ AI (phòng khi AI trả sai định dạng)
// ============================================================
function cleanText(value) {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}

function stripLetterPrefix(text) {
  return cleanText(text).replace(/^[A-Fa-f][.):\-]\s*/, "");
}

function stripNumberPrefix(text) {
  return cleanText(text).replace(/^\d+[.):\-]\s*/, "");
}

// Đổi đáp án về dạng chữ cái (A, B, C...). Nếu AI trả về nội dung phương án thì tự dò.
function toLetterAnswer(answerRaw, options, allowMultiple) {
  const ans = cleanText(answerRaw);
  if (!ans) return "";

  let indexes = [];
  const letters = ans.toUpperCase().match(/\b[A-F]\b/g);

  if (letters) {
    indexes = letters.map((l) => LETTERS.indexOf(l));
  } else {
    const found = options.findIndex((o) => o.toLowerCase() === ans.toLowerCase());
    if (found >= 0) indexes = [found];
  }

  indexes = [...new Set(indexes)]
    .filter((i) => i >= 0 && i < options.length)
    .sort((a, b) => a - b);

  if (!allowMultiple) indexes = indexes.slice(0, 1);
  return indexes.map((i) => LETTERS[i]).join(", ");
}

function normalizeItem(raw) {
  const prompt = String(raw?.prompt ?? "").trim();
  if (!prompt) return null;

  const warnings = [];
  let type = QUESTION_TYPES.includes(raw?.type) ? raw.type : null;
  if (!type) {
    type = "short_answer";
    warnings.push("Chưa xác định được dạng câu, đã đặt tạm là tự luận ngắn");
  }

  let options = Array.isArray(raw?.options) ? raw.options.map(String) : [];
  let answer = cleanText(raw?.answer);
  const explanation = String(raw?.explanation ?? "").trim();

  switch (type) {
    case "abcd":
    case "multi_choice": {
      options = options.map(stripLetterPrefix).slice(0, MAX_OPTIONS);
      if (options.filter(Boolean).length < 2) {
        warnings.push("Thiếu phương án, cần bổ sung");
      }
      answer = toLetterAnswer(answer, options, type === "multi_choice");
      break;
    }

    case "true_false": {
      options = ["Đúng", "Sai"];
      const low = answer.toLowerCase();
      if (["đúng", "dung", "đ", "true", "t"].includes(low)) answer = "Đúng";
      else if (["sai", "s", "false", "f"].includes(low)) answer = "Sai";
      else answer = "";
      break;
    }

    case "ordering": {
      options = options.map(stripNumberPrefix).filter(Boolean);
      answer = (answer.match(/\d+/g) || []).join(", ");
      break;
    }

    default: {
      // fill, short_answer, flashcard: không có phương án
      options = [];
      break;
    }
  }

  return { type, prompt, options, answer, explanation, warnings };
}

export function normalizeRecognized(parsed) {
  const list = Array.isArray(parsed?.questions) ? parsed.questions : [];
  const questions = list.map(normalizeItem).filter(Boolean);

  return {
    suggestedTitle: cleanText(parsed?.suggestedTitle),
    suggestedCategory: cleanText(parsed?.suggestedCategory),
    questions,
    skipped: list.length - questions.length
  };
}

// ============================================================
// ROUTE: POST /api/ai/recognize-questions
// Body: { rawText?, fileBase64?, mimeType? }
// Trả về: { ok, suggestedTitle, suggestedCategory, questions[], skipped }
// ============================================================
export function registerRecognizeRoute(app) {
  app.post("/api/ai/recognize-questions", async (req, res) => {
    try {
      const ai = getClient();
      if (!ai) {
        return res.status(503).json({
          error: "Máy chủ chưa có GEMINI_API_KEY trong tệp .env. Hãy thêm khóa và khởi động lại server."
        });
      }

      const { rawText = "", fileBase64 = "", mimeType = "" } = req.body || {};
      const text = String(rawText || "").trim();

      if (!text && !fileBase64) {
        return res.status(400).json({ error: "Vui lòng tải tệp đề hoặc dán nội dung câu hỏi trước." });
      }

      const contents = [{ text: RECOGNIZE_PROMPT }];
      if (fileBase64 && mimeType) {
        contents.push({ inlineData: { data: fileBase64, mimeType } });
      }
      if (text) {
        contents.push({ text: `Nội dung đề cần nhận diện:\n${text}` });
      }

      const response = await generateWithRetry(ai, contents);
      const parsed = JSON.parse(response.text || "{}");
      const result = normalizeRecognized(parsed);

      res.json({ ok: true, ...result });
    } catch (err) {
      console.error("[AI Recognize Error]:", err);
      res.status(500).json({ error: friendlyAiError(err) });
    }
  });
}