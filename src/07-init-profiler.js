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
    "Status: " + profile.status +
    " • Context mismatches: " +
    (profile.context_mismatches ?? "—");

  root.append(info);

  const summary = profile.summary;
  const grid = document.createElement("div");
  grid.className = "grid";

  const metrics = [
    ["Перехвачено событий", summary.calls],
    ["Полное время",
      summary.duration_ms.toFixed(3) + " ms"],
    ["Максимальный интервал",
      summary.max_delta_ms.toFixed(3) + " ms"],
    ["Медианный интервал",
      summary.median_delta_ms.toFixed(3) + " ms"]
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

  const heading = document.createElement("h4");
  heading.textContent = "Интервалы больше 50 ms";
  root.append(heading);

  const table = document.createElement("table");
  table.style.width = "100%";
  table.style.fontSize = "12px";

  const header = document.createElement("tr");

  for (const label of [
    "#", "Предыдущий вызов", "Компонент", "ms"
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
