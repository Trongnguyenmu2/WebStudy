// ============================================================
// 0. NHẬN BIẾT TRÌNH DUYỆT & KHẢ NĂNG GIỌNG NÓI
// ============================================================

const LANG_NAMES = {
  en: "tiếng Anh",
  zh: "tiếng Trung",
  ja: "tiếng Nhật",
  ko: "tiếng Hàn",
  vi: "tiếng Việt"
};

function langName(lang) {
  const primary = String(lang || "").toLowerCase().split(/[-_]/)[0];
  return LANG_NAMES[primary] || `ngôn ngữ "${lang}"`;
}

// Nhận diện trình duyệt đang dùng.
// speechInput: độ tin cậy của nhận diện giọng nói (micro):
//   "good"      - Chrome / Edge / Safari (chạy ổn định)
//   "uncertain" - các trình duyệt nhân Chromium khác (Cốc Cốc, Brave, Opera...) hay bị lỗi do thiếu dịch vụ nhận diện của Google
export function detectBrowser() {
  const nav = typeof navigator !== "undefined" ? navigator : {};
  const ua = nav.userAgent || "";

  if (/coc_coc_browser/i.test(ua)) return { id: "coccoc", name: "Cốc Cốc", speechInput: "uncertain" };
  if (nav.brave) return { id: "brave", name: "Brave", speechInput: "uncertain" };
  if (/Edg\//.test(ua)) return { id: "edge", name: "Edge", speechInput: "good" };
  if (/OPR\/|Opera/.test(ua)) return { id: "opera", name: "Opera", speechInput: "uncertain" };
  if (/Vivaldi/.test(ua)) return { id: "vivaldi", name: "Vivaldi", speechInput: "uncertain" };
  if (/YaBrowser/.test(ua)) return { id: "yandex", name: "Yandex", speechInput: "uncertain" };
  if (/Firefox\//.test(ua)) return { id: "firefox", name: "Firefox", speechInput: "good" };
  if (/Chrome\//.test(ua) || /CriOS\//.test(ua)) return { id: "chrome", name: "Chrome", speechInput: "good" };
  if (/Safari\//.test(ua)) return { id: "safari", name: "Safari", speechInput: "good" };

  return { id: "unknown", name: "trình duyệt này", speechInput: "uncertain" };
}

// Kiểm tra khả năng thu âm / nhận diện giọng nói của trình duyệt
// Trả về { level: "ok" | "uncertain" | "none", message: string | null }
export function getSpeechInputNotice() {
  const hasApi = typeof window !== "undefined" &&
    Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
  const browser = detectBrowser();

  if (!hasApi) {
    return {
      level: "none",
      message: `${browser.name} không hỗ trợ nhận diện giọng nói. Hãy mở trang này bằng Chrome hoặc Edge để luyện phát âm.`
    };
  }

  if (browser.speechInput !== "good") {
    return {
      level: "uncertain",
      message: `Bạn đang dùng ${browser.name}: nhận diện giọng nói có thể không hoạt động trên trình duyệt này. Nếu bấm nói bị lỗi, hãy thử lại bằng Chrome hoặc Edge.`
    };
  }

  return { level: "ok", message: null };
}

// Lấy danh sách giọng đọc của máy (Chrome nạp danh sách này bất đồng bộ nên phải chờ)
function loadVoices(timeoutMs = 1500) {
  const synth = window.speechSynthesis;
  const now = synth.getVoices();
  if (now.length > 0) return Promise.resolve(now);

  return new Promise((resolve) => {
    let timer = null;

    const done = () => {
      clearTimeout(timer);
      synth.removeEventListener?.("voiceschanged", done);
      resolve(synth.getVoices());
    };

    timer = setTimeout(done, timeoutMs);
    synth.addEventListener?.("voiceschanged", done);
  });
}

function normalizeLangTag(tag) {
  return String(tag || "").toLowerCase().replace(/_/g, "-");
}

// Tìm giọng đọc phù hợp: ưu tiên trùng hoàn toàn (zh-CN), sau đó trùng ngôn ngữ gốc (zh)
function pickVoice(voices, lang) {
  const want = normalizeLangTag(lang);
  const primary = want.split("-")[0];

  return (
    voices.find(v => normalizeLangTag(v.lang) === want) ||
    voices.find(v => normalizeLangTag(v.lang).split("-")[0] === primary) ||
    null
  );
}

function installVoiceHint() {
  return "Cách khắc phục: trên Windows vào Cài đặt → Thời gian & ngôn ngữ → Ngôn ngữ & khu vực → thêm ngôn ngữ cần dùng và cài gói \"Chuyển văn bản thành giọng nói\"; hoặc mở trang bằng Microsoft Edge (có sẵn giọng đọc trực tuyến).";
}

// Kiểm tra máy có giọng đọc cho ngôn ngữ cần dùng không
// status: "ok" | "unknown" (không đọc được danh sách giọng, vẫn nên thử đọc) | "missing" | "unsupported"
export async function checkVoiceAvailability(lang = "en-US") {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    return {
      status: "unsupported",
      voice: null,
      message: "Trình duyệt của bạn không hỗ trợ đọc giọng nói."
    };
  }

  const voices = await loadVoices();

  if (voices.length === 0) {
    // Một số trình duyệt không liệt kê giọng đọc: không kết luận được, vẫn cho thử đọc
    return { status: "unknown", voice: null, message: null };
  }

  const voice = pickVoice(voices, lang);
  if (!voice) {
    return {
      status: "missing",
      voice: null,
      message: `Máy của bạn chưa có giọng đọc ${langName(lang)} nên không nghe được câu mẫu. ${installVoiceHint()}`
    };
  }

  return { status: "ok", voice, message: null };
}

// ============================================================
// 1. Đọc văn bản thành giọng nói (Text-to-Speech)
// ============================================================
// lang: "en-US" (Anh-Mỹ), "ja-JP" (Nhật), "zh-CN" (Trung), "ko-KR" (Hàn)
// rate: 1.0 (tốc độ thường), 0.7 (đọc chậm để nghe chép chính tả)
//
// Trả về Promise<{ ok: boolean, message?: string }> để giao diện hiện thông báo
// (thay cho alert) khi máy thiếu giọng đọc hoặc phát âm thanh thất bại.
export async function speakText(text, lang = "en-US", rate = 1.0) {
  const avail = await checkVoiceAvailability(lang);

  if (avail.status === "unsupported" || avail.status === "missing") {
    return { ok: false, message: avail.message };
  }

  const synth = window.speechSynthesis;
  synth.cancel(); // Ngắt câu đang đọc dở nếu bấm lại

  // Chrome đôi khi bỏ qua speak() gọi ngay sau cancel(), nên chờ một nhịp ngắn
  await new Promise(resolve => setTimeout(resolve, 60));

  return new Promise((resolve) => {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang;
    utterance.rate = rate;
    if (avail.voice) utterance.voice = avail.voice;

    let settled = false;
    let timer = null;

    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(result);
    };

    utterance.onstart = () => finish({ ok: true });

    utterance.onerror = (event) => {
      const code = event && event.error;

      // Bị ngắt do người dùng bấm lại / chuyển câu: không phải lỗi
      if (code === "canceled" || code === "interrupted") {
        finish({ ok: true });
      } else if (code === "language-unavailable" || code === "voice-unavailable") {
        finish({
          ok: false,
          message: `Máy của bạn chưa có giọng đọc ${langName(lang)}. ${installVoiceHint()}`
        });
      } else if (code === "not-allowed") {
        finish({ ok: false, message: "Trình duyệt đang chặn phát âm thanh. Hãy bấm vào trang rồi thử lại." });
      } else {
        finish({ ok: false, message: "Không phát được giọng đọc (" + (code || "lỗi không xác định") + ")." });
      }
    };

    // Không nhận được phản hồi nào sau 3 giây: không chặn người dùng, coi như đã gửi lệnh đọc
    timer = setTimeout(() => finish({ ok: true }), 3000);

    synth.speak(utterance);
  });
}

export function stopSpeaking() {
  if ("speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}

// 2. Thu giọng nói từ micro và trả về chuỗi văn bản (Speech-to-Text)
//
// Luôn kết thúc (resolve hoặc reject) trong mọi trường hợp: có kết quả, im lặng, lỗi,
// micro tự tắt hoặc treo quá thời gian -> nút "Bấm để nói" không bao giờ bị kẹt.
//
// options.timeoutMs: thời gian thu tối đa (mặc định 12 giây).
const SPEECH_ERROR_MESSAGES = {
  "no-speech": "Không nghe thấy giọng nói. Hãy kiểm tra micro, nói to hơn một chút rồi thử lại.",
  "audio-capture": "Không tìm thấy micro. Hãy cắm micro hoặc chọn đúng micro trong cài đặt hệ thống.",
  "not-allowed": "Trình duyệt chưa được cấp quyền dùng micro. Bấm vào biểu tượng ổ khóa cạnh thanh địa chỉ để cho phép.",
  "service-not-allowed": "Trình duyệt này không cho phép nhận diện giọng nói. Hãy thử Chrome hoặc Edge.",
  "network": "Mất kết nối mạng. Nhận diện giọng nói cần có Internet.",
  "language-not-supported": "Trình duyệt chưa hỗ trợ nhận diện ngôn ngữ này.",
  "aborted": "Đã hủy thu âm."
};

let activeRecognition = null;

// Hủy lượt thu âm đang chạy (nếu có)
export function stopListening() {
  if (activeRecognition) {
    try {
      activeRecognition.abort();
    } catch (err) {
      // bỏ qua: lượt thu có thể đã kết thúc
    }
    activeRecognition = null;
  }
}

export function listenSpeech(lang = "en-US", options = {}) {
  const timeoutMs = options.timeoutMs ?? 12000;

  return new Promise((resolve, reject) => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      reject(new Error("Trình duyệt không hỗ trợ nhận diện giọng nói (nên dùng Chrome/Edge)."));
      return;
    }

    // Chỉ cho phép một lượt thu tại một thời điểm
    stopListening();

    const recognition = new SpeechRecognition();
    recognition.lang = lang;
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.continuous = false;

    let settled = false;
    let timedOut = false;
    let stopTimer = null;
    let forceTimer = null;

    const cleanup = () => {
      clearTimeout(stopTimer);
      clearTimeout(forceTimer);
      if (activeRecognition === recognition) activeRecognition = null;
    };

    // Đảm bảo chỉ kết thúc đúng một lần
    const finish = (fn, value) => {
      if (settled) return;
      settled = true;
      cleanup();
      fn(value);
    };

    const noSpeechError = () =>
      new Error(timedOut
        ? "Hết thời gian thu âm mà chưa nghe thấy giọng nói. Hãy bấm lại và bắt đầu nói ngay."
        : SPEECH_ERROR_MESSAGES["no-speech"]);

    recognition.onresult = (event) => {
      const transcript = Array.from(event.results)
        .map(r => (r[0] ? r[0].transcript : ""))
        .join(" ")
        .trim();

      if (transcript) finish(resolve, transcript);
      else finish(reject, noSpeechError());
    };

    recognition.onnomatch = () => finish(reject, noSpeechError());

    recognition.onerror = (event) => {
      const code = event && event.error;
      if (code === "no-speech") {
        finish(reject, noSpeechError());
      } else {
        let message = SPEECH_ERROR_MESSAGES[code] || ("Lỗi thu âm: " + code);

        // Lỗi mạng / dịch vụ trên trình duyệt không phải Chrome, Edge: gợi ý đổi trình duyệt
        if (code === "network" || code === "service-not-allowed") {
          const notice = getSpeechInputNotice();
          if (notice.level === "uncertain") message += " " + notice.message;
        }

        finish(reject, new Error(message));
      }
    };

    // Micro tự tắt mà không có kết quả / lỗi (trường hợp gây kẹt nút ở bản cũ)
    recognition.onend = () => finish(reject, noSpeechError());

    // Quá thời gian: dừng thu (nếu đã nghe được gì thì engine vẫn trả kết quả qua onresult)
    stopTimer = setTimeout(() => {
      timedOut = true;
      try { recognition.stop(); } catch (err) { /* bỏ qua */ }

      // Nếu engine không phản hồi sau khi stop() thì hủy hẳn
      forceTimer = setTimeout(() => {
        try { recognition.abort(); } catch (err) { /* bỏ qua */ }
        finish(reject, noSpeechError());
      }, 2500);
    }, timeoutMs);

    activeRecognition = recognition;

    try {
      recognition.start();
    } catch (err) {
      finish(reject, new Error("Không thể bắt đầu thu âm: " + (err.message || err)));
    }
  });
}

// 3. Chấm điểm nghe chép chính tả / phát âm
//
// Cách chấm: căn chỉnh (alignment) hai chuỗi từ bằng thuật toán khoảng cách Levenshtein,
// nên thiếu / thừa / sai một từ chỉ ảnh hưởng đúng từ đó, các từ còn lại vẫn được so khớp đúng.
// (Bản cũ so theo đúng vị trí nên lệch 1 từ là sai cả phần phía sau.)
//
// Hỗ trợ cả ngôn ngữ cách khoảng trắng (Anh...) lẫn chữ Hán / Nhật (so từng ký tự).

const CJK_REGEX = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff]/;

// Tách văn bản thành các "token" để so sánh
function tokenizeForGrading(str, isCJK) {
  let text = String(str || "")
    .normalize("NFC")
    .toLowerCase()
    .replace(/[\u2018\u2019\u02bc`]/g, "'"); // đồng nhất các dạng dấu nháy đơn: don’t -> don't

  if (isCJK) {
    // Bỏ mọi dấu câu và khoảng trắng, so từng ký tự
    return Array.from(text.replace(/[^\p{L}\p{N}]+/gu, ""));
  }

  // Giữ lại dấu nháy đơn nằm giữa chữ (don't, it's), thay các ký hiệu khác bằng dấu cách
  return text
    .replace(/[^\p{L}\p{N}'\s]+/gu, " ")
    .split(/\s+/)
    .map(tok => tok.replace(/^'+|'+$/g, ""))
    .filter(Boolean);
}

// Căn chỉnh hai mảng token, trả về danh sách thao tác theo đúng thứ tự xuất hiện
function alignTokens(expected, actual) {
  const n = expected.length;
  const m = actual.length;

  // dp[i][j] = số thao tác tối thiểu để biến expected[0..i) thành actual[0..j)
  const dp = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = 0; i <= n; i++) dp[i][0] = i;
  for (let j = 0; j <= m; j++) dp[0][j] = j;

  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const cost = expected[i - 1] === actual[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j - 1] + cost, // khớp hoặc thay thế
        dp[i - 1][j] + 1,        // thiếu (người dùng bỏ sót từ đúng)
        dp[i][j - 1] + 1         // thừa (người dùng thêm từ không có)
      );
    }
  }

  // Lần ngược để dựng lại danh sách thao tác (ưu tiên: khớp/thay > thiếu > thừa)
  const ops = [];
  let i = n;
  let j = m;

  while (i > 0 || j > 0) {
    if (
      i > 0 && j > 0 &&
      dp[i][j] === dp[i - 1][j - 1] + (expected[i - 1] === actual[j - 1] ? 0 : 1)
    ) {
      const same = expected[i - 1] === actual[j - 1];
      ops.push({
        type: same ? "match" : "wrong",
        expected: expected[i - 1],
        actual: actual[j - 1]
      });
      i--;
      j--;
    } else if (i > 0 && dp[i][j] === dp[i - 1][j] + 1) {
      ops.push({ type: "missing", expected: expected[i - 1], actual: "" });
      i--;
    } else {
      ops.push({ type: "extra", expected: "", actual: actual[j - 1] });
      j--;
    }
  }

  return ops.reverse();
}

/**
 * @param {string} userText   Nội dung người dùng gõ hoặc nói.
 * @param {string} targetText Câu chuẩn.
 * @returns {{
 *   isExact: boolean,          // đúng hoàn toàn (không sai, không thiếu, không thừa)
 *   accuracy: number,          // 0-100: số từ đúng / số từ nhiều hơn giữa hai bên
 *   wordReport: Array<{expected:string, actual:string, isMatch:boolean}>, // theo từng từ của câu chuẩn
 *   diff: Array<{type:"match"|"wrong"|"missing"|"extra", expected:string, actual:string}>, // theo thứ tự thực tế
 *   extraTokens: string[],     // các từ người dùng thêm thừa
 *   matchedCount: number,
 *   totalTarget: number,
 *   totalSpoken: number
 * }}
 */
export function gradeSpeechText(userText, targetText) {
  const isCJK = CJK_REGEX.test(targetText);

  const userTokens = tokenizeForGrading(userText, isCJK);
  const targetTokens = tokenizeForGrading(targetText, isCJK);

  if (targetTokens.length === 0) {
    return {
      isExact: false,
      accuracy: 0,
      wordReport: [],
      diff: [],
      extraTokens: [],
      matchedCount: 0,
      totalTarget: 0,
      totalSpoken: userTokens.length
    };
  }

  const diff = alignTokens(targetTokens, userTokens);

  const wordReport = diff
    .filter(op => op.type !== "extra")
    .map(op => ({
      expected: op.expected,
      actual: op.actual,
      isMatch: op.type === "match"
    }));

  const extraTokens = diff.filter(op => op.type === "extra").map(op => op.actual);
  const matchedCount = diff.filter(op => op.type === "match").length;

  const denominator = Math.max(targetTokens.length, userTokens.length);
  const accuracy = Math.round((matchedCount / denominator) * 100);

  return {
    isExact: matchedCount === targetTokens.length && userTokens.length === targetTokens.length,
    accuracy,
    wordReport,
    diff,
    extraTokens,
    matchedCount,
    totalTarget: targetTokens.length,
    totalSpoken: userTokens.length
  };
}