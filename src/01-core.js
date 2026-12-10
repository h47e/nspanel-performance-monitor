// Trace accounting: observed calls and conservative estimates.
function nspCountApiCalls(trace, calls, errors) {
  const nodes = Object.values(trace.trace || {})
    .filter(Array.isArray);

  const limited = nodes.some(node => node.length >= 20);

  const params = step => step.result?.params || {};
  const data = step => params(step).service_data || {};
  const service = step => String(params(step).service || "");

  let inferred = 0;

  if (trace.script_execution === "finished" &&
      trace.timestamp?.finish && !errors && !trace.error) {

    const endings = calls.filter(step =>
      service(step).endsWith("_api_subscribe_end")
    );

    for (const end of endings) {
      const prefix = service(end).slice(
        0, -"_api_subscribe_end".length
      );

      const pushId = data(end).push_id;
      const rawCount = data(end).count;

      if (typeof pushId !== "string" || !pushId) continue;

      if (typeof rawCount !== "number" &&
          !(typeof rawCount === "string" &&
            /^\d+$/.test(rawCount))) continue;

      const expected = Number(rawCount);

      if (!Number.isSafeInteger(expected) ||
          expected <= 20 || expected > 65535) continue;

      const samePush = step =>
        data(step).push_id === pushId;

      const matchingEnds = endings.filter(step =>
        service(step) === service(end) && samePush(step)
      );

      if (matchingEnds.length !== 1) continue;

      const legacy = calls.filter(step =>
        service(step) === prefix + "_api_subscribe" &&
        samePush(step)
      );

      const batch = calls.filter(step =>
        service(step) === prefix + "_api_subscribe_batch" &&
        samePush(step)
      );

      // Do not guess missing calls without evidence
      // of a saturated legacy trace node.
      if (batch.length || legacy.length !== 20) continue;

      const saturated = nodes.some(node =>
        node.length === 20 &&
        node.every(step => legacy.includes(step))
      );

      if (saturated) inferred += expected - legacy.length;
    }
  }

  return {
    api_count_schema: 1,
    api_calls_inferred: inferred,
    api_calls_estimated: calls.length + inferred,
    api_trace_limited: limited
  };
}

function nspApiArchiveFields(row) {
  const current = row.api_count_schema === 1;

  const inferred = current &&
    Number.isSafeInteger(row.api_calls_inferred) &&
    row.api_calls_inferred >= 0
      ? row.api_calls_inferred : 0;

  const observed = Number.isFinite(row.api_calls)
    ? Math.max(0, row.api_calls) : 0;

  return {
    api_count_schema: current ? 1 : 0,
    api_calls_inferred: inferred,
    api_calls_estimated: observed + inferred,
    api_trace_limited: !current ||
      row.api_trace_limited !== false
  };
}

function nspApiTotals(rows) {
  let observed = 0;
  let inferred = 0;
  let old = 0;
  let limited = 0;

  for (const row of rows) {
    const fields = nspApiArchiveFields(row);

    observed += Number.isFinite(row.api_calls)
      ? Math.max(0, row.api_calls) : 0;

    inferred += fields.api_calls_inferred;

    if (!fields.api_count_schema) old++;
    else if (fields.api_trace_limited) limited++;
  }

  const total = observed + inferred;

  return {
    observed, inferred, total, old, limited,
    label: inferred
      ? "≈" + total
      : old || limited ? "≥" + total : String(total)
  };
}

class NSPanelPerformance extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({mode: "open"});
    this.cache = new Map();
    this.report = [];
    this.busy = false;
  }

  setConfig(config) {
    this.config = {
      refresh_seconds: 30,
      trace_limit: 50,
      ...config
    };

    this.cache.clear();
    this.report = [];
    this.build();
  }

  set hass(hass) {
    const first = !this._hass;
    this._hass = hass;

    if (!this.config) return;

    this.updateDiagnostics();

    if (first && this.isConnected) this.refresh();
  }

  connectedCallback() {
    clearInterval(this.timer);

    this.timer = setInterval(() => {
      if (!document.hidden) this.refresh();
    }, (this.config?.refresh_seconds || 30) * 1000);

    if (this._hass) this.refresh();
  }

  disconnectedCallback() {
    clearInterval(this.timer);
  }

  getCardSize() {
    return 12;
  }

  build() {
    this.shadowRoot.innerHTML = `
      <style>
        ha-card {
          padding: 20px;
        }
        h2 {
          margin: 0 0 6px;
          font-size: 23px;
        }
        h3 {
          margin: 22px 0 12px;
          font-size: 16px;
        }
        .muted {
          color: var(--secondary-text-color);
          font-size: 12px;
        }
        .grid {
          display: grid;
          grid-template-columns: repeat(
            auto-fit, minmax(135px, 1fr)
          );
          gap: 10px;
          margin: 18px 0;
        }
        .metric {
          padding: 14px;
          border-radius: 12px;
          background: var(
            --secondary-background-color
          );
        }
        .value {
          font-size: 26px;
          font-weight: 600;
          margin-top: 8px;
        }
        .row {
          display: flex;
          justify-content: space-between;
          gap: 12px;
          padding: 10px 0;
          border-bottom: 1px solid
            var(--divider-color);
        }
        .bar {
          height: 7px;
          background: var(
            --secondary-background-color
          );
          border-radius: 8px;
          overflow: hidden;
          margin: 6px 0 10px;
        }
        .fill {
          height: 100%;
          background: #16a34a;
          border-radius: 8px;
        }
        .buttons {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 10px;
        }
        button {
          padding: 12px;
          border: 1px solid var(--divider-color);
          border-radius: 10px;
          background: var(--secondary-background-color);
          color: var(--primary-text-color);
          cursor: pointer;
          font: inherit;
        }
        button:hover {
          border-color: var(--primary-color);
        }
        button:disabled {
          opacity: .5;
          cursor: default;
        }
        #status {
          margin-top: 14px;
          overflow-wrap: anywhere;
        }
        #notice {
          margin: 10px 0;
          color: var(--secondary-text-color);
        }
      </style>

      <ha-card>
        <h2>NSPanel Performance Monitor</h2>
        <div class="muted" id="subtitle"></div>

        <div class="grid">
          ${[
            ["boot", "Инициализация"],
            ["home", "Главная"],
            ["entities", "Датчики"],
            ["weather", "Погода"],
            ["calls", "Вызовы ESPHome"],
            ["duplicates", "Отсечено дублей"],
            ["errors", "Ошибки"],
            ["traces", "Трассировки"]
          ].map(([id, label]) => `
            <div class="metric">
              <div class="muted">${label}</div>
              <div class="value" id="${id}">—</div>
            </div>
          `).join("")}
        </div>

        <h3>Производительность страниц</h3>
        <div id="pages"></div>

        <h3>Диагностика ESP32</h3>
        ${[
          ["heap", "Свободная память"],
          ["block", "Свободный блок памяти"],
          ["wifi", "Сигнал Wi-Fi"],
          ["loop", "Основной цикл"],
          ["uptime", "Время работы"],
          ["firmware", "Прошивка ESPHome"],
          ["tft", "Версия TFT"],
          ["page", "Текущая страница"]
        ].map(([id, label]) => `
          <div class="row">
            <span>${label}</span>
            <strong id="diag_${id}">—</strong>
          </div>
        `).join("")}

        <h3>Управление тестами</h3>
        <div class="buttons">
          <button id="test_pages">Тест страниц</button>
          <button id="test_buttons">Тест индикаторов</button>
          <button id="refresh">Обновить данные</button>
          <button id="export">Экспорт JSON</button>
        </div>

        <div id="notice"></div>
        <div class="muted" id="status">
          Подключение...
        </div>
      </ha-card>
    `;

    this.put(
      "subtitle",
      "NSPanel • Blueprint " + this.config.release
    );

    this.$("refresh").onclick = () => this.refresh();
    this.$("export").onclick = () => this.exportJSON();

    this.$("test_pages").onclick = () =>
      this.runScript(
        "NSPanel Performance Test",
        this.config.page_test
      );

    this.$("test_buttons").onclick = () => {
      if (!nspConfirm(this, "Тест будет переключать освещение. Запустить?")) {
        return;
      }

      this.runScript(
        "NSPanel Hardware Buttons Test",
        this.config.button_test
      );
    };

    this.updateDiagnostics();
  }

  $(id) {
    return this.shadowRoot.getElementById(id);
  }

  put(id, value) {
    const el = this.$(id);
    if (el) el.textContent = value;
  }

  updateDiagnostics() {
    if (!this._hass) return;

    const defaults = {};

    const entities = {
      ...defaults,
      ...this.config?.diagnostics
    };

    for (const [key, entity] of Object.entries(entities)) {
      const s = this._hass.states[entity];

      this.put(
        "diag_" + key,
        s ? [
          s.state,
          s.attributes.unit_of_measurement
        ].filter(Boolean).join(" ") : "—"
      );
    }
  }

  parseTrace(response) {
    const t = response.timestamp
      ? response
      : response.trace;

    if (!t?.timestamp) return null;

    const steps = Object.values(t.trace || {})
      .flat()
      .sort((a, b) =>
        String(a.timestamp).localeCompare(
          String(b.timestamp)
        )
      );

    const trigger = steps.find(
      s => s.changed_variables?.trigger
    )?.changed_variables?.trigger || {};

    const event = trigger.event?.data || {};

    const calls = steps.filter(
      s => s.result?.params?.domain === "esphome"
    );

    const errors = steps.filter(s => s.error).length;

    return {
      run_id: t.run_id,
      start: t.timestamp.start,
      trigger: trigger.id || "",
      event: event.type || "",
      page: event.page || "",
      entity: event.entity || trigger.entity_id || "",
      duration_ms: t.timestamp.finish
        ? Date.parse(t.timestamp.finish) -
          Date.parse(t.timestamp.start)
        : null,
      api_calls: calls.length,
      ...nspCountApiCalls(t, calls, errors),
      delay_ms: steps.reduce(
        (sum, s) => sum +
          (typeof s.result?.delay === "number"
            ? s.result.delay * 1000 : 0),
        0
      ),
      status: t.script_execution,
      last_step: t.last_step,
      errors: Math.max(errors, t.error ? 1 : 0),
      services: calls.map(s => s.result.params.service),
      timeline: steps.map(s => ({
        path: s.path,
        timestamp: s.timestamp,
        service: s.result?.params?.service,
        delay: s.result?.delay,
        error: Boolean(s.error)
      }))
    };
  }

  async refresh() {
    if (!this._hass || !this.config || this.busy) return;

    this.busy = true;
    if (this.$("refresh")) this.$("refresh").disabled = true;

    this.put("status", "Получение трассировок...");

    try {
      const base = {
        domain: "automation",
        item_id: this.config.item_id
      };

      const list = await this._hass.callWS({
        type: "trace/list",
        ...base
      });

      const entries = list
        .filter(e => e.timestamp?.start)
        .filter(e => !this.config.since ||
          Date.parse(e.timestamp.start) >=
          Date.parse(this.config.since)
        )
        .sort((a, b) =>
          Date.parse(b.timestamp.start) -
          Date.parse(a.timestamp.start)
        )
        .slice(0, this.config.trace_limit);

      const ids = new Set(entries.map(e => e.run_id));

      for (const id of this.cache.keys()) {
        if (!ids.has(id)) this.cache.delete(id);
      }

      let skipped = 0;

      for (const e of entries) {
        if (this.cache.has(e.run_id)) continue;

        try {
          const raw = await this._hass.callWS({
            type: "trace/get",
            ...base,
            run_id: e.run_id
          });

          const row = this.parseTrace(raw);

          if (row && row.duration_ms !== null) {
            this.cache.set(e.run_id, row);
          } else {
            skipped++;
          }
        } catch {
          skipped++;
        }
      }

      this.report = [...this.cache.values()].sort(
        (a, b) => Date.parse(a.start) - Date.parse(b.start)
      );

      this.renderStats();

      this.put(
        "status",
        "Обновлено: " +
        new Date().toLocaleTimeString() +
        " • Записей: " + this.report.length +
        " • Пропущено: " + skipped
      );

    } catch (error) {
      this.put(
        "status",
        "Ошибка API: " + (error.message || String(error))
      );
    } finally {
      this.busy = false;
      if (this.$("refresh")) this.$("refresh").disabled = false;
    }
  }

  renderStats() {
    const rows = this.report;

    const successful = rows.filter(
      r => r.status === "finished" && !r.errors
    );

    const avg = data => data.length
      ? data.reduce((s, r) => s + r.duration_ms, 0) /
        data.length
      : null;

    const ms = v => v === null
      ? "—"
      : v.toFixed(1) + " мс";

    const pageRows = names => successful.filter(
      r => r.event === "page_changed" &&
        names.includes(r.page)
    );

    const boot = successful.filter(
      r => r.event === "boot"
    ).at(-1);

    this.put(
      "boot",
      boot ? (boot.duration_ms / 1000).toFixed(2) + " с" : "—"
    );

    this.put("home", ms(avg(
      pageRows(["home", "home_simple"])
    )));

    this.put("entities", ms(avg(
      pageRows(["entitypage01"])
    )));

    this.put("weather", ms(avg(
      pageRows(["weather01"])
    )));

    this.put("traces", rows.length);

    this.put("calls", nspApiTotals(rows).label);

    this.put("errors", rows.reduce(
      (s, r) => s + r.errors, 0
    ));

    this.put("duplicates", rows.filter(r =>
      ["left_button_alt_state", "right_button_alt_state"]
        .includes(r.trigger) &&
      r.status === "failed_conditions" &&
      r.last_step === "condition/0" &&
      r.api_calls === 0
    ).length);

    const groups = [
      ["Главная", ["home", "home_simple"]],
      ["Устройства 4", ["buttonpage04"]],
      ["Датчики 1", ["entitypage01"]],
      ["Датчики 2", ["entitypage02"]],
      ["Погода", ["weather01"]]
    ].map(([name, pages]) => {
      const data = pageRows(pages);
      return {
        name,
        count: data.length,
        average: avg(data),
        calls: data.length
          ? data.reduce((s, r) => s + r.api_calls, 0) /
            data.length
          : null
      };
    });

    const max = Math.max(
      1, ...groups.map(g => g.average || 0)
    );

    this.$("pages").innerHTML = groups.map(g => `
      <div class="row">
        <span>${g.name}</span>
        <strong>${ms(g.average)}</strong>
      </div>
      <div class="bar">
        <div class="fill" style="width:${
          (g.average || 0) / max * 100
        }%"></div>
      </div>
      <div class="muted">
        Замеров: ${g.count} • Вызовов в трассировке: ${
          g.calls === null ? "—" : g.calls.toFixed(1)
        }
      </div>
    `).join("");
  }

  async runScript(name, configuredId) {
    if (!this._hass) return;

    const entity = configuredId ||
      Object.values(this._hass.states).find(s =>
        s.entity_id.startsWith("script.") &&
        s.attributes.friendly_name === name
      )?.entity_id;

    if (!entity || !this._hass.states[entity]) {
      this.put("notice", "Скрипт не найден: " + name);
      return;
    }

    if (this._hass.states[entity].state === "on") {
      this.put("notice", "Тест уже выполняется.");
      return;
    }

    try {
      await this._hass.callService(
        "script", "turn_on", {entity_id: entity}
      );

      this.put("notice", "Запущен: " + name);
    } catch (error) {
      this.put("notice", "Ошибка: " + error.message);
    }
  }

  exportJSON() {
    if (!this.report.length) {
      this.put("notice", "Нет данных для экспорта.");
      return;
    }

    const blob = new Blob(
      [JSON.stringify(this.report, null, 2)],
      {type: "application/json"}
    );

    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");

    a.href = url;
    a.download = "NSPanel-performance-" +
      this.config.release + ".json";

    a.click();

    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

if (!customElements.get("nspanel-performance")) {
  customElements.define(
    "nspanel-performance",
    NSPanelPerformance
  );
}
