// Initialization benchmark statistics.

function nspBenchmarkStats(values) {
  const valid = values
    .filter(v => Number.isFinite(v) && v >= 0)
    .sort((a, b) => a - b);

  const n = valid.length;

  if (!n) return null;

  return {
    count: n,
    min: valid[0],
    max: valid[n - 1],
    mean: valid.reduce((a, b) => a + b, 0) / n,
    median: n % 2
      ? valid[Math.floor(n / 2)]
      : (valid[n / 2 - 1] + valid[n / 2]) / 2,
    p95: valid[Math.ceil(n * 0.95) - 1]
  };
}

function nspBenchmarkSummary(runs, threshold = 50) {
  const successful = runs.filter(
    run => run.status === "complete"
  );

  const hotspots = new Map();

  for (const run of successful) {
    const calls = run.profile?.calls || [];

    for (let i = 1; i < calls.length; i++) {
      const current = calls[i];

      if (!Number.isFinite(current.delta_ms) ||
          current.delta_ms <= threshold)
        continue;

      const previous = calls[i - 1];

      const from = previous.service + ": " +
        nspProfileComponent(previous);

      const to = current.service + ": " +
        nspProfileComponent(current);

      const key = JSON.stringify([from, to]);

      if (!hotspots.has(key)) {
        hotspots.set(key, {
          from,
          to,
          samples: [],
          runs: new Set()
        });
      }

      const row = hotspots.get(key);

      row.samples.push(current.delta_ms);
      row.runs.add(run.sequence);
    }
  }

  return {
    total: runs.length,
    successful: successful.length,
    failed: runs.length - successful.length,

    trace: nspBenchmarkStats(
      successful.map(r => r.trace?.duration_ms)
    ),

    total_time: nspBenchmarkStats(
      successful.map(
        r => r.profile.summary.duration_ms
      )
    ),

    startup: nspBenchmarkStats(
      successful.map(
        r => r.profile.calls[1]?.delta_ms
      )
    ),

    transfer: nspBenchmarkStats(
      successful.map(
        r => r.profile.summary.duration_ms -
          r.profile.calls[1]?.elapsed_ms
      )
    ),

    hotspots: [...hotspots.values()]
      .map(row => ({
        from: row.from,
        to: row.to,
        occurrences: row.samples.length,
        affected_runs: row.runs.size,
        ...nspBenchmarkStats(row.samples)
      }))
      .sort((a, b) => b.max - a.max)
  };
}

class NSPanelInitBenchmark {
  constructor(panel, count = 10, pauseMs = 3000) {
    if (![5, 10, 20].includes(count))
      throw new Error("Invalid benchmark count");

    if (![1000, 3000, 5000, 10000].includes(pauseMs))
      throw new Error("Invalid benchmark pause");

    this.panel = panel;
    this.config = panel.config;
    this.count = count;
    this.pauseMs = pauseMs;
    this.runs = [];
    this.cancelled = false;
    this.status = "idle";
    this.token = Symbol("init-benchmark");
    this.started = null;
    this.finished = null;
  }

  cancel() {
    this.cancelled = true;
  }

  active() {
    return this.panel.isConnected &&
      this.panel.config === this.config &&
      this.panel.initSeriesToken === this.token;
  }

  async pause() {
    let remaining = this.pauseMs;

    while (remaining > 0) {
      if (this.cancelled || !this.active())
        return;

      const step = Math.min(remaining, 100);

      await this.panel.sleep(step);

      remaining -= step;
    }
  }

  notify(callback) {
    try {
      callback?.(this.result());
    } catch (error) {
      console.warn("[NSPanel Benchmark UI]", error);
    }
  }

  async run(onProgress) {
    const panel = this.panel;

    if (
      this.status !== "idle" ||
      !panel.isConnected ||
      panel.config !== this.config ||
      !panel.initAvailable() ||
      panel.initBusy ||
      panel.initSeriesToken ||
      panel.testRunning ||
      panel.rttBusy ||
      panel.scriptsActive()
    ) {
      throw new Error("Benchmark unavailable");
    }

    panel.initSeriesToken = this.token;
    panel.testRunning = true;

    this.status = "running";
    this.started = new Date().toISOString();

    try {
      panel.updateTestButtons();
      this.notify(onProgress);

      for (let i = 0; i < this.count; i++) {
        if (this.cancelled || !this.active())
          break;

        const run = {
          sequence: i + 1,
          started: new Date().toISOString(),
          status: "error",
          trace: null,
          profile: null,
          error: null
        };

        try {
          panel.lastInitProfile = null;

          run.trace = await panel.runInitTest(
            this.token
          );

          run.profile =
            panel.lastInitProfile || null;

          const traceValid =
            run.trace &&
            run.trace.version === this.config.release &&
            Number.isFinite(run.trace.duration_ms) &&
            run.trace.duration_ms >= 0 &&
            run.trace.errors === 0;

          if (
            traceValid &&
            nspProfileValid(run.profile, this.config)
          ) {
            run.status = "complete";
          } else {
            run.error =
              "Incomplete or invalid initialization";
          }

        } catch (error) {
          run.error = String(
            error?.message || error
          );
        }

        run.finished = new Date().toISOString();

        this.runs.push(run);
        this.notify(onProgress);

        if (run.status !== "complete") {
          this.status = "failed";
          break;
        }

        if (
          this.cancelled ||
          !this.active() ||
          i + 1 >= this.count
        ) break;

        await this.pause();
      }

      if (this.status === "running") {
        this.status =
          this.runs.length === this.count
            ? "complete"
            : "cancelled";
      }

    } catch (error) {
      this.status = "failed";
      this.error = String(error?.message || error);

    } finally {
      this.finished = new Date().toISOString();

      if (panel.initSeriesToken === this.token) {
        panel.initSeriesToken = null;
        panel.testRunning = false;
        panel.initBusy = false;
        panel.updateTestButtons();
      }

      this.notify(onProgress);
    }

    return this.result();
  }

  result() {
    return {
      schema: 1,
      type: "init-benchmark",
      monitor: "1.8.1-rc.3",
      panel: this.config.panel_service_prefix,
      blueprint: this.config.release,
      status: this.status,
      requested: this.count,
      pause_ms: this.pauseMs,
      started: this.started,
      finished: this.finished,
      error: this.error || null,
      summary: nspBenchmarkSummary(this.runs),
      runs: [...this.runs]
    };
  }
}

function nspBuildBenchmark(panel) {
  const root = panel.$("init_benchmark");

  if (!root) return;

  root.innerHTML = `
    <h3>Серия тестов инициализации</h3>

    <div class="row" style="gap:12px;flex-wrap:wrap">
      <label>
        Количество тестов
        <select id="benchmark_count"
          style="min-width:100px;padding:8px;
          border-radius:8px;font-size:14px;
          color:var(--primary-text-color);
          background:var(--card-background-color);
          border:1px solid var(--divider-color)">
          <option value="5">5</option>
          <option value="10" selected>10</option>
          <option value="20">20</option>
        </select>
      </label>

      <label>
        Пауза между тестами
        <select id="benchmark_pause"
          style="min-width:120px;padding:8px;
          border-radius:8px;font-size:14px;
          color:var(--primary-text-color);
          background:var(--card-background-color);
          border:1px solid var(--divider-color)">
          <option value="1000">1 с</option>
          <option value="3000" selected>3 с</option>
          <option value="5000">5 с</option>
          <option value="10000">10 с</option>
        </select>
      </label>
    </div>

    <div class="buttons"
         style="margin-top:12px">
      <button id="benchmark_start">
        Запустить серию
      </button>

      <button id="benchmark_stop" disabled>
        Остановить серию
      </button>
    </div>

    <progress id="benchmark_progress"
              value="0" max="10"
              style="width:100%;margin-top:12px">
    </progress>

    <div id="benchmark_status"
         class="muted">
      Серия не запущена
    </div>

    <div id="benchmark_result"
         style="margin-top:12px">
    </div>

    <button id="benchmark_export"
            style="width:100%;margin-top:12px"
            disabled>
      Экспорт серии JSON
    </button>
  `;

  panel.$("benchmark_start").onclick =
    () => nspRunBenchmark(panel);

  panel.$("benchmark_stop").onclick = () => {
    panel.initBenchmark?.cancel();

    panel.put(
      "benchmark_status",
      "Остановка после текущего теста"
    );

    panel.$("benchmark_stop").disabled = true;
  };

  panel.$("benchmark_export").onclick = () => {
    const result = panel.lastBenchmarkResult;

    if (!result) return;

    const blob = new Blob(
      [JSON.stringify(result, null, 2)],
      {type: "application/json"}
    );

    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");

    a.href = url;
    a.download =
      "nspanel-init-benchmark-" +
      Date.now() + ".json";

    a.click();

    setTimeout(
      () => URL.revokeObjectURL(url),
      1000
    );
  };

  panel.lastBenchmarkResult =
    nspLoadBenchmark(panel.config);

  if (panel.lastBenchmarkResult) {
    nspRenderBenchmark(
      panel, panel.lastBenchmarkResult
    );
  }

  nspUpdateBenchmarkButtons(panel);
}

function nspUpdateBenchmarkButtons(panel) {
  const start = panel.$("benchmark_start");

  if (!start) return;

  const running =
    panel.initBenchmark?.status === "running";

  start.disabled = Boolean(
    running ||
    !panel.initAvailable() ||
    panel.initBusy ||
    panel.testRunning ||
    panel.rttBusy ||
    panel.scriptsActive()
  );

  panel.$("benchmark_count").disabled = running;
  panel.$("benchmark_pause").disabled = running;

  panel.$("benchmark_stop").disabled =
    !running || panel.initBenchmark?.cancelled;

  panel.$("benchmark_export").disabled =
    running || !panel.lastBenchmarkResult;
}

async function nspRunBenchmark(panel) {
  if (
    !panel.isConnected ||
    !panel.initAvailable() ||
    panel.initBusy ||
    panel.testRunning ||
    panel.rttBusy ||
    panel.scriptsActive()
  ) return;

  const count = Number(
    panel.$("benchmark_count").value
  );

  const pause = Number(
    panel.$("benchmark_pause").value
  );

  if (!nspConfirm(
    panel,
    "Панель несколько раз запросит настройки. Продолжить?"
  )) return;

  const benchmark =
    new NSPanelInitBenchmark(panel, count, pause);

  panel.initBenchmark = benchmark;
  panel.lastBenchmarkResult = null;

  try {
    const result = await benchmark.run(state => {
      if (
        !panel.isConnected ||
        panel.config !== benchmark.config
      ) return;

      panel.lastBenchmarkResult = state;

      nspRenderBenchmark(panel, state);
      nspUpdateBenchmarkButtons(panel);
    });

    if (
      panel.isConnected &&
      panel.config === benchmark.config
    ) {
      panel.lastBenchmarkResult = result;

      result.saved = nspSaveBenchmark(
        benchmark.config, result
      );

      result.archived = nspAddBenchmarkArchive(
        benchmark.config, result
      );

      nspRenderBenchmarkArchive(panel);

      if (result.status === "complete" &&
          !result.archived) {
        panel.put(
          "benchmark_archive_status",
          "Ошибка сохранения архива"
        );
      }

      nspRenderBenchmark(panel, result);
    }

  } catch (error) {
    panel.put(
      "benchmark_status",
      "Ошибка: " + error.message
    );

  } finally {
    if (
      panel.isConnected &&
      panel.config === benchmark.config
    ) {
      panel.updateTestButtons();
    }
  }
}

function nspRenderBenchmark(panel, result) {
  const root = panel.$("benchmark_result");
  const progress = panel.$("benchmark_progress");

  if (!root || !progress) return;

  progress.max = result.requested;
  progress.value = result.runs.length;

  const statuses = {
    running: "Серия выполняется",
    complete: "Серия завершена",
    cancelled: "Серия остановлена",
    failed: "Ошибка серии"
  };

  panel.put(
    "benchmark_status",
    (statuses[result.status] || result.status) +
    " • " + result.runs.length +
    "/" + result.requested
  );

  root.replaceChildren();

  const summary = result.summary;

  const format = value =>
    Number.isFinite(value)
      ? value.toFixed(1) + " мс"
      : "—";

  const grid = document.createElement("div");
  grid.className = "grid nsp-benchmark-main";

  const extra = document.createElement("details");
  extra.className = "nsp-benchmark-details";
  extra.open = Boolean(panel.benchmarkMetricsExpanded);

  extra.ontoggle = () => {
    panel.benchmarkMetricsExpanded = extra.open;
  };

  const extraTitle = document.createElement("summary");
  extraTitle.textContent = nspLanguage(panel) === "ru"
    ? "Дополнительная статистика"
    : "Additional statistics";

  const extraGrid = document.createElement("div");
  extraGrid.className = "grid nsp-benchmark-extra";

  extra.append(extraTitle, extraGrid);

  const metrics = [
    ["Успешные тесты",
      summary.successful + "/" + result.requested],

    ["Неудачные тесты", summary.failed],

    ["Среднее время",
      format(summary.total_time?.mean)],

    ["Медианное время",
      format(summary.total_time?.median)],

    ["Минимальное время",
      format(summary.total_time?.min)],

    ["Максимальное время",
      format(summary.total_time?.max)],

    ["P95",
      format(summary.total_time?.p95)],

    ["Средняя задержка запуска",
      format(summary.startup?.mean)],

    ["Среднее время передачи",
      format(summary.transfer?.mean)],

    ["Среднее время трассировки",
      format(summary.trace?.mean)]
  ];

  for (const [label, value] of metrics) {
    const metric = document.createElement("div");
    metric.className = "metric";

    const caption = document.createElement("div");
    caption.className = "muted";
    caption.textContent = label;

    const number = document.createElement("div");
    number.className = "value";
    number.textContent = String(value);

    metric.append(caption, number);

    const primary = [
      "Успешные тесты",
      "Среднее время",
      "Минимальное время",
      "Максимальное время",
      "P95"
    ].includes(label);

    (primary ? grid : extraGrid).append(metric);
  }

  root.append(grid, extra);

  if (result.runs.length) {
    const heading = document.createElement("h4");
    heading.textContent = "Время каждого теста";

    root.append(heading);
    root.append(nspBenchmarkChart(result, panel));

    const legend = document.createElement("div");
    legend.className = "muted";
    legend.textContent =
      "Синий: запуск • Зелёный: передача • " +
      "Красный: ошибка";

    root.append(legend);
  }

  function addTable(title, headers, rows) {
    const heading = document.createElement("h4");
    heading.textContent = title;

    const collapsible = title === "Результаты тестов";

    const details = collapsible
      ? document.createElement("details")
      : null;

    if (details) {
      details.className = "nsp-benchmark-details";
      details.open = Boolean(panel.benchmarkTableExpanded);

      details.ontoggle = () => {
        panel.benchmarkTableExpanded = details.open;
      };

      const summary = document.createElement("summary");
      summary.textContent = title;
      details.append(summary);
    } else {
      root.append(heading);
    }

    const wrapper = document.createElement("div");
    wrapper.style.overflowX = "auto";

    const table = document.createElement("table");
    table.style.width = "100%";
    table.style.fontSize = "12px";

    const header = document.createElement("tr");

    for (const label of headers) {
      const th = document.createElement("th");
      th.textContent = label;
      header.append(th);
    }

    table.append(header);

    for (const values of rows) {
      const tr = document.createElement("tr");

      for (const value of values) {
        const td = document.createElement("td");
        td.textContent = String(value ?? "—");
        td.style.padding = "7px 4px";
        td.style.overflowWrap = "anywhere";
        tr.append(td);
      }

      table.append(tr);
    }

    wrapper.append(table);

    if (details) {
      details.append(wrapper);
      root.append(details);
    } else {
      root.append(wrapper);
    }
  }

  if (result.runs.length) {
    addTable(
      "Результаты тестов",
      [
        "#", "Статус", "Запуск",
        "Передача", "Полное время", "API"
      ],

      result.runs.map(run => {
        const p = run.profile;
        const startup = p?.calls?.[1]?.delta_ms;
        const total = p?.summary?.duration_ms;

        const transfer =
          Number.isFinite(total) &&
          Number.isFinite(startup)
            ? total - startup
            : null;

        return [
          run.sequence,
          run.status === "complete"
            ? "Завершён"
            : "Ошибка",
          format(startup),
          format(transfer),
          format(total),
          run.trace?.observed ?? "—"
        ];
      })
    );
  }

  if (summary.hotspots.length) {
    addTable(
      "Повторяющиеся задержки",
      [
        "Предыдущий вызов",
        "Следующий вызов",
        "Тестов",
        "Максимум"
      ],

      summary.hotspots.map(row => [
        row.from,
        row.to,
        row.affected_runs + "/" +
          summary.successful,
        format(row.max)
      ])
    );
  }

  const errors = result.runs.filter(
    run => run.status !== "complete"
  );

  for (const run of errors) {
    const line = document.createElement("div");

    line.textContent =
      "#" + run.sequence + ": " +
      (run.error || "Ошибка");

    root.append(line);
  }
}

function nspBenchmarkChart(result, panel) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");

  const width = 900;
  const height = 250;
  const left = 48;
  const bottom = 215;
  const plotHeight = 190;
  const plotWidth = width - left - 12;

  const runs = result.runs || [];

  const maximum = Math.max(
    100,
    ...runs.map(run =>
      run.status === "complete"
        ? run.profile.summary.duration_ms
        : 0
    )
  );

  const scale = Math.ceil(maximum / 100) * 100;

  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.setAttribute("width", "100%");
  svg.setAttribute("role", "img");
  svg.setAttribute(
    "aria-label",
    nspTranslate(panel, "Время каждого теста")
  );

  function add(name, attrs, value) {
    const el = document.createElementNS(ns, name);

    for (const [k, v] of Object.entries(attrs))
      el.setAttribute(k, String(v));

    if (value !== undefined)
      el.textContent = String(value);

    svg.append(el);

    return el;
  }

  for (let i = 0; i <= 4; i++) {
    const value = scale * i / 4;
    const y = bottom - value / scale * plotHeight;

    add("line", {
      x1: left, x2: width - 12,
      y1: y, y2: y,
      stroke: "currentColor",
      opacity: 0.12
    });

    add("text", {
      x: left - 7,
      y: y + 4,
      "text-anchor": "end",
      "font-size": 11,
      fill: "currentColor"
    }, value.toFixed(0));
  }

  const step = plotWidth /
    Math.max(1, result.requested);

  const barWidth = Math.max(4, step * 0.65);

  runs.forEach((run, index) => {
    const x = left + index * step +
      (step - barWidth) / 2;

    if (run.status !== "complete") {
      add("rect", {
        x,
        y: bottom - 8,
        width: barWidth,
        height: 8,
        fill: "#ef4444",
        rx: 2
      });
    } else {
      const total = run.profile.summary.duration_ms;
      const startup = run.profile.calls[1].delta_ms;
      const transfer = total - startup;

      const startupHeight =
        startup / scale * plotHeight;

      const transferHeight =
        transfer / scale * plotHeight;

      const bar = add("rect", {
        x,
        y: bottom - startupHeight,
        width: barWidth,
        height: startupHeight,
        fill: "#38bdf8"
      });

      add("rect", {
        x,
        y: bottom - startupHeight - transferHeight,
        width: barWidth,
        height: transferHeight,
        fill: "#22c55e",
        rx: 1
      });

      const tooltip =
        document.createElementNS(ns, "title");

      tooltip.textContent =
        "#" + run.sequence + "\n" +
        nspTranslate(panel, "Запуск") +
        ": " + startup.toFixed(1) + " ms\n" +
        nspTranslate(panel, "Передача") +
        ": " + transfer.toFixed(1) + " ms\n" +
        nspTranslate(panel, "Полное время") +
        ": " + total.toFixed(1) + " ms";

      bar.append(tooltip);

      if (result.requested <= 10) {
        add("text", {
          x: x + barWidth / 2,
          y: bottom - startupHeight -
            transferHeight - 5,
          "text-anchor": "middle",
          "font-size": 11,
          fill: "currentColor"
        }, total.toFixed(0));
      }
    }

    add("text", {
      x: x + barWidth / 2,
      y: bottom + 17,
      "text-anchor": "middle",
      "font-size": 11,
      fill: "currentColor"
    }, run.sequence);
  });

  add("text", {
    x: 8,
    y: 12,
    "font-size": 11,
    fill: "currentColor"
  }, nspTranslate(panel, "мс"));

  return svg;
}

function nspBenchmarkStorageKey(config) {
  return [
    "nspanel-init-benchmark-v1",
    encodeURIComponent(config.panel_device_id),
    encodeURIComponent(config.item_id),
    encodeURIComponent(config.release)
  ].join(":");
}

function nspBenchmarkValid(result, config) {
  return Boolean(
    result &&
    result.schema === 1 &&
    result.type === "init-benchmark" &&
    result.status === "complete" &&
    result.panel === config.panel_service_prefix &&
    result.blueprint === config.release &&
    [5, 10, 20].includes(result.requested) &&
    Array.isArray(result.runs) &&
    result.runs.length === result.requested &&
    result.runs.every((run, index) =>
      run.sequence === index + 1 &&
      run.status === "complete" &&
      run.trace?.version === config.release &&
      Number.isFinite(run.trace?.duration_ms) &&
      run.trace.duration_ms >= 0 &&
      run.trace.errors === 0 &&
      nspProfileValid(run.profile, config)
    )
  );
}

function nspSaveBenchmark(config, result) {
  if (!nspBenchmarkValid(result, config))
    return false;

  try {
    localStorage.setItem(
      nspBenchmarkStorageKey(config),
      JSON.stringify(result)
    );

    return true;
  } catch {
    return false;
  }
}

function nspLoadBenchmark(config) {
  try {
    const result = JSON.parse(
      localStorage.getItem(
        nspBenchmarkStorageKey(config)
      )
    );

    if (!nspBenchmarkValid(result, config))
      return null;

    result.summary =
      nspBenchmarkSummary(result.runs);

    return result;
  } catch {
    return null;
  }
}
