function nspBuildGroupedOverview(panel) {
  const page = panel.$("nsp_page_overview");

  if (!page || panel.$("nsp_overview_groups")) return;

  const original = panel.$("boot")?.closest(".grid");
  const pages = panel.$("pages")?.closest(".section");

  if (!original || !pages) return;

  panel.overviewObserver?.disconnect();

  const language = nspLanguage(panel);
  const label = (ru, en) => language === "ru" ? ru : en;

  const root = document.createElement("div");
  root.id = "nsp_overview_groups";

  const bindings = [];

  function heading(text) {
    const node = document.createElement("h3");
    node.textContent = text;
    return node;
  }

  function metric(sourceId, ru, en, compact = false) {
    const source = panel.$(sourceId);

    const card = document.createElement("div");
    card.className = compact
      ? "nsp-overview-small"
      : "metric";

    const caption = document.createElement("div");
    caption.className = "muted";
    caption.textContent = label(ru, en);

    const value = document.createElement("div");
    value.className = "value";
    value.textContent = "—";

    card.append(caption, value);

    if (source) bindings.push({source, value});

    return card;
  }

  const initialization = document.createElement("div");
  initialization.className = "grid nsp-init-grid";

  for (const args of [
    ["init_duration", "Время обработки", "Processing time"],
    ["init_calls", "Вызовы API", "API calls"],
    ["init_bindings", "Подписки", "Subscriptions"],
    ["init_errors", "Ошибки", "Errors"]
  ]) {
    initialization.append(metric(...args));
  }

  const columns = document.createElement("div");
  columns.className = "nsp-overview-columns";

  const diagnostics = document.createElement("div");
  diagnostics.className = "section";

  diagnostics.append(
    heading(label("Диагностика устройства", "Device diagnostics"))
  );

  for (const args of [
    ["diag_heap", "Свободная память", "Free memory"],
    ["diag_wifi", "Сигнал Wi-Fi", "Wi-Fi signal"],
    ["diag_loop", "Основной цикл", "Loop time"],
    ["rtt_avg", "Среднее RTT", "Average RTT"]
  ]) {
    diagnostics.append(metric(...args, true));
  }

  columns.append(pages, diagnostics);

  const traces = document.createElement("div");
  traces.className = "section";

  traces.append(
    heading(label("Статистика трассировок", "Trace statistics"))
  );

  const traceGrid = document.createElement("div");
  traceGrid.className = "grid nsp-trace-grid";

  for (const args of [
    ["calls", "Вызовы ESPHome", "ESPHome calls"],
    ["duplicates", "Отсечено дублей", "Duplicates filtered"],
    ["traces", "Трассировки", "Traces"],
    ["errors", "Ошибки", "Errors"]
  ]) {
    traceGrid.append(metric(...args));
  }

  traces.append(traceGrid);

  root.append(
    heading(label(
      "Инициализация: последний тест",
      "Initialization: last test"
    )),
    initialization,
    columns,
    traces
  );

  // Keep the original metric nodes for existing renderers.
  original.hidden = true;
  original.after(root);

  function update() {
    for (const {source, value} of bindings) {
      const current = source.textContent || "—";

      if (value.textContent !== current) {
        value.textContent = current;
      }
    }
  }

  const observer = new MutationObserver(update);

  panel.overviewObserver = observer;

  panel.resumeOverviewObserver = () => {
    observer.disconnect();

    for (const {source} of bindings) {
      observer.observe(source, {
        subtree: true,
        childList: true,
        characterData: true
      });
    }

    update();
  };

  if (panel.isConnected) {
    panel.resumeOverviewObserver();
  } else {
    update();
  }

  const style = document.createElement("style");

  style.textContent = `
    #nsp_page_overview .grid[hidden] {
      display: none !important;
    }

    #nsp_overview_groups {
      min-width: 0;
    }

    #nsp_overview_groups .nsp-init-grid,
    #nsp_overview_groups .nsp-trace-grid {
      grid-template-columns:
        repeat(4, minmax(0, 1fr));
    }

    .nsp-overview-columns {
      display: grid;
      grid-template-columns:
        minmax(0, 1.4fr)
        minmax(0, 1fr);
      gap: 12px;
      margin-bottom: 12px;
    }

    .nsp-overview-columns .section {
      min-width: 0;
    }

    .nsp-overview-small {
      padding: 10px 0;
      border-bottom:
        1px solid var(--divider-color);
    }

    .nsp-overview-small:last-child {
      border-bottom: none;
    }

    .nsp-overview-small .value {
      font-size: 19px;
      margin-top: 5px;
    }

    #nsp_overview_groups .nsp-trace-grid .value {
      font-size: 20px;
    }

    #nsp_navigation button {
      flex: 1 0 0;
      min-width: max-content;
    }

    @media (max-width: 800px) {
      .nsp-overview-columns {
        grid-template-columns: minmax(0, 1fr);
      }
    }

    @media (max-width: 600px) {
      #nsp_overview_groups .nsp-init-grid,
      #nsp_overview_groups .nsp-trace-grid {
        grid-template-columns:
          repeat(2, minmax(0, 1fr));
      }
    }
  `;

  panel.shadowRoot.append(style);
}

function nspFinalLayout(panel) {
  if (panel.$("nsp_final_layout")) return;

  const style = document.createElement("style");
  style.id = "nsp_final_layout";

  style.textContent = `
    #benchmark_result .nsp-benchmark-main {
      grid-template-columns:
        repeat(5, minmax(0, 1fr));
    }

    #benchmark_result .nsp-benchmark-extra {
      grid-template-columns:
        repeat(3, minmax(0, 1fr));
    }

    .nsp-benchmark-details {
      padding: 12px;
      margin: 12px 0;
      border: 1px solid var(--divider-color);
      border-radius: 10px;
    }

    .nsp-benchmark-details summary {
      cursor: pointer;
      font-size: 13px;
      font-weight: 500;
    }

    .nsp-benchmark-details[open] summary {
      margin-bottom: 12px;
    }

    #benchmark_archive_records svg {
      display: block;
      width: 100%;
      max-height: 260px;
    }

    #nsp_navigation button {
      flex: 1 0 0;
      min-width: 0;
    }

    @media (max-width: 900px) {
      #benchmark_result .nsp-benchmark-main,
      #benchmark_result .nsp-benchmark-extra {
        grid-template-columns:
          repeat(2, minmax(0, 1fr));
      }

      #nsp_navigation button {
        min-width: max-content;
      }
    }

    @media (max-width: 600px) {
      #benchmark_archive_records svg {
        max-height: 200px;
      }
    }
  `;

  panel.shadowRoot.append(style);
}

function nspBuildRTTCycles(host, panel) {
  const page = panel.$("nsp_page_rtt");
  const original = host.$("cycles");

  if (!page || !original ||
      panel.$("nsp_rtt_cycles")) return;

  const row = document.createElement("div");
  row.className = "row";
  row.style.alignItems = "center";

  const label = document.createElement("label");
  label.htmlFor = "nsp_rtt_cycles";
  label.textContent = nspLanguage(panel) === "ru"
    ? "Циклы RTT"
    : "RTT cycles";

  const select = document.createElement("select");
  select.id = "nsp_rtt_cycles";

  select.style.cssText = `
    padding:8px 14px;
    border-radius:8px;
    color:var(--primary-text-color);
    background:var(--secondary-background-color);
    border:1px solid var(--divider-color);
  `;

  for (const option of original.options) {
    select.append(option.cloneNode(true));
  }

  select.value = original.value;

  select.onchange = () => {
    if (panel.testRunning ||
        panel.rttBusy ||
        panel.initBusy) {

      select.value = original.value;
      return;
    }

    original.value = select.value;

    original.dispatchEvent(
      new Event("change", {bubbles: true})
    );

    select.value = original.value;
  };

  row.append(label, select);
  page.prepend(row);

  const field = original.closest(".field");

  if (field) {
    field.hidden = true;
    field.style.display = "none";
  }
}
