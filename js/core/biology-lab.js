export async function mountBiologyLab(container) {
  const res = await fetch("./data/biology-atlas.json");
  const atlas = await res.json();

  let activeTab = "atlas"; // "atlas" | "tissues" | "3d"
  let interactMode = "explore"; // "explore" | "quiz"
  const activeLayers = new Set(atlas.layers.filter(l => l.defaultOn).map(l => l.id));

  let quizTarget = null;
  let quizScore = { correct: 0, total: 0 };

  container.innerHTML = `
    <style>
      .bio-lab-grid { display: grid; grid-template-columns: 1.15fr 1fr; gap: 20px; align-items: start; }
      @media (max-width: 840px) { .bio-lab-grid { grid-template-columns: 1fr; } }
      .layer-bar { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 12px; }
      .layer-chip {
        display: inline-flex; align-items: center; gap: 6px;
        padding: 6px 12px; border-radius: 99px; font-size: 0.85rem;
        border: 1px solid rgba(148,163,184,0.3); background: rgba(15,23,42,0.7);
        color: #cbd5e1; cursor: pointer;
      }
      .layer-chip.on { background: rgba(37,99,235,0.22); border-color: #60a5fa; color: #ffffff; }
      .svg-stage {
        background: #0b1120; border: 1px solid #334155; border-radius: 12px;
        padding: 12px; display: flex; justify-content: center; align-items: center;
      }
      .bio-part { cursor: pointer; transition: opacity 0.18s, filter 0.18s; }
      .bio-part:hover { filter: brightness(1.3); }
      .bio-part.selected { stroke: #ffffff !important; stroke-width: 2.8px !important; filter: drop-shadow(0 0 7px rgba(255,255,255,0.75)); }
      .bio-info-panel {
        background: rgba(15, 23, 42, 0.78); border: 1px solid #334155;
        border-radius: 12px; padding: 16px;
      }
      .tissue-tabs { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 14px; }
      model-viewer {
        width: 100%; height: 400px; background-color: #0b1120;
        border-radius: 12px; border: 1px solid #334155;
      }
    </style>

    <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin-bottom:14px;">
      <div style="display:flex;flex-wrap:wrap;gap:8px;">
        <button type="button" class="bio-tab-btn" data-tab="atlas"><i class="ri-body-scan-line"></i> 1. Giải phẫu đa lớp (Cơ - Mạch - TK)</button>
        <button type="button" class="bio-tab-btn ghost" data-tab="tissues"><i class="ri-microscope-line"></i> 2. Cấu trúc 4 loại Mô</button>
        <button type="button" class="bio-tab-btn ghost" data-tab="3d"><i class="ri-3d-cube-sphere-line"></i> 3. Mô hình 3D WebGL</button>
      </div>
      <div id="bioModeSwitch" style="display:flex;gap:6px;">
        <button type="button" class="bio-mode-btn" data-mode="explore">Khám phá</button>
        <button type="button" class="bio-mode-btn ghost" data-mode="quiz">Kiểm tra gắn nhãn</button>
      </div>
    </div>

    <div id="bioWorkspace"></div>
  `;

  const workspaceEl = container.querySelector("#bioWorkspace");
  const modeSwitchEl = container.querySelector("#bioModeSwitch");
  const tabBtns = container.querySelectorAll(".bio-tab-btn");
  const modeBtns = container.querySelectorAll(".bio-mode-btn");

  function getVisibleParts() {
    return atlas.anatomyParts.filter(p => activeLayers.has(p.layer));
  }

  function pickNextQuizTarget() {
    const visible = getVisibleParts();
    if (visible.length === 0) {
      quizTarget = null;
      return;
    }
    const pool = visible.filter(p => !quizTarget || p.id !== quizTarget.id);
    const source = pool.length > 0 ? pool : visible;
    quizTarget = source[Math.floor(Math.random() * source.length)];
  }

  // === TAB 1: BẢN ĐỒ GIẢI PHẪU ĐA LỚP (CƠ QUAN, HỆ CƠ, MẠCH MÁU, DÂY THẦN KINH) ===
  function renderAtlasView() {
    modeSwitchEl.style.display = "flex";
    if (activeLayers.size === 0) activeLayers.add("organs");
    if (interactMode === "quiz" && (!quizTarget || !activeLayers.has(quizTarget.layer))) {
      pickNextQuizTarget();
    }

    const layerControlsHtml = atlas.layers.map(l => {
      const isOn = activeLayers.has(l.id);
      return `<button type="button" class="layer-chip ${isOn ? "on" : ""}" data-layer="${l.id}">
        <span style="width:10px;height:10px;border-radius:50%;background:${l.color};display:inline-block;"></span>
        ${l.label}
      </button>`;
    }).join("");

    workspaceEl.innerHTML = `
      <div class="layer-bar">${layerControlsHtml}</div>

      <div class="bio-lab-grid">
        <div class="svg-stage">
          <svg viewBox="0 0 320 440" width="295" height="405" aria-label="Sơ đồ giải phẫu đa lớp">
            <!-- Khung cơ thể -->
            <path d="M160,14 C183,14 197,31 197,52 C197,68 186,81 177,86 L177,98 L228,115 C243,120 252,134 252,152 L252,245 L231,245 L231,158 L216,158 L216,326 L208,422 L175,422 L166,326 L154,326 L145,422 L112,422 L104,326 L104,158 L89,158 L89,245 L68,245 L68,152 C68,134 77,120 92,115 L143,98 L143,86 C134,81 123,68 123,52 C123,31 137,14 160,14 Z"
              fill="rgba(148, 163, 184, 0.08)" stroke="#475569" stroke-width="2" />

            <!-- LỚP 1: CƠ QUAN NỘI TẠNG -->
            <g data-layer-group="organs" style="display:${activeLayers.has("organs") ? "inline" : "none"};">
              <ellipse class="bio-part" data-id="brain" cx="160" cy="44" rx="24" ry="18" fill="#f472b6" opacity="0.88" />
              <g class="bio-part" data-id="lungs" fill="#38bdf8" opacity="0.75">
                <ellipse cx="133" cy="152" rx="21" ry="36" />
                <ellipse cx="187" cy="152" rx="21" ry="36" />
              </g>
              <circle class="bio-part" data-id="heart" cx="166" cy="158" r="14" fill="#ef4444" />
              <path class="bio-part" data-id="liver" d="M118,194 L166,194 L154,218 L118,213 Z" fill="#d97706" />
              <path class="bio-part" data-id="stomach" d="M165,196 C188,194 200,210 194,226 C188,236 166,233 162,220 Z" fill="#fb923c" />
              <rect class="bio-part" data-id="intestines" x="128" y="246" width="64" height="58" rx="14" fill="#eab308" opacity="0.85" />
            </g>

            <!-- LỚP 2: HỆ CƠ VÂN -->
            <g data-layer-group="muscles" style="display:${activeLayers.has("muscles") ? "inline" : "none"};">
              <g class="bio-part" data-id="pectoralis" fill="#f97316" opacity="0.82">
                <path d="M114,120 L157,124 L157,156 L112,150 Z" />
                <path d="M206,120 L163,124 L163,156 L208,150 Z" />
              </g>
              <g class="bio-part" data-id="biceps" fill="#fb7185" opacity="0.85">
                <ellipse cx="82" cy="168" rx="9" ry="26" />
                <ellipse cx="238" cy="168" rx="9" ry="26" />
              </g>
              <g class="bio-part" data-id="abs" fill="#f59e0b" opacity="0.85">
                <rect x="138" y="164" width="19" height="84" rx="6" />
                <rect x="163" y="164" width="19" height="84" rx="6" />
              </g>
              <g class="bio-part" data-id="quadriceps" fill="#ea580c" opacity="0.85">
                <ellipse cx="127" cy="316" rx="15" ry="44" />
                <ellipse cx="193" cy="316" rx="15" ry="44" />
              </g>
            </g>

            <!-- LỚP 3: MẠCH MÁU (ĐỘNG MẠCH ĐỎ & TĨNH MẠCH XANH) -->
            <g data-layer-group="vessels" style="display:${activeLayers.has("vessels") ? "inline" : "none"};" fill="none" stroke-linecap="round">
              <g class="bio-part" data-id="arteries" stroke="#ef4444" stroke-width="3.5">
                <path d="M163,156 L163,72 M163,156 L163,275" />
                <path d="M163,122 L80,145 L78,235" />
                <path d="M163,122 L240,145 L242,235" />
                <path d="M163,275 L126,315 L126,410" />
                <path d="M163,275 L194,315 L194,410" />
              </g>
              <g class="bio-part" data-id="veins" stroke="#3b82f6" stroke-width="3">
                <path d="M155,156 L155,74 M155,156 L155,275" />
                <path d="M155,128 L84,150 L82,235" />
                <path d="M155,128 L236,150 L238,235" />
                <path d="M155,275 L132,315 L132,410" />
                <path d="M155,275 L188,315 L188,410" />
              </g>
            </g>

            <!-- LỚP 4: HỆ THẦN KINH -->
            <g data-layer-group="nerves" style="display:${activeLayers.has("nerves") ? "inline" : "none"};" fill="none" stroke-linecap="round">
              <line class="bio-part" data-id="spinal_cord" x1="160" y1="62" x2="160" y2="272" stroke="#facc15" stroke-width="5" />
              <g class="bio-part" data-id="peripheral_nerves" stroke="#fde047" stroke-width="2.2" stroke-dasharray="4 2">
                <path d="M160,112 L86,142 L76,238" />
                <path d="M160,112 L234,142 L244,238" />
                <path d="M160,268 L122,312 L120,415" />
                <path d="M160,268 L198,312 L200,415" />
              </g>
            </g>
          </svg>
        </div>

        <div class="bio-info-panel" id="bioInfoPanel"></div>
      </div>
    `;

    // Bật/tắt các lớp giải phẫu
    workspaceEl.querySelectorAll(".layer-chip").forEach(btn => {
      btn.onclick = () => {
        const layerId = btn.dataset.layer;
        if (activeLayers.has(layerId)) {
          if (activeLayers.size > 1) activeLayers.delete(layerId);
        } else {
          activeLayers.add(layerId);
        }
        renderAtlasView();
      };
    });

    const panel = workspaceEl.querySelector("#bioInfoPanel");
    const parts = workspaceEl.querySelectorAll(".bio-part");

    const updatePanel = (item = null, feedbackHtml = "") => {
      if (interactMode === "explore") {
        if (!item) {
          panel.innerHTML = `
            <span class="chip">Chế độ Khám phá đa lớp</span>
            <h3 style="margin-top:10px;">Bật/tắt các lớp phía trên và bấm vào bộ phận trên hình</h3>
            <p style="color:#94a3b8;margin-top:6px;">Bạn có thể bật chồng nhiều lớp cùng lúc (VD: Hệ cơ + Mạch máu + Dây thần kinh) để quan sát mối liên hệ giải phẫu.</p>
          `;
          return;
        }
        panel.innerHTML = `
          <span class="chip" style="border-left:3px solid ${item.color};">${item.system}</span>
          <h2 style="margin-top:10px;color:${item.color};">${item.name}</h2>
          <p style="margin-top:8px;line-height:1.6;color:#e2e8f0;">${item.desc}</p>
        `;
      } else {
        panel.innerHTML = `
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span class="chip">Kiểm tra gắn nhãn (${getVisibleParts().length} mục đang bật)</span>
            <strong style="color:#93c5fd;">Điểm: ${quizScore.correct}/${quizScore.total}</strong>
          </div>
          <p style="margin-top:14px;font-size:1.02rem;">
            Bấm chọn đúng vị trí của:
            <strong style="display:block;font-size:1.25rem;color:#38bdf8;margin-top:4px;">${quizTarget.name}</strong>
          </p>
          <div style="margin-top:12px;">${feedbackHtml}</div>
        `;
      }
    };

    updatePanel();

    parts.forEach(part => {
      part.onclick = () => {
        const item = atlas.anatomyParts.find(d => d.id === part.dataset.id);
        if (!item) return;

        parts.forEach(p => p.classList.remove("selected"));
        part.classList.add("selected");

        if (interactMode === "explore") {
          updatePanel(item);
        } else {
          quizScore.total++;
          if (item.id === quizTarget.id) {
            quizScore.correct++;
            const prevName = quizTarget.name;
            pickNextQuizTarget();
            updatePanel(null, `<p style="color:#22c55e;"><i class="ri-checkbox-circle-fill"></i> Chính xác! Đó là <strong>${prevName}</strong>.</p>`);
          } else {
            updatePanel(null, `<p style="color:#ef4444;"><i class="ri-close-circle-fill"></i> Bạn vừa bấm vào <strong>${item.name}</strong>. Hãy thử chọn lại!</p>`);
          }
        }
      };
    });
  }

  // === TAB 2: CẤU TRÚC 4 LOẠI MÔ HỌC ===
  function renderTissuesView() {
    modeSwitchEl.style.display = "none";
    let selectedTissueIdx = 0;

    const tissueSvgs = {
      epithelial: `
        <svg viewBox="0 0 320 220" width="300" height="205">
          <rect x="20" y="155" width="280" height="16" rx="4" fill="#475569" />
          <text x="160" y="190" fill="#94a3b8" font-size="12" text-anchor="middle">Màng đáy (Basement membrane)</text>
          ${[30, 82, 134, 186, 238].map(x => `
            <rect x="${x}" y="55" width="50" height="98" rx="6" fill="rgba(56,189,248,0.28)" stroke="#38bdf8" stroke-width="2" />
            <circle cx="${x + 25}" cy="112" r="11" fill="#0284c7" />
          `).join("")}
        </svg>`,
      connective: `
        <svg viewBox="0 0 320 220" width="300" height="205">
          <rect x="20" y="25" width="280" height="170" rx="14" fill="rgba(245,158,11,0.08)" stroke="#d97706" stroke-dasharray="5 3" />
          <path d="M35,55 Q160,95 285,50 M35,155 Q160,115 285,165" stroke="#fbbf24" stroke-width="3" fill="none" />
          <ellipse cx="95" cy="85" rx="18" ry="10" fill="#f59e0b" />
          <ellipse cx="215" cy="125" rx="20" ry="11" fill="#f59e0b" />
          <circle cx="145" cy="145" r="12" fill="#ea580c" />
        </svg>`,
      muscle: `
        <svg viewBox="0 0 320 220" width="300" height="205">
          ${[42, 96, 150].map(y => `
            <rect x="24" y="${y}" width="272" height="36" rx="18" fill="rgba(239,68,68,0.3)" stroke="#ef4444" stroke-width="2" />
            <path d="M55,${y} L55,${y + 36} M95,${y} L95,${y + 36} M135,${y} L135,${y + 36} M175,${y} L175,${y + 36} M215,${y} L215,${y + 36} M255,${y} L255,${y + 36}" stroke="#fca5a5" stroke-width="1.5" />
            <ellipse cx="80" cy="${y + 10}" rx="9" ry="4" fill="#fef08a" />
            <ellipse cx="220" cy="${y + 26}" rx="9" ry="4" fill="#fef08a" />
          `).join("")}
        </svg>`,
      nervous: `
        <svg viewBox="0 0 320 220" width="300" height="205">
          <!-- Thân nơron & sợi nhánh -->
          <polygon points="85,75 102,95 125,92 110,112 122,135 98,125 78,140 82,115 62,102 85,98" fill="#a855f7" stroke="#e9d5ff" stroke-width="1.5" />
          <circle cx="95" cy="110" r="10" fill="#581c87" />
          <!-- Sợi trục & bao myelin -->
          <line x1="115" y1="110" x2="285" y2="110" stroke="#facc15" stroke-width="4" />
          <rect x="135" y="100" width="32" height="20" rx="6" fill="#38bdf8" opacity="0.85" />
          <rect x="178" y="100" width="32" height="20" rx="6" fill="#38bdf8" opacity="0.85" />
          <rect x="221" y="100" width="32" height="20" rx="6" fill="#38bdf8" opacity="0.85" />
          <!-- Cúc tận cùng -->
          <path d="M275,110 L298,92 M275,110 L302,110 M275,110 L298,128" stroke="#facc15" stroke-width="2.5" />
        </svg>`
    };

    const drawTissue = () => {
      const t = atlas.tissues[selectedTissueIdx];
      const btnsHtml = atlas.tissues.map((item, i) =>
        `<button type="button" class="tissue-sel-btn ${i === selectedTissueIdx ? "" : "ghost"}" data-idx="${i}">${item.name}</button>`
      ).join("");

      workspaceEl.innerHTML = `
        <div class="tissue-tabs">${btnsHtml}</div>
        <div class="bio-lab-grid">
          <div class="svg-stage">${tissueSvgs[t.id] || ""}</div>
          <div class="bio-info-panel">
            <h2 style="color:#38bdf8;">${t.name}</h2>
            <p style="margin-top:10px;"><strong>Vị trí phân bố:</strong> ${t.location}</p>
            <p style="margin-top:8px;"><strong>Đặc điểm cấu tạo:</strong> ${t.structure}</p>
            <p style="margin-top:8px;"><strong>Chức năng chính:</strong> ${t.function}</p>
          </div>
        </div>
      `;

      workspaceEl.querySelectorAll(".tissue-sel-btn").forEach(b => {
        b.onclick = () => {
          selectedTissueIdx = Number(b.dataset.idx);
          drawTissue();
        };
      });
    };

    drawTissue();
  }

  // === TAB 3: MÔ HÌNH 3D NHÚNG SẴN & NẠP FILE CỤC BỘ ===
  function extractSketchfabId(input) {
    const match = String(input || "").trim().match(/([a-f0-9]{32})(?:[/?#]|$)/i);
    return match ? match[1] : null;
  }

  function render3DView() {
    modeSwitchEl.style.display = "none";

    const presetBtnsHtml = (atlas.presets3D || []).map((p, idx) =>
      `<button type="button" class="ghost preset-3d-btn" data-idx="${idx}"><i class="ri-3d-cube-sphere-line"></i> ${p.label}</button>`
    ).join("");

    workspaceEl.innerHTML = `
      <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px;">
        ${presetBtnsHtml}
      </div>

      <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px;">
        <input type="text" id="sketchfabUrlInput" placeholder="Dán link mô hình Sketchfab (VD: https://sketchfab.com/3d-models/...)" style="flex:1;min-width:260px;">
        <button type="button" id="loadSketchfabBtn"><i class="ri-links-line"></i> Nhúng trực tiếp</button>
        <label class="ghost" style="padding:8px 12px;border-radius:8px;border:1px solid #475569;cursor:pointer;font-size:0.88rem;display:inline-flex;align-items:center;gap:6px;">
          <i class="ri-upload-2-line"></i> Mở file .glb trên máy
          <input type="file" id="glbFileInput" accept=".glb,.gltf" style="display:none;">
        </label>
      </div>

      <div id="viewer3DStage">
        <model-viewer
          src="https://modelviewer.dev/shared-assets/models/Astronaut.glb"
          alt="Mô hình 3D tương tác"
          camera-controls
          auto-rotate
          shadow-intensity="1"
          touch-action="pan-y">
        </model-viewer>
      </div>

      <p id="modelStatus" style="margin-top:10px;font-size:0.88rem;color:#94a3b8;">
        Chọn một mẫu nhúng sẵn phía trên (sau khi điền <code>sketchfabId</code> trong <code>data/biology-atlas.json</code>) hoặc dán URL trực tiếp.
      </p>
    `;

    const stageEl = workspaceEl.querySelector("#viewer3DStage");
    const urlInput = workspaceEl.querySelector("#sketchfabUrlInput");
    const statusEl = workspaceEl.querySelector("#modelStatus");

    const mountSketchfabIframe = (modelId, label = "") => {
      stageEl.innerHTML = `
        <iframe
          title="Sketchfab 3D Anatomy"
          src="https://sketchfab.com/models/${modelId}/embed?autostart=1&ui_theme=dark"
          style="width:100%;height:420px;border:1px solid #334155;border-radius:12px;background:#0b1120;"
          allow="autoplay; fullscreen; xr-spatial-tracking"
          allowfullscreen>
        </iframe>
      `;
      statusEl.innerHTML = `<i class="ri-checkbox-circle-fill" style="color:#22c55e;"></i> Đang hiển thị: <strong>${label || modelId}</strong>`;
    };

    workspaceEl.querySelectorAll(".preset-3d-btn").forEach(btn => {
      btn.onclick = () => {
        const preset = atlas.presets3D[Number(btn.dataset.idx)];
        const validId = extractSketchfabId(preset.sketchfabId);
        if (!validId) {
          statusEl.innerHTML = `<span style="color:#fbbf24;"><i class="ri-alert-line"></i> ${preset.note}</span>`;
          urlInput.focus();
          return;
        }
        mountSketchfabIframe(validId, preset.label);
      };
    });

    workspaceEl.querySelector("#loadSketchfabBtn").onclick = () => {
      const modelId = extractSketchfabId(urlInput.value);
      if (!modelId) {
        statusEl.innerHTML = `<span style="color:#ef4444;">Link Sketchfab không hợp lệ (cần mã ID 32 ký tự ở cuối URL).</span>`;
        return;
      }
      mountSketchfabIframe(modelId);
    };

    workspaceEl.querySelector("#glbFileInput").onchange = (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const objectUrl = URL.createObjectURL(file);
      stageEl.innerHTML = `
        <model-viewer
          src="${objectUrl}"
          alt="${file.name}"
          camera-controls
          auto-rotate
          shadow-intensity="1"
          touch-action="pan-y">
        </model-viewer>
      `;
      statusEl.innerHTML = `<i class="ri-checkbox-circle-fill" style="color:#22c55e;"></i> Đã nạp file 3D cục bộ: <strong>${file.name}</strong>`;
    };
  }

  function refreshView() {
    tabBtns.forEach(b => b.classList.toggle("ghost", b.dataset.tab !== activeTab));
    modeBtns.forEach(b => b.classList.toggle("ghost", b.dataset.mode !== interactMode));

    if (activeTab === "atlas") renderAtlasView();
    else if (activeTab === "tissues") renderTissuesView();
    else render3DView();
  }

  tabBtns.forEach(btn => {
    btn.onclick = () => {
      activeTab = btn.dataset.tab;
      quizTarget = null;
      refreshView();
    };
  });

  modeBtns.forEach(btn => {
    btn.onclick = () => {
      interactMode = btn.dataset.mode;
      quizTarget = null;
      quizScore = { correct: 0, total: 0 };
      refreshView();
    };
  });

  refreshView();
}