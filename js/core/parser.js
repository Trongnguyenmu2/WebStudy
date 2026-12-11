/**
 * ============================================================
 * STUDY WEB - SMART PARSER (Không cần API, chạy < 50ms)
 * ============================================================
 * Thay thế regex cứng bằng bộ phân tích heuristic đa bố cục:
 * - Đọc .docx kèm xử lý BẢNG (<w:tbl>) và nhận diện chữ IN ĐẬM /
 *   GẠCH CHÂN / TÔ MÀU ở đáp án (kể cả khi nhiều phương án nằm ngang).
 * - Tự tách bảng đáp án ở cuối đề (dạng text hoặc bảng Word) và ghép vào câu.
 * - Hỗ trợ phương án nằm ngang trên 1 dòng (A. ... B. ... C. ... D. ...),
 *   nhiều dòng, 2-6 lựa chọn (A-F), đánh dấu *, Đúng/Sai, Sắp xếp,
 *   Điền khuyết, Tự luận ngắn và Flashcard.
 * - Không làm rơi câu bị thiếu đáp án: giữ lại câu và đánh dấu để review.
 * ============================================================
 */

const LETTERS = ["A", "B", "C", "D", "E", "F"];

const DEFAULT_RENDERS = {
  abcd: { inputType: "radio" },
  multi_choice: { inputType: "checkbox" },
  true_false: { inputType: "radio" },
  ordering: { inputType: "text" },
  fill: { inputType: "text" },
  short_answer: { inputType: "text" },
  flashcard: { inputType: "flip" },
};

// ============================================================
// 1. ĐỌC FILE DOCX (BẢNG WORD + NHẬN DIỆN ĐÁP ÁN BÔI ĐẬM / MÀU)
// ============================================================
function isRunMarked(rPr, ns) {
  if (!rPr) return false;
  const b = rPr.getElementsByTagNameNS(ns, "b")[0];
  const u = rPr.getElementsByTagNameNS(ns, "u")[0];
  const hl = rPr.getElementsByTagNameNS(ns, "highlight")[0];
  const color = rPr.getElementsByTagNameNS(ns, "color")[0];

  const valOf = (el) => (el.getAttributeNS(ns, "val") || el.getAttribute("w:val") || "").toLowerCase();
  const isBold = Boolean(b) && !["0", "false", "off"].includes(valOf(b));
  const isUnderline = Boolean(u) && !["none", "0", "false", "off"].includes(valOf(u));
  const isHighlight = Boolean(hl);
  const colorVal = color
    ? (color.getAttributeNS(ns, "val") || color.getAttribute("w:val") || "").toUpperCase()
    : "";
  const isColored = Boolean(colorVal && colorVal !== "AUTO" && colorVal !== "000000");

  return isBold || isUnderline || isHighlight || isColored;
}

function extractParagraphText(p, ns, numbering) {
  const runs = Array.from(p.getElementsByTagNameNS(ns, "r"));
  const segments = [];

  // Nhãn do Word tự đánh số (Câu 1:, A., B. ...) không nằm trong XML text -> phải tự dựng lại
  const autoLabel = numbering ? numbering.labelFor(p) : "";
  if (autoLabel) segments.push({ text: autoLabel + " ", marked: false });

  for (const r of runs) {
    const rPr = r.getElementsByTagNameNS(ns, "rPr")[0];
    const marked = isRunMarked(rPr, ns);

    let runText = "";
    const nodes = r.getElementsByTagNameNS(ns, "*");
    for (const node of nodes) {
      if (node.localName === "t") runText += node.textContent;
      else if (node.localName === "tab") runText += "\t";
      else if (node.localName === "br" || node.localName === "cr") runText += "\n";
    }
    if (runText) segments.push({ text: runText, marked });
  }

  const fullText = segments.map((s) => s.text).join("");
  const hasAnyMarked = segments.some((s) => s.marked && s.text.trim());
  if (!hasAnyMarked) return fullText;

  // Nếu dòng có các phương án A/B/C/D (kể cả nằm ngang), chỉ gắn * vào phương án có run được đánh dấu
  const optTokenRe = /(^|\s)(\*?\s*[A-Fa-f][.)]\s+)/g;
  const matches = [...fullText.matchAll(optTokenRe)];
  if (matches.length > 0) {
    // Tính vùng ký tự của từng phương án và kiểm tra có overlap với run marked không
    const markedRanges = [];
    let pos = 0;
    for (const seg of segments) {
      if (seg.marked && seg.text.trim()) {
        markedRanges.push([pos, pos + seg.text.length]);
      }
      pos += seg.text.length;
    }

    let rebuilt = "";
    let lastIdx = 0;
    for (let i = 0; i < matches.length; i++) {
      const m = matches[i];
      const prefixSpace = m[1];
      const label = m[2];
      const hasStar = label.trim().startsWith("*");
      const coreLabel = label.replace(/^\*?\s*/, ""); // "B. " (bỏ * và khoảng trắng thừa)
      const labelStart = m.index + prefixSpace.length;
      const nextStart = i + 1 < matches.length ? matches[i + 1].index : fullText.length;

      // Vị trí thật của chữ cái phương án (bỏ qua khoảng trắng/dấu * đứng trước)
      const coreStart = labelStart + (label.length - coreLabel.length);
      const overlapsMarked = markedRanges.some(([ms, me]) => ms < nextStart && me > coreStart);
      rebuilt += fullText.slice(lastIdx, labelStart);
      // Luôn đặt dấu * sát ngay trước chữ cái phương án
      rebuilt += (hasStar || overlapsMarked ? "*" : "") + coreLabel;
      lastIdx = labelStart + label.length;
    }
    rebuilt += fullText.slice(lastIdx);
    return rebuilt;
  }

  return fullText;
}

function extractTableLines(tbl, ns, numbering) {
  const rows = Array.from(tbl.children).filter((el) => el.localName === "tr");
  const grid = rows.map((tr) => {
    const cells = Array.from(tr.children).filter((el) => el.localName === "tc");
    return cells.map((tc) => {
      const ps = Array.from(tc.getElementsByTagNameNS(ns, "p"));
      return ps
        .map((p) => extractParagraphText(p, ns, numbering).trim())
        .filter(Boolean)
        .join("\n")
        .trim();
    });
  });

  // Kiểm tra xem bảng này có phải là BẢNG ĐÁP ÁN không
  const pairs = [];
  const flatCells = grid.flat().map((c) => c.trim()).filter(Boolean);
  const inlinePairRe = /^(?:Câu\s*)?(\d{1,4})\s*[.):\-]?\s*([A-Fa-f](?:\s*,\s*[A-Fa-f])*|Đúng|Sai|True|False)$/i;
  const ansOnlyRe = /^([A-Fa-f](?:\s*,\s*[A-Fa-f])*|Đúng|Sai|True|False)$/i;
  const numOnlyRe = /^(?:Câu\s*)?(\d{1,4})\s*[.):\-]?$/i;

  // Kiểu 1: Các ô dạng "1.A", "2.C" hoặc cặp ô ngang [ "1", "A" ]
  let inlineHits = 0;
  for (const c of flatCells) {
    if (inlinePairRe.test(c)) inlineHits++;
  }
  if (inlineHits >= 2 && inlineHits >= flatCells.length * 0.5) {
    for (const c of flatCells) {
      const m = c.match(inlinePairRe);
      if (m) pairs.push(`${m[1]}.${m[2].replace(/\s+/g, "")}`);
    }
    return ["BẢNG ĐÁP ÁN:", pairs.join("  ")];
  }

  // Kiểu 2: Bảng theo hàng ngang: hàng i là số câu [1, 2, 3...], hàng i+1 là đáp án [A, B, C...]
  for (let r = 0; r + 1 < grid.length; r++) {
    const rowTop = grid[r];
    const rowBot = grid[r + 1];
    let colMatches = 0;
    const rowPairs = [];
    const len = Math.min(rowTop.length, rowBot.length);
    for (let c = 0; c < len; c++) {
      const nm = rowTop[c].match(numOnlyRe);
      const am = rowBot[c].match(ansOnlyRe);
      if (nm && am) {
        colMatches++;
        rowPairs.push(`${nm[1]}.${am[1].replace(/\s+/g, "")}`);
      }
    }
    if (colMatches >= 2) {
      pairs.push(...rowPairs);
    }
  }
  if (pairs.length >= 2) {
    return ["BẢNG ĐÁP ÁN:", pairs.join("  ")];
  }

  // Kiểu 3: Bảng 2 cột (hoặc nhiều cặp cột) [Số câu | Đáp án]
  for (const row of grid) {
    for (let c = 0; c + 1 < row.length; c += 2) {
      const nm = row[c].match(numOnlyRe);
      const am = row[c + 1].match(ansOnlyRe);
      if (nm && am) pairs.push(`${nm[1]}.${am[1].replace(/\s+/g, "")}`);
    }
  }
  if (pairs.length >= 2) {
    return ["BẢNG ĐÁP ÁN:", pairs.join("  ")];
  }

  // Bảng nội dung thông thường: nối các ô trên từng hàng, giữ nguyên thứ tự hàng
  return grid
    .map((row) => row.filter(Boolean).join("   "))
    .filter(Boolean);
}

// ------------------------------------------------------------
// Đánh số tự động của Word (Câu 1., A., B. ... sinh ra từ numbering.xml)
// ------------------------------------------------------------
const xmlChild = (el, name) => (el ? Array.from(el.children).find((c) => c.localName === name) : undefined);
const xmlVal = (el, ns) => (el ? el.getAttributeNS(ns, "val") || el.getAttribute("w:val") || "" : "");
const xmlAttr = (el, ns, name) => (el ? el.getAttributeNS(ns, name) || el.getAttribute("w:" + name) || "" : "");

function formatListNumber(n, fmt) {
  const toLetters = (x) => {
    let out = "";
    while (x > 0) {
      x -= 1;
      out = String.fromCharCode(65 + (x % 26)) + out;
      x = Math.floor(x / 26);
    }
    return out;
  };
  const toRoman = (x) => {
    const map = [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];
    let out = "";
    for (const [v, r] of map) while (x >= v) { out += r; x -= v; }
    return out;
  };
  switch (fmt) {
    case "upperLetter": return toLetters(n);
    case "lowerLetter": return toLetters(n).toLowerCase();
    case "upperRoman": return toRoman(n);
    case "lowerRoman": return toRoman(n).toLowerCase();
    case "decimalZero": return String(n).padStart(2, "0");
    default: return String(n);
  }
}

async function buildNumberingContext(zip, ns) {
  const numFile = zip.file("word/numbering.xml");
  if (!numFile) return null;

  const stylesFileEarly = zip.file("word/styles.xml");
  const [numText, stylesText] = await Promise.all([
    numFile.async("text"),
    stylesFileEarly ? stylesFileEarly.async("text") : Promise.resolve(""),
  ]);
  const numDoc = new DOMParser().parseFromString(numText, "application/xml");
  if (numDoc.getElementsByTagName("parsererror").length > 0) return null;

  const abstracts = new Map(); // abstractNumId -> [levels]
  for (const an of Array.from(numDoc.getElementsByTagNameNS(ns, "abstractNum"))) {
    const levels = [];
    for (const lvl of Array.from(an.children).filter((c) => c.localName === "lvl")) {
      const il = Number(xmlAttr(lvl, ns, "ilvl")) || 0;
      levels[il] = {
        start: Number(xmlVal(xmlChild(lvl, "start"), ns)) || 1,
        fmt: xmlVal(xmlChild(lvl, "numFmt"), ns) || "decimal",
        text: xmlVal(xmlChild(lvl, "lvlText"), ns),
      };
    }
    abstracts.set(xmlAttr(an, ns, "abstractNumId"), levels);
  }

  const nums = new Map(); // numId -> { levels, key, overrides }
  for (const num of Array.from(numDoc.getElementsByTagNameNS(ns, "num"))) {
    const numId = xmlAttr(num, ns, "numId");
    const absId = xmlVal(xmlChild(num, "abstractNumId"), ns);
    const overrides = new Map();
    for (const ov of Array.from(num.children).filter((c) => c.localName === "lvlOverride")) {
      const so = xmlChild(ov, "startOverride");
      if (so) overrides.set(Number(xmlAttr(ov, ns, "ilvl")) || 0, Number(xmlVal(so, ns)));
    }
    nums.set(numId, {
      levels: abstracts.get(absId) || [],
      key: overrides.size > 0 ? "n" + numId : "a" + absId,
      overrides,
    });
  }

  // Style có gắn numbering (VD: style "List Number")
  const styles = new Map();
  if (stylesText) {
    const stDoc = new DOMParser().parseFromString(stylesText, "application/xml");
    for (const st of Array.from(stDoc.getElementsByTagNameNS(ns, "style"))) {
      const pPr = xmlChild(st, "pPr");
      const numPr = xmlChild(pPr, "numPr");
      styles.set(xmlAttr(st, ns, "styleId"), {
        basedOn: xmlVal(xmlChild(st, "basedOn"), ns),
        numId: numPr && xmlChild(numPr, "numId") ? xmlVal(xmlChild(numPr, "numId"), ns) : undefined,
        ilvl: numPr && xmlChild(numPr, "ilvl") ? Number(xmlVal(xmlChild(numPr, "ilvl"), ns)) || 0 : undefined,
      });
    }
  }
  const resolveStyle = (id, depth = 0) => {
    const st = styles.get(id);
    if (!st || depth > 6) return undefined;
    if (st.numId !== undefined) return st;
    return st.basedOn ? resolveStyle(st.basedOn, depth + 1) : undefined;
  };

  const counters = new Map();

  return {
    labelFor(p) {
      const pPr = xmlChild(p, "pPr");
      const numPr = xmlChild(pPr, "numPr");
      let numId = numPr && xmlChild(numPr, "numId") ? xmlVal(xmlChild(numPr, "numId"), ns) : undefined;
      let ilvl = numPr && xmlChild(numPr, "ilvl") ? Number(xmlVal(xmlChild(numPr, "ilvl"), ns)) || 0 : undefined;

      if (numId === undefined) {
        const ps = xmlChild(pPr, "pStyle");
        const st = ps ? resolveStyle(xmlVal(ps, ns)) : undefined;
        if (st) {
          numId = st.numId;
          if (ilvl === undefined) ilvl = st.ilvl;
        }
      }
      if (numId === undefined || numId === "0" || numId === "") return "";
      ilvl = ilvl || 0;

      const num = nums.get(numId);
      const lvl = num && num.levels[ilvl];
      if (!lvl || lvl.fmt === "bullet" || lvl.fmt === "none" || !/%\d/.test(lvl.text)) return "";

      const startOf = (l) => (num.overrides.has(l) ? num.overrides.get(l) : (num.levels[l] && num.levels[l].start) || 1);
      const cs = counters.get(num.key) || [];
      cs[ilvl] = cs[ilvl] === undefined ? startOf(ilvl) : cs[ilvl] + 1;
      cs.length = ilvl + 1; // sang mục mới thì cấp con phải đếm lại từ đầu
      counters.set(num.key, cs);

      return lvl.text.replace(/%(\d)/g, (_, d) => {
        const l = Number(d) - 1;
        const value = cs[l] === undefined ? startOf(l) : cs[l];
        const fmt = (num.levels[l] && num.levels[l].fmt) || "decimal";
        return formatListNumber(value, fmt);
      });
    },
  };
}

// JSZip chỉ tải 1 lần rồi dùng lại; gọi preloadDocxEngine() lúc mở trang để lần chọn file đầu tiên không phải chờ mạng
let jszipPromise = null;
export function preloadDocxEngine() {
  if (!jszipPromise) {
    jszipPromise = import("https://esm.sh/jszip@3.10.1")
      .then((m) => m.default)
      .catch((err) => {
        jszipPromise = null; // lỗi mạng thì cho phép thử lại
        throw err;
      });
  }
  return jszipPromise;
}

export async function extractDocxText(file) {
  if (!file) throw new Error("Bạn chưa chọn tệp.");
  if (file.size === 0) {
    throw new Error("Tệp đang rỗng (0 KB). Hãy mở tệp bằng Word, nhập nội dung và nhấn Ctrl + S trước khi tải lên.");
  }
  if (!file.name.toLowerCase().endsWith(".docx")) {
    throw new Error("Chỉ hỗ trợ tệp .docx.");
  }

  const buffer = await file.arrayBuffer();
  const header = new Uint8Array(buffer.slice(0, 4));
  if (header[0] !== 0x50 || header[1] !== 0x4b) {
    throw new Error("Tệp DOCX không hợp lệ hoặc bị hỏng.");
  }

  const JSZip = await preloadDocxEngine();
  const zip = await JSZip.loadAsync(buffer);
  const docXmlFile = zip.file("word/document.xml");
  if (!docXmlFile) {
    throw new Error("Không tìm thấy nội dung Word trong tệp DOCX.");
  }

  const xmlText = await docXmlFile.async("text");
  const xmlDoc = new DOMParser().parseFromString(xmlText, "application/xml");
  if (xmlDoc.getElementsByTagName("parsererror").length > 0) {
    throw new Error("Cấu trúc XML trong tệp Word không hợp lệ.");
  }

  const ns = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
  const body = xmlDoc.getElementsByTagNameNS(ns, "body")[0] || xmlDoc.documentElement;
  const lines = [];

  let numbering = null;
  try {
    // Bỏ qua bước này nếu tài liệu không dùng đánh số/style nào (đa số đề gõ tay)
    if (xmlText.includes("numPr") || xmlText.includes("pStyle")) {
      numbering = await buildNumberingContext(zip, ns);
    }
  } catch (e) {
    console.warn("Không đọc được đánh số tự động của Word:", e);
  }

  // Duyệt theo đúng thứ tự tài liệu, đi xuyên qua content control (w:sdt)
  const walk = (parent) => {
    for (const child of Array.from(parent.children)) {
      if (child.localName === "p") {
        lines.push(extractParagraphText(child, ns, numbering));
      } else if (child.localName === "tbl") {
        lines.push(...extractTableLines(child, ns, numbering));
      } else if (child.localName === "sdt") {
        const content = Array.from(child.children).find((c) => c.localName === "sdtContent");
        if (content) walk(content);
      }
    }
  };
  walk(body);

  return lines.join("\n");
}

// ============================================================
// 2. CHUẨN HÓA VĂN BẢN
// ============================================================
function normalizeText(text) {
  return String(text || "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/[\u00A0\u2000-\u200A\u202F\u205F\u3000]/g, " ")
    .replace(/[\u200B-\u200D\u2060\uFEFF]/g, "")
    .replace(/\u2028|\u2029/g, "\n")
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .split("\n")
    .map((line) => line.replace(/[ \t]+$/g, ""))
    .join("\n");
}

// ============================================================
// 3. TÁCH BẢNG ĐÁP ÁN Ở CUỐI ĐỀ (VD: 1.A  2.C  3-B  4:D)
// ============================================================
function extractTrailingAnswerKey(text) {
  const lines = text.split("\n");
  // Cho phép cả "ĐÁP ÁN" đứng riêng lẫn "ĐÁP ÁN: 1-A, 2-B, 3-C" trên cùng một dòng
  const keyHeaderRe = /^\s*(?:BẢNG\s+ĐÁP\s+ÁN|ĐÁP\s+ÁN(?:\s+THAM\s+KHẢO)?|ANSWER\s+KEY|KEY)\s*[:\-]?\s*(.*)$/i;
  const inlineKeyStartRe = /^\d{1,4}\s*[.):\-]?\s*(?:[A-Fa-f](?![\p{L}\d])|Đúng|Sai|True|False)/iu;
  const isKeyHeader = (line) => {
    const m = line.match(keyHeaderRe);
    if (!m) return false;
    const rest = (m[1] || "").trim();
    return rest === "" || inlineKeyStartRe.test(rest);
  };
  const pairLineRe = /^\s*(?:\d+\s*[.):\-]?\s*[A-Fa-f](?:\s*,\s*[A-Fa-f])*|\d+\s*[.):\-]?\s*(?:Đúng|Sai|True|False))(?:\s+|$)/i;

  let headerIdx = -1;
  for (let i = Math.max(0, lines.length - 60); i < lines.length; i++) {
    if (isKeyHeader(lines[i])) {
      headerIdx = i;
      break;
    }
  }

  let startIdx = headerIdx;
  if (startIdx === -1) {
    let consecutive = 0;
    for (let i = lines.length - 1; i >= Math.max(0, lines.length - 25); i--) {
      const l = lines[i].trim();
      if (!l) continue;
      if (pairLineRe.test(l) && !/[?？]$/.test(l) && l.length < 120) {
        consecutive++;
        startIdx = i;
      } else {
        break;
      }
    }
    if (consecutive < 2) startIdx = -1;

    // Bảng đáp án gói gọn trên 1 dòng: "1.A  2.B  3.C  4.D"
    if (startIdx === -1) {
      let last = lines.length - 1;
      while (last >= 0 && !lines[last].trim()) last--;
      if (last >= 0) {
        const lineRe = /(?:^|[\s;|])(\d{1,4})\s*[.):\-]?\s*([A-Fa-f](?:\s*,\s*[A-Fa-f])*|Đúng|Sai|True|False)(?=$|[\s;|,])/gi;
        const hits = [...lines[last].matchAll(lineRe)];
        const leftover = lines[last].replace(lineRe, " ").replace(/[\s;|,]+/g, "");
        if (hits.length >= 2 && leftover === "") startIdx = last;
      }
    }
  }

  if (startIdx === -1) {
    return { bodyText: text, answerKey: new Map() };
  }

  const tail = lines.slice(startIdx).join("\n");
  const answerKey = new Map();
  const pairRegex = /(?:^|[\s;|])(\d{1,4})\s*[.):\-]?\s*([A-Fa-f](?:\s*,\s*[A-Fa-f])*|Đúng|Sai|True|False)(?=$|[\s;|,])/gi;
  let m;
  while ((m = pairRegex.exec(tail)) !== null) {
    const qNum = Number(m[1]);
    let ans = m[2].trim();
    if (/^(đúng|true)$/i.test(ans)) ans = "Đúng";
    else if (/^(sai|false)$/i.test(ans)) ans = "Sai";
    else ans = ans.toUpperCase().replace(/\s+/g, "");
    if (!answerKey.has(qNum)) answerKey.set(qNum, ans);
  }

  if (answerKey.size === 0) {
    return { bodyText: text, answerKey: new Map() };
  }

  return {
    bodyText: lines.slice(0, startIdx).join("\n").trim(),
    answerKey,
  };
}

// ============================================================
// 4. TÁCH KHỐI CÂU HỎI LINH HOẠT
// ============================================================
function splitIntoBlocks(text) {
  const cleaned = text.replace(/^[ \t]*-{3,}[ \t]*$/gm, "");
  const lines = cleaned.split("\n");

  const explicitMarker = /^[ \t]*(?:Câu(?:\s+hỏi)?|Cau|Bài|Question|Q)\s*(\d+)\s*[:.)\-]?/i;
  const numericMarker = /^[ \t]*(\d{1,3})\s*[.)]\s+\S/;

  const hasExplicit = lines.some((l) => explicitMarker.test(l));
  const numCount = lines.filter((l) => numericMarker.test(l)).length;
  const useNumeric = !hasExplicit && numCount >= 2;

  let rawBlocks = [];
  if (hasExplicit || useNumeric) {
    let current = [];
    let currentHasBodySignals = false;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const isExp = explicitMarker.test(line);
      const numM = useNumeric ? line.match(numericMarker) : null;
      const isNum = Boolean(numM);

      let shouldSplit = false;
      if (current.length > 0) {
        if (hasExplicit) {
          shouldSplit = isExp;
        } else if (isNum) {
          const n = Number(numM[1]);
          const prevLine = current[current.length - 1] || "";
          const prevWasSubItem = /^\s*\d+\s*[.)]\s+/.test(prevLine);
          if (n === 1 && !currentHasBodySignals) {
            shouldSplit = false;
          } else if (prevWasSubItem && !currentHasBodySignals) {
            shouldSplit = false;
          } else {
            shouldSplit = true;
          }
        }
      }

      if (shouldSplit) {
        rawBlocks.push(current.join("\n"));
        current = [];
        currentHasBodySignals = false;
      }
      if (/^(?:\*?\(?[A-Fa-f]\)?[.):\-]|Đáp án|ĐA|Thứ tự|Answer|Key|Mặt sau|Giải thích)/i.test(line.trim())) {
        currentHasBodySignals = true;
      }
      current.push(line);
    }
    if (current.length > 0) rawBlocks.push(current.join("\n"));
  } else {
    rawBlocks = text.split(/\n\s*---\s*\n|\n\s*\n/);
  }

  return rawBlocks
    .map((b) =>
      b
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean)
        .join("\n")
    )
    .filter(Boolean);
}

// ============================================================
// 5. TÁCH PHƯƠNG ÁN NẰM NGANG TRÊN CÙNG 1 DÒNG
// ============================================================
function expandInlineOptions(lines) {
  const out = [];
  const inlineSplitRe = /\s+(?=(?:\*\s*)?[A-Fa-f][.)]\s+\S)/g;

  for (const line of lines) {
    const parts = line.split(inlineSplitRe).map((p) => p.trim()).filter(Boolean);
    const optStart = /^(?:\*\s*)?[A-Fa-f][.)]\s+/;
    if (parts.length >= 2 && optStart.test(parts[0])) {
      out.push(...parts);
    } else if (parts.length >= 3 && !optStart.test(parts[0])) {
      // "Câu hỏi ...? A. xxx B. yyy C. zzz" -> các phương án phải bắt đầu từ A và liên tiếp B, C, D...
      const optParts = parts.slice(1);
      const letters = optParts.map((p) => (p.match(/^(?:\*\s*)?([A-Fa-f])[.)]\s+/) || [])[1]);
      const sequential =
        letters.every(Boolean) &&
        letters[0].toUpperCase() === "A" &&
        letters.every((l, i) => l.toUpperCase() === LETTERS[i]);
      if (sequential) out.push(...parts);
      else out.push(line);
    } else {
      out.push(line);
    }
  }
  return out;
}

// ============================================================
// 6. PHÂN TÍCH TỪNG KHỐI (GIỮ CẢ CÂU THIẾU ĐÁP ÁN ĐỂ REVIEW)
// ============================================================
function parseSingleBlock(rawBlock, answerKey, renderMap) {
  let qNum = null;
  let hadQuestionPrefix = false;
  let block = rawBlock;

  const numMatch = block.match(/^\s*(?:(?:Câu(?:\s+hỏi)?|Cau|Bài|Question|Q)\s*(\d+)|(\d{1,3}))\s*[:.)\-]?\s*/i);
  if (numMatch) {
    qNum = Number(numMatch[1] || numMatch[2]);
    hadQuestionPrefix = true;
    block = block.slice(numMatch[0].length).trim();
  }

  const lines = expandInlineOptions(block.split("\n"));

  let explanation = "";
  const explIdx = lines.findIndex((l) => /^(?:Giải thích|Hướng dẫn|HD|Explanation|Note)\s*[:\-]/i.test(l));
  let mainLines = lines;
  if (explIdx >= 0) {
    const firstExpl = lines[explIdx].replace(/^(?:Giải thích|Hướng dẫn|HD|Explanation|Note)\s*[:\-]\s*/i, "").trim();
    const restExpl = lines.slice(explIdx + 1);
    explanation = [firstExpl, ...restExpl].filter(Boolean).join("\n").trim();
    mainLines = lines.slice(0, explIdx);
  }

  let explicitAnswer = "";
  const ansIdx = mainLines.findIndex((l) => /^(?:Đáp án(?:\s+đúng)?|ĐA|Thứ tự(?:\s+đúng)?|Answer|Key)\s*[:\-]/i.test(l));
  if (ansIdx >= 0) {
    explicitAnswer = mainLines[ansIdx]
      .replace(/^(?:Đáp án(?:\s+đúng)?|ĐA|Thứ tự(?:\s+đúng)?|Answer|Key)\s*[:\-]\s*/i, "")
      .trim();
    mainLines = [...mainLines.slice(0, ansIdx), ...mainLines.slice(ansIdx + 1)];
  }

  if (!explicitAnswer && qNum !== null && answerKey.has(qNum)) {
    explicitAnswer = answerKey.get(qNum);
  }

  const bodyJoined = mainLines.join("\n").trim();
  if (!bodyJoined) return null;

  // --- DẠNG 1: FLASHCARD ---
  const fcMatch = bodyJoined.match(
    /^(?:Mặt trước|Thuật ngữ|Front|Q)\s*[:\-]\s*([\s\S]+?)\n\s*(?:Mặt sau|Định nghĩa|Back|A)\s*[:\-]\s*([\s\S]*)$/i
  );
  if (fcMatch) {
    return {
      type: "flashcard",
      render: renderMap.flashcard || DEFAULT_RENDERS.flashcard,
      prompt: fcMatch[1].trim(),
      answer: fcMatch[2].trim(),
      explanation,
    };
  }

  // --- DẠNG 2: TRẮC NGHIỆM (ABCD / MULTI_CHOICE) ---
  const optionRe = /^(\*\s*)?\(?([A-Fa-f])\)?[.):\-]\s+(.+)$/;
  const options = [];
  const starredLetters = [];
  const promptLines = [];
  let inOptions = false;

  for (const line of mainLines) {
    const m = line.match(optionRe);
    if (m) {
      inOptions = true;
      const letter = m[2].toUpperCase();
      if (m[1]) starredLetters.push(letter);
      options.push({ letter, text: m[3].trim() });
    } else if (inOptions && options.length > 0) {
      options[options.length - 1].text += " " + line;
    } else {
      promptLines.push(line);
    }
  }

  if (options.length >= 2) {
    let ans = explicitAnswer;
    // Nếu TẤT CẢ phương án đều bị đánh dấu thì đó là định dạng chung của đề, không phải đáp án
    const starsAreFormatting = starredLetters.length >= 2 && starredLetters.length === options.length;
    if (!ans && starredLetters.length > 0 && !starsAreFormatting) {
      ans = starredLetters.join(", ");
    }
    // "1-a, 2-b" (bảng đáp án cả đề) không phải đáp án của riêng câu này
    if (/\d/.test(ans)) ans = "";
    const normalizedAns = ans
      .split(/[,;\-\s]+/)
      .map((s) => s.trim().toUpperCase())
      .filter((s) => LETTERS.includes(s));

    const uniqueAns = [...new Set(normalizedAns)];
    const type = uniqueAns.length > 1 ? "multi_choice" : "abcd";

    return {
      type,
      render: renderMap[type] || DEFAULT_RENDERS[type],
      prompt: promptLines.join("\n").trim(),
      options: options.slice(0, 6).map((o) => o.text),
      answer: uniqueAns.join(", "),
      explanation,
    };
  }

  // --- DẠNG 3: SẮP XẾP THỨ TỰ (ORDERING) - giữ cả khi thiếu Thứ tự ---
  const orderLineRe = /^\s*(\d+)\s*[.):]\s+(.+)$/;
  const orderItems = [];
  const orderPrompt = [];
  let inOrder = false;
  for (const line of mainLines) {
    const m = line.match(orderLineRe);
    if (m) {
      inOrder = true;
      orderItems.push(`${orderItems.length + 1}. ${m[2].trim()}`);
    } else if (!inOrder) {
      orderPrompt.push(line);
    }
  }
  if (orderItems.length >= 2) {
    return {
      type: "ordering",
      render: renderMap.ordering || DEFAULT_RENDERS.ordering,
      prompt: orderPrompt.join("\n").trim() || "Sắp xếp các mục sau theo đúng thứ tự:",
      options: orderItems.join("\n"),
      answer: explicitAnswer || "",
      explanation,
    };
  }

  // --- DẠNG 4: ĐÚNG / SAI (TRUE_FALSE) ---
  const hasTfHint = /\((?:Đúng\s*\/\s*Sai|Đ\s*\/\s*S|True\s*\/\s*False|T\s*\/\s*F)\)/i.test(bodyJoined);
  if (/^(đúng|sai|true|false|đ|s)$/i.test(explicitAnswer) || hasTfHint) {
    let tfAns = "";
    if (/^(đúng|true|đ)$/i.test(explicitAnswer)) tfAns = "Đúng";
    else if (/^(sai|false|s)$/i.test(explicitAnswer)) tfAns = "Sai";
    return {
      type: "true_false",
      render: renderMap.true_false || DEFAULT_RENDERS.true_false,
      prompt: bodyJoined,
      options: ["Đúng", "Sai"],
      answer: tfAns,
      explanation,
    };
  }

  // --- DẠNG 5: ĐIỀN KHUYẾT (FILL) - giữ cả khi thiếu đáp án ---
  if (/_{2,}|\[\s*\.{2,}\s*\]|\(\s*\.{2,}\s*\)/.test(bodyJoined)) {
    return {
      type: "fill",
      render: renderMap.fill || DEFAULT_RENDERS.fill,
      prompt: bodyJoined,
      answer: explicitAnswer || "",
      explanation,
    };
  }

  // --- DẠNG 6: TỰ LUẬN NGẮN (SHORT_ANSWER) - giữ cả khi thiếu đáp án nếu có dấu hiệu câu hỏi ---
  if (explicitAnswer || hadQuestionPrefix || /[?？]$/.test(bodyJoined)) {
    return {
      type: "short_answer",
      render: renderMap.short_answer || DEFAULT_RENDERS.short_answer,
      prompt: bodyJoined,
      answer: explicitAnswer || "",
      explanation,
    };
  }

  return null;
}

// ============================================================
// 7. HÀM CHÍNH: PARSE TEXT TO QUESTIONS
// ============================================================
export function parseQuestionsWithReport(rawText, templates = []) {
  const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
  if (typeof rawText !== "string") {
    throw new Error("Nội dung đầu vào phải là chuỗi văn bản.");
  }

  const renderMap = { ...DEFAULT_RENDERS };
  if (Array.isArray(templates)) {
    for (const tpl of templates) {
      if (tpl?.type && tpl?.render) renderMap[tpl.type] = tpl.render;
    }
  }

  const normalized = normalizeText(rawText);
  const { bodyText, answerKey } = extractTrailingAnswerKey(normalized);
  const blocks = splitIntoBlocks(bodyText);

  const questions = [];
  const failedBlocks = [];
  const missingAnswerIds = [];

  for (const block of blocks) {
    const q = parseSingleBlock(block, answerKey, renderMap);
    if (q && q.prompt) {
      q.id = questions.length + 1;
      if (!String(q.answer || "").trim()) {
        missingAnswerIds.push(q.id);
      }
      questions.push(q);
    } else {
      failedBlocks.push(block);
    }
  }

  const t1 = typeof performance !== "undefined" ? performance.now() : Date.now();
  return {
    questions,
    failedBlocks,
    answerKeySize: answerKey.size,
    missingAnswerCount: missingAnswerIds.length,
    missingAnswerIds,
    durationMs: Number((t1 - t0).toFixed(2)),
  };
}

export function parseTextToQuestions(rawText, templates = []) {
  const { questions, failedBlocks, missingAnswerCount } = parseQuestionsWithReport(rawText, templates);
  if (failedBlocks.length > 0) {
    console.warn(`Có ${failedBlocks.length} khối chưa khớp định dạng:`, failedBlocks);
  }
  if (missingAnswerCount > 0) {
    console.info(`Có ${missingAnswerCount} câu chưa có đáp án (đã giữ lại để bổ sung ở màn hình kiểm tra).`);
  }
  return questions;
}