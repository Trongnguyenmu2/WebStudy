import { formatChemFormula } from "./science-engine.js";

export async function mountChemistryLab(container) {
  const res = await fetch("./data/chem-reactions.json");
  const labData = await res.json();

  let selectedIds = [];
  const discovered = new Set();

  container.innerHTML = `
    <style>
      .chem-bench { display: grid; grid-template-columns: 1.2fr 1fr; gap: 20px; align-items: start; }
      @media (max-width: 780px) { .chem-bench { grid-template-columns: 1fr; } }
      .reagent-group { margin-bottom: 12px; }
      .reagent-group-title { font-size: 0.82rem; color: #94a3b8; margin-bottom: 6px; text-transform: uppercase; letter-spacing: 0.5px; }
      .reagent-list { display: flex; flex-wrap: wrap; gap: 8px; }
      .reagent-btn {
        background: rgba(30, 41, 59, 0.9);
        color: #e2e8f0;
        border: 1px solid rgba(148, 163, 184, 0.25);
        padding: 7px 12px;
        border-radius: 8px;
        font-size: 0.9rem;
        cursor: pointer;
        transition: border-color 0.15s, transform 0.1s;
      }
      .reagent-btn:hover { border-color: #38bdf8; transform: translateY(-1px); }
      .reagent-btn.picked { background: #1d4ed8; border-color: #60a5fa; color: #ffffff; }

      /* Cốc thủy tinh thí nghiệm */
      .beaker-stage {
        display: flex;
        flex-direction: column;
        align-items: center;
        padding: 18px;
        background: #0b1120;
        border: 1px solid #334155;
        border-radius: 12px;
      }
      .beaker {
        position: relative;
        width: 150px;
        height: 200px;
        border: 3px solid rgba(203, 213, 225, 0.65);
        border-top: none;
        border-radius: 0 0 18px 18px;
        overflow: hidden;
        background: rgba(15, 23, 42, 0.6);
        box-shadow: inset 0 0 18px rgba(255, 255, 255, 0.05);
      }
      .beaker-liquid {
        position: absolute;
        left: 0; right: 0; bottom: 0;
        height: 0%;
        background: transparent;
        transition: height 0.45s ease, background-color 0.6s ease;
      }
      .beaker-solid {
        position: absolute;
        bottom: 6px;
        left: 50%;
        transform: translateX(-50%);
        width: 44px;
        height: 16px;
        border-radius: 4px;
        display: none;
      }
      .beaker-precipitate {
        position: absolute;
        left: 0; right: 0; bottom: 0;
        height: 0px;
        transition: height 0.7s ease, background-color 0.5s ease;
        opacity: 0.92;
      }
      .bubble {
        position: absolute;
        bottom: 10px;
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background: rgba(255, 255, 255, 0.75);
        animation: riseBubble 1.4s infinite ease-in;
      }
      @keyframes riseBubble {
        0% { transform: translateY(0) scale(0.7); opacity: 0.9; }
        100% { transform: translateY(-120px) scale(1.2); opacity: 0; }
      }
    </style>

    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
      <span class="chip"><i class="ri-flask-line"></i> Chọn tối đa 2 hóa chất để cho vào cốc phản ứng</span>
      <span id="chemProgress" style="font-size:0.88rem;color:#93c5fd;">Đã khám phá: 0/${labData.reactions.length} phản ứng</span>
    </div>

    <div class="chem-bench">
      <div id="reagentShelf"></div>

      <div class="beaker-stage">
        <div class="beaker">
          <div id="beakerLiquid" class="beaker-liquid"></div>
          <div id="beakerBubbles"></div>
          <div id="beakerSolid" class="beaker-solid"></div>
          <div id="beakerPrecip" class="beaker-precipitate"></div>
        </div>

        <div id="beakerLabels" style="margin-top:12px;font-size:0.9rem;color:#94a3b8;text-align:center;">
          Cốc đang trống
        </div>

        <button type="button" id="resetBeakerBtn" class="ghost" style="margin-top:12px;">
          <i class="ri-refresh-line"></i> Rửa cốc thí nghiệm
        </button>
      </div>
    </div>

    <div id="reactionReport" style="margin-top:16px;padding:14px;border-radius:10px;background:rgba(37,99,235,0.1);border-left:4px solid #3b82f6;">
      Hãy chọn chất thứ nhất từ kệ hóa chất bên trái.
    </div>
  `;

  const shelfEl = container.querySelector("#reagentShelf");
  const liquidEl = container.querySelector("#beakerLiquid");
  const bubblesEl = container.querySelector("#beakerBubbles");
  const solidEl = container.querySelector("#beakerSolid");
  const precipEl = container.querySelector("#beakerPrecip");
  const labelsEl = container.querySelector("#beakerLabels");
  const reportEl = container.querySelector("#reactionReport");
  const progressEl = container.querySelector("#chemProgress");

  function findReaction(idA, idB) {
    return labData.reactions.find(r =>
      (r.pair[0] === idA && r.pair[1] === idB) ||
      (r.pair[0] === idB && r.pair[1] === idA)
    );
  }

  function renderShelf() {
    const groups = [...new Set(labData.reagents.map(r => r.group))];
    shelfEl.innerHTML = groups.map(grp => {
      const items = labData.reagents.filter(r => r.group === grp);
      const btns = items.map(item => {
        const isPicked = selectedIds.includes(item.id);
        return `<button type="button" class="reagent-btn ${isPicked ? "picked" : ""}" data-id="${item.id}" title="${item.name}">
          ${formatChemFormula(item.formula)}
        </button>`;
      }).join("");

      return `<div class="reagent-group">
        <div class="reagent-group-title">${grp}</div>
        <div class="reagent-list">${btns}</div>
      </div>`;
    }).join("");

    shelfEl.querySelectorAll(".reagent-btn").forEach(btn => {
      btn.onclick = () => handlePickReagent(btn.dataset.id);
    });
  }

  function clearEffects() {
    bubblesEl.innerHTML = "";
    precipEl.style.height = "0px";
    solidEl.style.display = "none";
  }

  function spawnBubbles() {
    bubblesEl.innerHTML = Array.from({ length: 10 }, (_, i) => {
      const left = 18 + ((i * 13) % 110);
      const delay = (i * 0.18).toFixed(2);
      return `<span class="bubble" style="left:${left}px;animation-delay:${delay}s;"></span>`;
    }).join("");
  }

  function handlePickReagent(id) {
    if (selectedIds.includes(id)) return;
    if (selectedIds.length >= 2) {
      selectedIds = [id];
    } else {
      selectedIds.push(id);
    }

    renderShelf();
    updateBeaker();
  }

  function updateBeaker() {
    clearEffects();

    if (selectedIds.length === 0) {
      liquidEl.style.height = "0%";
      liquidEl.style.backgroundColor = "transparent";
      labelsEl.textContent = "Cốc đang trống";
      reportEl.innerHTML = "Hãy chọn chất thứ nhất từ kệ hóa chất bên trái.";
      return;
    }

    const r1 = labData.reagents.find(r => r.id === selectedIds[0]);

    // Mới có 1 chất trong cốc
    if (selectedIds.length === 1) {
      labelsEl.innerHTML = `Trong cốc: <strong>${formatChemFormula(r1.formula)}</strong> (${r1.name})`;
      if (r1.isSolid) {
        liquidEl.style.height = "0%";
        solidEl.style.display = "block";
        solidEl.style.backgroundColor = r1.color;
      } else {
        liquidEl.style.height = "45%";
        liquidEl.style.backgroundColor = r1.color;
      }
      reportEl.innerHTML = `Đã cho <strong>${formatChemFormula(r1.formula)}</strong> vào cốc. Hãy chọn thêm chất thứ hai để quan sát phản ứng.`;
      return;
    }

    // Đã có 2 chất -> kiểm tra phản ứng
    const r2 = labData.reagents.find(r => r.id === selectedIds[1]);
    labelsEl.innerHTML = `Hỗn hợp: <strong>${formatChemFormula(r1.formula)}</strong> + <strong>${formatChemFormula(r2.formula)}</strong>`;

    const rxn = findReaction(r1.id, r2.id);

    if (!rxn) {
      // Không xảy ra phản ứng hóa học
      const liquidReagent = !r1.isSolid ? r1 : (!r2.isSolid ? r2 : null);
      const solidReagent = r1.isSolid ? r1 : (r2.isSolid ? r2 : null);

      liquidEl.style.height = liquidReagent ? "68%" : "0%";
      liquidEl.style.backgroundColor = liquidReagent ? liquidReagent.color : "transparent";

      if (solidReagent) {
        solidEl.style.display = "block";
        solidEl.style.backgroundColor = solidReagent.color;
      }

      reportEl.innerHTML = `
        <strong style="color:#94a3b8;"><i class="ri-information-line"></i> Không xảy ra phản ứng hóa học</strong>
        <p style="margin-top:6px;">Hai chất ${formatChemFormula(r1.formula)} và ${formatChemFormula(r2.formula)} không phản ứng với nhau ở điều kiện thường (không tạo kết tủa, chất khí hay chất điện li yếu).</p>
      `;
      return;
    }

    // Có phản ứng xảy ra
    discovered.add(rxn.equation);
    progressEl.textContent = `Đã khám phá: ${discovered.size}/${labData.reactions.length} phản ứng`;

    liquidEl.style.height = "72%";
    liquidEl.style.backgroundColor = rxn.liquidColor;

    if (rxn.gas) spawnBubbles();

    if (rxn.precipitate) {
      precipEl.style.backgroundColor = rxn.precipitate.color;
      precipEl.style.height = "22px";
    }

    reportEl.innerHTML = `
      <div style="color:#22c55e;font-weight:600;margin-bottom:6px;">
        <i class="ri-sparkling-fill"></i> Phản ứng xảy ra!
      </div>
      <p style="font-size:1.08rem;margin-bottom:6px;">
        <strong>Phương trình:</strong> <code>${formatChemFormula(rxn.equation)}</code>
      </p>
      <p style="color:#cbd5e1;"><strong>Hiện tượng:</strong> ${rxn.phenomenon}</p>
      ${rxn.precipitate ? `<span class="chip" style="margin-top:8px;display:inline-block;">${rxn.precipitate.label}</span>` : ""}
    `;
  }

  container.querySelector("#resetBeakerBtn").onclick = () => {
    selectedIds = [];
    renderShelf();
    updateBeaker();
  };

  renderShelf();
}