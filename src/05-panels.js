class NSPanelPerformanceV14Panel extends NSPanelPerformanceV13 {

  build() {
    super.build();

    this.put(
      "subtitle",
      this.config.name +
      " • Monitor 1.4 • Blueprint " +
      this.config.release
    );

    this.updateTestButtons();
  }

  scriptId(kind) {
    const id = kind === "pages"
      ? this.config.page_test
      : this.config.button_test;

    if (id) {
      return /^script\.[a-z0-9_]+$/.test(id)
        ? id : undefined;
    }

    const name = kind === "pages"
      ? this.config.page_test_name
      : this.config.button_test_name;

    if (!name) return undefined;

    const matches = Object.values(
      this._hass?.states || {}
    ).filter(s =>
      s.entity_id.startsWith("script.") &&
      s.attributes.friendly_name === name
    );

    return matches.length === 1
      ? matches[0].entity_id
      : undefined;
  }

  updateTestButtons() {
    super.updateTestButtons();

    const rtt = this.$("rtt_start");

    if (rtt && (
      this.config.allow_rtt === false ||
      !this.config.panel_service_prefix ||
      !this.config.diagnostics?.page
    )) {
      rtt.disabled = true;
    }

    const available = kind => {
      const id = this.scriptId(kind);
      const state = this._hass?.states[id]?.state;
      return state === "on" || state === "off";
    };

    for (const [id, kinds] of [
      ["test_pages", ["pages"]],
      ["test_buttons", ["buttons"]],
      ["full_test", ["pages", "buttons"]]
    ]) {
      const el = this.$(id);

      if (el) {
        el.disabled =
          el.disabled ||
          !(
            kinds.every(available) ||
            (id === "test_pages" &&
             this.builtinPagesAvailable())
          );
      }
    }
  }

  builtinPagesAvailable() {
    const prefix = this.config.panel_service_prefix;
    const services = this._hass?.services?.esphome || {};
    const page = this._hass?.states?.[
      this.config.diagnostics?.page
    ]?.state;

    return Boolean(
      this.config.allow_rtt !== false &&
      !this.config.page_test &&
      !this.config.page_test_name &&
      this.config.panel_device_id &&
      prefix &&
      services[prefix + "_component_text_list"] &&
      services[prefix + "_component_val"] &&
      page &&
      !["unknown", "unavailable"].includes(page)
    );
  }

  async runRTT() {
    const prefix = this.config.panel_service_prefix;
    const services = this._hass?.services?.esphome || {};

    if (
      this.config.allow_rtt === false ||
      !prefix ||
      !this.config.panel_device_id ||
      !this.config.diagnostics?.page
    ) {
      this.put("rtt_status",
        "Сначала настрой панель в YAML");
      return;
    }

    if (
      !services[prefix + "_component_text_list"] ||
      !services[prefix + "_component_val"]
    ) {
      this.put("rtt_status",
        "Сервисы ESPHome недоступны");
      return;
    }

    await super.runRTT();
  }

  async runTests(kinds) {
    if (
      kinds.length === 1 &&
      kinds[0] === "pages" &&
      this.builtinPagesAvailable()
    ) {
      if (
        this.testRunning ||
        this.rttBusy ||
        this.scriptsActive()
      ) return;

      if (!nspConfirm(this,
        "Панель будет переключать страницы. " +
        "Во время теста не пользуйся экраном."
      )) return;

      this.put("test_status",
        "Результаты в разделе RTT");

      await this.runRTT();
      return;
    }

    for (const kind of kinds) {
      if (!this.scriptId(kind)) {
        this.put(
          "test_status",
          "Для этой панели не настроен тест: " + kind
        );
        return;
      }
    }

    await super.runTests(kinds);
  }

  renderRTT(session) {
    super.renderRTT(session);

    if (this.onRTTUpdate) {
      this.onRTTUpdate();
    }
  }
}


class NSPanelPerformanceV14 extends HTMLElement {

  constructor() {
    super();
    this.attachShadow({mode: "open"});
    this.profiles = [];
    this.scanning = false;
    this.scanned = false;
  }

  setConfig(config) {
    if (config.panels !== undefined &&
        !Array.isArray(config.panels)) {
      throw new Error("panels must be an array");
    }

    if (
      config.device_ids !== undefined &&
      (
        !Array.isArray(config.device_ids) ||
        config.device_ids.some(
          id => typeof id !== "string" || !id.trim()
        )
      )
    ) {
      throw new Error("device_ids must be an array of device IDs");
    }

    this.config = config;

    this.profiles = (config.panels || []).map(p => ({
      refresh_seconds: 30,
      trace_limit: 50,
      release: config.release,
      ...p
    }));

    const ids = new Set();
    const automations = new Set();
    const prefixes = new Set();

    for (const p of this.profiles) {
      if (
        !p.name ||
        !p.panel_device_id ||
        !p.item_id ||
        !p.automation ||
        !p.diagnostics?.page ||
        !/^[a-z0-9_]+$/.test(p.panel_service_prefix || "") ||
        !/^\d+\.\d+\.\d+$/.test(p.release || "") ||
        !Number.isFinite(Date.parse(p.since))
      ) {
        throw new Error(
          "Неполная конфигурация панели: " +
          (p.name || "NSPanel")
        );
      }

      if (
        ids.has(p.panel_device_id) ||
        automations.has(String(p.item_id)) ||
        prefixes.has(p.panel_service_prefix)
      ) {
        throw new Error("Повторная конфигурация NSPanel");
      }

      ids.add(p.panel_device_id);
      automations.add(String(p.item_id));
      prefixes.add(p.panel_service_prefix);
    }

    this.scanned = false;
    this.selectedId = undefined;
    this.child = null;

    this.build();

    if (this._hass) this.discover();
  }

  set hass(hass) {
    this._hass = hass;

    if (this.child) {
      this.child.hass = hass;
    }

    if (this.config && !this.scanned && !this.scanning) {
      this.discover();
    }
  }

  getCardSize() {
    return 16;
  }

  $(id) {
    return this.shadowRoot.getElementById(id);
  }

  put(id, value) {
    const el = this.$(id);
    if (el) el.textContent = value;
  }

  build() {
    this.shadowRoot.innerHTML = `
      <style>
        ha-card {
          padding: 18px;
          max-width: 1440px;
          margin: 0 auto 12px;
        }

        h2 {
          margin: 0 0 12px;
          font-size: 22px;
        }

        .muted {
          color: var(--secondary-text-color);
          font-size: 12px;
          margin-top: 8px;
        }

        .controls {
          display: flex;
          flex-wrap: wrap;
          gap: 12px;
          align-items: end;
        }

        .field {
          flex: 1;
          min-width: 130px;
        }

        label {
          display: block;
          margin-bottom: 6px;
          color: var(--secondary-text-color);
        }

        select, button {
          box-sizing: border-box;
          padding: 12px;
          border: 1px solid var(--divider-color);
          border-radius: 10px;
          background: var(--secondary-background-color);
          color: var(--primary-text-color);
          font: inherit;
        }

        select {
          width: 100%;
        }

        button {
          cursor: pointer;
        }

        button:disabled {
          opacity: .5;
          cursor: default;
        }

        table {
          width: 100%;
          margin-top: 14px;
          border-collapse: collapse;
          font-size: 13px;
        }

        td, th {
          padding: 10px 6px;
          border-bottom: 1px solid var(--divider-color);
          text-align: right;
        }

        td:first-child, th:first-child {
          text-align: left;
        }

        #scan_status {
          overflow-wrap: anywhere;
          white-space: pre-line;
        }
      </style>

      <ha-card>
        <h2>NSPanel Performance Monitor 1.4</h2>

        <div class="controls">
          <div class="field">
            <label>Панель</label>
            <select id="panel_select"></select>
          </div>

          <div class="field">
            <label>Циклы RTT</label>

            <select id="cycles">
              <option value="3">3</option>
              <option value="5">5</option>
              <option value="10">10</option>
              <option value="20">20</option>
            </select>
          </div>

          <button id="discover">
            Найти панели
          </button>

          <button id="compare_refresh">
            Обновить сравнение
          </button>
        </div>

        <div class="muted" id="scan_status">
          Подготовка...
        </div>

        <div id="panel_comparison"></div>
      </ha-card>

      <div id="panel_container"></div>
    `;

    this.$("discover").onclick = () => this.discover();

    this.$("compare_refresh").onclick = () =>
      this.renderComparison();

    this.$("panel_select").onchange = e =>
      this.selectPanel(e.target.value);

    this.$("cycles").onchange = e => {
      if (this.child?.testRunning || this.child?.rttBusy) {
        e.target.value = this.child.config.rtt_cycles;
        this.put("scan_status", "Сначала заверши тест");
        return;
      }

      if (this.child) {
        this.child.config.rtt_cycles = Number(e.target.value);
      }
    };

    this.fillSelect();

    if (this.profiles.length) {
      this.selectPanel(this.profiles[0].panel_device_id);
    } else {
      this.put("scan_status", "Ожидание поиска панелей");
    }
  }

  fillSelect() {
    const select = this.$("panel_select");
    const selected = this.selectedId;

    select.replaceChildren();

    for (const p of this.profiles) {
      const option = document.createElement("option");

      option.value = p.panel_device_id;
      option.textContent = p.name;

      select.append(option);
    }

    select.value = selected ||
      this.profiles[0]?.panel_device_id || "";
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

      this.put("scan_status", "Сначала заверши текущий тест");

      return;
    }

    this.selectedId = id;

    const child = document.createElement(
      "nspanel-performance-v14-panel"
    );

    child.setConfig({
      ...p,
      rtt_cycles: Number(this.$("cycles").value)
    });

    child.onRTTUpdate = () => this.renderComparison();

    this.child = child;

    this.$("panel_container").replaceChildren(child);

    if (this._hass) child.hass = this._hass;

    this.renderComparison();
  }

  diagnosticEntities(entities, pageId) {
    const find = (suffix, originalName) =>
      entities.find(e =>
        !e.disabled_by &&
        (
          e.entity_id.endsWith(suffix) ||
          String(e.original_name || "").toLowerCase() ===
            originalName.toLowerCase()
        )
      )?.entity_id || "sensor.nspanel_monitor_not_available";

    return {
      heap: find("_free_heap", "Free Heap"),
      block: find("_largest_free_block", "Largest Free Block"),
      wifi: find("_wi_fi_rssi", "Wi-Fi RSSI"),
      loop: find("_loop_time", "Loop Time"),
      uptime: find("_uptime", "Uptime"),
      firmware: find("_version_firmware", "Version Firmware"),
      tft: find("_version_tft", "Version TFT"),
      page: pageId
    };
  }

  servicePrefix(device, pageId) {
    const services = this._hass.services?.esphome || {};

    const candidates = [
      pageId.replace(/^sensor\./, "")
        .replace(/_current_page$/, ""),
      String(device.name || "")
        .toLowerCase()
        .replace(/[^a-z0-9_]+/g, "_")
    ];

    const matches = [...new Set(candidates)].filter(prefix =>
      /^[a-z0-9_]+$/.test(prefix) &&
      services[prefix + "_component_text_list"] &&
      services[prefix + "_component_val"]
    );

    return matches.length === 1 ? matches[0] : undefined;
  }

  discoverySince(itemId, release) {
    const key =
      nspStorageKey("nspanel-discovery-since-" + itemId + "-" + release);

    const now = new Date().toISOString();

    try {
      const saved = localStorage.getItem(key);

      if (saved && Number.isFinite(Date.parse(saved))) {
        return saved;
      }

      localStorage.setItem(key, now);
    } catch {}

    return now;
  }

  matchesBlueprint(bp) {
    if (!bp || typeof bp.path !== "string") return false;

    if (this.config.blueprint_path) {
      return bp.path === this.config.blueprint_path;
    }

    return /(^|\/)nspanel_easy_blueprint\.ya?ml$/i.test(bp.path);
  }

  resolveBlueprintVersion(path, blueprints) {
    const configured = String(
      this.config.release || ""
    ).trim();

    const valid = /^\d+\.\d+\.\d+$/;

    if (valid.test(configured)) {
      return configured;
    }

    const entry = blueprints?.[path];

    const name = String(
      entry?.name ||
      entry?.metadata?.name ||
      ""
    );

    const match = name.match(
      /\((\d+\.\d+\.\d+)\)\s*$/
    );

    return match?.[1] || null;
  }

  matchesSelectedDevice(deviceId) {
    const ids = this.config.device_ids || [];

    return !ids.length || ids.includes(deviceId);
  }

  async relatedAutomations(blueprints, entities) {
    const ids = new Set();

    for (const path of Object.keys(blueprints)) {
      if (!this.matchesBlueprint({path})) continue;

      const related = await this._hass.callWS({
        type: "search/related",
        item_type: "automation_blueprint",
        item_id: path
      });

      const automations = related.automation || [];

      if (!Array.isArray(automations)) {
        throw new Error("Invalid related automation list");
      }

      for (const id of automations) {
        if (
          typeof id === "string" &&
          id.startsWith("automation.")
        ) {
          ids.add(id);
        }
      }
    }

    return [...ids].map(id =>
      entities.find(e => e.entity_id === id) ||
      {entity_id: id}
    ).filter(e => !e.disabled_by);
  }

  async discover() {
    if (!this._hass || !this.config || this.scanning) return;

    if (this.child?.testRunning || this.child?.rttBusy ||
        this.child?.scriptsActive()) {
      this.put("scan_status", "Поиск доступен после теста");
      return;
    }

    if (this.preview && !this.profiles.length) {
      this.scanned = true;
      this.put("scan_status",
        "Сохрани карточку для поиска панелей");
      return;
    }

    const activeConfig = this.config;

    this.scanning = true;
    this.scanned = true;

    this.$("discover").disabled = true;

    this.put("scan_status", "Чтение реестров Home Assistant...");

    try {
      const [devices, entities] = await Promise.all([
        this._hass.callWS({
          type: "config/device_registry/list"
        }),
        this._hass.callWS({
          type: "config/entity_registry/list"
        })
      ]);

      let blueprints = {};
      let areas = [];

      if (this.config !== activeConfig) return;

      const configured = new Set(
        this.profiles.map(p => p.panel_device_id)
      );

      const found = [];

      for (const d of devices) {
        if (configured.has(d.id)) continue;
        if (!this.matchesSelectedDevice(d.id)) continue;

        const related = entities.filter(e =>
          e.device_id === d.id &&
          e.platform === "esphome" &&
          !e.disabled_by
        );

        const page = related.find(e =>
          e.entity_id.endsWith("_current_page") ||
          String(e.original_name || "").toLowerCase() ===
            "current page"
        );

        if (!page) continue;

        const model = String(d.model || "");

        if (!/nspanel|esp32dev|wall.display/i.test(model)) {
          continue;
        }

        found.push({device: d, entities: related, page});
      }



      const bindings = new Map();

      let failed = 0;

      if (found.length) {
        this.put(
          "scan_status",
          "Новых устройств: " + found.length +
          " • Проверка автоматизаций..."
        );

        blueprints = await this._hass.callWS({
          type: "blueprint/list",
          domain: "automation"
        });

        const automations =
          await this.relatedAutomations(
            blueprints, entities
          );

        try {
          areas = await this._hass.callWS({
            type: "config/area_registry/list"
          });

          if (!Array.isArray(areas)) areas = [];
        } catch {
          areas = [];
        }

        if (this.config !== activeConfig) return;

        for (const e of automations) {
          const id = this._hass.states[e.entity_id]
            ?.attributes?.id || e.unique_id;

          if (!id) {
            failed++;
            continue;
          }

          try {
            const cfg = await this._hass.callApi(
              "GET",
              "config/automation/config/" +
              encodeURIComponent(id)
            );

            const bp = cfg.use_blueprint;

            if (!this.matchesBlueprint(bp)) {
              continue;
            }

            const deviceId = bp.input?.nspanel_name;

            if (typeof deviceId !== "string") continue;

            if (!bindings.has(deviceId)) {
              bindings.set(deviceId, []);
            }

            bindings.get(deviceId).push({
              item_id: String(id),
              automation: e.entity_id,
              blueprint_path: bp.path
            });

          } catch {
            failed++;
          }
        }
      }

      if (this.config !== activeConfig) return;

      let added = 0;
      const skipped = [];

      const prefixCounts = new Map();

      for (const candidate of found) {
        const prefix = this.servicePrefix(
          candidate.device,
          candidate.page.entity_id
        );

        if (prefix) {
          prefixCounts.set(
            prefix,
            (prefixCounts.get(prefix) || 0) + 1
          );
        }
      }

      for (const item of found) {
        const d = item.device;
        const area = areas.find(
          a => a.area_id === d.area_id
        );

        const name =
          d.name_by_user ||
          area?.name ||
          d.name ||
          d.id;

        const matches = bindings.get(d.id) || [];

        const prefix = this.servicePrefix(
          d, item.page.entity_id
        );

        if (
          failed > 0 ||
          matches.length !== 1 ||
          !prefix ||
          prefixCounts.get(prefix) !== 1 ||
          this.profiles.some(
            p => p.panel_service_prefix === prefix
          )
        ) {
          skipped.push(
            name + ": требуется ручная настройка"
          );
          continue;
        }

        const binding = matches[0];

        if (this.profiles.some(
          p => p.item_id === binding.item_id
        )) {
          skipped.push(
            name + ": повторный ID автоматизации"
          );
          continue;
        }

        const release = this.resolveBlueprintVersion(
          binding.blueprint_path,
          blueprints
        );

        if (!release) {
          skipped.push(
            name + ": версия Blueprint не определена"
          );
          continue;
        }

        this.profiles.push({
          ...binding,
          name,
          release,
          panel_device_id: d.id,
          panel_service_prefix: prefix,
          since: this.discoverySince(
            binding.item_id, release
          ),
          refresh_seconds: 30,
          trace_limit: 50,
          allow_rtt: this.config.allow_rtt !== false,
          diagnostics: this.diagnosticEntities(
            item.entities, item.page.entity_id
          )
        });

        added++;
      }

      this.fillSelect();

      if (!this.child && this.profiles.length) {
        this.selectPanel(this.profiles[0].panel_device_id);
      }

      this.renderComparison();

      this.put(
        "scan_status",
        "Панелей: " + this.profiles.length +
        " • Добавлено: " + added +
        " • Ошибок чтения конфигураций: " + failed +
        (!this.profiles.length
          ? " • Совместимые панели не найдены"
          : "") +
        (skipped.length ? "\n" + skipped.join("\n") : "")
      );

    } catch (error) {
      this.put(
        "scan_status",
        "Поиск недоступен: " + error.message
      );
    } finally {
      this.scanning = false;

      const button = this.$("discover");
      if (button) button.disabled = false;

      if (this.config !== activeConfig) {
        this.scanned = false;
        if (this.isConnected) this.discover();
      }
    }
  }

  renderComparison() {
    const target = this.$("panel_comparison");

    if (!target) return;

    target.replaceChildren();

    const table = document.createElement("table");

    const addRow = (values, header = false) => {
      const tr = document.createElement("tr");

      for (const v of values) {
        const cell = document.createElement(
          header ? "th" : "td"
        );

        cell.textContent = v;
        tr.append(cell);
      }

      table.append(tr);
    };

    addRow([
      "Панель", "Blueprint", "Замеров",
      "RTT сред.", "RTT макс."
    ], true);

    for (const p of this.profiles) {
      let sessions = [];

      try {
        sessions = JSON.parse(
          localStorage.getItem(
            nspStorageKey("nspanel-performance-rtt-" + p.item_id)
          ) || "[]"
        );
      } catch {}

      if (!Array.isArray(sessions)) sessions = [];

      const session = sessions.filter(s =>
        s.status === "finished" &&
        s.version === p.release
      ).at(-1);

      const values = (session?.samples || [])
        .filter(s =>
          s.status === "ok" &&
          Number.isFinite(s.rtt_ms)
        ).map(s => s.rtt_ms);

      const avg = values.length
        ? values.reduce((a, b) => a + b, 0) /
          values.length
        : null;

      addRow([
        p.name,
        p.release,
        values.length,
        avg === null ? "—" : avg.toFixed(1) + " мс",
        values.length
          ? Math.max(...values).toFixed(1) + " мс"
          : "—"
      ]);
    }

    target.append(table);

    const note = document.createElement("div");

    note.className = "muted";
    note.textContent =
      "Последний завершённый RTT-тест каждой панели";

    target.append(note);
  }
}

if (!customElements.get("nspanel-performance-v14-panel")) {
  customElements.define(
    "nspanel-performance-v14-panel",
    NSPanelPerformanceV14Panel
  );
}

if (!customElements.get("nspanel-performance-v14")) {
  customElements.define(
    "nspanel-performance-v14",
    NSPanelPerformanceV14
  );
}
