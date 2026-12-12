
// Accept only a completed initialization of the selected panel.
function nspInitResult(raw, profile, parse) {
  const t = raw?.timestamp ? raw : raw?.trace;

  if (!t?.timestamp?.finish) return null;

  const steps = Object.values(t.trace || {}).flat();

  const event = steps.find(
    step => step.changed_variables?.trigger
  )?.changed_variables?.trigger?.event?.data;

  if (
    event?.type !== "boot" ||
    event.step !== "reload" ||
    event.device_id !== profile.panel_device_id
  ) return null;

  const calls = steps
    .map(step => step.result?.params)
    .filter(p => p?.domain === "esphome");

  const prefix = profile.panel_service_prefix;

  const endings = calls.filter(p =>
    p.service === prefix + "_api_subscribe_end"
  );

  if (endings.length !== 1) return null;

  const row = parse(raw);

  if (
    !row ||
    row.status !== "finished" ||
    row.errors ||
    !Number.isFinite(row.duration_ms) ||
    row.duration_ms < 0
  ) return null;

  const count = endings[0].service_data?.count;

  if (
    count === null ||
    count === undefined ||
    count === ""
  ) return null;

  const expected = Number(count);

  if (!Number.isSafeInteger(expected) || expected < 0)
    return null;

  const legacy = calls.filter(p =>
    p.service === prefix + "_api_subscribe"
  ).length;

  const batch = calls.filter(p =>
    p.service === prefix + "_api_subscribe_batch"
  ).length;

  return {
    row,
    expected,
    mode: batch && legacy ? "mixed" :
      batch ? "batch" : legacy ? "legacy" : "none",
    batch
  };
}

class NSPanelPerformanceV15Panel extends NSPanelPerformanceV14Panel {

  connectedCallback() {
    super.connectedCallback();
    this.resumeOverviewObserver?.();
    nspStartLocale(this);
  }

  disconnectedCallback() {
    this.overviewObserver?.disconnect();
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
      " • Monitor 1.8.1 RC3 • Blueprint " +
      this.config.release
    );

    this.buildInitTest();
    nspBuildBenchmark(this);
    nspBuildBenchmarkArchive(this);
    nspBuildNavigation(this);
    nspCompactLayout(this);
    nspBuildArchiveNavigation(this);
    nspBuildGroupedOverview(this);
    nspFinalLayout(this);
    this.renderSelectedStats();
    nspStartLocale(this);
  }


  initAvailable() {
    const prefix = this.config?.panel_service_prefix;

    return Boolean(
      prefix &&
      this.config.panel_device_id &&
      this.config.item_id &&
      this.validVersion(this.config.release) &&
      this.config.allow_rtt !== false &&
      this._hass?.services?.esphome?.[
        prefix + "_component_val"
      ]
    );
  }

  updateTestButtons() {
    super.updateTestButtons();

    nspUpdateBenchmarkButtons(this);


    const button = this.$("init_start");

    if (button) {
      button.disabled =
        !this.initAvailable() ||
        this.initBusy ||
        this.testRunning ||
        this.rttBusy ||
        this.scriptsActive();
    }
  }

  initStorageKey() {
    return "nspanel-performance-init-v1-" +
      this.config.item_id + "-" +
      this.config.release;
  }

  buildInitTest() {
    const section = document.createElement("div");
    section.className = "section";

    section.innerHTML = `
      <h3>Тест инициализации</h3>

      <div class="grid">
        <div class="metric">
          <div class="muted">Время обработки</div>
          <div class="value" id="init_duration">—</div>
        </div>

        <div class="metric">
          <div class="muted">Подписок</div>
          <div class="value" id="init_bindings">—</div>
        </div>

        <div class="metric">
          <div class="muted">Вызовы ESPHome</div>
          <div class="value" id="init_calls">—</div>
        </div>

        <div class="metric">
          <div class="muted">Ошибки</div>
          <div class="value" id="init_errors">—</div>
        </div>
      </div>

      <button id="init_start" style="width:100%">
        Запустить тест инициализации
      </button>

      <div class="muted" id="init_details"
           style="padding-top:10px"></div>

      <div class="muted" id="init_status"
           style="padding-top:8px">
        Тест не запущен
      </div>

      <div id="init_profile"
           style="padding-top:12px"
           hidden></div>

      <div id="init_benchmark"
           style="padding-top:16px"></div>

      <div id="benchmark_archive"
           style="padding-top:16px"></div>
    `;

    const card = this.shadowRoot.querySelector("ha-card");

    const controls = this.$("test_pages")
      ?.closest(".buttons");

    if (controls) controls.after(section);
    else card.append(section);

    this.$("init_start").onclick =
      () => this.runInitTest();

    this.lastInitProfile =
      nspLoadInitProfile(this.config);

    if (this.lastInitProfile) {
      nspRenderInitProfile(
        this, this.lastInitProfile
      );
    }

    try {
      const result = JSON.parse(
        localStorage.getItem(this.initStorageKey())
      );

      if (
        result?.version === this.config.release &&
        Number.isFinite(result.duration_ms)
      ) {
        this.renderInitResult(result);
        this.put("init_status", "Последний тест");
      }
    } catch {}

    this.updateTestButtons();
  }

  renderInitResult(r) {
    this.put("init_duration",
      (r.duration_ms / 1000).toFixed(3) + " с"
    );

    this.put("init_bindings", r.expected);

    this.put("init_calls",
      r.inferred ? "≈" + r.estimated :
      r.limited ? "≥" + r.observed :
      r.observed
    );

    this.put("init_errors", r.errors);

    const modes = {
      batch: "Пакетный API",
      legacy: "Обычный API",
      mixed: "Смешанный режим",
      none: "Нет подписок"
    };

    this.put(
      "init_details",
      "Blueprint " + r.version +
      " • " + (modes[r.mode] || "—") +
      " • В трассировках: " + r.observed +
      " • Восстановлено: " + r.inferred +
      " • " + new Date(r.start).toLocaleString()
    );
  }

  async runInitTest(seriesToken = null) {
    const inSeries =
      seriesToken !== null &&
      seriesToken === this.initSeriesToken;

    if (seriesToken !== null && !inSeries)
      return;

    if (this.initSeriesToken && !inSeries)
      return;

    if (
      !this.initAvailable() ||
      this.initBusy ||
      (this.testRunning && !inSeries) ||
      this.rttBusy ||
      this.scriptsActive()
    ) return;

    if (!inSeries && !nspConfirm(this,
      "Панель повторно запросит настройки. Продолжить?"
    )) return;

    this.initBusy = true;
    this.testRunning = true;
    this.updateTestButtons();

    const profile = this.config;
    const ha = this._hass;

    const profiler = new NSPanelInitProfiler(
      profile.panel_service_prefix
    );

    this.lastInitProfile = null;
    this.initProfileError = null;

    nspRenderInitProfile(this, null);

    const base = {
      domain: "automation",
      item_id: profile.item_id
    };

    const getList = () => ha.callWS({
      type: "trace/list",
      ...base
    });

    try {
      this.put("init_status",
        "Подготовка теста инициализации"
      );

      const previous = new Set(
        (await getList()).map(r => r.run_id)
      );

      if (!this.isConnected || this.config !== profile)
        return;

      try {
        await profiler.start(ha);
      } catch (error) {
        this.initProfileError = error.message;
      }

      if (!this.isConnected || this.config !== profile)
        return;

      await ha.callService(
        "esphome",
        profile.panel_service_prefix + "_component_val",
        {
          page: "mem",
          id: "settings_stale",
          val: 1
        }
      );

      const deadline = Date.now() + 60000;

      this.put("init_status",
        "Ожидание инициализации панели"
      );

      while (Date.now() < deadline) {
        await this.sleep(500);

        if (!this.isConnected ||
            this.config !== profile) return;

        const list = await getList();

        for (const entry of list) {
          if (previous.has(entry.run_id)) continue;

          let raw;

          try {
            raw = await ha.callWS({
              type: "trace/get",
              ...base,
              run_id: entry.run_id
            });
          } catch {
            continue;
          }

          if (!this.isConnected ||
              this.config !== profile) return;

          const captured = nspInitResult(
            raw,
            profile,
            value => this.parseTrace(value)
          );

          if (!captured) {
            const trace = raw.timestamp ? raw : raw.trace;

            if (trace?.timestamp?.finish) {
              previous.add(entry.run_id);
            }

            continue;
          }

          const row = captured.row;

          const result = {
            version: profile.release,
            start: row.start,
            run_id: row.run_id,
            duration_ms: row.duration_ms,
            expected: captured.expected,
            mode: captured.mode,
            batch: captured.batch,
            observed: row.api_calls,
            inferred: row.api_calls_inferred,
            estimated: row.api_calls_estimated,
            limited: row.api_trace_limited,
            errors: row.errors
          };

          this.renderInitResult(result);

          let saved = true;

          try {
            localStorage.setItem(
              this.initStorageKey(),
              JSON.stringify(result)
            );
          } catch {
            saved = false;
          }

          const archived = this.normalizeArchiveRow(
            row, profile.release
          );

          if (archived) {
            this.mergeArchive([archived]);
            this.renderSelectedStats();
          }

          this.put(
            "init_status",
            saved
              ? "Тест инициализации завершён"
              : "Тест завершён. Ошибка сохранения"
          );

          return result;
        }
      }

      this.put("init_status",
        "Трассировка инициализации не найдена"
      );

    } catch (error) {
      this.put("init_status",
        "Ошибка API: " + error.message
      );
    } finally {
      try {
        await profiler.stop();
      } catch (error) {
        this.initProfileError = error.message;
      }

      this.lastInitProfile = {
        ...profiler.result(),
        blueprint: profile.release,
        monitor: "1.8.1-rc.3",
        capture_error: this.initProfileError
      };

      try {
        if (this.isConnected && this.config === profile) {
          this.lastInitProfile.saved =
            nspSaveInitProfile(
              profile, this.lastInitProfile
            );

          nspRenderInitProfile(
            this, this.lastInitProfile
          );
        }
      } catch (error) {
        console.warn(
          "[NSPanel Profiler UI]", error
        );
      }

      console.info(
        "[NSPanel Init Profiler]",
        this.lastInitProfile.status,
        this.lastInitProfile.summary
      );

      console.table(
        this.lastInitProfile.calls.map(c => ({
          n: c.sequence,
          service: c.service,
          component: c.service_data?.id ||
            c.service_data?.ids?.join(", ") || "",
          delta_ms: c.delta_ms,
          elapsed_ms: c.elapsed_ms
        }))
      );

      this.initBusy = false;
      this.testRunning = inSeries;
      this.updateTestButtons();
    }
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
      title.textContent = "NSPanel Performance Monitor 1.8.1 RC3";
    }

    nspBuildLanguageSelector(this);
    nspCompactHeader(this);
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

    nspBuildRTTCycles(this, child);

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
