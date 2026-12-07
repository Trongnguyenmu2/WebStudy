// === 1. VẬT LÝ & HÓA HỌC: CHẤM BÀI TÍNH TOÁN CÓ SAI SỐ ===
export function gradeNumericAnswer(userInput, expectedValue, tolerance = 0.02) {
  const cleaned = String(userInput || "").trim().replace(",", ".");
  const parsed = parseFloat(cleaned);

  if (Number.isNaN(parsed)) {
    return { isCorrect: false, parsed: null, diff: null };
  }

  const diff = Math.abs(parsed - expectedValue);
  return {
    isCorrect: diff <= tolerance,
    parsed,
    diff: Number(diff.toFixed(4))
  };
}

// === 2. HÓA HỌC: ĐỊNH DẠNG CÔNG THỨC & CÂN BẰNG PHƯƠNG TRÌNH ===
export function formatChemFormula(formula) {
  return String(formula || "").replace(/([A-Za-z\)])(\d+)/g, "$1<sub>$2</sub>");
}

// Phân tích số nguyên tử từng nguyên tố trong công thức (hỗ trợ cả ngoặc như Fe2(SO4)3)
function countAtoms(formula) {
  const stack = [{}];
  const tokenRegex = /([A-Z][a-z]*)(\d*)|(\()|(\))(\d*)/g;
  let match;

  while ((match = tokenRegex.exec(formula)) !== null) {
    if (match[1]) {
      const elem = match[1];
      const count = Number(match[2] || 1);
      const top = stack[stack.length - 1];
      top[elem] = (top[elem] || 0) + count;
    } else if (match[3]) {
      stack.push({});
    } else if (match[4]) {
      const mult = Number(match[5] || 1);
      const popped = stack.pop();
      const top = stack[stack.length - 1];
      for (const [elem, cnt] of Object.entries(popped)) {
        top[elem] = (top[elem] || 0) + cnt * mult;
      }
    }
  }
  return stack[0];
}

function gcd(a, b) {
  return b === 0 ? a : gcd(b, a % b);
}

export function checkChemicalBalance(reactants, products, rawCoeffs) {
  const coeffs = rawCoeffs.map(c => Number(c));

  if (coeffs.some(c => !Number.isInteger(c) || c <= 0)) {
    return {
      isCorrect: false,
      message: "Tất cả hệ số phải là số nguyên dương (≥ 1)."
    };
  }

  const leftAtoms = {};
  const rightAtoms = {};

  reactants.forEach((formula, i) => {
    const atoms = countAtoms(formula);
    for (const [el, cnt] of Object.entries(atoms)) {
      leftAtoms[el] = (leftAtoms[el] || 0) + cnt * coeffs[i];
    }
  });

  products.forEach((formula, j) => {
    const atoms = countAtoms(formula);
    const coeff = coeffs[reactants.length + j];
    for (const [el, cnt] of Object.entries(atoms)) {
      rightAtoms[el] = (rightAtoms[el] || 0) + cnt * coeff;
    }
  });

  const allElements = new Set([...Object.keys(leftAtoms), ...Object.keys(rightAtoms)]);
  const mismatches = [];

  for (const el of allElements) {
    const l = leftAtoms[el] || 0;
    const r = rightAtoms[el] || 0;
    if (l !== r) {
      mismatches.push(`${el} (Trái: ${l} ≠ Phải: ${r})`);
    }
  }

  if (mismatches.length > 0) {
    return {
      isCorrect: false,
      message: `Chưa cân bằng nguyên tố: ${mismatches.join(", ")}.`
    };
  }

  const commonDivisor = coeffs.reduce((acc, val) => gcd(acc, val));
  if (commonDivisor > 1) {
    return {
      isCorrect: false,
      message: `Số nguyên tử hai vế đã bằng nhau, nhưng bạn cần rút gọn các hệ số cho ${commonDivisor} để tối giản!`
    };
  }

  return {
    isCorrect: true,
    message: "Chính xác! Phương trình đã cân bằng và tối giản."
  };
}

// === 3. SINH HỌC: PHIÊN MÃ & DỊCH MÃ (ADN -> mARN -> AXIT AMIN) ===
const CODON_TABLE = {
  AUG: "Met", UUU: "Phe", UUC: "Phe", UUA: "Leu", UUG: "Leu",
  CUU: "Leu", CUC: "Leu", CUA: "Leu", CUG: "Leu",
  AUU: "Ile", AUC: "Ile", AUA: "Ile",
  GUU: "Val", GUC: "Val", GUA: "Val", GUG: "Val",
  UCU: "Ser", UCC: "Ser", UCA: "Ser", UCG: "Ser", AGU: "Ser", AGC: "Ser",
  CCU: "Pro", CCC: "Pro", CCA: "Pro", CCG: "Pro",
  ACU: "Thr", ACC: "Thr", ACA: "Thr", ACG: "Thr",
  GCU: "Ala", GCC: "Ala", GCA: "Ala", GCG: "Ala",
  UAU: "Tyr", UAC: "Tyr", UAA: "Stop", UAG: "Stop", UGA: "Stop",
  CAU: "His", CAC: "His", CAA: "Gln", CAG: "Gln",
  AAU: "Asn", AAC: "Asn", AAA: "Lys", AAG: "Lys",
  GAU: "Asp", GAC: "Asp", GAA: "Glu", GAG: "Glu",
  UGU: "Cys", UGC: "Cys", UGG: "Trp",
  CGU: "Arg", CGC: "Arg", CGA: "Arg", CGG: "Arg", AGA: "Arg", AGG: "Arg",
  GGU: "Gly", GGC: "Gly", GGA: "Gly", GGG: "Gly"
};

function cleanNucleotides(seq) {
  return String(seq || "")
    .toUpperCase()
    .replace(/[^AUGCT]/g, "");
}

export function transcribeDnaToMrna(dna3to5) {
  const map = { A: "U", T: "A", G: "C", C: "G" };
  return cleanNucleotides(dna3to5)
    .split("")
    .map(base => map[base] || "")
    .join("");
}

export function translateMrnaToProtein(mrna5to3) {
  const clean = cleanNucleotides(mrna5to3);
  const aminoAcids = [];

  for (let i = 0; i + 2 < clean.length; i += 3) {
    const codon = clean.slice(i, i + 3);
    const aa = CODON_TABLE[codon] || "?";
    aminoAcids.push(aa);
    if (aa === "Stop") break;
  }
  return aminoAcids;
}

export function gradeBioDogma(dna3to5, userMrnaInput, userProteinInput) {
  const expectedMrna = transcribeDnaToMrna(dna3to5);
  const expectedProtein = translateMrnaToProtein(expectedMrna);

  const userMrnaClean = cleanNucleotides(userMrnaInput);
  const mrnaOk = userMrnaClean === expectedMrna;

  const normalizeProtein = (str) =>
    String(str || "")
      .split(/[\s\-,→>]+/)
      .map(s => s.trim().toLowerCase())
      .filter(Boolean);

  const userProtArr = normalizeProtein(userProteinInput);
  const expProtArr = expectedProtein.map(s => s.toLowerCase());
  const proteinOk =
    userProtArr.length === expProtArr.length &&
    userProtArr.every((val, idx) => val === expProtArr[idx]);

  const formattedMrna = expectedMrna.match(/.{1,3}/g)?.join(" ") || expectedMrna;

  return {
    mrnaOk,
    proteinOk,
    expectedMrna: formattedMrna,
    expectedProtein: expectedProtein.join(" - ")
  };
}