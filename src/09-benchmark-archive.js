// Persistent initialization benchmark archive.

function nspBenchmarkArchiveKey(config) {
  return [
    "nspanel-benchmark-archive-v1",
    encodeURIComponent(config.panel_device_id),
    encodeURIComponent(config.item_id)
  ].join(":");
}

function nspBenchmarkArchiveRecord(result, config) {
  if (
    !result ||
    typeof result.blueprint !== "string" ||
    !result.blueprint
  ) return null;

  const sourceConfig = {
    ...config,
    release: result.blueprint
  };

  if (!nspBenchmarkValid(result, sourceConfig))
    return null;

  if (
    !Number.isFinite(Date.parse(result.started)) ||
    !Number.isFinite(Date.parse(result.finished))
  ) return null;

  const summary = nspBenchmarkSummary(result.runs);

  const observed = result.runs.map(
    run => run.trace.observed
  );

  const bindings = result.runs.map(
    run => run.trace.expected
  );

  const events = result.runs.map(
    run => run.profile.calls.length
  );

  return {
    schema: 1,

    id: [
      config.panel_device_id,
      config.item_id,
      result.blueprint,
      result.started
    ].join(":"),

    panel: result.panel,
    blueprint: result.blueprint,
    monitor: result.monitor,

    started: result.started,
    finished: result.finished,

    requested: result.requested,
    successful: summary.successful,
    failed: summary.failed,
    pause_ms: result.pause_ms,

    total_time: summary.total_time,
    startup: summary.startup,
    transfer: summary.transfer,
    trace: summary.trace,

    api_calls: nspBenchmarkStats(observed),
    bindings: nspBenchmarkStats(bindings),
    captured_events: nspBenchmarkStats(events),

    hotspots: summary.hotspots
  };
}

function nspReadBenchmarkArchive(config) {
  const empty = {
    schema: 1,
    baseline_id: null,
    records: []
  };

  try {
    const raw = localStorage.getItem(
      nspBenchmarkArchiveKey(config)
    );

    if (!raw) return empty;

    const archive = JSON.parse(raw);

    if (
      archive.schema !== 1 ||
      !Array.isArray(archive.records)
    ) return empty;

    return archive;

  } catch {
    return empty;
  }
}

function nspWriteBenchmarkArchive(config, archive) {
  try {
    localStorage.setItem(
      nspBenchmarkArchiveKey(config),
      JSON.stringify(archive)
    );

    return true;
  } catch {
    return false;
  }
}

function nspAddBenchmarkArchive(config, result) {
  const record =
    nspBenchmarkArchiveRecord(result, config);

  if (!record) return false;

  const archive =
    nspReadBenchmarkArchive(config);

  archive.records = archive.records.filter(
    item => item.id !== record.id
  );

  archive.records.push(record);

  archive.records.sort(
    (a, b) => Date.parse(b.started) -
              Date.parse(a.started)
  );

  if (!archive.baseline_id)
    archive.baseline_id = record.id;

  const baseline = archive.records.find(
    item => item.id === archive.baseline_id
  );

  archive.records =
    archive.records.slice(0, 100);

  if (
    baseline &&
    !archive.records.some(
      item => item.id === baseline.id
    )
  ) {
    archive.records.pop();
    archive.records.push(baseline);
  }

  return nspWriteBenchmarkArchive(
    config, archive
  );
}

function nspSetBenchmarkBaseline(config, id) {
  const archive =
    nspReadBenchmarkArchive(config);

  if (!archive.records.some(r => r.id === id))
    return false;

  archive.baseline_id = id;

  return nspWriteBenchmarkArchive(
    config, archive
  );
}

function nspDeleteBenchmarkRecord(config, id) {
  const archive =
    nspReadBenchmarkArchive(config);

  if (!archive.records.some(r => r.id === id))
    return false;

  archive.records = archive.records.filter(
    r => r.id !== id
  );

  if (archive.baseline_id === id)
    archive.baseline_id = null;

  return nspWriteBenchmarkArchive(
    config, archive
  );
}

function nspBenchmarkDifference(before, after) {
  if (
    !Number.isFinite(before) ||
    !Number.isFinite(after)
  ) return null;

  return {
    before,
    after,
    delta: after - before,

    percent: before !== 0
      ? (after - before) / before * 100
      : null
  };
}

function nspCompareBenchmarks(baseline, current) {
  if (!baseline || !current)
    return null;

  return {
    comparable:
      baseline.panel === current.panel &&
      Number.isFinite(baseline.bindings?.mean) &&
      baseline.bindings?.mean ===
        current.bindings?.mean &&
      baseline.pause_ms === current.pause_ms,

    baseline: baseline.blueprint,
    current: current.blueprint,

    total_time: nspBenchmarkDifference(
      baseline.total_time?.mean,
      current.total_time?.mean
    ),

    startup: nspBenchmarkDifference(
      baseline.startup?.mean,
      current.startup?.mean
    ),

    transfer: nspBenchmarkDifference(
      baseline.transfer?.mean,
      current.transfer?.mean
    ),

    trace: nspBenchmarkDifference(
      baseline.trace?.mean,
      current.trace?.mean
    ),

    p95: nspBenchmarkDifference(
      baseline.total_time?.p95,
      current.total_time?.p95
    ),

    api_calls: nspBenchmarkDifference(
      baseline.api_calls?.mean,
      current.api_calls?.mean
    ),

    bindings: nspBenchmarkDifference(
      baseline.bindings?.mean,
      current.bindings?.mean
    )
  };
}

function nspImportBenchmark(config, text) {
  if (
    typeof text !== "string" ||
    text.length > 10 * 1024 * 1024
  ) {
    return {
      ok: false,
      error: "Недопустимый размер файла"
    };
  }

  let result;

  try {
    result = JSON.parse(text);
  } catch {
    return {
      ok: false,
      error: "Некорректный JSON"
    };
  }

  if (result?.panel !== config.panel_service_prefix) {
    return {
      ok: false,
      error: "Отчёт другой панели"
    };
  }

  let record;

  try {
    record = nspBenchmarkArchiveRecord(
      result, config
    );
  } catch {
    record = null;
  }

  if (!record) {
    return {
      ok: false,
      error: "Некорректный отчёт серии"
    };
  }

  const archive = nspReadBenchmarkArchive(config);

  const duplicate = archive.records.some(
    item => item.id === record.id
  );

  if (duplicate) {
    return {
      ok: true,
      duplicate: true,
      record
    };
  }

  if (!nspAddBenchmarkArchive(config, result)) {
    return {
      ok: false,
      error: "Ошибка сохранения архива"
    };
  }

  return {
    ok: true,
    duplicate: false,
    record
  };
}

function nspBuildBenchmarkArchive(panel) {
  const root = panel.$("benchmark_archive");

  if (!root) return;

  root.innerHTML = `
    <h3>Архив серий инициализации</h3>

    <div id="benchmark_archive_status"
         class="muted"></div>

    <div class="buttons"
         style="margin-top:12px">
      <button id="benchmark_import">
        Импорт серии JSON
      </button>

      <button id="benchmark_archive_refresh">
        Обновить архив
      </button>
    </div>

    <input id="benchmark_import_file"
           type="file"
           accept=".json,application/json"
           hidden>

    <div id="benchmark_archive_records"
         style="margin-top:12px"></div>

    <div id="benchmark_compare"
         style="margin-top:16px"></div>
  `;

  const input = panel.$("benchmark_import_file");

  panel.$("benchmark_import").onclick = () => {
    if (!panel.testRunning)
      input.click();
  };

  panel.$("benchmark_archive_refresh").onclick =
    () => nspRenderBenchmarkArchive(panel);

  input.onchange = async () => {
    const file = input.files?.[0];
    const config = panel.config;

    input.value = "";

    if (!file || panel.testRunning)
      return;

    try {
      if (file.size > 10 * 1024 * 1024)
        throw new Error("Недопустимый размер файла");

      const content = await file.text();

      if (
        !panel.isConnected ||
        panel.config !== config ||
        panel.testRunning
      ) return;

      const imported =
        nspImportBenchmark(config, content);

      if (!imported.ok)
        throw new Error(imported.error);

      nspRenderBenchmarkArchive(panel);

      panel.put(
        "benchmark_archive_status",
        imported.duplicate
          ? "Серия уже находится в архиве"
          : "Серия успешно импортирована"
      );

    } catch (error) {
      panel.put(
        "benchmark_archive_status",
        "Ошибка импорта: " + error.message
      );
    }
  };

  nspRenderBenchmarkArchive(panel);
}

function nspRenderBenchmarkArchive(panel) {
  const root =
    panel.$("benchmark_archive_records");

  if (!root) return;

  const config = panel.config;
  const archive = nspReadBenchmarkArchive(config);

  root.replaceChildren();

  panel.put(
    "benchmark_archive_status",
    "Серий в архиве: " + archive.records.length
  );

  const format = (value, unit = "") =>
    Number.isFinite(value)
      ? Number(value.toFixed(2)) + unit
      : "—";

  if (!archive.records.length) {
    const empty = document.createElement("div");
    empty.className = "muted";
    empty.textContent = "Архив серий пуст";
    root.append(empty);

    nspRenderBenchmarkComparison(panel, archive);
    return;
  }

  const historyTitle = document.createElement("h4");
  historyTitle.textContent = "История серий";

  root.append(historyTitle);
  root.append(nspBenchmarkHistoryChart(panel, archive));

  const legend = document.createElement("div");
  legend.className = "muted";
  legend.textContent =
    "Синий: эталон • Зелёный: сохранённая серия";

  legend.style.marginBottom = "12px";
  root.append(legend);

  for (const record of archive.records) {
    const card = document.createElement("div");

    card.style.cssText = `
      border:1px solid var(--divider-color);
      border-radius:12px;
      padding:12px;
      margin-bottom:8px;
    `;

    const heading = document.createElement("div");
    heading.style.fontWeight = "600";

    heading.textContent =
      "Blueprint " + record.blueprint +
      (record.id === archive.baseline_id
        ? " • Эталон"
        : "");

    card.append(heading);

    const date = document.createElement("div");
    date.className = "muted";

    date.textContent =
      new Date(record.started).toLocaleString() +
      " • " + record.successful +
      "/" + record.requested + " тестов";

    card.append(date);

    const grid = document.createElement("div");
    grid.className = "grid";
    grid.style.marginTop = "10px";

    const metrics = [
      ["Среднее время",
        format(record.total_time?.mean, " мс")],

      ["P95",
        format(record.total_time?.p95, " мс")],

      ["Вызовы API",
        format(record.api_calls?.mean)],

      ["Подписок",
        format(record.bindings?.mean)]
    ];

    for (const [label, value] of metrics) {
      const metric = document.createElement("div");
      metric.className = "metric";

      const caption = document.createElement("div");
      caption.className = "muted";
      caption.textContent = label;

      const number = document.createElement("div");
      number.className = "value";
      number.textContent = value;

      metric.append(caption, number);
      grid.append(metric);
    }

    card.append(grid);

    const buttons = document.createElement("div");
    buttons.className = "buttons";
    buttons.style.marginTop = "10px";

    const baseline = document.createElement("button");

    baseline.textContent =
      record.id === archive.baseline_id
        ? "Выбранный эталон"
        : "Выбрать эталоном";

    baseline.disabled =
      record.id === archive.baseline_id;

    baseline.onclick = () => {
      if (panel.testRunning) return;

      if (nspSetBenchmarkBaseline(config, record.id)) {
        nspRenderBenchmarkArchive(panel);
      } else {
        panel.put(
          "benchmark_archive_status",
          "Ошибка сохранения архива"
        );
      }
    };

    const compare = document.createElement("button");
    compare.textContent = "Сравнить";
    compare.disabled =
      record.id === archive.baseline_id;

    compare.onclick = () => {
      panel.benchmarkCompareId = record.id;
      panel.openArchiveComparison?.();
      nspRenderBenchmarkComparison(panel, archive);
    };

    const remove = document.createElement("button");
    remove.textContent = "Удалить серию";

    remove.onclick = () => {
      if (panel.testRunning) return;

      if (!nspConfirm(
        panel,
        "Удалить выбранную серию из архива?"
      )) return;

      if (nspDeleteBenchmarkRecord(config, record.id)) {
        nspRenderBenchmarkArchive(panel);
      } else {
        panel.put(
          "benchmark_archive_status",
          "Ошибка сохранения архива"
        );
      }
    };

    buttons.append(baseline, compare, remove);
    card.append(buttons);
    root.append(card);
  }

  nspRenderBenchmarkComparison(panel, archive);
}

function nspRenderBenchmarkComparison(panel, archive) {
  const root = panel.$("benchmark_compare");

  if (!root) return;

  root.replaceChildren();

  const heading = document.createElement("h3");
  heading.textContent = "Сравнение серий";
  root.append(heading);

  const baseline = archive.records.find(
    record => record.id === archive.baseline_id
  );

  const current = archive.records.find(
    record =>
      record.id === panel.benchmarkCompareId &&
      record.id !== archive.baseline_id
  ) || archive.records.find(
    record => record.id !== archive.baseline_id
  );

  if (!baseline || !current) {
    const empty = document.createElement("div");
    empty.className = "muted";
    empty.textContent =
      "Для сравнения нужны две серии";

    root.append(empty);
    return;
  }

  const result = nspCompareBenchmarks(
    baseline, current
  );

  const description = document.createElement("div");
  description.className = "muted";

  description.textContent =
    "Blueprint " + baseline.blueprint +
    " → " + current.blueprint +
    " • " + baseline.successful +
    "/" + current.successful + " тестов";

  root.append(description);

  const comparable =
    result.comparable &&
    baseline.requested === current.requested;

  if (!comparable) {
    const warning = document.createElement("div");

    warning.style.cssText =
      "color:#f59e0b;margin:10px 0";

    warning.textContent =
      "Условия тестирования различаются";

    root.append(warning);
  }

  const wrapper = document.createElement("div");
  wrapper.style.overflowX = "auto";

  const table = document.createElement("table");
  table.style.width = "100%";
  table.style.fontSize = "12px";

  const header = document.createElement("tr");

  for (const label of [
    "Показатель",
    baseline.blueprint,
    current.blueprint,
    "Разница",
    "%"
  ]) {
    const th = document.createElement("th");
    th.textContent = label;
    header.append(th);
  }

  table.append(header);

  const metrics = [
    ["Полное время", "total_time", " мс"],
    ["Задержка запуска", "startup", " мс"],
    ["Интервал передачи настроек", "transfer", " мс"],
    ["Среднее время трассировки", "trace", " мс"],
    ["P95", "p95", " мс"],
    ["Вызовы API", "api_calls", ""],
    ["Подписок", "bindings", ""]
  ];

  const signed = value =>
    Number.isFinite(value)
      ? (value > 0 ? "+" : "") + value.toFixed(2)
      : "—";

  for (const [label, key, unit] of metrics) {
    const stat = result[key];

    if (!stat) continue;

    const tr = document.createElement("tr");

    const values = [
      label,
      stat.before.toFixed(2) + unit,
      stat.after.toFixed(2) + unit,
      signed(stat.delta) + unit,
      stat.percent === null
        ? "—"
        : signed(stat.percent) + "%"
    ];

    values.forEach((value, index) => {
      const td = document.createElement("td");
      td.textContent = value;
      td.style.padding = "9px 5px";

      if (
        index >= 3 &&
        key !== "bindings" &&
        comparable
      ) {
        td.style.color =
          stat.delta < 0
            ? "#22c55e"
            : stat.delta > 0
              ? "#ef4444"
              : "inherit";
      }

      tr.append(td);
    });

    table.append(tr);
  }

  wrapper.append(table);
  root.append(wrapper);
}

function nspBenchmarkHistoryChart(panel, archive) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");

  const records = [...archive.records]
    .filter(r => Number.isFinite(r.total_time?.mean))
    .sort((a, b) =>
      Date.parse(a.started) - Date.parse(b.started)
    )
    .slice(-15);

  const width = 900;
  const height = 260;
  const left = 50;
  const bottom = 205;
  const plotWidth = width - left - 15;
  const plotHeight = 180;

  const maximum = Math.max(
    100,
    ...records.map(r => r.total_time.mean)
  );

  const scale = Math.ceil(maximum / 100) * 100;

  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.setAttribute("width", "100%");
  svg.setAttribute("role", "img");

  svg.setAttribute(
    "aria-label",
    nspTranslate(panel, "История серий")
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
      x1: left, x2: width - 15,
      y1: y, y2: y,
      stroke: "currentColor",
      opacity: 0.12
    });

    add("text", {
      x: left - 6,
      y: y + 4,
      "text-anchor": "end",
      "font-size": 11,
      fill: "currentColor"
    }, value.toFixed(0));
  }

  const step = plotWidth / Math.max(1, records.length);
  const barWidth = Math.min(90, step * 0.65);

  records.forEach((record, index) => {
    const value = record.total_time.mean;
    const h = value / scale * plotHeight;
    const x = left + index * step +
      (step - barWidth) / 2;

    const bar = add("rect", {
      x,
      y: bottom - h,
      width: barWidth,
      height: h,
      rx: 3,
      fill: record.id === archive.baseline_id
        ? "#38bdf8"
        : "#22c55e"
    });

    const tooltip = document.createElementNS(ns, "title");

    tooltip.textContent =
      "Blueprint " + record.blueprint + "\n" +
      new Date(record.started).toLocaleString() + "\n" +
      nspTranslate(
        panel,
        "Среднее время"
      ) + ": " + value.toFixed(2) + " ms\n" +
      "API: " + (record.api_calls?.mean ?? "—") + "\n" +
      nspTranslate(panel, "Тестов") +
      ": " + record.successful;

    bar.append(tooltip);

    add("text", {
      x: x + barWidth / 2,
      y: bottom - h - 6,
      "text-anchor": "middle",
      "font-size": 11,
      fill: "currentColor"
    }, value.toFixed(0));

    add("text", {
      x: x + barWidth / 2,
      y: bottom + 17,
      "text-anchor": "middle",
      "font-size": 11,
      fill: "currentColor"
    }, record.blueprint);
  });

  add("text", {
    x: 10,
    y: 12,
    "font-size": 11,
    fill: "currentColor"
  }, nspTranslate(panel, "мс"));

  return svg;
}
