// Chuẩn hóa đầu ra (xóa dấu cách thừa cuối dòng và ký tự xuống dòng thừa ở cuối)
function normalizeOutput(str) {
  return String(str || "")
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map(line => line.trimEnd())
    .join("\n")
    .trim();
}

// ============================================================
// 1. CHẠY CODE JAVASCRIPT OFFLINE TRONG WEB WORKER
// ============================================================
//
// Hỗ trợ:
// - console.log / info / debug  -> stdout (in object, mảng, Map, Set... giống Node.js, hỗ trợ %s %d %j)
// - console.warn / error        -> kênh "debug" riêng, KHÔNG lẫn vào stdout nên không làm sai kết quả chấm
// - Code bất đồng bộ: setTimeout, setInterval, Promise, async/await và await ở cấp cao nhất
//   (bộ hẹn giờ chạy theo "thời gian ảo" nên setTimeout(..., 1000) không phải chờ thật)
// - readline() đọc từng dòng stdin
//
// Kết quả trả về: { stdout, stderr, debug }
//   stderr chỉ chứa lỗi làm chương trình dừng (SyntaxError, ném lỗi, Promise bị từ chối, treo...).

// Hàm dưới đây được chuyển thành chuỗi (toString) để chạy BÊN TRONG Worker,
// nên tuyệt đối không dùng biến nằm ngoài hàm.
function jsWorkerMain() {
  const MAX_OUTPUT_CHARS = 200000;  // chặn in vô hạn làm tràn bộ nhớ
  const MAX_TIMER_RUNS = 10000;     // chặn setInterval không bao giờ dừng
  const STUCK_WAIT_MS = 300;        // thời gian chờ trước khi kết luận Promise bị treo

  const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
  const realSetTimeout = self.setTimeout.bind(self);

  // ---------- Chuyển giá trị thành chuỗi giống Node.js ----------
  function quoteString(str) {
    const escaped = str
      .replace(/\\/g, "\\\\")
      .replace(/\n/g, "\\n")
      .replace(/\r/g, "\\r")
      .replace(/\t/g, "\\t");
    if (!escaped.includes("'")) return "'" + escaped + "'";
    if (!escaped.includes('"')) return '"' + escaped + '"';
    return "'" + escaped.replace(/'/g, "\\'") + "'";
  }

  function formatKey(key) {
    return /^[A-Za-z_$][\w$]*$/.test(key) ? key : quoteString(key);
  }

  function inspect(value, level, seen) {
    level = level || 0;
    seen = seen || [];

    switch (typeof value) {
      case "string": return quoteString(value);
      case "number": return Object.is(value, -0) ? "-0" : String(value);
      case "bigint": return value + "n";
      case "boolean":
      case "undefined": return String(value);
      case "symbol": return value.toString();
      case "function": {
        const isClass = /^class[\s{]/.test(Function.prototype.toString.call(value));
        const name = value.name || "(anonymous)";
        return isClass ? "[class " + name + "]" : "[Function: " + name + "]";
      }
    }

    if (value === null) return "null";
    if (seen.includes(value)) return "[Circular]";

    if (value instanceof Error) {
      return level === 0
        ? value.name + ": " + value.message
        : "[" + value.name + ": " + value.message + "]";
    }
    if (value instanceof Date) return isNaN(value) ? "Invalid Date" : value.toISOString();
    if (value instanceof RegExp) return String(value);
    if (value instanceof Promise) return "Promise {}";
    if (value instanceof WeakMap) return "WeakMap { <items unknown> }";
    if (value instanceof WeakSet) return "WeakSet { <items unknown> }";

    const nextSeen = seen.concat([value]);
    const tooDeep = level > 2;
    const child = (v) => inspect(v, level + 1, nextSeen);

    if (Array.isArray(value)) {
      if (value.length === 0) return "[]";
      if (tooDeep) return "[Array]";
      const items = value.slice(0, 100).map(child);
      if (value.length > 100) items.push("... " + (value.length - 100) + " more items");
      return "[ " + items.join(", ") + " ]";
    }

    if (ArrayBuffer.isView(value) && !(value instanceof DataView)) {
      const head = value.constructor.name + "(" + value.length + ") ";
      if (value.length === 0) return head + "[]";
      const items = Array.from(value.slice(0, 100), child);
      if (value.length > 100) items.push("... " + (value.length - 100) + " more items");
      return head + "[ " + items.join(", ") + " ]";
    }

    if (value instanceof Map) {
      if (value.size === 0) return "Map(0) {}";
      if (tooDeep) return "[Map]";
      const items = Array.from(value, ([k, v]) => child(k) + " => " + child(v));
      return "Map(" + value.size + ") { " + items.join(", ") + " }";
    }

    if (value instanceof Set) {
      if (value.size === 0) return "Set(0) {}";
      if (tooDeep) return "[Set]";
      return "Set(" + value.size + ") { " + Array.from(value, child).join(", ") + " }";
    }

    const keys = Object.keys(value);
    const ctorName = value.constructor && value.constructor.name;
    const prefix = ctorName && ctorName !== "Object" ? ctorName + " " : "";
    if (keys.length === 0) return prefix + "{}";
    if (tooDeep) return "[" + (ctorName || "Object") + "]";

    const items = keys.map((key) => {
      let v;
      try { v = value[key]; } catch (err) { v = "[Getter lỗi]"; }
      return formatKey(key) + ": " + child(v);
    });
    return prefix + "{ " + items.join(", ") + " }";
  }

  // Ghép các đối số của console.log (hỗ trợ %s %d %i %f %j %o %O %c %%)
  function formatArgs(args) {
    if (args.length === 0) return "";

    let rest = args.slice(1);
    let out;

    if (typeof args[0] === "string" && args[0].includes("%")) {
      let used = 0;
      out = args[0].replace(/%[sdifjoOc%]/g, (token) => {
        if (token === "%%") return "%";
        if (used >= rest.length) return token;
        const arg = rest[used++];
        switch (token) {
          case "%s": return typeof arg === "string" ? arg : (typeof arg === "object" && arg !== null ? inspect(arg) : String(arg));
          case "%d": return typeof arg === "bigint" ? arg + "n" : String(Number(arg));
          case "%i": return String(parseInt(arg, 10));
          case "%f": return String(parseFloat(arg));
          case "%j": try { return JSON.stringify(arg); } catch (err) { return "[Circular]"; }
          case "%c": return "";
          default: return inspect(arg);
        }
      });
      rest = rest.slice(used);
    } else {
      out = typeof args[0] === "string" ? args[0] : inspect(args[0]);
    }

    for (const arg of rest) {
      out += " " + (typeof arg === "string" ? arg : inspect(arg));
    }
    return out;
  }

  // ---------- Thu thập đầu ra ----------
  const stdoutLines = [];
  const stderrLines = [];
  let totalChars = 0;
  let truncated = false;
  let indent = "";

  function emit(target, text) {
    if (truncated) return;
    const line = indent ? String(text).split("\n").map(l => indent + l).join("\n") : String(text);

    totalChars += line.length + 1;
    if (totalChars > MAX_OUTPUT_CHARS) {
      truncated = true;
      stderrLines.push("(Đầu ra quá dài nên đã bị cắt bớt)");
      return;
    }
    target.push(line);
  }

  const counters = {};
  const clocks = {};
  const toOut = (...a) => emit(stdoutLines, formatArgs(a));
  const toErr = (...a) => emit(stderrLines, formatArgs(a));
  const openGroup = (...a) => {
    if (a.length) emit(stdoutLines, formatArgs(a));
    indent += "  ";
  };

  const customConsole = {
    log: toOut,
    info: toOut,
    debug: toOut,
    dir: (obj) => emit(stdoutLines, inspect(obj)),
    table: (data) => emit(stdoutLines, inspect(data)),
    warn: toErr,
    error: toErr,
    trace: (...a) => emit(stderrLines, "Trace: " + formatArgs(a)),
    assert: (cond, ...a) => {
      if (!cond) emit(stderrLines, "Assertion failed" + (a.length ? ": " + formatArgs(a) : ""));
    },
    group: openGroup,
    groupCollapsed: openGroup,
    groupEnd: () => { indent = indent.slice(2); },
    count: (label = "default") => {
      counters[label] = (counters[label] || 0) + 1;
      emit(stdoutLines, label + ": " + counters[label]);
    },
    countReset: (label = "default") => { counters[label] = 0; },
    time: (label = "default") => { clocks[label] = Date.now(); },
    timeLog: (label = "default") => emit(stderrLines, label + ": " + (Date.now() - (clocks[label] || Date.now())) + "ms"),
    timeEnd: (label = "default") => {
      emit(stderrLines, label + ": " + (Date.now() - (clocks[label] || Date.now())) + "ms");
      delete clocks[label];
    }
  };

  // ---------- Bộ hẹn giờ "thời gian ảo" ----------
  // Không chờ thật: chạy lần lượt theo thứ tự thời gian nên kết quả luôn đúng thứ tự và nhanh.
  let virtualNow = 0;
  let seq = 0;
  let nextTimerId = 1;
  const heap = [];
  const timerById = new Map();

  const less = (a, b) => a.time < b.time || (a.time === b.time && a.seq < b.seq);

  function heapPush(item) {
    heap.push(item);
    let i = heap.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (!less(heap[i], heap[parent])) break;
      [heap[i], heap[parent]] = [heap[parent], heap[i]];
      i = parent;
    }
  }

  function heapPop() {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length > 0) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < heap.length && less(heap[l], heap[m])) m = l;
        if (r < heap.length && less(heap[r], heap[m])) m = r;
        if (m === i) break;
        [heap[i], heap[m]] = [heap[m], heap[i]];
        i = m;
      }
    }
    return top;
  }

  function addTimer(fn, ms, args, repeat, immediate) {
    if (typeof fn !== "function") {
      throw new TypeError("Tham số callback của setTimeout/setInterval phải là một hàm.");
    }
    const delay = immediate ? 0 : Math.max(1, Number(ms) || 1);
    const timer = {
      id: nextTimerId++,
      time: virtualNow + delay,
      seq: seq++,
      fn,
      args,
      interval: repeat ? delay : null,
      cancelled: false
    };
    timerById.set(timer.id, timer);
    heapPush(timer);
    return timer.id;
  }

  function clearTimer(id) {
    const timer = timerById.get(id);
    if (timer) {
      timer.cancelled = true;
      timerById.delete(id);
    }
  }

  self.setTimeout = (fn, ms, ...args) => addTimer(fn, ms, args, false, false);
  self.setInterval = (fn, ms, ...args) => addTimer(fn, ms, args, true, false);
  self.setImmediate = (fn, ...args) => addTimer(fn, 0, args, false, true);
  self.clearTimeout = clearTimer;
  self.clearInterval = clearTimer;
  self.clearImmediate = clearTimer;

  // Nhường một "lượt" để mọi microtask (Promise.then, await) kịp chạy xong
  const channel = new MessageChannel();
  function tick() {
    return new Promise((resolve) => {
      channel.port1.onmessage = () => resolve();
      channel.port2.postMessage(null);
    });
  }

  function describeError(err) {
    if (err instanceof Error) return err.name + ": " + err.message;
    return "Uncaught " + inspect(err);
  }

  // ---------- Nhận bài và chạy ----------
  self.onmessage = async function (e) {
    const { code, stdin } = e.data;
    const lines = String(stdin || "").replace(/\r\n/g, "\n").split("\n");
    let lineIdx = 0;
    const readline = () => (lineIdx < lines.length ? lines[lineIdx++] : "");

    let fatal = null;   // { error } - lỗi làm chương trình dừng
    let note = "";      // ghi chú lỗi do treo / lặp vô hạn
    let mainDone = false;

    // Promise bị từ chối mà không ai xử lý -> coi là lỗi, giống Node.js
    if (typeof self.addEventListener === "function") {
      self.addEventListener("unhandledrejection", (ev) => {
        if (typeof ev.preventDefault === "function") ev.preventDefault();
        if (!fatal) fatal = { error: ev.reason };
      });
    }

    try {
      const userFn = new AsyncFunction("readline", "console", code);
      userFn(readline, customConsole).then(
        () => { mainDone = true; },
        (err) => { if (!fatal) fatal = { error: err }; mainDone = true; }
      );
    } catch (err) {
      fatal = { error: err };
      mainDone = true;
    }

    let timerRuns = 0;
    let stuckMs = 0;

    while (!fatal) {
      await tick();
      if (fatal) break;

      if (timerById.size === 0) {
        if (mainDone) break;

        // Đang chờ Promise mà không còn bộ hẹn giờ nào có thể làm nó hoàn thành
        if (stuckMs >= STUCK_WAIT_MS) {
          note = "Chương trình chưa kết thúc: có Promise (await) không bao giờ được hoàn thành.";
          break;
        }
        await new Promise((resolve) => realSetTimeout(resolve, 25));
        stuckMs += 25;
        continue;
      }

      stuckMs = 0;

      if (++timerRuns > MAX_TIMER_RUNS) {
        note = "setInterval/setTimeout chạy lặp quá nhiều lần mà không dừng (quên clearInterval?).";
        break;
      }

      while (heap.length > 0 && heap[0].cancelled) heapPop();
      if (heap.length === 0) continue;

      const timer = heapPop();
      virtualNow = Math.max(virtualNow, timer.time);

      if (timer.interval !== null) {
        timer.time = virtualNow + timer.interval;
        timer.seq = seq++;
        heapPush(timer);
      } else {
        timerById.delete(timer.id);
      }

      try {
        timer.fn(...timer.args);
      } catch (err) {
        fatal = { error: err };
      }
    }

    self.postMessage({
      stdout: stdoutLines.join("\n"),
      stderr: fatal ? describeError(fatal.error) : note,
      debug: stderrLines.join("\n")
    });
  };
}
// ===== HẾT jsWorkerMain =====

export function runJsSandbox(code, stdin = "", timeoutMs = 2000) {
  return new Promise((resolve) => {
    const workerScript = "(" + jsWorkerMain.toString() + ")();";

    const blob = new Blob([workerScript], { type: "application/javascript" });
    const workerUrl = URL.createObjectURL(blob);
    const worker = new Worker(workerUrl);

    // Bộ đếm chống vòng lặp vô tận while(true)
    const timer = setTimeout(() => {
      worker.terminate();
      URL.revokeObjectURL(workerUrl);
      resolve({
        stdout: "",
        stderr: `Time Limit Exceeded (Quá thời gian ${timeoutMs / 1000} giây - kiểm tra vòng lặp vô tận)`,
        debug: ""
      });
    }, timeoutMs);

    worker.onmessage = (e) => {
      clearTimeout(timer);
      worker.terminate();
      URL.revokeObjectURL(workerUrl);
      resolve(e.data);
    };

    worker.onerror = (err) => {
      clearTimeout(timer);
      worker.terminate();
      URL.revokeObjectURL(workerUrl);
      resolve({ stdout: "", stderr: err.message || "Lỗi thực thi JavaScript", debug: "" });
    };

    worker.postMessage({ code, stdin });
  });
}

// 2. Biên dịch & chạy code C++ qua API Wandbox (GCC)
export async function runCppOnline(code, stdin = "") {
  try {
    const response = await fetch("https://wandbox.org/api/compile.json", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        compiler: "gcc-head",
        code: code,
        stdin: stdin,
        "compiler-option-raw": "-std=c++17"
      })
    });

    if (!response.ok) {
      return { stdout: "", stderr: `Lỗi kết nối máy chủ biên dịch (HTTP ${response.status})` };
    }

    const data = await response.json();
    const compileErr = data.compiler_error || "";
    const runtimeErr = data.program_error || "";

    return {
      stdout: data.program_output || "",
      stderr: (compileErr + "\n" + runtimeErr).trim()
    };
  } catch (err) {
    return { stdout: "", stderr: "Không thể kết nối internet để biên dịch C++: " + err.message };
  }
}

// 3. Hàm chính: Chạy code qua toàn bộ mảng testCases của câu hỏi
export async function evaluateCodeQuestion(question, userCode) {
  const testCases = question.testCases || [];
  const results = [];
  let passedCount = 0;

  for (const tc of testCases) {
    const execResult = question.language === "cpp"
      ? await runCppOnline(userCode, tc.input)
      : await runJsSandbox(userCode, tc.input);

    // Nếu lỗi biên dịch ở test case đầu tiên thì dừng luôn không cần chạy tiếp
    if (execResult.stderr) {
      results.push({
        input: tc.input,
        expected: tc.expected,
        actual: "",
        passed: false,
        error: execResult.stderr
      });
      break;
    }

    const actualClean = normalizeOutput(execResult.stdout);
    const expectedClean = normalizeOutput(tc.expected);
    const passed = actualClean === expectedClean;

    if (passed) passedCount++;

    results.push({
      input: tc.input,
      expected: expectedClean,
      actual: actualClean,
      passed,
      error: ""
    });
  }

  return {
    allPassed: testCases.length > 0 && passedCount === testCases.length,
    passedCount,
    total: testCases.length,
    results
  };
}