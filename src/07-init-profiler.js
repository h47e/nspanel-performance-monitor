// Direct ESPHome initialization profiling.

function nspProfileTimeUs(value) {
  if (typeof value !== "string") return NaN;

  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) return NaN;

  const fraction = value.match(/\.(\d+)/)?.[1] || "";
  const us = fraction.padEnd(6, "0").slice(3, 6);

  return ms * 1000 + Number(us || 0);
}

function nspProfileSummary(calls, threshold = 50) {
  const intervals = calls
    .slice(1)
    .map(c => c.delta_ms)
    .filter(Number.isFinite)
    .sort((a, b) => a - b);

  const n = intervals.length;
  const median = n === 0 ? 0 :
    n % 2 ? intervals[Math.floor(n / 2)] :
    (intervals[n / 2 - 1] + intervals[n / 2]) / 2;

  return {
    calls: calls.length,
    duration_ms: calls.at(-1)?.elapsed_ms || 0,
    min_delta_ms: intervals[0] || 0,
    max_delta_ms: intervals.at(-1) || 0,
    median_delta_ms: median,
    mean_delta_ms: n ?
      intervals.reduce((a, b) => a + b, 0) / n : 0,
    slow_calls: calls.filter(c => c.delta_ms > threshold)
  };
}

class NSPanelInitProfiler {
  constructor(prefix, threshold = 50) {
    this.prefix = prefix;
    this.threshold = threshold;
    this.calls = [];
    this.started = false;
    this.finished = false;
    this.unsubscribe = null;
  }

  ingest(event) {
    if (this.finished) return;

    const d = event?.data;
    if (d?.domain !== "esphome") return;

    if (!d.service?.startsWith(this.prefix + "_"))
      return;

    const service = d.service.slice(this.prefix.length + 1);
    const data = d.service_data || {};

    const start =
      service === "component_val" &&
      data.page === "mem" &&
      data.id === "settings_stale" &&
      Number(data.val) === 1;

    const end =
      service === "component_val" &&
      data.page === "mem" &&
      data.id === "settings_end";

    if (!this.started && !start) return;

    const timeUs = nspProfileTimeUs(event.time_fired);
    if (!Number.isFinite(timeUs)) return;

    if (!this.started) {
      this.started = true;
      this.startUs = timeUs;
      this.previousUs = timeUs;
    }

    this.calls.push({
      sequence: this.calls.length + 1,
      service,
      service_data: JSON.parse(JSON.stringify(data)),
      time_fired: event.time_fired,
      context_id: event.context?.id || null,
      parent_id: event.context?.parent_id || null,
      delta_ms: (timeUs - this.previousUs) / 1000,
      elapsed_ms: (timeUs - this.startUs) / 1000
    });

    this.previousUs = timeUs;

    if (end) this.finished = true;
  }

  async start(ha) {
    if (this.unsubscribe)
      throw new Error("Profiler already subscribed");

    this.unsubscribe =
      await ha.connection.subscribeEvents(
        event => this.ingest(event),
        "call_service"
      );
  }

  async stop() {
    const unsubscribe = this.unsubscribe;
    this.unsubscribe = null;

    if (unsubscribe) await unsubscribe();

    return this.result();
  }

  result() {
    const calls = [...this.calls];
    const endContext = this.finished ?
      calls.at(-1)?.context_id : null;

    return {
      schema: 1,
      panel: this.prefix,
      status: this.finished ? "complete" :
        this.started ? "incomplete" : "not_started",
      end_context_id: endContext,
      context_mismatches: endContext ?
        calls.slice(1).filter(
          c => c.context_id !== endContext
        ).length : null,
      summary: nspProfileSummary(calls, this.threshold),
      calls
    };
  }
}

function nspProfileComponent(call) {
  const d = call?.service_data || {};

  if (typeof d.id === "string")
    return d.id;

  if (Array.isArray(d.ids))
    return d.ids.join(", ");

  if (Array.isArray(d.pages))
    return d.pages.join(", ");

  return "—";
}

function nspProfileExport(profile) {
  if (!profile) return;

  const blob = new Blob(
    [JSON.stringify(profile, null, 2)],
    {type: "application/json"}
  );

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");

  a.href = url;
  a.download =
    "nspanel-init-profile-" +
    Date.now() + ".json";

  a.click();

  setTimeout(
    () => URL.revokeObjectURL(url),
    1000
  );
}

function nspRenderInitProfile(panel, profile) {
  const root = panel.$("init_profile");
  if (!root) return;

  root.replaceChildren();

  if (!profile) {
    root.hidden = true;
    return;
  }

  root.hidden = false;

  const title = document.createElement("h3");
  title.textContent = "Профилирование API";
  root.append(title);

  const info = document.createElement("div");
  info.className = "muted";
  info.textContent =
    "Статус: " + profile.status +
    " • Несовпадения контекста: " +
    (profile.context_mismatches ?? "—");

  root.append(info);

  const summary = profile.summary;
  const grid = document.createElement("div");
  grid.className = "grid";

  const metrics = [
    ["Перехвачено событий", summary.calls],

    ["Задержка запуска",
      profile.calls[1]
        ? profile.calls[1].delta_ms.toFixed(3) + " мс"
        : "—"],
    ["Интервал передачи настроек",
      profile.status === "complete" &&
      profile.calls[1]
        ? (summary.duration_ms -
           profile.calls[1].elapsed_ms).toFixed(3) + " мс"
        : "—"],
    ["Полное время",
      summary.duration_ms.toFixed(3) + " мс"],
    ["Максимальный интервал",
      summary.max_delta_ms.toFixed(3) + " мс"],
    ["Медианный интервал",
      summary.median_delta_ms.toFixed(3) + " мс"]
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
    grid.append(metric);
  }

  root.append(grid);

  const chartHeading = document.createElement("h4");
  chartHeading.textContent = "Интервалы вызовов API";
  root.append(chartHeading);

  root.append(nspProfileChart(profile, panel));

  const legend = document.createElement("div");
  legend.className = "muted";
  legend.textContent =
    "Синий: запуск • Зелёный: обычный • " +
    "Оранжевый: больше 50 мс";

  root.append(legend);

  const heading = document.createElement("h4");
  heading.textContent = "Интервалы больше 50 мс";
  root.append(heading);

  const table = document.createElement("table");
  table.style.width = "100%";
  table.style.fontSize = "12px";

  const header = document.createElement("tr");

  for (const label of [
    "#", "Предыдущий вызов", "Компонент", "мс"
  ]) {
    const th = document.createElement("th");
    th.textContent = label;
    header.append(th);
  }

  table.append(header);

  const slow = [...summary.slow_calls]
    .sort((a, b) => b.delta_ms - a.delta_ms);

  for (const call of slow) {
    const tr = document.createElement("tr");

    const previous =
      profile.calls[call.sequence - 2];

    const values = [
      call.sequence,
      previous
        ? previous.service + ": " +
          nspProfileComponent(previous)
        : "—",
      call.service + ": " +
        nspProfileComponent(call),
      call.delta_ms.toFixed(3)
    ];

    for (const value of values) {
      const td = document.createElement("td");
      td.textContent = String(value);
      td.style.padding = "8px 4px";
      td.style.overflowWrap = "anywhere";
      tr.append(td);
    }

    table.append(tr);
  }

  if (slow.length) {
    root.append(table);
  } else {
    const empty = document.createElement("div");
    empty.className = "muted";
    empty.textContent = "Нет медленных интервалов";
    root.append(empty);
  }

  const exportButton = document.createElement("button");

  exportButton.textContent = "Экспорт JSON";
  exportButton.style.width = "100%";
  exportButton.style.marginTop = "12px";

  exportButton.onclick = () =>
    nspProfileExport(profile);

  root.append(exportButton);
}

function nspProfileChart(profile, panel) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");

  const width = 900;
  const height = 220;
  const left = 44;
  const bottom = 190;
  const plotWidth = width - left - 12;
  const plotHeight = 170;

  const calls = profile.calls || [];

  const maximum = Math.max(
    50,
    ...calls.map(c => c.delta_ms)
  );

  const scale = Math.ceil(maximum / 25) * 25;

  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.setAttribute("width", "100%");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", nspTranslate(panel, "Интервалы вызовов API"));

  const add = (name, attrs, value) => {
    const el = document.createElementNS(ns, name);

    for (const [k, v] of Object.entries(attrs)) {
      el.setAttribute(k, String(v));
    }

    if (value !== undefined)
      el.textContent = String(value);

    svg.append(el);
    return el;
  };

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
      x: left - 6, y: y + 4,
      "text-anchor": "end",
      "font-size": 11,
      fill: "currentColor"
    }, value.toFixed(0));
  }

  const thresholdY =
    bottom - 50 / scale * plotHeight;

  add("line", {
    x1: left, x2: width - 12,
    y1: thresholdY, y2: thresholdY,
    stroke: "#f59e0b",
    "stroke-dasharray": "5 4"
  });

  const step = plotWidth / Math.max(1, calls.length);

  calls.forEach((call, index) => {
    const h = Math.max(
      0.5,
      call.delta_ms / scale * plotHeight
    );

    const bar = add("rect", {
      x: left + index * step,
      y: bottom - h,
      width: Math.max(1, step - 2),
      height: h,
      rx: 1,
      fill: call.sequence === 2
        ? "#38bdf8"
        : call.delta_ms > 50
          ? "#f59e0b"
          : "#22c55e"
    });

    const tooltip = document.createElementNS(ns, "title");

    tooltip.textContent =
      "#" + call.sequence + " " +
      call.service + ": " +
      nspProfileComponent(call) + "\n" +
      call.delta_ms.toFixed(3) + " мс";

    bar.append(tooltip);

    if (index === 0 ||
        call.sequence % 10 === 0 ||
        index === calls.length - 1) {

      add("text", {
        x: left + index * step + step / 2,
        y: bottom + 16,
        "text-anchor": "middle",
        "font-size": 11,
        fill: "currentColor"
      }, call.sequence);
    }
  });

  return svg;
}

function nspProfileStorageKey(config) {
  return [
    "nspanel-init-profiler-v1",
    encodeURIComponent(config.panel_device_id),
    encodeURIComponent(config.item_id),
    encodeURIComponent(config.release)
  ].join(":");
}

function nspProfileValid(profile, config) {
  return Boolean(
    profile &&
    profile.schema === 1 &&
    profile.status === "complete" &&
    profile.context_mismatches === 0 &&
    !profile.capture_error &&
    profile.blueprint === config.release &&
    profile.panel === config.panel_service_prefix &&
    Array.isArray(profile.calls) &&
    profile.calls.length >= 2 &&
    profile.calls.length === profile.summary?.calls &&
    Array.isArray(profile.summary?.slow_calls) &&
    profile.calls.every((call, index) =>
      call.sequence === index + 1 &&
      Number.isFinite(call.delta_ms) &&
      call.delta_ms >= 0 &&
      Number.isFinite(call.elapsed_ms) &&
      call.elapsed_ms >= 0
    ) &&
    [
      profile.summary.duration_ms,
      profile.summary.max_delta_ms,
      profile.summary.median_delta_ms
    ].every(Number.isFinite)
  );
}

function nspSaveInitProfile(config, profile) {
  if (!nspProfileValid(profile, config))
    return false;

  try {
    localStorage.setItem(
      nspProfileStorageKey(config),
      JSON.stringify(profile)
    );

    return true;
  } catch {
    return false;
  }
}

function nspLoadInitProfile(config) {
  try {
    const profile = JSON.parse(
      localStorage.getItem(
        nspProfileStorageKey(config)
      )
    );

    return nspProfileValid(profile, config)
      ? profile
      : null;

  } catch {
    return null;
  }
}
