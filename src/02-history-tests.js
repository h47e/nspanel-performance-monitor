class NSPanelPerformanceV11 extends NSPanelPerformance {

  build() {
    super.build();

    this.testRunning = false;
    this.historyBusy = false;
    this.lastHistory = 0;
    this.baseline = null;

    this.storageKey =
      nspStorageKey("nspanel-performance-baseline-" + this.config.item_id);

    try {
      this.baseline = JSON.parse(
        localStorage.getItem(this.storageKey)
      );
    } catch {}

    const style = document.createElement("style");

    style.textContent = `
      ha-card {
        max-width: 1440px;
        margin: 0 auto;
        padding: 22px;
      }

      .grid {
        grid-template-columns: repeat(
          4, minmax(0, 1fr)
        );
      }

      .metric {
        min-width: 0;
        border: 1px solid var(--divider-color);
      }

      .value {
        font-size: 24px;
        overflow-wrap: anywhere;
      }

      .columns {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 16px;
      }

      .section {
        padding: 16px;
        border: 1px solid var(--divider-color);
        border-radius: 14px;
        min-width: 0;
        margin-bottom: 12px;
      }

      .section h3 {
        margin-top: 0;
      }

      .history-chart {
        width: 100%;
        height: 85px;
        display: block;
      }

      .history-row {
        margin: 16px 0;
      }

      table {
        width: 100%;
        border-collapse: collapse;
        font-size: 14px;
      }

      td, th {
        padding: 10px 6px;
        text-align: right;
        border-bottom: 1px solid var(--divider-color);
      }

      td:first-child, th:first-child {
        text-align: left;
      }

      progress {
        width: 100%;
        accent-color: var(--primary-color);
        margin: 12px 0;
      }

      .buttons {
        margin-top: 10px;
      }

      @media(max-width: 800px) {
        .columns {
          grid-template-columns: 1fr;
        }

        .grid {
          grid-template-columns: repeat(2, minmax(0, 1fr));
        }

        ha-card {
          padding: 12px;
        }
      }
    `;

    this.shadowRoot.append(style);

    const card = this.shadowRoot.querySelector("ha-card");
    const headings = [...card.querySelectorAll("h3")];

    const columns = document.createElement("div");
    columns.className = "columns";

    const left = document.createElement("div");
    left.className = "section";

    const right = document.createElement("div");
    right.className = "section";

    card.insertBefore(columns, headings[0]);

    columns.append(left, right);

    left.append(headings[0], this.$("pages"));
    right.append(headings[1]);

    let node = columns.nextElementSibling;

    while (node && node !== headings[2]) {
      const next = node.nextElementSibling;
      right.append(node);
      node = next;
    }

    const extra = document.createElement("div");

    extra.innerHTML = `
      <div class="columns">
        <div class="section">
          <h3>Сравнение версий</h3>

          <div class="muted" id="baseline_info">
            Эталон не выбран
          </div>

          <div id="comparison"></div>

          <div class="buttons">
            <button id="save_baseline">
              Сохранить эталон
            </button>
            <button id="import_baseline">
              Импорт JSON
            </button>
          </div>

          <input type="file" id="baseline_file"
                 accept=".json,application/json" hidden>
        </div>

        <div class="section">
          <h3>История ESP32 за 24 часа</h3>
          <div id="history_graphs"></div>
          <div class="muted" id="history_status">
            Загрузка истории...
          </div>
        </div>
      </div>

      <div class="section">
        <h3>Полный тест производительности</h3>
        <button id="full_test" style="width:100%">
          Запустить полный тест
        </button>
        <progress id="test_progress" max="2" value="0">
        </progress>
        <div id="test_status" class="muted">
          Тест не запущен
        </div>
      </div>
    `;

    card.insertBefore(extra, headings[2]);

    this.$("full_test").onclick = () => {
      if (nspConfirm(this,
        "Полный тест переключает страницы панели " +
        "и освещение. Продолжить?"
      )) this.runTests(["pages", "buttons"]);
    };

    this.$("save_baseline").onclick = () =>
      this.saveBaseline(this.config.release, this.report);

    this.$("import_baseline").onclick = () =>
      this.$("baseline_file").click();

    this.$("baseline_file").onchange = e =>
      this.importBaseline(e.target.files[0]);

    this.put(
      "subtitle",
      "NSPanel • Monitor 1.1 • Blueprint " +
      this.config.release
    );

    this.updateDiagnostics();
    this.renderComparison();
  }

  updateDiagnostics() {
    super.updateDiagnostics();

    if (!this._hass) return;

    for (const key of ["heap", "block"]) {
      const el = this.$("diag_" + key);
      const n = parseFloat(el?.textContent);

      if (Number.isFinite(n)) {
        el.textContent = (n / 1024).toFixed(1) + " КиБ";
      }
    }

    const el = this.$("diag_uptime");
    const seconds = parseFloat(el?.textContent);

    if (Number.isFinite(seconds)) {
      const days = Math.floor(seconds / 86400);
      const hours = Math.floor(seconds % 86400 / 3600);
      const mins = Math.floor(seconds % 3600 / 60);

      el.textContent =
        (days ? days + " д. " : "") +
        hours + " ч. " + mins + " мин.";
    }

    this.updateTestButtons();
  }

  async refresh() {
    if (this.busy) return;

    await super.refresh();

    if (Date.now() - this.lastHistory > 60000) {
      await this.loadHistory();
    }
  }

  renderStats() {
    super.renderStats();
    this.renderComparison();
  }

  summarize(rows) {
    const groups = [
      ["Главная", ["home", "home_simple"]],
      ["Устройства 4", ["buttonpage04"]],
      ["Датчики 1", ["entitypage01"]],
      ["Датчики 2", ["entitypage02"]],
      ["Погода", ["weather01"]]
    ];

    return groups.map(([name, pages]) => {
      const data = rows.filter(r =>
        r.status === "finished" &&
        !r.errors &&
        r.event === "page_changed" &&
        pages.includes(r.page) &&
        Number.isFinite(r.duration_ms)
      );

      return {
        name,
        count: data.length,
        average: data.length
          ? data.reduce((s, r) => s + r.duration_ms, 0) /
            data.length
          : null
      };
    });
  }

  saveBaseline(version, rows) {
    if (!Array.isArray(rows) || !rows.length) {
      this.put("notice", "Нет данных для эталона");
      return;
    }

    this.baseline = {
      version: String(version),
      saved: new Date().toISOString(),
      metrics: this.summarize(rows)
    };

    try {
      localStorage.setItem(
        this.storageKey,
        JSON.stringify(this.baseline)
      );

      this.put("notice", "Эталон сохранён: " + version);
    } catch {
      this.put("notice", "Эталон сохранён только в памяти");
    }

    this.renderComparison();
  }

  async importBaseline(file) {
    if (!file) return;

    try {
      const rows = JSON.parse(await file.text());

      if (!Array.isArray(rows) ||
          !rows.some(r => r?.event === "page_changed")) {
        throw new Error("Неверный формат отчёта");
      }

      const version =
        file.name.match(/\d+\.\d+\.\d+/)?.[0] ||
        "Импорт";

      this.saveBaseline(
        version,
        rows.filter(r => r && typeof r === "object")
      );
    } catch (error) {
      this.put("notice", "Ошибка импорта: " + error.message);
    }

    this.$("baseline_file").value = "";
  }

  renderComparison() {
    const target = this.$("comparison");

    if (!target) return;

    target.replaceChildren();

    const current = this.summarize(this.report || []);

    const table = document.createElement("table");

    const addRow = (values, header = false) => {
      const tr = document.createElement("tr");

      for (const value of values) {
        const td = document.createElement(
          header ? "th" : "td"
        );

        td.textContent = value;
        tr.append(td);
      }

      table.append(tr);
    };

    const baseline = this.baseline;

    this.put(
      "baseline_info",
      baseline
        ? "Эталон: " + baseline.version
        : "Импортируй эталонный отчёт"
    );

    addRow([
      "Страница",
      baseline?.version || "Эталон",
      this.config.release,
      "Разница"
    ], true);

    for (const row of current) {
      const old = baseline?.metrics?.find(
        m => m.name === row.name
      );

      const a = old?.average;
      const b = row.average;

      const change =
        Number.isFinite(a) &&
        Number.isFinite(b) &&
        a > 0
          ? (b - a) / a * 100
          : null;

      addRow([
        row.name,
        Number.isFinite(a) ? a.toFixed(1) : "—",
        Number.isFinite(b) ? b.toFixed(1) : "—",
        change === null
          ? "—"
          : (change > 0 ? "+" : "") +
            change.toFixed(1) + "%"
      ]);
    }

    target.append(table);
  }

  async loadHistory() {
    if (!this._hass || !this.$("history_graphs") ||
        this.historyBusy) return;

    this.historyBusy = true;
    this.lastHistory = Date.now();

    const sensors = [
      [
        this.config.diagnostics?.heap ||
        "",
        "Свободная память", 1024, "КиБ"
      ],
      [
        this.config.diagnostics?.wifi ||
        "",
        "Wi-Fi RSSI", 1, "dBm"
      ],
      [
        this.config.diagnostics?.loop ||
        "",
        "Loop Time", 1, "мс"
      ]
    ].filter(([id]) =>
      id && this._hass.states[id]
    );

    if (!sensors.length) {
      this.$("history_graphs").replaceChildren();
      this.put("history_status",
        "Диагностические датчики не настроены");
      this.historyBusy = false;
      return;
    }

    try {
      const start = new Date(
        Date.now() - 86400000
      ).toISOString();

      const query = "history/period/" + start +
        "?filter_entity_id=" +
        encodeURIComponent(sensors.map(s => s[0]).join(",")) +
        "&minimal_response&no_attributes" +
        "&significant_changes_only=0";

      const history = await this._hass.callApi("GET", query);

      const target = this.$("history_graphs");
      target.replaceChildren();

      for (const [id, name, scale, unit] of sensors) {
        const states = history.find(
          list => list[0]?.entity_id === id
        ) || [];

        const points = states.map(s => ({
          value: parseFloat(s.state) / scale,
          time: Date.parse(s.last_updated || s.last_changed)
        })).filter(p =>
          Number.isFinite(p.value) &&
          Number.isFinite(p.time)
        ).sort((a, b) => a.time - b.time);

        this.drawHistory(target, name, points, unit);
      }

      this.put(
        "history_status",
        "История Home Assistant • Последние 24 часа"
      );

    } catch (error) {
      this.put("history_status",
        "История недоступна: " + error.message);
    } finally {
      this.historyBusy = false;
    }
  }

  drawHistory(target, name, points, unit) {
    const row = document.createElement("div");
    row.className = "history-row";

    const label = document.createElement("div");
    label.textContent = name;
    row.append(label);

    if (!points.length) {
      const empty = document.createElement("div");
      empty.className = "muted";
      empty.textContent = "Нет записей Recorder";
      row.append(empty);
      target.append(row);
      return;
    }

    let min = Infinity;
    let max = -Infinity;

    for (const point of points) {
      min = Math.min(min, point.value);
      max = Math.max(max, point.value);
    }

    const padding = max === min
      ? Math.max(Math.abs(min) * 0.01, 0.1)
      : 0;

    const low = min - padding;
    const high = max + padding;
    const range = high - low;

    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");

    const width = 520;
    const height = 160;
    const left = 52;
    const right = 12;
    const top = 18;
    const bottom = 132;

    const plotWidth = width - left - right;
    const plotHeight = bottom - top;

    const end = Date.now();
    const start = end - 86400000;

    svg.setAttribute(
      "viewBox",
      `0 0 ${width} ${height}`
    );

    svg.setAttribute("class", "history-chart");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", name);
    svg.style.height = "auto";

    function add(tag, attrs, value) {
      const element = document.createElementNS(ns, tag);

      for (const [key, val] of Object.entries(attrs)) {
        element.setAttribute(key, String(val));
      }

      if (value !== undefined) {
        element.textContent = String(value);
      }

      svg.append(element);
      return element;
    }

    for (let i = 0; i <= 4; i++) {
      const value = low + range * i / 4;
      const y = bottom - plotHeight * i / 4;

      add("line", {
        x1: left, x2: width - right,
        y1: y, y2: y,
        stroke: "currentColor",
        opacity: 0.12
      });

      add("text", {
        x: left - 6,
        y: y + 3,
        "text-anchor": "end",
        "font-size": 10,
        fill: "currentColor"
      }, value.toFixed(1));
    }

    for (let i = 0; i <= 4; i++) {
      const time = start + 86400000 * i / 4;
      const x = left + plotWidth * i / 4;

      add("line", {
        x1: x, x2: x,
        y1: top, y2: bottom,
        stroke: "currentColor",
        opacity: 0.08
      });

      add("text", {
        x,
        y: 149,
        "text-anchor": i === 0
          ? "start"
          : i === 4 ? "end" : "middle",
        "font-size": 10,
        fill: "currentColor"
      }, new Date(time).toLocaleTimeString(
        nspLanguage(this) === "ru" ? "ru-RU" : "en-GB",
        {
          hour: "2-digit",
          minute: "2-digit",
          hour12: false
        }
      ));
    }

    add("text", {
      x: 4,
      y: 10,
      "font-size": 10,
      fill: "currentColor"
    }, nspTranslate(this, unit));

    const coords = points.map(point => {
      const fraction = Math.max(
        0,
        Math.min(
          1,
          (point.time - start) / 86400000
        )
      );

      const x = left + fraction * plotWidth;

      const y = bottom -
        (point.value - low) / range * plotHeight;

      return x.toFixed(2) + "," + y.toFixed(2);
    }).join(" ");

    add("polyline", {
      points: coords,
      fill: "none",
      stroke: "var(--primary-color, #039be5)",
      "stroke-width": 1.5,
      "vector-effect": "non-scaling-stroke"
    });

    if (points.length === 1) {
      const [x, y] = coords.split(",");

      add("circle", {
        cx: x,
        cy: y,
        r: 3,
        fill: "var(--primary-color, #039be5)"
      });
    }

    row.append(svg);

    const stats = document.createElement("div");

    stats.className = "muted";
    stats.textContent =
      "Мин: " + min.toFixed(1) +
      " • Макс: " + max.toFixed(1) +
      " " + unit +
      " • Записей: " + points.length;

    row.append(stats);
    target.append(row);
  }

  scriptId(kind) {
    const name = kind === "pages"
      ? "NSPanel Performance Test"
      : "NSPanel Hardware Buttons Test";

    const configured = kind === "pages"
      ? this.config.page_test
      : this.config.button_test;

    return configured ||
      Object.values(this._hass?.states || {}).find(s =>
        s.entity_id.startsWith("script.") &&
        s.attributes.friendly_name === name
      )?.entity_id;
  }

  scriptsActive() {
    return ["pages", "buttons"].some(kind => {
      const id = this.scriptId(kind);
      return this._hass?.states[id]?.state === "on";
    });
  }

  updateTestButtons() {
    const disabled = this.testRunning || this.scriptsActive();

    for (const id of [
      "full_test", "test_pages", "test_buttons"
    ]) {
      const el = this.$(id);
      if (el) el.disabled = disabled;
    }
  }

  async runScript(name) {
    const kind = name === "NSPanel Performance Test"
      ? "pages" : "buttons";

    await this.runTests([kind]);
  }

  async runTests(kinds) {
    if (!this._hass || this.testRunning ||
        this.scriptsActive()) return;

    this.testRunning = true;
    this.updateTestButtons();

    const progress = this.$("test_progress");

    progress.max = kinds.length;
    progress.value = 0;

    try {
      for (const [index, kind] of kinds.entries()) {
        const id = this.scriptId(kind);

        if (!id || !this._hass.states[id]) {
          throw new Error("Скрипт не найден: " + kind);
        }

        if (this.scriptsActive()) {
          throw new Error("Другой тест уже запущен");
        }

        this.put(
          "test_status",
          "Этап " + (index + 1) + " из " + kinds.length +
          ": " + (kind === "pages"
            ? "Переключение страниц"
            : "Проверка индикаторов")
        );

        // Direct script service waits for completion.
        await this._hass.callService(
          "script", id.split(".")[1], {}
        );

        progress.value = index + 1;
      }

      this.put("test_status", "Все этапы завершены");
      await this.refresh();

    } catch (error) {
      this.put("test_status", "Ошибка: " + error.message);
    } finally {
      this.testRunning = false;
      this.updateTestButtons();
    }
  }
}

if (!customElements.get("nspanel-performance-v11")) {
  customElements.define(
    "nspanel-performance-v11",
    NSPanelPerformanceV11
  );
}
