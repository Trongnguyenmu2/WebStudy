/**
 * ============================================================
 * STUDY WEB - PARSER.JS (bản đã sửa lỗi)
 * ============================================================
 * Chức năng:
 * 1. Đọc nội dung file Word (.docx).
 * 2. Chuẩn hóa văn bản (ký tự lạ, dòng trống thừa...).
 * 3. Tách thành từng câu hỏi và đối chiếu với form.json.
 *
 * Các điểm đã sửa so với bản cũ:
 * - Chuẩn hóa NBSP / ký tự vô hình mà Word hay chèn vào.
 * - Tách câu theo "Câu N" thay vì chỉ theo dòng trống
 *   (Word thường có dòng trống giữa câu hỏi và các đáp án,
 *   làm 1 câu bị xé thành nhiều khối -> không khớp regex).
 * - Regex hỗ trợ thêm flags (detect.flags) và tự thử các flags
 *   phổ biến (không flag, "s", "ms") nếu template không khai báo.
 * - Ghi log các khối không khớp để dễ tìm lỗi trong Console (F12).
 * ============================================================
 */


/**
 * 1. ĐỌC NỘI DUNG FILE DOCX
 */
export async function extractDocxText(file) {
    if (!file) {
        throw new Error("Bạn chưa chọn tệp.");
    }

    if (file.size === 0) {
        throw new Error(
            "Tệp đang rỗng (0 KB). Hãy mở tệp bằng Word, nhập nội dung và nhấn Ctrl + S trước khi tải lên."
        );
    }

    if (!file.name.toLowerCase().endsWith(".docx")) {
        throw new Error("Chỉ hỗ trợ tệp .docx.");
    }

    const buffer = await file.arrayBuffer();

    // Kiểm tra chữ ký ZIP/DOCX ("PK")
    const header = new Uint8Array(buffer.slice(0, 4));

    if (header[0] !== 0x50 || header[1] !== 0x4B) {
        throw new Error("Tệp DOCX không hợp lệ hoặc bị hỏng.");
    }

    try {
        const JSZip = (
            await import("https://esm.sh/jszip@3.10.1")
        ).default;

        const zip = await JSZip.loadAsync(buffer);

        const docXmlFile = zip.file("word/document.xml");

        if (!docXmlFile) {
            throw new Error("Không tìm thấy nội dung Word trong tệp DOCX.");
        }

        const xmlText = await docXmlFile.async("text");

        const xmlDoc = new DOMParser().parseFromString(
            xmlText,
            "application/xml"
        );

        if (xmlDoc.getElementsByTagName("parsererror").length > 0) {
            throw new Error("Cấu trúc XML trong tệp Word không hợp lệ.");
        }

        const ns =
            "http://schemas.openxmlformats.org/wordprocessingml/2006/main";

        const paragraphs = Array.from(
            xmlDoc.getElementsByTagNameNS(ns, "p")
        );

        return paragraphs.map(p => {
            let text = "";

            const nodes = p.getElementsByTagNameNS(ns, "*");

            for (const node of nodes) {
                switch (node.localName) {
                    case "t":
                        text += node.textContent;
                        break;

                    case "tab":
                        text += "\t";
                        break;

                    case "br":
                    case "cr":
                        text += "\n";
                        break;
                }
            }

            return text;
        }).join("\n");

    } catch (err) {
        console.error("Lỗi đọc DOCX:", err);

        throw new Error(err.message || "Không thể đọc tệp DOCX.");
    }
}


/**
 * 2. CHUẨN HÓA VĂN BẢN
 *
 * - Đổi mọi kiểu xuống dòng về \n
 * - Đổi khoảng trắng đặc biệt (NBSP, thin space...) thành dấu cách
 * - Xóa ký tự vô hình (zero-width, BOM)
 * - Xóa khoảng trắng thừa cuối mỗi dòng
 */
function normalizeText(text) {
    return text
        .replace(/\r\n/g, "\n")
        .replace(/\r/g, "\n")
        .replace(/[\u00A0\u2000-\u200A\u202F\u205F\u3000]/g, " ")
        .replace(/[\u200B-\u200D\u2060\uFEFF]/g, "")
        .replace(/\u2028|\u2029/g, "\n")
        .split("\n")
        .map(line => line.replace(/[ \t]+$/g, ""))
        .join("\n");
}


/**
 * 2b. TIỀN XỬ LÝ MỘT KHỐI CÂU HỎI
 *
 * - Bỏ tiền tố "Câu 1:" ở đầu câu hỏi.
 * - Nếu đáp án đúng được đánh dấu bằng dấu * (ví dụ "*B. ..."):
 *     + bỏ dấu *
 *     + tự thêm dòng "Đáp án: B" (hoặc "Đáp án: B, C" nếu nhiều đáp án)
 *       để khớp với template trong form.json.
 */
function preprocessBlock(block) {
    // Bỏ tiền tố "Câu N:" / "Câu N." / "Câu N)"
    block = block.replace(
        /^\s*(?:Câu|Cau|Question)\s*\d+\s*[:.)\-]?\s*/i,
        ""
    );

    const lines = block.split("\n");
    const starred = [];

    const fixed = lines.map(line => {
        const m = line.match(/^\s*\*\s*([A-Da-d])\s*([.):\-].*)$/);

        if (m) {
            starred.push(m[1].toUpperCase());
            return m[1] + m[2];
        }

        return line;
    });

    if (starred.length === 0) {
        return fixed.join("\n");
    }

    const hasAnswerLine = fixed.some(l =>
        /^\s*(?:Đáp án(?: đúng)?|ĐA)\s*[:\-]/i.test(l)
    );

    if (!hasAnswerLine) {
        const answerLine = "Đáp án: " + starred.join(", ");

        const explIndex = fixed.findIndex(l =>
            /^\s*(?:Giải thích|Hướng dẫn|HD)\s*[:\-]/i.test(l)
        );

        if (explIndex >= 0) {
            fixed.splice(explIndex, 0, answerLine);
        } else {
            fixed.push(answerLine);
        }
    }

    return fixed.join("\n");
}


/**
 * 3. TÁCH VĂN BẢN THÀNH CÁC KHỐI CÂU HỎI
 *
 * Ưu tiên 1: tách theo dòng bắt đầu bằng "Câu N" (N là số).
 * Ưu tiên 2: tách theo dấu --- hoặc dòng trống (cách cũ).
 *
 * Trong mỗi khối, các dòng trống được bỏ đi để câu hỏi và
 * đáp án nằm liền nhau.
 */
function splitIntoBlocks(text) {
    // Bỏ các dòng phân cách --- (chỉ gồm dấu gạch ngang)
    const cleaned = text.replace(/^[ \t]*-{3,}[ \t]*$/gm, "");

    const questionStart = /^[ \t]*(?:Câu|Cau|Question)\s*\d+/i;
    const lines = cleaned.split("\n");

    const hasQuestionMarkers = lines.some(l => questionStart.test(l));

    let blocks = [];

    if (hasQuestionMarkers) {
        let current = [];

        for (const line of lines) {
            if (questionStart.test(line) && current.length > 0) {
                blocks.push(current.join("\n"));
                current = [];
            }

            current.push(line);
        }

        if (current.length > 0) {
            blocks.push(current.join("\n"));
        }
    } else {
        blocks = text.split(/\n\s*---\s*\n|\n\s*\n/);
    }

    return blocks
        .map(block =>
            block
                .split("\n")
                .map(l => l.trim())
                .filter(l => l !== "")
                .join("\n")
        )
        .filter(block => block !== "")
        .map(preprocessBlock);
}


/**
 * 4. THỬ ĐỐI CHIẾU KHỐI VỚI MỘT TEMPLATE
 *
 * Nếu template có detect.flags -> dùng đúng flags đó.
 * Nếu không -> thử lần lượt: "", "s", "ms".
 * (Regex nhiều dòng thường cần flag "s" để dấu . khớp cả xuống dòng,
 *  và "m" để ^ $ khớp theo từng dòng.)
 */
function matchTemplate(block, tpl) {
    const flagCandidates =
        typeof tpl.detect.flags === "string"
            ? [tpl.detect.flags]
            : ["", "s", "ms"];

    for (const flags of flagCandidates) {
        let regex;

        try {
            regex = new RegExp(tpl.detect.pattern, flags);
        } catch (err) {
            console.error(
                `Regex không hợp lệ ở template "${tpl.type}":`,
                err
            );
            return null;
        }

        const match = block.match(regex);

        if (match) {
            return match;
        }
    }

    return null;
}


/**
 * 5. HÀM PHỤ: BUILD QUESTION DATA
 */
function buildQuestionData(extractTemplate, regexGroups, type) {
    const result = {};

    regexGroups = regexGroups || {};

    for (const key in extractTemplate) {
        const value = extractTemplate[key];

        if (typeof value === "string" && value.startsWith("$")) {
            const groupName = value.slice(1);

            result[key] = regexGroups[groupName]?.trim() || "";
        }

        else if (Array.isArray(value)) {
            result[key] = value.map(v => {
                if (typeof v === "string" && v.startsWith("$")) {
                    const groupName = v.slice(1);

                    return regexGroups[groupName]?.trim() || "";
                }

                return v;
            });
        }

        else {
            result[key] = value;
        }
    }

    // Chuẩn hóa đáp án
    if (typeof result.answer === "string") {

        if (type === "abcd" || type === "multi_choice") {
            result.answer = result.answer
                .split(/[,;\-]+/)
                .map(s => s.trim().toUpperCase())
                .filter(Boolean)
                .join(", ");
        }

        else if (type === "true_false") {
            const lower = result.answer.toLowerCase();

            if (lower === "đúng") {
                result.answer = "Đúng";
            } else if (lower === "sai") {
                result.answer = "Sai";
            }
        }
    }

    return result;
}


/**
 * 6. HÀM CHÍNH: PARSE TEXT TO QUESTIONS
 *
 * @param {string} rawText - Nội dung văn bản cần phân tích.
 * @param {Array} templates - Các mẫu Regex lấy từ form.json.
 * @returns {Array} Danh sách câu hỏi.
 */
export function parseTextToQuestions(rawText, templates) {

    if (typeof rawText !== "string") {
        throw new Error("Nội dung đầu vào phải là chuỗi văn bản.");
    }

    if (!Array.isArray(templates)) {
        throw new Error("Danh sách templates trong form.json không hợp lệ.");
    }

    const questions = [];
    const failedBlocks = [];

    const blocks = splitIntoBlocks(normalizeText(rawText));

    for (const block of blocks) {
        let matched = false;

        for (const tpl of templates) {

            if (
                !tpl ||
                !tpl.detect ||
                typeof tpl.detect.pattern !== "string" ||
                !tpl.extract
            ) {
                console.warn("Template không hợp lệ:", tpl);
                continue;
            }

            const match = matchTemplate(block, tpl);

            if (match) {
                const questionData = buildQuestionData(
                    tpl.extract,
                    match.groups || {},
                    tpl.type
                );

                questionData.id = questions.length + 1;
                questionData.type = tpl.type;
                questionData.render = tpl.render;

                questions.push(questionData);
                matched = true;

                break;
            }
        }

        if (!matched) {
            failedBlocks.push(block);
        }
    }

    // Ghi log để dễ gỡ lỗi (mở F12 -> Console)
    if (failedBlocks.length > 0) {
        console.warn(
            `Có ${failedBlocks.length}/${blocks.length} khối không khớp template nào:`
        );
        failedBlocks.forEach((b, i) =>
            console.warn(`Khối lỗi #${i + 1}:\n` + JSON.stringify(b))
        );
    }

    return questions;
}