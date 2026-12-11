import { initSidebar } from "../core/sidebar.js";
import { runCppOnline, runJsSandbox, evaluateCodeQuestion } from "../core/code-runner.js";
import {
    speakText,
    listenSpeech,
    stopListening,
    gradeSpeechText,
    checkVoiceAvailability,
    getSpeechInputNotice
} from "../core/speech.js";
import {
    gradeNumericAnswer,
    formatChemFormula,
    checkChemicalBalance,
    gradeBioDogma
} from "../core/science-engine.js";
import { mountPhysicsLab } from "../core/physics-lab.js";
import { mountChemistryLab } from "../core/chemistry-lab.js";
import { mountPeriodicLab } from "../core/periodic-lab.js";
import {
    initEnglishWorkspace,
    cleanupEnglishWorkspace,
    isEnglishOption
} from "../core/vocab-trainer.js";
import { mountBiologyLab } from "../core/biology-lab.js";

initSidebar(true);

const subjectSelectView = document.getElementById("subjectSelectView");
const practiceWorkspaceView = document.getElementById("practiceWorkspaceView");
const backToSubjectsBtn = document.getElementById("backToSubjectsBtn");

const practiceSearchInput = document.getElementById("practiceSearchInput");
const clearSearchBtn = document.getElementById("clearSearchBtn");
const categoryFilters = document.getElementById("categoryFilters");
const directResultsBox = document.getElementById("directResultsBox");
const directResultsList = document.getElementById("directResultsList");
const groupHeaderBar = document.getElementById("groupHeaderBar");
const subjectGrid = document.getElementById("subjectGrid");
const emptySubjectMsg = document.getElementById("emptySubjectMsg");

const workspaceBadge = document.getElementById("workspaceBadge");
const workspaceTitle = document.getElementById("workspaceTitle");
const langControlBar = document.getElementById("langControlBar");
const workspaceDesc = document.getElementById("workspaceDesc");
const subjectTabs = document.getElementById("subjectTabs");
const optionTabs = document.getElementById("optionTabs");
const toolContainer = document.getElementById("toolContainer");

let bankData = { subjects: [], exercises: {} };
let activeCategory = "ALL";
let activeLab = null;

// Thông tin hiển thị cho các thẻ nhóm đại diện (Phương án 2)
const GROUP_META = {
    "Công nghệ thông tin": {
        icon: "ri-code-box-line",
        desc: "Trình biên dịch trực tuyến, sân chơi Sandbox và hệ thống chấm bài tập thuật toán tự động."
    },
    "Khoa học tự nhiên": {
        icon: "ri-flask-line",
        desc: "Phòng thí nghiệm mô phỏng trực quan, tính toán định lượng có sai số và cân bằng phản ứng."
    },
    "Ngoại ngữ": {
        icon: "ri-translate-2",
        desc: "Luyện nghe chép chính tả đa tốc độ và kiểm tra phát âm chuẩn giọng bản xứ qua micro."
    }
};

function escapeHtml(text) {
    return String(text || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
}

// Khung thông báo (id="speechNote") cho phần nghe / nói
function setSpeechNote(messages) {
    const box = document.getElementById("speechNote");
    if (!box) return;

    const list = (Array.isArray(messages) ? messages : [messages]).filter(Boolean);
    if (list.length === 0) {
        box.style.display = "none";
        box.innerHTML = "";
        return;
    }

    box.style.display = "block";
    box.innerHTML = list.map(msg => `
      <p style="margin:0 0 6px;padding:10px 12px;border-radius:8px;font-size:0.9rem;line-height:1.5;
                background:rgba(245,158,11,0.12);border-left:4px solid #f59e0b;">
        <i class="ri-error-warning-line" style="color:#f59e0b;"></i> ${escapeHtml(msg)}
      </p>`).join("");
}

// Kiểm tra trước khi luyện: máy có giọng đọc cho ngôn ngữ này không, trình duyệt có hỗ trợ micro không
async function showSpeechNotes(lang, needMic) {
    const notes = [];

    const voice = await checkVoiceAvailability(lang);
    if (voice.message) notes.push(voice.message);

    if (needMic) {
        const mic = getSpeechInputNotice();
        if (mic.message) notes.push(mic.message);

        if (mic.level === "none") {
            const micBtn = document.getElementById("startMicBtn");
            if (micBtn) {
                micBtn.disabled = true;
                micBtn.title = "Trình duyệt này không hỗ trợ nhận diện giọng nói";
            }
        }
    }

    setSpeechNote(notes);
}

// Phát câu mẫu và hiện thông báo nếu không phát được
async function playSample(text, lang, rate) {
    setSpeechNote([]);
    const result = await speakText(text, lang, rate);
    if (!result.ok && result.message) setSpeechNote([result.message]);
}

// Hiển thị kết quả chấm theo thứ tự thực tế: đúng (xanh), sai (đỏ gạch), thừa (cam gạch), bỏ sót (xám nét đứt)
function renderDiffHtml(rep, sep) {
    const parts = rep.diff.map(d => {
        switch (d.type) {
            case "match":
                return `<span style="color:#22c55e;font-weight:600;">${escapeHtml(d.expected)}</span>`;
            case "wrong":
                return `<span style="color:#ef4444;text-decoration:line-through;" title="Đáp án đúng: ${escapeHtml(d.expected)}">${escapeHtml(d.actual)}</span>`;
            case "extra":
                return `<span style="color:#f59e0b;text-decoration:line-through;" title="Từ thừa">${escapeHtml(d.actual)}</span>`;
            default:
                return `<span style="color:#94a3b8;border-bottom:1px dashed #94a3b8;" title="Bạn bỏ sót từ này">${escapeHtml(d.expected)}</span>`;
        }
    });

    const wrong = rep.diff.filter(d => d.type === "wrong").length;
    const missing = rep.diff.filter(d => d.type === "missing").length;
    const extra = rep.diff.filter(d => d.type === "extra").length;

    return `
      <p style="line-height:1.9;">${parts.join(sep)}</p>
      <p style="font-size:0.85rem;color:#94a3b8;margin-top:4px;">
        Đúng ${rep.matchedCount}/${rep.totalTarget} • Sai ${wrong} • Bỏ sót ${missing} • Thừa ${extra}
        <br>Chú thích: <span style="color:#22c55e;">xanh = đúng</span>,
        <span style="color:#ef4444;">đỏ gạch = sai</span>,
        <span style="color:#f59e0b;">cam gạch = thừa</span>,
        <span style="color:#94a3b8;">xám nét đứt = bỏ sót</span>
      </p>`;
}

function normalizeSearch(str) {
    return String(str || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/đ/g, "d")
        .replace(/Đ/g, "D")
        .toLowerCase()
        .trim();
}

function setupCodeEditor(textareaId, lang) {
    const textarea = document.getElementById(textareaId);
    if (!textarea || !window.CodeMirror) return null;

    const editor = window.CodeMirror.fromTextArea(textarea, {
        mode: lang === "cpp" ? "text/x-c++src" : "javascript",
        theme: "dracula",
        lineNumbers: true,
        indentUnit: 4,
        tabSize: 4,
        indentWithTabs: false,
        autoCloseBrackets: true
    });

    editor.on("change", () => editor.save());
    return editor;
}

// Hậu tố id của tab "Đang phát triển" (VD: phy_dev, chem_dev, bio_dev)
const DEV_SUFFIX = "_dev";

// Tự thêm 1 tab "Đang phát triển" vào các môn Vật lý (phy_*), Hóa học (chem_*), Sinh học (bio_*)
function addDevelopmentTasks() {
    if (!document.getElementById("devBadgeStyle")) {
        const style = document.createElement("style");
        style.id = "devBadgeStyle";
        style.textContent = `
            .dev-badge {
                display: inline-flex;
                align-items: center;
                gap: 5px;
                margin-left: 6px;
                padding: 3px 10px;
                border-radius: 99px;
                font-size: 0.78rem;
                font-weight: 600;
                background: #fff7ed;
                color: #c2410c;
                border: 1px dashed #fb923c;
            }
            .dev-badge i { animation: devSpin 3s linear infinite; }
            @keyframes devSpin { to { transform: rotate(360deg); } }
            .dev-badge.improving {
                background: #eff6ff;
                color: #1d4ed8;
                border: 1px dashed #60a5fa;
            }
            .dev-badge.improving i { animation: devPulse 1.8s ease-in-out infinite; }
            @keyframes devPulse {
                0%, 100% { transform: scale(1); opacity: 1; }
                50% { transform: scale(1.3); opacity: 0.65; }
            }
        `;
        document.head.appendChild(style);
    }

    const prefixes = ["phy_", "chem_", "bio_"];

    bankData.subjects.forEach(sub => {
        if (!Array.isArray(sub.options)) return;

        const prefix = prefixes.find(p => sub.options.some(o => String(o.id).startsWith(p)));
        if (!prefix) return;

        const devId = prefix + DEV_SUFFIX.slice(1);
        if (sub.options.some(o => o.id === devId)) return;

        sub.options.push({
            id: devId,
            label: "Đang hoàn thiện",
            icon: "ri-tools-line"
        });
    });
}

// Màn hình thông báo cho tab "Đang phát triển"
function renderDevelopmentNotice(optionId) {
    const subject = bankData.subjects.find(s => s.options.some(o => o.id === optionId));
    const subjectName = subject ? subject.name : "môn học này";

    toolContainer.innerHTML = `
      <div style="text-align:center;padding:40px 16px;">
        <div style="font-size:3rem;color:#60a5fa;"><i class="ri-tools-line"></i></div>
        <h3 style="margin-top:10px;">Tính năng đang được hoàn thiện</h3>
        <p style="color:#94a3b8;margin-top:8px;max-width:460px;margin-left:auto;margin-right:auto;">
          Bài tập mới cho <strong>${escapeHtml(subjectName)}</strong> đang được hoàn thiện
          và sẽ sớm có mặt trong các bản cập nhật tới. Bạn hãy quay lại sau nhé!
        </p>
        <span class="chip" style="margin-top:14px;display:inline-block;">
          <i class="ri-time-line"></i> Sắp ra mắt
        </span>
      </div>
    `;
}

// Dọn lab đang chạy (an toàn cả khi lab trả về Promise hoặc không có destroy)
function destroyActiveLab() {
    stopListening();
    const lab = activeLab;
    activeLab = null;
    if (!lab) return;

    Promise.resolve(lab)
        .then(l => {
            if (l && typeof l.destroy === "function") l.destroy();
        })
        .catch(err => console.warn("Lỗi khi dọn dẹp lab:", err));
}

async function initPracticePage() {
    const res = await fetch("./data/practice-bank.json");
    bankData = await res.json();
    addDevelopmentTasks();
    renderCategoryFilters();
    applySearchAndFilter();
}

function showSubjectList() {
    stopListening();
    cleanupEnglishWorkspace();
    if (activeLab) {
        try {
            if (typeof activeLab.destroy === "function") {
                activeLab.destroy();
            }
        } catch (err) {
            console.warn("Lỗi khi dọn dẹp lab:", err);
        }
        activeLab = null;
    }
    toolContainer.innerHTML = "";
    practiceWorkspaceView.style.display = "none";
    subjectSelectView.style.display = "block";
    window.scrollTo(0, 0);
}

backToSubjectsBtn.addEventListener("click", showSubjectList);

function selectCategory(cat) {
    activeCategory = cat;
    renderCategoryFilters();
    applySearchAndFilter();
}

function renderCategoryFilters() {
    const categories = ["ALL", ...new Set(bankData.subjects.map(s => s.category))];
    categoryFilters.innerHTML = "";

    categories.forEach(cat => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "cat-btn" + (cat === activeCategory ? " active" : "");
        btn.textContent = cat === "ALL" ? "Tất cả nhóm" : cat;
        btn.onclick = () => selectCategory(cat);
        categoryFilters.appendChild(btn);
    });
}

function applySearchAndFilter() {
    const rawQuery = practiceSearchInput.value;
    const keyword = normalizeSearch(rawQuery);
    clearSearchBtn.style.display = rawQuery.trim() ? "inline-flex" : "none";

    const matchedSubjects = bankData.subjects.filter(sub => {
        const matchCat = activeCategory === "ALL" || sub.category === activeCategory;
        if (!matchCat) return false;
        if (!keyword) return true;

        const optionText = sub.options.map(o => o.label).join(" ");
        const haystack = normalizeSearch(`${sub.name} ${sub.category} ${sub.desc} ${optionText}`);
        return haystack.includes(keyword);
    });

    // Chế độ gom nhóm: Khi đang ở "Tất cả nhóm" và không nhập từ khóa tìm kiếm
    if (activeCategory === "ALL" && !keyword) {
        if (groupHeaderBar) groupHeaderBar.style.display = "none";
        renderGroupedSubjects(matchedSubjects);
    } else {
        renderGroupHeaderBar(matchedSubjects.length, Boolean(keyword));
        renderSubjects(matchedSubjects);
    }

    if (!keyword) {
        directResultsBox.style.display = "none";
        directResultsList.innerHTML = "";
        return;
    }

    const directHits = [];

    const ENGLISH_SEARCH_GROUPS = [
        { id: "en_vocab", label: "Từ vựng mới", icon: "ri-book-open-line" },
        { id: "en_dictation", label: "Nghe & Chép chính tả", icon: "ri-headphone-line" },
        { id: "en_speaking", label: "Phát âm (Nói)", icon: "ri-mic-line" },
        { id: "en_reading", label: "Đọc hiểu (Reading)", icon: "ri-book-read-line" },
        { id: "en_writing", label: "Luyện viết (Writing)", icon: "ri-quill-pen-line" }
    ];

    bankData.subjects.forEach(sub => {
        const searchTargets = sub.id === "english"
            ? [...sub.options, ...ENGLISH_SEARCH_GROUPS]
            : sub.options;

        searchTargets.forEach(opt => {
            const optHaystack = normalizeSearch(`${opt.label} ${sub.name}`);
            if (optHaystack.includes(keyword)) {
                directHits.push({
                    badge: "Công cụ",
                    title: opt.label,
                    subtitle: `${sub.name} • ${sub.category}`,
                    icon: opt.icon,
                    subject: sub,
                    optionId: opt.id,
                    exerciseIdx: 0
                });
            }

            const exData = bankData.exercises[opt.id];
            if (Array.isArray(exData)) {
                exData.forEach((ex, idx) => {
                    const exLabel = ex.title || ex.topic || ex.word || ex.question || ex.hint || ex.prompt || "";
                    const exExtra = ex.meaning || ex.prompt || ex.text || ex.passage || ex.dna || (ex.reactants ? ex.reactants.join(" + ") : "");
                    const exHaystack = normalizeSearch(`${exLabel} ${exExtra}`);

                    if (exHaystack.includes(keyword)) {
                        directHits.push({
                            badge: "Bài tập",
                            title: exLabel,
                            subtitle: `${sub.name} → ${opt.label}`,
                            icon: opt.icon,
                            subject: sub,
                            optionId: opt.id,
                            exerciseIdx: idx
                        });
                    }
                });
            }
        });
    });

    if (directHits.length === 0) {
        directResultsBox.style.display = "none";
        return;
    }

    directResultsBox.style.display = "block";
    directResultsList.innerHTML = "";

    directHits.slice(0, 8).forEach(hit => {
        const row = document.createElement("div");
        row.className = "direct-item";
        row.innerHTML = `
      <div>
        <div style="display:flex;align-items:center;gap:8px;">
          <span class="chip">${hit.badge}</span>
          <strong><i class="${hit.icon}"></i> ${escapeHtml(hit.title)}</strong>
        </div>
        <small style="color:#94a3b8;display:block;margin-top:4px;">${escapeHtml(hit.subtitle)}</small>
      </div>
      <span style="color:#60a5fa;font-size:0.9rem;white-space:nowrap;">Mở ngay →</span>
    `;
        row.onclick = () => openSubjectWorkspace(hit.subject, hit.optionId, hit.exerciseIdx);
        directResultsList.appendChild(row);
    });
}

practiceSearchInput.addEventListener("input", applySearchAndFilter);
clearSearchBtn.addEventListener("click", () => {
    practiceSearchInput.value = "";
    applySearchAndFilter();
    practiceSearchInput.focus();
});

// Thanh điều hướng khi đã bấm vào 1 nhóm chuyên ngành
function renderGroupHeaderBar(count, isSearching) {
    if (!groupHeaderBar) return;
    if (isSearching || activeCategory === "ALL") {
        groupHeaderBar.style.display = "none";
        return;
    }

    const meta = GROUP_META[activeCategory] || { icon: "ri-folder-line" };
    groupHeaderBar.style.display = "flex";
    groupHeaderBar.innerHTML = `
      <button type="button" class="group-back-link" id="backToAllGroupsBtn">
        <i class="ri-arrow-left-line"></i> Tất cả nhóm
      </button>
      <div class="group-header-info">
        <i class="${meta.icon}"></i>
        <strong>${escapeHtml(activeCategory)}</strong>
        <span>• Chọn 1 trong ${count} môn học bên dưới</span>
      </div>
    `;

    document.getElementById("backToAllGroupsBtn")?.addEventListener("click", () => {
        selectCategory("ALL");
    });
}

// Vẽ các thẻ nhóm đại diện (Phương án 2)
function renderGroupedSubjects(subjectsList) {
    subjectGrid.innerHTML = "";
    subjectGrid.classList.add("is-grouped");
    emptySubjectMsg.style.display = subjectsList.length === 0 ? "block" : "none";

    const groupsMap = new Map();
    subjectsList.forEach(sub => {
        if (!groupsMap.has(sub.category)) {
            groupsMap.set(sub.category, []);
        }
        groupsMap.get(sub.category).push(sub);
    });

    groupsMap.forEach((subs, categoryName) => {
        const meta = GROUP_META[categoryName] || {
            icon: subs[0]?.icon || "ri-folder-open-line",
            desc: `Tổng hợp các môn thuộc nhóm ${categoryName}.`
        };

        const hasDev = subs.some(s =>
            Array.isArray(s.options) && s.options.some(o => String(o.id).endsWith(DEV_SUFFIX))
        );
        const statusBadge = hasDev
            ? `<span class="dev-badge"><i class="ri-settings-3-line"></i> Đang hoàn thiện</span>`
            : `<span class="dev-badge improving"><i class="ri-sparkling-2-line"></i> Đang cải tiến</span>`;

        const totalTools = subs.reduce((sum, s) => {
            const realOpts = (s.options || []).filter(o => !String(o.id).endsWith(DEV_SUFFIX));
            return sum + realOpts.length;
        }, 0);

        const subjectPillsHtml = subs.map(s => {
            const subIsDev = Array.isArray(s.options) && s.options.some(o => String(o.id).endsWith(DEV_SUFFIX));
            return `
              <span class="group-sub-pill ${subIsDev ? "is-dev" : ""}">
                <i class="${s.icon}"></i> ${escapeHtml(s.name)}
              </span>
            `;
        }).join("");

        const card = document.createElement("div");
        card.className = "card subject-card group-card";
        card.innerHTML = `
          <div class="group-card-top">
            <span class="group-icon-box"><i class="${meta.icon}"></i></span>
            <div class="group-card-badges">
              <span class="chip">${subs.length} môn học</span>
              ${statusBadge}
            </div>
          </div>
          <h2 class="group-card-title">${escapeHtml(categoryName)}</h2>
          <p class="group-card-desc">${escapeHtml(meta.desc)}</p>
          <div class="group-subject-pills">${subjectPillsHtml}</div>
          <div class="group-card-footer">
            <span>${totalTools} công cụ &amp; bài luyện</span>
            <strong class="group-card-cta">Chọn môn học <i class="ri-arrow-right-line"></i></strong>
          </div>
        `;
        card.onclick = () => selectCategory(categoryName);
        subjectGrid.appendChild(card);
    });
}

// Vẽ danh sách các thẻ môn học cụ thể sau khi chọn nhóm hoặc tìm kiếm
function renderSubjects(subjectsList) {
    subjectGrid.innerHTML = "";
    subjectGrid.classList.remove("is-grouped");
    emptySubjectMsg.style.display = subjectsList.length === 0 ? "block" : "none";

    subjectsList.forEach(sub => {
        const isDev = Array.isArray(sub.options) &&
            sub.options.some(o => String(o.id).endsWith(DEV_SUFFIX));
        const devBadge = isDev
            ? `<span class="dev-badge"><i class="ri-settings-3-line"></i> Đang hoàn thiện</span>`
            : `<span class="dev-badge improving"><i class="ri-sparkling-2-line"></i> Đang cải tiến</span>`;

        const card = document.createElement("div");
        card.className = "card subject-card";
        card.innerHTML = `
      <div><span class="chip">${escapeHtml(sub.category)}</span>${devBadge}</div>
      <h2 style="margin-top:8px;"><i class="${sub.icon}"></i> ${escapeHtml(sub.name)}</h2>
      <p style="font-size:0.9rem;color:#94a3b8;">${escapeHtml(sub.desc)}</p>
    `;
        card.onclick = () => openSubjectWorkspace(sub);
        subjectGrid.appendChild(card);
    });
}

function openSubjectWorkspace(subject, targetOptionId = null, targetExerciseIdx = 0) {
    subjectSelectView.style.display = "none";
    practiceWorkspaceView.style.display = "block";

    workspaceBadge.textContent = subject.category;
    workspaceTitle.textContent = subject.name;
    workspaceDesc.textContent = subject.desc;

    // Thanh chuyển nhanh giữa các môn cùng chuyên ngành ngay trong workspace
    // Thanh chuyển nhanh giữa các môn cùng chuyên ngành (ẩn với Ngoại ngữ vì đã chọn ở ngoài)
    if (subjectTabs) {
        const siblings = bankData.subjects.filter(s => s.category === subject.category);
        subjectTabs.innerHTML = "";
        if (siblings.length > 1 && subject.category !== "Ngoại ngữ") {
            subjectTabs.style.display = "flex";
            siblings.forEach(sib => {
                const sBtn = document.createElement("button");
                sBtn.type = "button";
                sBtn.className = "subject-switch-btn" + (sib.id === subject.id ? " active" : "");
                sBtn.innerHTML = `<i class="${sib.icon}"></i> ${escapeHtml(sib.name)}`;
                sBtn.onclick = () => {
                    if (sib.id !== subject.id) {
                        openSubjectWorkspace(sib);
                    }
                };
                subjectTabs.appendChild(sBtn);
            });
        } else {
            subjectTabs.style.display = "none";
        }
    }

    // Nếu là môn Tiếng Anh: kích hoạt bố cục chọn trình độ, tra từ & sổ tay từ vựng
    if (subject.id === "english") {
        initEnglishWorkspace({
            subject,
            bankData,
            optionTabs,
            toolContainer,
            controlBar: langControlBar,
            targetOptionId,
            targetExerciseIdx,
            callbacks: {
                escapeHtml,
                playSample,
                showSpeechNotes,
                renderDiffHtml,
                listenSpeech,
                stopListening,
                gradeSpeechText
            }
        });
        window.scrollTo(0, 0);
        return;
    } else {
        cleanupEnglishWorkspace();
    }

    optionTabs.innerHTML = "";
    const activeOptionId = targetOptionId || (subject.options[0] ? subject.options[0].id : null);

    subject.options.forEach(opt => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "option-btn" + (opt.id === activeOptionId ? " active" : "");
        btn.innerHTML = `<i class="${opt.icon}"></i> ${escapeHtml(opt.label)}`;
        btn.onclick = () => {
            Array.from(optionTabs.children).forEach(b => b.classList.remove("active"));
            btn.classList.add("active");
            renderToolWorkspace(opt.id, 0);
        };
        optionTabs.appendChild(btn);
    });

    if (activeOptionId) {
        renderToolWorkspace(activeOptionId, targetExerciseIdx);
    }
    window.scrollTo(0, 0);
}

function renderToolWorkspace(optionId, startIdx = 0) {
    destroyActiveLab();

    // === TAB "ĐANG PHÁT TRIỂN" ===
    if (String(optionId).endsWith(DEV_SUFFIX)) {
        renderDevelopmentNotice(optionId);
        return;
    }

    // === PHÒNG THÍ NGHIỆM (CANVAS) ===
    if (optionId === "phy_lab") {
        activeLab = mountPhysicsLab(toolContainer);
        return;
    }
    if (optionId === "chem_lab") {
        activeLab = mountChemistryLab(toolContainer);
        return;
    }
    if (optionId === "bio_lab") {
        activeLab = mountBiologyLab(toolContainer);
        return;
    }
    if (optionId === "chem_periodic") {
        activeLab = mountPeriodicLab(toolContainer);
        return;
    }

    const data = bankData.exercises[optionId];
    const safeIdx = Array.isArray(data) && startIdx < data.length ? startIdx : 0;

    // === 1. LẬP TRÌNH: SANDBOX ===
    if (optionId === "cpp_sandbox" || optionId === "js_sandbox") {
        const isCpp = data.language === "cpp";
        toolContainer.innerHTML = `
      <h3><i class="ri-terminal-line"></i> Trình biên dịch ${isCpp ? "C++17" : "JavaScript"} tự do</h3>
      <textarea id="sbCode" spellcheck="false">${escapeHtml(data.starterCode)}</textarea>
      <div style="margin-top:12px;">
        <label><strong>Dữ liệu đầu vào (Standard Input - stdin):</strong></label>
        <textarea id="sbStdin" rows="2" placeholder="Nhập dữ liệu cho cin hoặc readline()...">${escapeHtml(data.sampleInput)}</textarea>
      </div>
      <button id="runSbBtn" style="margin-top:10px;"><i class="ri-play-fill"></i> Chạy chương trình</button>
      <pre id="sbOut" style="margin-top:12px;">Kết quả Output sẽ hiển thị tại đây...</pre>
    `;

        setupCodeEditor("sbCode", data.language);

        document.getElementById("runSbBtn").onclick = async () => {
            const btn = document.getElementById("runSbBtn");
            const out = document.getElementById("sbOut");
            const code = document.getElementById("sbCode").value;
            const stdin = document.getElementById("sbStdin").value;

            btn.disabled = true;
            out.textContent = "Đang thực thi...";
            const res = isCpp ? await runCppOnline(code, stdin) : await runJsSandbox(code, stdin);
            const parts = [];
            if (res.stdout) parts.push(res.stdout);
            if (res.debug) parts.push(`[Console: cảnh báo / lỗi]\n${res.debug}`);
            if (res.stderr) parts.push(`[LỖI]\n${res.stderr}`);
            out.textContent = parts.length > 0
                ? parts.join("\n\n")
                : "(Chương trình chạy xong, không có dữ liệu in ra)";
            btn.disabled = false;
        };
        return;
    }

    // === 2. LẬP TRÌNH: TEST CASE ===
    if (optionId === "cpp_challenge" || optionId === "js_challenge") {
        const list = data || [];
        let currentIdx = safeIdx;

        const renderChallenge = () => {
            const item = list[currentIdx];
            const optionsHtml = list.map((ex, i) =>
                `<option value="${i}" ${i === currentIdx ? "selected" : ""}>${escapeHtml(ex.title)}</option>`
            ).join("");

            toolContainer.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:12px;">
          <strong>Chọn bài tập:</strong>
          <select id="chSelect" style="flex:1;padding:8px;border-radius:8px;border:1px solid #475569;">${optionsHtml}</select>
        </div>
        <p style="background:rgba(37,99,235,0.12);padding:12px;border-radius:8px;border-left:4px solid #3b82f6;">
          <strong>Đề bài:</strong> ${escapeHtml(item.prompt)}
        </p>
        <textarea id="chCode" spellcheck="false">${escapeHtml(item.starterCode)}</textarea>
        <button id="runChBtn" style="margin-top:10px;"><i class="ri-flask-fill"></i> Chạy &amp; Chấm Test Case</button>
        <div id="chOut" style="margin-top:12px;"></div>
      `;

            setupCodeEditor("chCode", item.language);

            document.getElementById("chSelect").onchange = (e) => {
                currentIdx = Number(e.target.value);
                renderChallenge();
            };

            document.getElementById("runChBtn").onclick = async () => {
                const btn = document.getElementById("runChBtn");
                const out = document.getElementById("chOut");
                const code = document.getElementById("chCode").value;

                btn.disabled = true;
                out.innerHTML = "Đang chấm các bộ kiểm thử...";
                const report = await evaluateCodeQuestion(item, code);

                const rows = report.results.map((r, i) => {
                    if (r.error) return `<pre style="color:#f87171;">${escapeHtml(r.error)}</pre>`;
                    const icon = r.passed
                        ? `<i class="ri-checkbox-circle-fill" style="color:#22c55e;"></i>`
                        : `<i class="ri-close-circle-fill" style="color:#ef4444;"></i>`;
                    return `<p style="margin:6px 0;">${icon} <strong>Test ${i + 1}:</strong> Input <code>[${escapeHtml(r.input)}]</code> → Kỳ vọng: <code>${escapeHtml(r.expected)}</code> | Thực tế: <code>${escapeHtml(r.actual)}</code></p>`;
                }).join("");

                out.innerHTML = `<h4>Kết quả: Đạt ${report.passedCount}/${report.total} Test Case</h4>` + rows;
                btn.disabled = false;
            };
        };

        renderChallenge();
        return;
    }

    // === 3. VẬT LÝ & HÓA HỌC: TÍNH TOÁN ĐỊNH LƯỢNG CÓ SAI SỐ ===
    if (optionId === "phy_calc" || optionId === "chem_calc") {
        const list = data || [];
        let idx = safeIdx;

        const renderCalc = () => {
            const item = list[idx];
            toolContainer.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
          <span class="chip">${escapeHtml(item.topic)} (${idx + 1}/${list.length})</span>
          <button id="nextCalcBtn" class="ghost">Bài tiếp theo →</button>
        </div>
        <p style="font-size:1.05rem;line-height:1.6;margin-bottom:12px;">${escapeHtml(item.prompt)}</p>
        <div style="display:flex;align-items:center;gap:10px;">
          <input type="text" id="calcInput" placeholder="Nhập kết quả (VD: ${item.expected})" style="max-width:260px;">
          <strong>${escapeHtml(item.unit)}</strong>
        </div>
        <div style="display:flex;gap:8px;margin-top:12px;">
          <button id="checkCalcBtn"><i class="ri-check-double-line"></i> Kiểm tra kết quả</button>
          <button id="hintCalcBtn" class="ghost"><i class="ri-lightbulb-line"></i> Gợi ý công thức</button>
        </div>
        <div id="calcHint" style="display:none;margin-top:10px;color:#93c5fd;">
          <i class="ri-information-line"></i> Công thức: <code>${escapeHtml(item.hint)}</code>
        </div>
        <div id="calcOut" style="margin-top:12px;"></div>
      `;

            document.getElementById("nextCalcBtn").onclick = () => {
                idx = (idx + 1) % list.length;
                renderCalc();
            };

            document.getElementById("hintCalcBtn").onclick = () => {
                document.getElementById("calcHint").style.display = "block";
            };

            document.getElementById("checkCalcBtn").onclick = () => {
                const val = document.getElementById("calcInput").value;
                const rep = gradeNumericAnswer(val, item.expected, item.tolerance);
                const out = document.getElementById("calcOut");

                if (rep.isCorrect) {
                    out.innerHTML = `<p style="color:#22c55e;"><i class="ri-checkbox-circle-fill"></i> <strong>Chính xác!</strong> Đáp án chuẩn là <code>${item.expected} ${escapeHtml(item.unit)}</code> (sai số cho phép ±${item.tolerance}).</p>`;
                } else {
                    out.innerHTML = `<p style="color:#ef4444;"><i class="ri-close-circle-fill"></i> <strong>Chưa chính xác.</strong> Đáp án chuẩn là <code>${item.expected} ${escapeHtml(item.unit)}</code>.</p>`;
                }
            };
        };

        renderCalc();
        return;
    }

    // === 4. HÓA HỌC: CÂN BẰNG PHƯƠNG TRÌNH PHẢN ỨNG ===
    if (optionId === "chem_balance") {
        const list = data || [];
        let idx = safeIdx;

        const renderBalance = () => {
            const item = list[idx];
            const leftHtml = item.reactants.map((r, i) => `
        <span style="display:inline-flex;align-items:center;gap:6px;">
          <input type="number" class="chem-coeff" min="1" value="1" style="width:62px;text-align:center;padding:6px;">
          <strong style="font-size:1.15rem;">${formatChemFormula(r)}</strong>
          ${i < item.reactants.length - 1 ? "<span>+</span>" : ""}
        </span>
      `).join(" ");

            const rightHtml = item.products.map((p, j) => `
        <span style="display:inline-flex;align-items:center;gap:6px;">
          <input type="number" class="chem-coeff" min="1" value="1" style="width:62px;text-align:center;padding:6px;">
          <strong style="font-size:1.15rem;">${formatChemFormula(p)}</strong>
          ${j < item.products.length - 1 ? "<span>+</span>" : ""}
        </span>
      `).join(" ");

            toolContainer.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
          <span class="chip">${escapeHtml(item.title)} (${idx + 1}/${list.length})</span>
          <button id="nextChemBtn" class="ghost">Phương trình tiếp →</button>
        </div>
        <p style="color:#94a3b8;margin-bottom:12px;">Điền các hệ số nguyên dương tối giản vào ô trống trước mỗi chất:</p>
        <div style="display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding:16px;background:rgba(148,163,184,0.08);border-radius:10px;">
          ${leftHtml}
          <span style="font-size:1.3rem;margin:0 6px;">→</span>
          ${rightHtml}
        </div>
        <div style="display:flex;gap:8px;margin-top:14px;">
          <button id="checkChemBtn"><i class="ri-scales-3-line"></i> Kiểm tra cân bằng</button>
          <button id="hintChemBtn" class="ghost"><i class="ri-lightbulb-line"></i> Gợi ý</button>
        </div>
        <p id="chemHint" style="display:none;margin-top:10px;color:#93c5fd;">${escapeHtml(item.hint)}</p>
        <div id="chemOut" style="margin-top:12px;"></div>
      `;

            document.getElementById("nextChemBtn").onclick = () => {
                idx = (idx + 1) % list.length;
                renderBalance();
            };

            document.getElementById("hintChemBtn").onclick = () => {
                document.getElementById("chemHint").style.display = "block";
            };

            document.getElementById("checkChemBtn").onclick = () => {
                const coeffs = Array.from(toolContainer.querySelectorAll(".chem-coeff")).map(el => el.value);
                const rep = checkChemicalBalance(item.reactants, item.products, coeffs);
                const out = document.getElementById("chemOut");
                out.innerHTML = rep.isCorrect
                    ? `<p style="color:#22c55e;"><i class="ri-checkbox-circle-fill"></i> <strong>${rep.message}</strong></p>`
                    : `<p style="color:#ef4444;"><i class="ri-close-circle-fill"></i> ${rep.message}</p>`;
            };
        };

        renderBalance();
        return;
    }

    // === 5. SINH HỌC: PHIÊN MÃ & DỊCH MÃ (ADN -> mARN -> PROTEIN) ===
    if (optionId === "bio_dogma") {
        const list = data || [];
        let idx = safeIdx;

        const renderBio = () => {
            const item = list[idx];
            toolContainer.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
          <span class="chip">${escapeHtml(item.hint)} (${idx + 1}/${list.length})</span>
          <button id="nextBioBtn" class="ghost">Chuỗi tiếp theo →</button>
        </div>
        <div style="padding:14px;background:rgba(37,99,235,0.12);border-radius:8px;border-left:4px solid #3b82f6;margin-bottom:14px;">
          <strong>Mạch khuôn ADN:</strong> <code style="font-size:1.1rem;letter-spacing:1px;">${escapeHtml(item.dna)}</code>
          <p style="font-size:0.85rem;color:#94a3b8;margin-top:6px;">${escapeHtml(item.note)}</p>
        </div>
        <div style="margin-bottom:10px;">
          <label><strong>1. Mạch mARN phiên mã (chiều 5' → 3'):</strong></label>
          <input type="text" id="mrnaInput" placeholder="VD: AUG CCU GGA UAA">
        </div>
        <div style="margin-bottom:12px;">
          <label><strong>2. Chuỗi axit amin dịch mã:</strong></label>
          <input type="text" id="proteinInput" placeholder="VD: Met - Pro - Gly - Stop">
        </div>
        <button id="checkBioBtn"><i class="ri-dna-line"></i> Kiểm tra phiên mã &amp; dịch mã</button>
        <div id="bioOut" style="margin-top:12px;"></div>
      `;

            document.getElementById("nextBioBtn").onclick = () => {
                idx = (idx + 1) % list.length;
                renderBio();
            };

            document.getElementById("checkBioBtn").onclick = () => {
                const mrnaVal = document.getElementById("mrnaInput").value;
                const protVal = document.getElementById("proteinInput").value;
                const rep = gradeBioDogma(item.dna, mrnaVal, protVal);

                document.getElementById("bioOut").innerHTML = `
          <p style="color:${rep.mrnaOk ? "#22c55e" : "#ef4444"};">
            <i class="${rep.mrnaOk ? "ri-checkbox-circle-fill" : "ri-close-circle-fill"}"></i>
            <strong>mARN:</strong> ${rep.mrnaOk ? "Chính xác!" : `Chưa đúng (Chuẩn: 5' - ${rep.expectedMrna} - 3')`}
          </p>
          <p style="color:${rep.proteinOk ? "#22c55e" : "#ef4444"};margin-top:6px;">
            <i class="${rep.proteinOk ? "ri-checkbox-circle-fill" : "ri-close-circle-fill"}"></i>
            <strong>Chuỗi axit amin:</strong> ${rep.proteinOk ? "Chính xác!" : `Chưa đúng (Chuẩn: ${rep.expectedProtein})`}
          </p>
        `;
            };
        };

        renderBio();
        return;
    }

    // === 6. VẬT LÝ & SINH HỌC: LUYỆN CÔNG THỨC / QUY LUẬT DI TRUYỀN ===
    if (optionId === "phy_formula" || optionId === "bio_genetics") {
        const list = data || [];
        let idx = safeIdx;

        const renderQuickDrill = () => {
            const item = list[idx];
            const optsHtml = item.options.map(opt => `
        <button type="button" class="ghost drill-opt" data-val="${escapeHtml(opt)}" style="text-align:left;width:100%;margin-bottom:8px;">
          ${escapeHtml(opt)}
        </button>
      `).join("");

            toolContainer.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
          <span class="chip">Câu ${idx + 1}/${list.length}</span>
          <button id="nextDrillBtn" class="ghost">Câu tiếp theo →</button>
        </div>
        <p style="font-size:1.05rem;margin-bottom:14px;"><strong>${escapeHtml(item.question)}</strong></p>
        <div>${optsHtml}</div>
        <div id="drillOut" style="margin-top:10px;"></div>
      `;

            document.getElementById("nextDrillBtn").onclick = () => {
                idx = (idx + 1) % list.length;
                renderQuickDrill();
            };

            toolContainer.querySelectorAll(".drill-opt").forEach(btn => {
                btn.onclick = () => {
                    const chosen = btn.dataset.val;
                    const isOk = chosen === item.answer;
                    const extra = item.unitInfo || item.explain || "";
                    document.getElementById("drillOut").innerHTML = isOk
                        ? `<p style="color:#22c55e;"><i class="ri-checkbox-circle-fill"></i> <strong>Chính xác!</strong> ${escapeHtml(extra)}</p>`
                        : `<p style="color:#ef4444;"><i class="ri-close-circle-fill"></i> Sai rồi. Đáp án đúng: <strong>${escapeHtml(item.answer)}</strong>. ${escapeHtml(extra)}</p>`;
                };
            });
        };

        renderQuickDrill();
        return;
    }

    // === 7. NGOẠI NGỮ: NGHE CHÉP CHÍNH TẢ ===
    if (optionId === "en_dictation" || optionId === "ja_dictation" || optionId === "zh_dictation") {
        const list = data || [];
        let idx = safeIdx;

        const renderDictation = () => {
            const item = list[idx];
            toolContainer.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
          <span class="chip">${escapeHtml(item.hint)} (${idx + 1}/${list.length})</span>
          <button id="nextDicBtn" class="ghost">Câu tiếp theo →</button>
        </div>
        <div style="display:flex;gap:8px;margin-bottom:12px;">
          <button id="playNormBtn"><i class="ri-volume-up-line"></i> Nghe tốc độ chuẩn</button>
          <button id="playSlowBtn" class="ghost"><i class="ri-speed-line"></i> Nghe chậm</button>
        </div>
        <div id="speechNote" style="display:none;margin-bottom:12px;"></div>
        <input type="text" id="dicInput" placeholder="Gõ lại chính xác câu bạn vừa nghe được...">
        <button id="checkDicBtn" style="margin-top:10px;"><i class="ri-check-line"></i> Kiểm tra chính tả</button>
        <div id="dicOut" style="margin-top:12px;"></div>
      `;

            showSpeechNotes(item.lang, false);
            document.getElementById("playNormBtn").onclick = () => playSample(item.text, item.lang, 1.0);
            document.getElementById("playSlowBtn").onclick = () => playSample(item.text, item.lang, 0.65);
            document.getElementById("nextDicBtn").onclick = () => {
                idx = (idx + 1) % list.length;
                renderDictation();
            };

            document.getElementById("checkDicBtn").onclick = () => {
                const userVal = document.getElementById("dicInput").value;
                const rep = gradeSpeechText(userVal, item.text);
                const sep = /[\u4e00-\u9fa5\u3040-\u30ff]/.test(item.text) ? "" : " ";
                const words = rep.wordReport.map(w =>
                    w.isMatch
                        ? `<span style="color:#22c55e;font-weight:600;">${escapeHtml(w.expected)}</span>`
                        : `<span style="color:#ef4444;text-decoration:underline;">${escapeHtml(w.expected)}</span>`
                ).join(sep);

                const pinyinHtml = item.pinyin
                    ? `<p style="color:#93c5fd;margin-top:4px;">Pinyin: <em>${escapeHtml(item.pinyin)}</em></p>`
                    : "";

                document.getElementById("dicOut").innerHTML = `
          <p><strong>Độ chính xác: ${rep.accuracy}%</strong>${rep.isExact ? " 🎉 Chính xác hoàn toàn!" : ""}</p>
          <p style="margin-top:8px;"><strong>Bài của bạn:</strong></p>
          ${renderDiffHtml(rep, sep)}
          <p style="margin-top:8px;">Đáp án chuẩn: ${words}</p>
          ${pinyinHtml}
        `;
            };
        };

        renderDictation();
        return;
    }

    // === 8. NGOẠI NGỮ: LUYỆN PHÁT ÂM QUA MICRO ===
    if (optionId === "en_speaking" || optionId === "ja_speaking" || optionId === "zh_speaking") {
        const list = data || [];
        let idx = safeIdx;

        const renderSpeaking = () => {
            const item = list[idx];
            const pinyinBox = item.pinyin
                ? `<div style="font-size:0.95rem;color:#93c5fd;margin-top:6px;">Pinyin: <em>${escapeHtml(item.pinyin)}</em></div>`
                : "";

            toolContainer.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
          <span class="chip">${escapeHtml(item.hint)} (${idx + 1}/${list.length})</span>
          <button id="nextSpkBtn" class="ghost">Câu tiếp theo →</button>
        </div>
        <div style="font-size:1.15rem;padding:14px;background:rgba(148,163,184,0.1);border-radius:8px;border:1px dashed #64748b;">
          <strong>Đọc câu sau:</strong> ${escapeHtml(item.text)}
          ${pinyinBox}
        </div>
        <div style="display:flex;gap:8px;margin-top:10px;">
          <button id="listenSampleBtn" class="ghost"><i class="ri-volume-up-line"></i> Nghe mẫu</button>
          <button id="startMicBtn"><i class="ri-mic-fill"></i> Bấm để nói</button>
        </div>
        <div id="speechNote" style="display:none;margin-top:10px;"></div>
        <div id="spkOut" style="margin-top:12px;"></div>
      `;

            showSpeechNotes(item.lang, true);
            document.getElementById("listenSampleBtn").onclick = () => playSample(item.text, item.lang, 0.95);
            document.getElementById("nextSpkBtn").onclick = () => {
                idx = (idx + 1) % list.length;
                renderSpeaking();
            };

            document.getElementById("startMicBtn").onclick = async () => {
                const btn = document.getElementById("startMicBtn");
                const out = document.getElementById("spkOut");
                btn.disabled = true;
                out.innerHTML = `<i class="ri-record-circle-line" style="color:#ef4444;"></i> Đang thu âm... Hãy đọc to câu mẫu (tối đa 12 giây).`;

                try {
                    const spoken = await listenSpeech(item.lang);
                    const rep = gradeSpeechText(spoken, item.text);
                    out.innerHTML = `
            <p>Hệ thống nghe được: "<em>${escapeHtml(spoken)}</em>"</p>
            <p><strong>Độ khớp phát âm: ${rep.accuracy}%</strong>${rep.isExact ? " 🎉" : ""}</p>
            ${renderDiffHtml(rep, /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff]/.test(item.text) ? "" : " ")}
          `;
                } catch (err) {
                    out.textContent = err.message;
                } finally {
                    btn.disabled = false;
                }
            };
        };

        renderSpeaking();
    }
}

initPracticePage();