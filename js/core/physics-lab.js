export function mountPhysicsLab(container) {
  let currentMode = "spring"; // "spring" | "projectile"
  let rafId = null;

  container.innerHTML = `
    <div style="display:flex;gap:8px;margin-bottom:14px;">
      <button type="button" class="lab-mode-btn" data-mode="spring">1. Con lắc lò xo (Dao động)</button>
      <button type="button" class="lab-mode-btn ghost" data-mode="projectile">2. Chuyển động ném xiên</button>
    </div>
    <canvas id="phyCanvas" width="760" height="320" style="width:100%;max-width:760px;background:#0b1120;border:1px solid #334155;border-radius:10px;display:block;"></canvas>
    <div id="phyControls" style="margin-top:14px;"></div>
    <div id="phyTelemetry" style="margin-top:12px;padding:12px;background:rgba(37,99,235,0.12);border-radius:8px;font-family:monospace;font-size:0.95rem;"></div>
  `;

  const canvas = container.querySelector("#phyCanvas");
  const ctx = canvas.getContext("2d");
  const controlsEl = container.querySelector("#phyControls");
  const telemetryEl = container.querySelector("#phyTelemetry");
  const modeBtns = container.querySelectorAll(".lab-mode-btn");

  function stopLoop() {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  // === THÍ NGHIỆM 1: CON LẮC LÒ XO ===
  function startSpringLab() {
    stopLoop();
    const state = { m: 0.5, k: 40, A: 90, paused: false };
    let phase = 0;
    let lastTime = performance.now();

    controlsEl.innerHTML = `
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;">
        <label>Khối lượng m: <strong id="lblM">${state.m}</strong> kg
          <input type="range" id="rngM" min="0.1" max="2.0" step="0.1" value="${state.m}">
        </label>
        <label>Độ cứng k: <strong id="lblK">${state.k}</strong> N/m
          <input type="range" id="rngK" min="10" max="150" step="5" value="${state.k}">
        </label>
        <label>Biên độ A: <strong id="lblA">${state.A}</strong> cm
          <input type="range" id="rngA" min="20" max="140" step="5" value="${state.A}">
        </label>
      </div>
      <button type="button" id="btnPauseSpring" class="ghost" style="margin-top:10px;">Tạm dừng / Tiếp tục</button>
    `;

    controlsEl.querySelector("#rngM").oninput = (e) => {
      state.m = Number(e.target.value);
      controlsEl.querySelector("#lblM").textContent = state.m;
    };
    controlsEl.querySelector("#rngK").oninput = (e) => {
      state.k = Number(e.target.value);
      controlsEl.querySelector("#lblK").textContent = state.k;
    };
    controlsEl.querySelector("#rngA").oninput = (e) => {
      state.A = Number(e.target.value);
      controlsEl.querySelector("#lblA").textContent = state.A;
    };
    controlsEl.querySelector("#btnPauseSpring").onclick = () => {
      state.paused = !state.paused;
      lastTime = performance.now();
    };

    function loop(now) {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      const omega = Math.sqrt(state.k / state.m);
      const T = (2 * Math.PI) / omega;
      const f = 1 / T;

      if (!state.paused) phase += omega * dt;
      const x = state.A * Math.cos(phase);

      // Vẽ khung hình
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const wallX = 60;
      const eqX = 380;
      const cy = 160;
      const blockX = eqX + x;

      // Sàn & tường cố định
      ctx.strokeStyle = "#475569";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(wallX, 70);
      ctx.lineTo(wallX, 230);
      ctx.lineTo(700, 230);
      ctx.stroke();

      // Vạch vị trí cân bằng x = 0
      ctx.setLineDash([5, 5]);
      ctx.strokeStyle = "#64748b";
      ctx.beginPath();
      ctx.moveTo(eqX, 80);
      ctx.lineTo(eqX, 245);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "#94a3b8";
      ctx.fillText("O (x=0)", eqX - 20, 262);

      // Lò xo ziczac co giãn theo blockX
      const coils = 16;
      const springEnd = blockX - 26;
      const step = (springEnd - wallX) / coils;
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(wallX, cy);
      for (let i = 1; i < coils; i++) {
        const offset = i % 2 === 0 ? -14 : 14;
        ctx.lineTo(wallX + i * step, cy + offset);
      }
      ctx.lineTo(springEnd, cy);
      ctx.stroke();

      // Vật nặng m
      ctx.fillStyle = "#3b82f6";
      ctx.fillRect(blockX - 26, cy - 26, 52, 52);
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 14px sans-serif";
      ctx.fillText(`${state.m}kg`, blockX - 18, cy + 5);

      telemetryEl.textContent = `ω = ${omega.toFixed(2)} rad/s | Chu kỳ T = ${T.toFixed(3)} s | Tần số f = ${f.toFixed(2)} Hz | Li độ x = ${x.toFixed(1)} cm`;
      rafId = requestAnimationFrame(loop);
    }

    rafId = requestAnimationFrame(loop);
  }

  // === THÍ NGHIỆM 2: CHUYỂN ĐỘNG NÉM XIÊN ===
  function startProjectileLab() {
    stopLoop();
    const state = { v0: 35, angle: 45, g: 9.8, firing: false };
    let t = 0;
    let trail = [];
    let lastTime = performance.now();

    controlsEl.innerHTML = `
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px;">
        <label>Vận tốc đầu v₀: <strong id="lblV0">${state.v0}</strong> m/s
          <input type="range" id="rngV0" min="10" max="60" step="1" value="${state.v0}">
        </label>
        <label>Góc bắn α: <strong id="lblAng">${state.angle}</strong>°
          <input type="range" id="rngAng" min="15" max="80" step="1" value="${state.angle}">
        </label>
        <label>Môi trường (g):
          <select id="selG" style="padding:4px;border-radius:6px;">
            <option value="9.8">Trái Đất (9.8 m/s²)</option>
            <option value="1.62">Mặt Trăng (1.62 m/s²)</option>
          </select>
        </label>
      </div>
      <button type="button" id="btnFire" style="margin-top:10px;"><i class="ri-send-plane-fill"></i> Bắn vật</button>
    `;

    controlsEl.querySelector("#rngV0").oninput = (e) => {
      state.v0 = Number(e.target.value);
      controlsEl.querySelector("#lblV0").textContent = state.v0;
    };
    controlsEl.querySelector("#rngAng").oninput = (e) => {
      state.angle = Number(e.target.value);
      controlsEl.querySelector("#lblAng").textContent = state.angle;
    };
    controlsEl.querySelector("#selG").onchange = (e) => {
      state.g = Number(e.target.value);
    };
    controlsEl.querySelector("#btnFire").onclick = () => {
      t = 0;
      trail = [];
      state.firing = true;
      lastTime = performance.now();
    };

    function loop(now) {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      const rad = (state.angle * Math.PI) / 180;
      const vx = state.v0 * Math.cos(rad);
      const vy0 = state.v0 * Math.sin(rad);
      const flightTime = (2 * vy0) / state.g;
      const maxRange = vx * flightTime;
      const maxHeight = (vy0 * vy0) / (2 * state.g);

      // Tự động co tỷ lệ pixel/mét để quỹ đạo luôn nằm gọn trong Canvas
      const scale = Math.min((canvas.width - 90) / Math.max(maxRange, 40), (canvas.height - 70) / Math.max(maxHeight, 20), 4);

      if (state.firing) {
        t += dt * 1.5;
        if (t >= flightTime) {
          t = flightTime;
          state.firing = false;
        }
      }

      const curX = vx * t;
      const curY = Math.max(0, vy0 * t - 0.5 * state.g * t * t);
      const originX = 45;
      const groundY = canvas.height - 35;

      if (state.firing) {
        trail.push({ px: originX + curX * scale, py: groundY - curY * scale });
      }

      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Mặt đất
      ctx.strokeStyle = "#475569";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(20, groundY);
      ctx.lineTo(canvas.width - 20, groundY);
      ctx.stroke();

      // Nòng bắn chỉ hướng góc α
      ctx.strokeStyle = "#94a3b8";
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(originX, groundY);
      ctx.lineTo(originX + Math.cos(rad) * 34, groundY - Math.sin(rad) * 34);
      ctx.stroke();

      // Vẽ vệt quỹ đạo parabol
      if (trail.length > 1) {
        ctx.strokeStyle = "rgba(56, 189, 248, 0.6)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        trail.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.px, pt.py) : ctx.lineTo(pt.px, pt.py)));
        ctx.stroke();
      }

      // Quả cầu vật thể
      ctx.fillStyle = "#f97316";
      ctx.beginPath();
      ctx.arc(originX + curX * scale, groundY - curY * scale, 8, 0, Math.PI * 2);
      ctx.fill();

      telemetryEl.textContent = `Tầm xa L = ${maxRange.toFixed(1)} m | Độ cao cực đại H = ${maxHeight.toFixed(1)} m | Thời gian bay = ${flightTime.toFixed(2)} s`;
      rafId = requestAnimationFrame(loop);
    }

    rafId = requestAnimationFrame(loop);
  }

  modeBtns.forEach(btn => {
    btn.onclick = () => {
      currentMode = btn.dataset.mode;
      modeBtns.forEach(b => b.classList.toggle("ghost", b.dataset.mode !== currentMode));
      if (currentMode === "spring") startSpringLab();
      else startProjectileLab();
    };
  });

  startSpringLab();

  return { destroy: stopLoop };
}