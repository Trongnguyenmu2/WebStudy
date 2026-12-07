import { formatChemFormula } from "./science-engine.js";

const ELEMENTS = [
  { sym: "H",  name: "Hiđro",      z: 1,  col: 1,  row: 1, type: "nonmetal", formula: "H2",  val: 1, k: 2, color: "#38bdf8" },
  { sym: "He", name: "Heli",       z: 2,  col: 18, row: 1, type: "noble",    formula: "He",  val: 0, k: 1, color: "#a855f7" },

  { sym: "Li", name: "Liti",       z: 3,  col: 1,  row: 2, type: "metal",    formula: "Li",  val: 1, k: 1, active: 1, water: true, color: "#64748b" },
  { sym: "Be", name: "Beri",       z: 4,  col: 2,  row: 2, type: "metal",    formula: "Be",  val: 2, k: 1, active: 5, water: false, color: "#64748b" },
  { sym: "B",  name: "Bo",         z: 5,  col: 13, row: 2, type: "nonmetal", formula: "B",   val: 3, k: 1, color: "#eab308" },
  { sym: "C",  name: "Cacbon",     z: 6,  col: 14, row: 2, type: "nonmetal", formula: "C",   val: 4, k: 1, color: "#475569" },
  { sym: "N",  name: "Nitơ",       z: 7,  col: 15, row: 2, type: "nonmetal", formula: "N2",  val: 3, k: 2, color: "#38bdf8" },
  { sym: "O",  name: "Oxi",        z: 8,  col: 16, row: 2, type: "nonmetal", formula: "O2",  val: 2, k: 2, color: "#38bdf8" },
  { sym: "F",  name: "Flo",        z: 9,  col: 17, row: 2, type: "nonmetal", formula: "F2",  val: 1, k: 2, color: "#bef264" },
  { sym: "Ne", name: "Neon",       z: 10, col: 18, row: 2, type: "noble",    formula: "Ne",  val: 0, k: 1, color: "#a855f7" },

  { sym: "Na", name: "Natri",      z: 11, col: 1,  row: 3, type: "metal",    formula: "Na",  val: 1, k: 1, active: 2, water: true, color: "#94a3b8" },
  { sym: "Mg", name: "Magie",      z: 12, col: 2,  row: 3, type: "metal",    formula: "Mg",  val: 2, k: 1, active: 6, water: false, color: "#94a3b8" },
  { sym: "Al", name: "Nhôm",       z: 13, col: 13, row: 3, type: "metal",    formula: "Al",  val: 3, k: 1, active: 7, water: false, color: "#cbd5e1" },
  { sym: "Si", name: "Silic",      z: 14, col: 14, row: 3, type: "nonmetal", formula: "Si",  val: 4, k: 1, color: "#64748b" },
  { sym: "P",  name: "Photpho",    z: 15, col: 15, row: 3, type: "nonmetal", formula: "P",   val: 5, k: 1, color: "#ef4444" },
  { sym: "S",  name: "Lưu huỳnh",  z: 16, col: 16, row: 3, type: "nonmetal", formula: "S",   val: 2, k: 1, color: "#facc15" },
  { sym: "Cl", name: "Clo",        z: 17, col: 17, row: 3, type: "nonmetal", formula: "Cl2", val: 1, k: 2, color: "#a3e635" },
  { sym: "Ar", name: "Argon",      z: 18, col: 18, row: 3, type: "noble",    formula: "Ar",  val: 0, k: 1, color: "#a855f7" },

  { sym: "K",  name: "Kali",       z: 19, col: 1,  row: 4, type: "metal",    formula: "K",   val: 1, k: 1, active: 1, water: true, color: "#94a3b8" },
  { sym: "Ca", name: "Canxi",      z: 20, col: 2,  row: 4, type: "metal",    formula: "Ca",  val: 2, k: 1, active: 4, water: true, color: "#94a3b8" },
  { sym: "Cr", name: "Crom",       z: 24, col: 6,  row: 4, type: "metal",    formula: "Cr",  val: 3, k: 1, active: 8, water: false, color: "#94a3b8" },
  { sym: "Mn", name: "Mangan",     z: 25, col: 7,  row: 4, type: "metal",    formula: "Mn",  val: 2, k: 1, active: 8, water: false, color: "#94a3b8" },
  { sym: "Fe", name: "Sắt",        z: 26, col: 8,  row: 4, type: "metal",    formula: "Fe",  val: 3, k: 1, active: 9, water: false, color: "#64748b" },
  { sym: "Co", name: "Coban",      z: 27, col: 9,  row: 4, type: "metal",    formula: "Co",  val: 2, k: 1, active: 10, water: false, color: "#64748b" },
  { sym: "Ni", name: "Niken",      z: 28, col: 10, row: 4, type: "metal",    formula: "Ni",  val: 2, k: 1, active: 10, water: false, color: "#94a3b8" },
  { sym: "Cu", name: "Đồng",       z: 29, col: 11, row: 4, type: "metal",    formula: "Cu",  val: 2, k: 1, active: 13, water: false, color: "#d97706" },
  { sym: "Zn", name: "Kẽm",        z: 30, col: 12, row: 4, type: "metal",    formula: "Zn",  val: 2, k: 1, active: 8, water: false, color: "#94a3b8" },
  { sym: "Br", name: "Brom",       z: 35, col: 17, row: 4, type: "nonmetal", formula: "Br2", val: 1, k: 2, color: "#b91c1c" },
  { sym: "Kr", name: "Krypton",    z: 36, col: 18, row: 4, type: "noble",    formula: "Kr",  val: 0, k: 1, color: "#a855f7" },

  { sym: "Ag", name: "Bạc",        z: 47, col: 11, row: 5, type: "metal",    formula: "Ag",  val: 1, k: 1, active: 14, water: false, color: "#e2e8f0" },
  { sym: "Sn", name: "Thiếc",      z: 50, col: 14, row: 5, type: "metal",    formula: "Sn",  val: 2, k: 1, active: 11, water: false, color: "#cbd5e1" },
  { sym: "I",  name: "Iot",        z: 53, col: 17, row: 5, type: "nonmetal", formula: "I2",  val: 1, k: 2, color: "#6d28d9" },
  { sym: "Xe", name: "Xenon",      z: 54, col: 18, row: 5, type: "noble",    formula: "Xe",  val: 0, k: 1, color: "#a855f7" },

  { sym: "Ba", name: "Bari",       z: 56, col: 2,  row: 6, type: "metal",    formula: "Ba",  val: 2, k: 1, active: 3, water: true, color: "#94a3b8" },
  { sym: "Pt", name: "Platin",     z: 78, col: 10, row: 6, type: "metal",    formula: "Pt",  val: 4, k: 1, active: 15, water: false, color: "#e2e8f0" },
  { sym: "Au", name: "Vàng",       z: 79, col: 11, row: 6, type: "metal",    formula: "Au",  val: 3, k: 1, active: 16, water: false, color: "#f59e0b" },
  { sym: "Hg", name: "Thủy ngân",  z: 80, col: 12, row: 6, type: "metal",    formula: "Hg",  val: 2, k: 1, active: 14, water: false, color: "#cbd5e1" },
  { sym: "Pb", name: "Chì",        z: 82, col: 14, row: 6, type: "metal",    formula: "Pb",  val: 2, k: 1, active: 11, water: false, color: "#475569" }
];

const EXTRA_MEDIA = [
  { sym: "H2O", name: "Nước cất", type: "media", formula: "H2O", color: "rgba(56, 189, 248, 0.35)" },
  { sym: "HCl", name: "Dung dịch HCl", type: "media", formula: "HCl", color: "rgba(226, 232, 240, 0.25)" }
];

const NONMETAL_PAIRS = {
  "H+O":  { eq: "2H2 + O2 → 2H2O", desc: "Cháy tỏa nhiều nhiệt tạo hơi nước (tỷ lệ nổ 2:1).", gas: false, color: "rgba(56, 189, 248, 0.4)" },
  "H+F":  { eq: "H2 + F2 → 2HF", desc: "Nổ mạnh ngay cả trong bóng tối ở nhiệt độ rất thấp.", gas: true, color: "rgba(226, 232, 240, 0.25)" },
  "H+Cl": { eq: "H2 + Cl2 → 2HCl", desc: "Phản ứng khi chiếu sáng tạo khí hiđro clorua không màu.", gas: true, color: "rgba(226, 232, 240, 0.25)" },
  "H+Br": { eq: "H2 + Br2 → 2HBr", desc: "Cần đun nóng để tạo khí hiđro bromua.", gas: true, color: "rgba(226, 232, 240, 0.25)" },
  "H+I":  { eq: "H2 + I2 ⇄ 2HI", desc: "Phản ứng thuận nghịch ở nhiệt độ cao kèm xúc tác.", gas: true, color: "rgba(168, 85, 247, 0.25)" },
  "H+N":  { eq: "N2 + 3H2 ⇄ 2NH3", desc: "Tổng hợp amoniac ở 450°C, áp suất cao, xúc tác Fe.", gas: true, color: "rgba(226, 232, 240, 0.25)" },
  "H+S":  { eq: "H2 + S → H2S↑", desc: "Tạo khí hiđro sunfua có mùi trứng thối đặc trưng.", gas: true, color: "rgba(250, 204, 21, 0.2)" },
  "C+O":  { eq: "C + O2 → CO2↑", desc: "Cacbon cháy sáng tạo khí cacbonic.", gas: true, color: "rgba(226, 232, 240, 0.25)" },
  "S+O":  { eq: "S + O2 → SO2↑", desc: "Lưu huỳnh cháy ngọn lửa xanh nhạt tạo khí mùi hắc SO₂.", gas: true, color: "rgba(250, 204, 21, 0.25)" },
  "P+O":  { eq: "4P + 5O2 → 2P2O5", desc: "Photpho cháy sáng chói tạo khói trắng dày đặc P₂O₅.", gas: false, color: "#f8fafc" },
  "N+O":  { eq: "N2 + O2 ⇄ 2NO", desc: "Chỉ xảy ra ở nhiệt độ cực cao (~3000°C) hoặc tia lửa điện.", gas: true, color: "rgba(226, 232, 240, 0.25)" },
  "Si+O": { eq: "Si + O2 → SiO2", desc: "Tạo silic đioxit (thành phần chính của cát/thạch anh).", gas: false, color: "#cbd5e1" }
};

function gcd(a, b) {
  return b === 0 ? a : gcd(b, a % b);
}

function lcm(a, b) {
  return (a * b) / gcd(a, b);
}

function solveReaction(itemA, itemB) {
  // 1. Khí hiếm
  if (itemA.type === "noble" || itemB.type === "noble") {
    const noble = itemA.type === "noble" ? itemA : itemB;
    return {
      ok: false,
      title: "Không phản ứng (Khí hiếm trơ)",
      detail: `${noble.name} (${noble.sym}) có lớp vỏ electron bão hòa nên hầu như không tham gia phản ứng hóa học.`
    };
  }

  // 2. Hai môi trường lỏng (H2O + HCl)
  if (itemA.type === "media" && itemB.type === "media") {
    return {
      ok: false,
      title: "Chỉ tạo dung dịch pha loãng",
      detail: "HCl hòa tan hoàn toàn vào nước tạo dung dịch axit clohiđric loãng, không sinh chất mới."
    };
  }

  // 3. Nguyên tố + Môi trường (H2O hoặc HCl)
  if (itemA.type === "media" || itemB.type === "media") {
    const media = itemA.type === "media" ? itemA : itemB;
    const el = itemA.type === "media" ? itemB : itemA;

    if (media.sym === "H2O") {
      if (el.type === "metal" && el.water) {
        const eq = el.val === 1
          ? `2${el.sym} + 2H2O → 2${el.sym}OH + H2↑`
          : `${el.sym} + 2H2O → ${el.sym}(OH)2 + H2↑`;
        return {
          ok: true,
          eq,
          detail: `${el.name} tan mạnh trong nước ở nhiệt độ thường, giải phóng khí hiđro (H₂) và tạo dung dịch kiềm.`,
          gas: true,
          color: "rgba(56, 189, 248, 0.35)"
        };
      }
      if (["F", "Cl", "Br"].includes(el.sym)) {
        const eq = el.sym === "F"
          ? "2F2 + 2H2O → 4HF + O2↑"
          : `${el.formula} + H2O ⇄ H${el.sym} + H${el.sym}O`;
        return {
          ok: true,
          eq,
          detail: `${el.name} tác dụng với nước tạo hỗn hợp axit.`,
          gas: el.sym === "F",
          color: "rgba(163, 230, 53, 0.3)"
        };
      }
      return {
        ok: false,
        title: "Không phản ứng ở điều kiện thường",
        detail: `${el.name} (${el.sym}) không tan và không phản ứng với nước ở nhiệt độ thường.`
      };
    }

    if (media.sym === "HCl") {
      if (el.type === "metal" && el.active <= 11) {
        const v = el.sym === "Fe" ? 2 : el.val; // Fe + HCl tạo muối Fe(II)
        let eq = `${el.sym} + 2HCl → ${el.sym}Cl2 + H2↑`;
        if (v === 1) eq = `2${el.sym} + 2HCl → 2${el.sym}Cl + H2↑`;
        if (v === 3) eq = `2${el.sym} + 6HCl → 2${el.sym}Cl3 + 3H2↑`;
        return {
          ok: true,
          eq,
          detail: `${el.name} đứng trước Hiđro trong dãy hoạt động hóa học nên đẩy được H₂ ra khỏi dung dịch HCl.`,
          gas: true,
          color: el.sym === "Fe" ? "rgba(74, 222, 128, 0.32)" : "rgba(226, 232, 240, 0.3)"
        };
      }
      return {
        ok: false,
        title: "Không phản ứng",
        detail: `${el.name} (${el.sym}) không tác dụng với dung dịch HCl loãng.`
      };
    }
  }

  // 4. Kim loại + Kim loại
  if (itemA.type === "metal" && itemB.type === "metal") {
    return {
      ok: false,
      title: "Không phản ứng hóa học (Tạo hợp kim)",
      detail: `Hai kim loại ${itemA.name} và ${itemB.name} không phản ứng với nhau; khi nung nóng chảy chung sẽ tạo thành hợp kim.`
    };
  }

  // 5. Phi kim + Phi kim
  if (itemA.type === "nonmetal" && itemB.type === "nonmetal") {
    const key1 = `${itemA.sym}+${itemB.sym}`;
    const key2 = `${itemB.sym}+${itemA.sym}`;
    const found = NONMETAL_PAIRS[key1] || NONMETAL_PAIRS[key2];
    if (found) {
      return { ok: true, eq: found.eq, detail: found.desc, gas: found.gas, color: found.color };
    }
    return {
      ok: false,
      title: "Không phản ứng trực tiếp",
      detail: `${itemA.name} (${itemA.formula}) và ${itemB.name} (${itemB.formula}) không kết hợp trực tiếp với nhau.`
    };
  }

  // 6. Kim loại + Phi kim -> Tự tính công thức theo hóa trị & cân bằng phương trình
  const metal = itemA.type === "metal" ? itemA : itemB;
  const nonmetal = itemA.type === "nonmetal" ? itemA : itemB;

  if (["Au", "Pt"].includes(metal.sym) && !["F", "Cl"].includes(nonmetal.sym)) {
    return {
      ok: false,
      title: "Kim loại quý trơ",
      detail: `${metal.name} (${metal.sym}) không tác dụng với ${nonmetal.name} ngay cả ở nhiệt độ cao.`
    };
  }

  if (metal.sym === "Ag" && ["O", "N", "C"].includes(nonmetal.sym)) {
    return {
      ok: false,
      title: "Không phản ứng trực tiếp",
      detail: `Bạc (Ag) không bị oxi hóa trực tiếp bởi ${nonmetal.name}.`
    };
  }

  if (["N", "C", "Si"].includes(nonmetal.sym) && metal.active > 7) {
    return {
      ok: false,
      title: "Cần điều kiện khắc nghiệt",
      detail: `${metal.name} và ${nonmetal.name} không phản ứng trực tiếp trong điều kiện phòng thí nghiệm phổ thông.`
    };
  }

  // Xác định hóa trị chuẩn của kim loại khi gặp từng phi kim
  let vM = metal.val;
  if (metal.sym === "Fe" && ["S", "I"].includes(nonmetal.sym)) vM = 2;
  if (metal.sym === "Cu" && nonmetal.sym === "I") vM = 1;

  const vX = nonmetal.val;
  const g = gcd(vM, vX);
  const subM = vX / g;
  const subX = vM / g;

  const productFormula = `${metal.sym}${subM > 1 ? subM : ""}${nonmetal.sym}${subX > 1 ? subX : ""}`;
  const totalX = lcm(nonmetal.k, subX);
  const cProd = totalX / subX;
  const cNonMetal = totalX / nonmetal.k;
  const cMetal = cProd * subM;

  const eq = `${cMetal > 1 ? cMetal : ""}${metal.formula} + ${cNonMetal > 1 ? cNonMetal : ""}${nonmetal.formula} → ${cProd > 1 ? cProd : ""}${productFormula}`;
  const compoundType = nonmetal.sym === "O" ? "oxit" : "muối";

  return {
    ok: true,
    eq,
    detail: `${metal.name} (hóa trị ${vM}) kết hợp với ${nonmetal.name} (hóa trị ${vX}) tạo thành hợp chất ${compoundType} ${productFormula}.`,
    gas: false,
    color: nonmetal.sym === "O" ? "#cbd5e1" : "rgba(56, 189, 248, 0.45)"
  };
}

export function mountPeriodicLab(container) {
  let picked = [];

  container.innerHTML = `
    <style>
      .ptable-wrap { overflow-x: auto; padding-bottom: 8px; }
      .ptable-grid {
        display: grid;
        grid-template-columns: repeat(18, minmax(38px, 1fr));
        grid-template-rows: repeat(6, 44px);
        gap: 4px;
        min-width: 720px;
      }
      .el-cell {
        border-radius: 6px;
        border: 1px solid rgba(148, 163, 184, 0.25);
        background: rgba(30, 41, 59, 0.85);
        color: #f8fafc;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        padding: 2px;
        transition: transform 0.12s, border-color 0.12s;
      }
      .el-cell:hover { transform: scale(1.08); border-color: #38bdf8; z-index: 2; }
      .el-cell.type-metal { border-bottom: 3px solid #3b82f6; }
      .el-cell.type-nonmetal { border-bottom: 3px solid #22c55e; }
      .el-cell.type-noble { border-bottom: 3px solid #a855f7; }
      .el-cell.picked { background: #2563eb; border-color: #93c5fd; transform: scale(1.06); }
      .el-cell small { font-size: 0.62rem; color: #94a3b8; line-height: 1; }
      .el-cell strong { font-size: 0.88rem; line-height: 1.15; }
    </style>

    <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin-bottom:12px;">
      <span class="chip"><i class="ri-grid-line"></i> Chọn 2 nguyên tố (hoặc 1 nguyên tố + H₂O / HCl) để phản ứng</span>
      <div style="display:flex;gap:12px;font-size:0.8rem;color:#94a3b8;">
        <span><b style="color:#3b82f6;">■</b> Kim loại</span>
        <span><b style="color:#22c55e;">■</b> Phi kim</span>
        <span><b style="color:#a855f7;">■</b> Khí hiếm</span>
      </div>
    </div>

    <div class="ptable-wrap">
      <div id="ptableGrid" class="ptable-grid"></div>
    </div>

    <div style="display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin-top:12px;">
      <strong style="font-size:0.88rem;color:#94a3b8;">Môi trường phụ trợ:</strong>
      <div id="extraMediaBtns" style="display:flex;gap:8px;"></div>
      <button type="button" id="clearPtBtn" class="ghost" style="margin-left:auto;">
        <i class="ri-refresh-line"></i> Chọn lại
      </button>
    </div>

    <div id="ptResultBox" style="margin-top:16px;padding:16px;border-radius:10px;background:rgba(15,23,42,0.75);border:1px solid #334155;">
      Hãy bấm chọn chất thứ nhất trên bảng tuần hoàn.
    </div>
  `;

  const gridEl = container.querySelector("#ptableGrid");
  const mediaEl = container.querySelector("#extraMediaBtns");
  const resultEl = container.querySelector("#ptResultBox");

  function togglePick(item) {
    const exists = picked.find(p => p.sym === item.sym);
    if (exists) {
      picked = picked.filter(p => p.sym !== item.sym);
    } else if (picked.length >= 2) {
      picked = [item];
    } else {
      picked.push(item);
    }
    renderAll();
  }

  function renderAll() {
    // Vẽ ô bảng tuần hoàn
    gridEl.innerHTML = "";
    ELEMENTS.forEach(el => {
      const btn = document.createElement("button");
      btn.type = "button";
      const isPicked = picked.some(p => p.sym === el.sym);
      btn.className = `el-cell type-${el.type} ${isPicked ? "picked" : ""}`;
      btn.style.gridColumn = el.col;
      btn.style.gridRow = el.row;
      btn.title = `${el.name} (Z=${el.z})`;
      btn.innerHTML = `<small>${el.z}</small><strong>${el.sym}</strong>`;
      btn.onclick = () => togglePick(el);
      gridEl.appendChild(btn);
    });

    // Vẽ nút H2O, HCl
    mediaEl.innerHTML = "";
    EXTRA_MEDIA.forEach(m => {
      const btn = document.createElement("button");
      btn.type = "button";
      const isPicked = picked.some(p => p.sym === m.sym);
      btn.className = isPicked ? "" : "ghost";
      btn.innerHTML = `${formatChemFormula(m.formula)} (${m.name})`;
      btn.onclick = () => togglePick(m);
      mediaEl.appendChild(btn);
    });

    // Hiển thị kết quả
    if (picked.length === 0) {
      resultEl.innerHTML = "Hãy bấm chọn chất thứ nhất trên bảng tuần hoàn.";
      return;
    }

    if (picked.length === 1) {
      const a = picked[0];
      resultEl.innerHTML = `Đã chọn: <strong>${a.name} (${formatChemFormula(a.formula)})</strong>. Hãy chọn thêm chất thứ hai.`;
      return;
    }

    const [a, b] = picked;
    const res = solveReaction(a, b);

    if (!res.ok) {
      resultEl.innerHTML = `
        <div style="color:#94a3b8;font-weight:600;margin-bottom:6px;">
          <i class="ri-close-circle-line"></i> ${a.name} + ${b.name}: ${res.title}
        </div>
        <p>${res.detail}</p>
      `;
      return;
    }

    resultEl.innerHTML = `
      <div style="color:#22c55e;font-weight:600;margin-bottom:6px;">
        <i class="ri-sparkling-fill"></i> Phản ứng hóa học xảy ra!
      </div>
      <p style="font-size:1.15rem;margin-bottom:8px;">
        <strong>Phương trình tự cân bằng:</strong> <code>${formatChemFormula(res.eq)}</code>
      </p>
      <p style="color:#cbd5e1;">${res.detail}</p>
    `;
  }

  container.querySelector("#clearPtBtn").onclick = () => {
    picked = [];
    renderAll();
  };

  renderAll();
}