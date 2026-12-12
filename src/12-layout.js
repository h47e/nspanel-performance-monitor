function nspCompactHeader(host) {
  const root = host.shadowRoot;
  const card = root.querySelector("ha-card");
  const controls = card?.querySelector(".controls");

  if (!controls || host.$("nsp_device_settings")) return;

  const panelField = host.$("panel_select")?.closest(".field");
  const cyclesField = host.$("cycles")?.closest(".field");
  const discover = host.$("discover");
  const refresh = host.$("compare_refresh");
  const status = host.$("scan_status");
  const comparison = host.$("panel_comparison");

  if (![panelField, cyclesField, discover, refresh,
        status, comparison].every(Boolean)) return;

  const details = document.createElement("details");
  details.id = "nsp_device_settings";

  const summary = document.createElement("summary");
  summary.textContent = nspLanguage(host) === "ru"
    ? "Настройки и сравнение панелей"
    : "Device settings and comparison";

  const content = document.createElement("div");
  content.className = "nsp-device-content";

  const tools = document.createElement("div");
  tools.className = "nsp-device-tools";

  tools.append(cyclesField, discover, refresh);
  content.append(tools, status, comparison);
  details.append(summary, content);

  controls.after(details);

  const style = document.createElement("style");

  style.textContent = `
    .nsp-header {
      margin-bottom: 8px !important;
    }

    .nsp-header h2 {
      font-size: 19px;
      line-height: 1.4;
    }

    .controls {
      gap: 8px;
      align-items: center;
    }

    .controls .field {
      display: flex;
      align-items: center;
      gap: 12px;
      flex: 0 1 420px;
    }

    .controls .field label {
      margin: 0;
      white-space: nowrap;
    }

    .controls select {
      padding: 8px 12px;
    }

    #nsp_device_settings {
      margin-top: 12px;
      border-top: 1px solid var(--divider-color);
    }

    #nsp_device_settings summary {
      cursor: pointer;
      padding: 12px 0 2px;
      font-size: 13px;
      color: var(--secondary-text-color);
    }

    .nsp-device-content {
      padding-top: 14px;
      overflow-x: auto;
    }

    .nsp-device-tools {
      display: flex;
      gap: 8px;
      align-items: end;
      flex-wrap: wrap;
    }

    .nsp-device-tools .field {
      flex: 0 1 180px;
    }

    .nsp-device-tools button {
      padding: 9px 14px;
    }

    @media (max-width: 600px) {
      .nsp-header h2 {
        font-size: 16px;
      }

      .controls .field {
        flex: 1 1 100%;
      }

      .nsp-device-tools .field {
        flex: 1 1 100%;
      }
    }
  `;

  root.append(style);
}

function nspCompactLayout(panel) {
  const root = panel.shadowRoot;
  const card = root.querySelector("ha-card");
  const navigation = panel.$("nsp_navigation");

  if (!card || !navigation ||
      panel.$("nsp_compact_style")) return;

  const icons = {
    overview: "mdi:view-dashboard-outline",
    initialization: "mdi:chart-timeline-variant",
    benchmark: "mdi:chart-box-outline",
    archive: "mdi:archive-outline",
    rtt: "mdi:timer-outline",
    diagnostics: "mdi:memory"
  };

  for (const [id, iconName] of Object.entries(icons)) {
    const button = panel.$("nsp_tab_" + id);

    if (!button) continue;

    const icon = document.createElement("ha-icon");
    icon.setAttribute("icon", iconName);
    icon.setAttribute("aria-hidden", "true");
    button.prepend(icon);
  }

  const title = card.querySelector("h2");

  if (title) title.hidden = true;

  const style = document.createElement("style");
  style.id = "nsp_compact_style";

  style.textContent = `
    ha-card {
      padding: 16px;
      box-sizing: border-box;
    }

    #subtitle {
      font-size: 12px;
      margin-bottom: 4px;
    }

    #nsp_navigation {
      position: sticky;
      top: var(--header-height, 56px);
      z-index: 10;
      background: var(
        --ha-card-background,
        var(--card-background-color)
      );
      padding: 8px 0;
      margin: 4px 0 14px;
      gap: 6px;
    }

    #nsp_navigation button {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      padding: 10px 12px;
      flex: 1 0 auto;
    }

    #nsp_navigation ha-icon {
      --mdc-icon-size: 19px;
    }

    #nsp_navigation button[aria-selected="true"] {
      background: rgba(var(--rgb-primary-color, 3, 155, 229), .15);
      color: var(--primary-color, #039be5);
      border-color: var(--primary-color, #039be5);
    }

    .nsp-tab-page .grid {
      grid-template-columns:
        repeat(auto-fit, minmax(150px, 1fr));
      gap: 10px;
      margin: 12px 0;
    }

    .nsp-tab-page .metric {
      padding: 12px;
    }

    .nsp-tab-page .value {
      font-size: 24px;
      margin-top: 6px;
    }

    .nsp-tab-page h3 {
      margin-top: 14px;
      margin-bottom: 10px;
    }

    .nsp-tab-page button {
      padding: 9px 14px;
    }

    #nsp_page_diagnostics {
      display: grid;
      grid-template-columns:
        minmax(260px, 1fr)
        minmax(0, 1.3fr);
      gap: 14px;
      align-items: start;
    }

    #nsp_page_diagnostics[hidden] {
      display: none !important;
    }

    #nsp_page_diagnostics .section {
      min-width: 0;
    }

    #nsp_page_overview #pages .bar {
      height: 6px;
      margin: 4px 0 6px;
    }

    @media (max-width: 800px) {
      #nsp_page_diagnostics {
        grid-template-columns: minmax(0, 1fr);
      }
    }

    @media (max-width: 600px) {
      ha-card {
        padding: 10px;
      }

      #nsp_navigation button {
        flex-direction: column;
        gap: 5px;
        padding: 8px 10px;
        font-size: 11px;
      }

      .nsp-tab-page .grid {
        grid-template-columns:
          repeat(2, minmax(0, 1fr));
      }

      .nsp-tab-page .value {
        font-size: 20px;
        overflow-wrap: anywhere;
      }

      .nsp-tab-page .buttons {
        grid-template-columns: 1fr;
      }
    }
  `;

  root.append(style);
}

function nspBuildArchiveNavigation(panel) {
  const page = panel.$("nsp_page_archive");
  const benchmarks = panel.$("benchmark_archive");
  const comparison = panel.$("benchmark_compare");
  const traces = panel.$("archive_count")?.closest(".section");
  const pageComparison = panel.$("comparison")?.closest(".section");

  if (!page || !benchmarks || !comparison ||
      !traces || !pageComparison ||
      panel.$("nsp_archive_navigation")) return;

  const navigation = document.createElement("div");
  navigation.id = "nsp_archive_navigation";

  const sections = {
    benchmarks: document.createElement("div"),
    comparison: document.createElement("div"),
    traces: document.createElement("div")
  };

  sections.benchmarks.append(benchmarks);
  sections.comparison.append(comparison, pageComparison);
  sections.traces.append(traces);

  const tabs = [
    ["benchmarks", "Серии тестов", "Benchmarks"],
    ["comparison", "Сравнение", "Comparison"],
    ["traces", "История трассировок", "Trace history"]
  ];

  const buttons = {};

  const key = nspNavigationKey(panel) + ":archive";

  function activate(selected) {
    if (!sections[selected]) selected = "benchmarks";

    for (const [id] of tabs) {
      sections[id].hidden = id !== selected;

      buttons[id].setAttribute(
        "aria-pressed",
        String(id === selected)
      );
    }

    try {
      localStorage.setItem(key, selected);
    } catch {}
  }

  for (const [id, ru, en] of tabs) {
    const button = document.createElement("button");

    button.type = "button";
    button.textContent = nspLanguage(panel) === "ru" ? ru : en;
    button.onclick = () => activate(id);

    buttons[id] = button;
    sections[id].className = "nsp-archive-section";

    navigation.append(button);
  }

  page.append(
    navigation,
    sections.benchmarks,
    sections.comparison,
    sections.traces
  );

  panel.openArchiveComparison =
    () => activate("comparison");

  const style = document.createElement("style");

  style.textContent = `
    #nsp_archive_navigation {
      display: flex;
      gap: 6px;
      padding-bottom: 12px;
      margin-bottom: 14px;
      border-bottom: 1px solid var(--divider-color);
      overflow-x: auto;
    }

    #nsp_archive_navigation button {
      flex: 1 0 auto;
      padding: 8px 14px;
      font-size: 13px;
    }

    #nsp_archive_navigation button[aria-pressed="true"] {
      border-color: var(--primary-color);
      color: var(--primary-color);
      font-weight: 600;
    }

    .nsp-archive-section {
      min-width: 0;
    }

    .nsp-archive-section[hidden] {
      display: none !important;
    }

    .nsp-advanced-tests {
      margin-top: 20px;
      padding: 12px;
      border: 1px solid var(--divider-color);
      border-radius: 10px;
    }

    .nsp-advanced-tests summary {
      cursor: pointer;
      font-weight: 500;
    }
  `;

  panel.shadowRoot.append(style);

  let selected = "benchmarks";

  try {
    selected = localStorage.getItem(key) || selected;
  } catch {}

  activate(selected);
}

function nspBuildOverviewSummary(panel) {
  const page = panel.$("nsp_page_overview");

  if (!page || panel.$("nsp_overview_summary")) return;

  panel.overviewObserver?.disconnect();

  const metrics = [
    ["init_calls", "API при запуске", "Initialization API"],
    ["init_bindings", "Подписки", "Subscriptions"],
    ["rtt_avg", "Среднее RTT", "Average RTT"],
    ["diag_heap", "Свободная память", "Free memory"],
    ["diag_wifi", "Сигнал Wi-Fi", "Wi-Fi signal"],
    ["diag_loop", "Основной цикл", "Loop time"]
  ];

  const container = document.createElement("div");
  container.id = "nsp_overview_summary";
  container.className = "grid";

  const bindings = [];

  for (const [sourceId, ru, en] of metrics) {
    const source = panel.$(sourceId);

    if (!source) continue;

    const metric = document.createElement("div");
    metric.className = "metric";

    const label = document.createElement("div");
    label.className = "muted";
    label.textContent = nspLanguage(panel) === "ru"
      ? ru : en;

    const value = document.createElement("div");
    value.className = "value";

    metric.append(label, value);
    container.append(metric);

    bindings.push({source, value});
  }

  const sourceMetrics = panel.$("boot")?.closest(".grid");

  if (sourceMetrics) {
    sourceMetrics.after(container);
  } else {
    page.prepend(container);
  }

  function update() {
    for (const {source, value} of bindings) {
      const current = source.textContent || "—";

      if (value.textContent !== current) {
        value.textContent = current;
      }
    }
  }

  const observer = new MutationObserver(update);

  for (const {source} of bindings) {
    observer.observe(source, {
      childList: true,
      characterData: true,
      subtree: true
    });
  }

  panel.overviewObserver = observer;

  panel.resumeOverviewObserver = () => {
    observer.disconnect();

    for (const {source} of bindings) {
      observer.observe(source, {
        childList: true,
        characterData: true,
        subtree: true
      });
    }

    update();
  };

  update();
}
