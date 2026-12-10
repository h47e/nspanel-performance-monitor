class NSPanelPerformanceV15Panel extends NSPanelPerformanceV14Panel {

  connectedCallback() {
    super.connectedCallback();
    nspStartLocale(this);
  }

  disconnectedCallback() {
    nspStopLocale(this);
    super.disconnectedCallback();
  }


  build() {
    super.build();

    this.sourceKey =
      nspStorageKey("nspanel-performance-source-" + this.config.item_id);

    let source = "archive";

    try {
      source = localStorage.getItem(this.sourceKey) ||
        "archive";
    } catch {}

    this.statsSource = ["live", "archive", "rtt"]
      .includes(source) ? source : "archive";

    const section = document.createElement("div");

    section.innerHTML = `
      <div class="row" style="align-items:center">
        <span>Источник статистики</span>

        <select id="source_select"
                style="padding:10px;
                       border-radius:8px;
                       background:var(--secondary-background-color);
                       color:var(--primary-text-color)">
          <option value="live">Текущие трассировки</option>
          <option value="archive">Архив версии</option>
          <option value="rtt">Последний RTT-тест</option>
        </select>
      </div>

      <div class="muted" id="source_info"
           style="padding-top:8px"></div>
    `;

    const card = this.shadowRoot.querySelector("ha-card");
    card.insertBefore(section, card.querySelector(".grid"));

    this.$("source_select").value = this.statsSource;

    this.$("source_select").onchange = e => {
      this.statsSource = e.target.value;

      try {
        localStorage.setItem(
          this.sourceKey, this.statsSource
        );
      } catch {}

      this.renderSelectedStats();
    };

    this.$("export").textContent =
      "Экспорт текущих трассировок";

    this.put(
      "subtitle",
      this.config.name +
      " • Monitor 1.7.1 RC1 • Blueprint " +
      this.config.release
    );

    this.renderSelectedStats();
    nspStartLocale(this);
  }

  latestRTT() {
    return (this.rttSessions || []).filter(s =>
      s.status === "finished" &&
      s.version === this.config.release &&
      Number.isFinite(Date.parse(s.started)) &&
      Number.isFinite(Date.parse(s.finished))
    ).sort((a, b) =>
      Date.parse(a.finished) - Date.parse(b.finished)
    ).at(-1);
  }

  statsRows(mode) {
    const live = this.report || [];

    const archive = (this.archiveRows || []).filter(
      r => r.version === this.config.release
    );

    if (mode === "live") return live;

    if (mode === "archive") return archive;

    if (mode === "rtt") {
      const session = this.latestRTT();

      if (!session) return [];

      const start = Date.parse(session.started);
      const end = Date.parse(session.finished);

      const map = new Map();

      for (const row of [...archive, ...live]) {
        const time = Date.parse(row.start);

        if (
          row.event === "page_changed" &&
          time >= start &&
          time <= end
        ) {
          map.set(row.run_id, row);
        }
      }

      return [...map.values()].sort((a, b) =>
        Date.parse(a.start) - Date.parse(b.start)
      );
    }

    return live;
  }

  renderSelectedStats() {
    if (!this.$("source_select")) return;

    const rows = this.statsRows(this.statsSource);
    const original = this.report;

    // Change the display source without changing
    // the live trace cache or importing data again.
    try {
      this.report = rows;

      NSPanelPerformance.prototype.renderStats.call(this);

      NSPanelPerformanceV11.prototype
        .renderComparison.call(this);

    } finally {
      this.report = original;
    }

    const names = {
      live: "Текущие трассировки",
      archive: "Архив Blueprint " + this.config.release,
      rtt: "Трассировки за время последнего RTT-теста"
    };

    let message =
      names[this.statsSource] +
      " • Записей: " + rows.length;

    if (this.statsSource === "archive") {
      message += " • Только значимые события";
    }

    if (this.statsSource === "rtt") {
      const session = this.latestRTT();

      message += session
        ? " • " + new Date(session.started).toLocaleString()
        : " • Нет завершённого теста";
    }

    const api = nspApiTotals(rows);

    message +=
      " • В трассировках: " + api.observed +
      " • Восстановлено: " + api.inferred;

    if (api.old) {
      message += " • Старых записей: " + api.old;
    }

    if (api.limited) {
      message +=
        " • Возможные пропуски: " + api.limited;
    }

    this.put("source_info", message);
  }

  renderStats() {
    super.renderStats();
    this.renderSelectedStats();
  }

  async importArchive(file) {
    await super.importArchive(file);
    this.renderSelectedStats();
  }

  renderRTT(session) {
    super.renderRTT(session);
    this.renderSelectedStats();
  }
}


class NSPanelPerformanceV15 extends NSPanelPerformanceV14 {

  static getStubConfig() {
    return {
      language: "auto",
      release: "",
      allow_rtt: true
    };
  }

  static getConfigForm() {
    return {
      schema: [
        {
          name: "device_ids",
          required: false,
          selector: {
            device: {
              multiple: true,
              filter: [
                {integration: "esphome"}
              ]
            }
          }
        },
        {
          name: "release",
          required: false,
          selector: {text: {}}
        },
        {
          name: "language",
          selector: {
            select: {
              options: [
                {value: "auto", label: "Auto"},
                {value: "ru", label: "Русский"},
                {value: "en", label: "English"}
              ]
            }
          }
        },
        {
          name: "allow_rtt",
          selector: {boolean: {}}
        }
      ],

      computeLabel: field => ({
        device_ids: "NSPanel devices (optional)",
        release: "Blueprint version (optional)",
        language: "Language",
        allow_rtt: "Enable RTT tests"
      })[field.name],

      computeHelper: field => ({
        device_ids: "Leave empty to discover all compatible panels.",
        release: "Leave empty for automatic detection",
        allow_rtt: "RTT tests switch display pages."
      })[field.name],

      assertConfig: config => {
        if (config.panels?.length) {
          throw new Error(
            "Advanced panel profiles require YAML mode"
          );
        }
      }
    };
  }


  connectedCallback() {
    nspStartLocale(this);
  }

  disconnectedCallback() {
    nspStopLocale(this);
  }


  build() {
    super.build();

    const title = this.shadowRoot.querySelector("h2");

    if (title) {
      title.textContent = "NSPanel Performance Monitor 1.7.1 RC1";
    }

    nspStartLocale(this);
  }

  selectPanel(id) {
    const p = this.profiles.find(
      row => row.panel_device_id === id
    );

    if (!p) return;

    if (this.child?.testRunning ||
        this.child?.rttBusy ||
        this.child?.scriptsActive()) {

      this.$("panel_select").value = this.selectedId;

      this.put("scan_status", "Сначала заверши тест");
      return;
    }

    this.selectedId = id;

    const child = document.createElement(
      "nspanel-performance-monitor-panel"
    );

    child.setConfig({
      ...p,
      language: p.language || this.config.language || "auto",
      rtt_cycles: Number(this.$("cycles").value)
    });

    child.onRTTUpdate = () => this.renderComparison();

    this.child = child;

    this.$("panel_container").replaceChildren(child);

    if (this._hass) child.hass = this._hass;

    this.renderComparison();
  }
}


if (!customElements.get("nspanel-performance-monitor-panel")) {
  customElements.define(
    "nspanel-performance-monitor-panel",
    NSPanelPerformanceV15Panel
  );
}

if (!customElements.get("nspanel-performance-monitor")) {
  customElements.define(
    "nspanel-performance-monitor",
    NSPanelPerformanceV15
  );
}


if (!customElements.get("h47e-nspanel-performance-v15")) {
  customElements.define(
    "h47e-nspanel-performance-v15",
    class extends NSPanelPerformanceV15 {}
  );
}


if (typeof window !== "undefined") {
  window.customCards = window.customCards || [];

  if (!window.customCards.some(
    card => card.type === "nspanel-performance-monitor"
  )) {
    window.customCards.push({
      type: "nspanel-performance-monitor",
      name: "NSPanel Performance Monitor",
      description: "Automatic NSPanel discovery and diagnostics",
      preview: false,
      documentationURL:
        "https://github.com/h47e/nspanel-performance-monitor"
    });
  }
}
