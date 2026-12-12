const NSP_NAV_TABS = [
  ["overview", "Обзор", "Overview"],
  ["initialization", "Инициализация", "Initialization"],
  ["benchmark", "Тесты", "Benchmarks"],
  ["archive", "Архив", "Archive"],
  ["rtt", "RTT", "RTT"],
  ["diagnostics", "ESP32", "ESP32"]
];

function nspNavigationKey(panel) {
  return [
    "nspanel-navigation-v1",
    encodeURIComponent(panel.config.panel_device_id || ""),
    encodeURIComponent(panel.config.item_id || "")
  ].join(":");
}

function nspNavigationTab(value) {
  return NSP_NAV_TABS.some(tab => tab[0] === value)
    ? value
    : "overview";
}

function nspBuildNavigation(panel) {
  const root = panel.shadowRoot;
  const card = root.querySelector("ha-card");

  if (!card || root.querySelector("#nsp_navigation")) {
    return;
  }

  const section = id => panel.$(id)?.closest(".section");

  const nodes = {
    source: panel.$("source_select")?.parentElement?.parentElement,
    metrics: panel.$("boot")?.closest(".grid"),
    pages: section("pages"),
    diagnostics: section("diag_heap"),
    history: section("history_graphs"),
    comparison: section("comparison"),
    fullTest: section("full_test"),
    controls: panel.$("test_pages")?.closest(".buttons"),
    initialization: section("init_duration"),
    benchmark: panel.$("init_benchmark"),
    benchmarkArchive: panel.$("benchmark_archive"),
    performanceArchive: section("archive_count"),
    rtt: section("rtt_avg")
  };

  const missing = Object.entries(nodes)
    .filter(([, node]) => !node)
    .map(([name]) => name);

  if (missing.length) {
    console.warn(
      "[NSPanel Navigation] Missing elements:",
      missing
    );
    return;
  }

  const controlsHeading =
    nodes.controls.previousElementSibling;

  const style = document.createElement("style");

  style.textContent = `
    #nsp_navigation {
      display: flex;
      gap: 6px;
      overflow-x: auto;
      padding: 10px 0;
      margin: 12px 0 16px;
      border-bottom: 1px solid var(--divider-color);
      background: var(
        --ha-card-background,
        var(--card-background-color)
      );
      scrollbar-width: thin;
    }

    #nsp_navigation button {
      flex: 1 0 auto;
      white-space: nowrap;
      padding: 11px 16px;
      border-radius: 8px;
      font-size: 13px;
    }

    #nsp_navigation button[aria-selected="true"] {
      background: var(--primary-color, #039be5);
      border-color: var(--primary-color, #039be5);
      color: var(--text-primary-color, #fff);
      font-weight: 600;
    }

    .nsp-tab-page[hidden] {
      display: none !important;
    }

    .nsp-tab-page {
      min-width: 0;
    }

    .nsp-tab-page > .section {
      margin-bottom: 14px;
    }

    @media (max-width: 600px) {
      #nsp_navigation button {
        padding: 9px 12px;
        font-size: 12px;
      }

      .nsp-tab-page {
        overflow-x: auto;
      }
    }
  `;

  root.append(style);

  const navigation = document.createElement("nav");

  navigation.id = "nsp_navigation";
  navigation.setAttribute("role", "tablist");
  navigation.setAttribute(
    "aria-label",
    "NSPanel Performance Monitor"
  );

  const container = document.createElement("div");
  container.id = "nsp_tab_container";

  const pages = {};
  const buttons = {};

  const language = nspLanguage(panel);

  for (const [id, ru, en] of NSP_NAV_TABS) {
    const button = document.createElement("button");

    button.type = "button";
    button.id = "nsp_tab_" + id;
    button.textContent = language === "ru" ? ru : en;
    button.setAttribute("role", "tab");
    button.setAttribute("aria-controls", "nsp_page_" + id);

    const page = document.createElement("div");

    page.id = "nsp_page_" + id;
    page.className = "nsp-tab-page";
    page.setAttribute("role", "tabpanel");
    page.setAttribute("aria-labelledby", button.id);

    navigation.append(button);
    container.append(page);

    pages[id] = page;
    buttons[id] = button;
  }

  panel.$("subtitle").after(navigation, container);

  // Move existing nodes without recreating them.

  pages.overview.append(
    nodes.source,
    nodes.metrics,
    nodes.pages
  );

  if (controlsHeading?.tagName === "H3") {
    pages.overview.append(controlsHeading);
  }

  pages.overview.append(nodes.controls);

  pages.initialization.append(
    nodes.initialization
  );

  pages.benchmark.append(nodes.benchmark);

  const advanced = document.createElement("details");
  advanced.className = "nsp-advanced-tests";

  const advancedTitle = document.createElement("summary");
  advancedTitle.textContent = nspLanguage(panel) === "ru"
    ? "Дополнительные тесты"
    : "Advanced tests";

  advanced.append(advancedTitle, nodes.fullTest);
  pages.benchmark.append(advanced);

  pages.archive.append(
    nodes.benchmarkArchive,
    nodes.comparison,
    nodes.performanceArchive
  );

  pages.rtt.append(nodes.rtt);

  pages.diagnostics.append(
    nodes.diagnostics,
    nodes.history
  );

  const key = nspNavigationKey(panel);

  function activate(value, persist = true) {
    const selected = nspNavigationTab(value);

    for (const [id] of NSP_NAV_TABS) {
      const active = id === selected;

      pages[id].hidden = !active;

      buttons[id].setAttribute(
        "aria-selected",
        String(active)
      );

      buttons[id].tabIndex = active ? 0 : -1;
    }

    if (persist) {
      try {
        localStorage.setItem(key, selected);
      } catch {}
    }
  }

  for (const [id] of NSP_NAV_TABS) {
    buttons[id].onclick = () => activate(id);

    buttons[id].onkeydown = event => {
      const index = NSP_NAV_TABS.findIndex(
        tab => tab[0] === id
      );

      let next;

      if (event.key === "ArrowRight") {
        next = (index + 1) % NSP_NAV_TABS.length;
      } else if (event.key === "ArrowLeft") {
        next = (
          index - 1 + NSP_NAV_TABS.length
        ) % NSP_NAV_TABS.length;
      } else if (event.key === "Home") {
        next = 0;
      } else if (event.key === "End") {
        next = NSP_NAV_TABS.length - 1;
      } else {
        return;
      }

      event.preventDefault();

      const target = NSP_NAV_TABS[next][0];

      activate(target);
      buttons[target].focus();
    };
  }

  let selected = "overview";

  try {
    selected = localStorage.getItem(key) || selected;
  } catch {}

  activate(selected, false);
}
