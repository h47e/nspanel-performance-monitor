class NSPanelPerformanceV13 extends NSPanelPerformanceV12 {

  build() {
    super.build();

    this.rttBusy = false;
    this.rttPending = null;

    this.rttKey =
      nspStorageKey("nspanel-performance-rtt-" + this.config.item_id);

    try {
      this.rttSessions = JSON.parse(
        localStorage.getItem(this.rttKey) || "[]"
      );

      if (!Array.isArray(this.rttSessions)) {
        this.rttSessions = [];
      }
    } catch {
      this.rttSessions = [];
    }

    const section = document.createElement("div");
    section.className = "section";

    section.innerHTML = `
      <h3>Скорость смены страниц · RTT</h3>

      <div class="grid">
        <div class="metric">
          <div class="muted">Среднее RTT</div>
          <div class="value" id="rtt_avg">—</div>
        </div>

        <div class="metric">
          <div class="muted">Медиана</div>
          <div class="value" id="rtt_median">—</div>
        </div>

        <div class="metric">
          <div class="muted">Максимум</div>
          <div class="value" id="rtt_max">—</div>
        </div>

        <div class="metric">
          <div class="muted">Успешные замеры</div>
          <div class="value" id="rtt_count">0</div>
        </div>
      </div>

      <div id="rtt_table"></div>

      <div class="buttons">
        <button id="rtt_start">
          Тест скорости переходов
        </button>

        <button id="rtt_export">
          Экспорт RTT
        </button>
      </div>

      <progress id="rtt_progress" max="15" value="0">
      </progress>

      <div class="muted" id="rtt_status">
        Тест не запущен
      </div>

      <h3>Последние тесты RTT</h3>
      <div id="rtt_history"></div>
    `;

    const card = this.shadowRoot.querySelector("ha-card");
    card.insertBefore(section, this.$("status"));

    this.$("rtt_start").onclick = () => {
      if (nspConfirm(this,
        "Панель будет переключать страницы. " +
        "Во время теста не пользуйся экраном."
      )) {
        this.runRTT();
      }
    };

    this.$("rtt_export").onclick = () =>
      this.exportRTT();

    this.put(
      "subtitle",
      "NSPanel • Monitor 1.3 • Blueprint " +
      this.config.release
    );

    this.renderRTT(this.rttSessions.at(-1));
    this.updateTestButtons();
  }

  updateTestButtons() {
    super.updateTestButtons();

    const button = this.$("rtt_start");

    if (button) {
      button.disabled =
        this.rttBusy ||
        this.testRunning ||
        this.scriptsActive();
    }
  }

  sleep(ms) {
    return new Promise(resolve =>
      setTimeout(resolve, ms)
    );
  }

  median(values) {
    if (!values.length) return null;

    const sorted = [...values].sort((a, b) => a - b);
    const n = sorted.length;

    return (
      sorted[Math.floor((n - 1) / 2)] +
      sorted[Math.floor(n / 2)]
    ) / 2;
  }

  rttService() {
    return this.config.panel_service_prefix;
  }

  onPageEvent(event) {
    const data = event.data || {};
    const pending = this.rttPending;

    if (!pending) return;

    if (data.device_id !== this.config.panel_device_id) {
      return;
    }

    if (data.type !== "page_changed") return;
    if (data.page !== pending.page) return;

    const elapsed = performance.now() - pending.started;

    pending.finish(null, elapsed);
  }

  measurePage(page) {
    return new Promise((resolve, reject) => {
      const prefix = this.rttService();

      let timer;

      const pending = {
        page,
        started: performance.now(),

        finish: (error, elapsed) => {
          if (this.rttPending !== pending) return;

          clearTimeout(timer);
          this.rttPending = null;

          if (error) {
            reject(error);
          } else {
            resolve(elapsed);
          }
        }
      };

      this.rttPending = pending;

      timer = setTimeout(() => {
        pending.finish(
          new Error("Нет подтверждения страницы: " + page)
        );
      }, 10000);

      Promise.resolve().then(() =>
        this._hass.callService(
          "esphome",
          prefix + "_component_text_list",
          {
            page: "mem",
            id: "command",
            txt_list: ["page " + page]
          }
        )
      ).catch(error => pending.finish(error));
    });
  }

  async runRTT() {
    if (
      !this._hass ||
      this.rttBusy ||
      this.testRunning ||
      this.scriptsActive()
    ) return;

    if (!this.config.panel_device_id) {
      this.put("rtt_status", "Не указан panel_device_id");
      return;
    }

    this.rttBusy = true;
    this.testRunning = true;
    this.updateTestButtons();

    const pages = [
      "entitypage01",
      "entitypage02",
      "weather01",
      "buttonpage04",
      "home_simple"
    ];

    const session = {
      version: this.config.release,
      started: new Date().toISOString(),
      finished: null,
      status: "running",
      samples: []
    };

    const progress = this.$("rtt_progress");

    const cycles = [3, 5, 10, 20].includes(
      Number(this.config.rtt_cycles)
    ) ? Number(this.config.rtt_cycles) : 3;

    progress.max = pages.length * cycles;
    progress.value = 0;

    let unsubscribe;

    try {
      this.put("rtt_status", "Подключение к событиям...");

      unsubscribe =
        await this._hass.connection.subscribeEvents(
          event => this.onPageEvent(event),
          "esphome.nspanel_easy"
        );

      this.put("rtt_status", "Пробуждение панели...");

      await this._hass.callService(
        "esphome",
        this.rttService() + "_component_val",
        {
          page: "mem",
          id: "wake_up",
          val: 1
        }
      );

      await this.sleep(2000);

      const pageEntity =
        this.config.diagnostics?.page;

      const current =
        this._hass.states[pageEntity]?.state;

      if (!current ||
          ["unknown", "unavailable"].includes(current)) {
        throw new Error(
          "Текущая страница NSPanel недоступна"
        );
      }

      if (current !== "home_simple") {
        this.put(
          "rtt_status",
          "Подготовка главной страницы..."
        );

        await this.measurePage("home_simple");
        await this.sleep(2000);
      }

      for (let round = 1; round <= cycles; round++) {
        for (const page of pages) {

          if (!this.isConnected || document.hidden) {
            throw new Error(
              "Карточка закрыта или вкладка скрыта"
            );
          }

          this.put(
            "rtt_status",
            "Цикл " + round + "/" + cycles + " • " + page
          );

          const fromPage =
            this._hass.states[pageEntity]?.state || "";

          const sample = {
            round,
            from: fromPage,
            page,
            start: new Date().toISOString(),
            rtt_ms: null,
            status: "pending"
          };

          session.samples.push(sample);

          try {
            if (fromPage === page) {
              throw new Error(
                "Страница уже открыта: " + page
              );
            }

            const time = await this.measurePage(page);

            sample.rtt_ms = Number(time.toFixed(2));
            sample.status = "ok";

          } catch (error) {
            sample.status = "error";
            sample.error = error.message;
            throw error;
          }

          progress.value = session.samples.length;

          this.renderRTT(session);

          // Allow Blueprint to finish updating the page.
          await this.sleep(2000);
        }
      }

      session.status = "finished";

    } catch (error) {
      session.status = "error";
      session.error = error.message;

    } finally {
      if (this.rttPending) {
        this.rttPending.finish(
          new Error("Тест остановлен")
        );
      }

      if (unsubscribe) {
        try {
          await unsubscribe();
        } catch {}
      }

      session.finished = new Date().toISOString();

      this.rttSessions.push(session);
      this.rttSessions = this.rttSessions.slice(-30);

      let storageMessage = "";

      try {
        localStorage.setItem(
          this.rttKey,
          JSON.stringify(this.rttSessions)
        );
      } catch {
        storageMessage = " • Архив только в памяти";
      }

      this.rttBusy = false;
      this.testRunning = false;
      this.updateTestButtons();

      this.renderRTT(session);

      this.put(
        "rtt_status",
        (session.status === "finished"
          ? "Тест завершён"
          : "Тест остановлен: " + session.error) +
        storageMessage
      );

      await this.refresh();
    }
  }

  renderRTT(session) {
    if (!this.$("rtt_table")) return;

    const samples = session?.samples || [];

    const valid = samples.filter(s =>
      s.status === "ok" &&
      Number.isFinite(s.rtt_ms)
    );

    const values = valid.map(s => s.rtt_ms);

    const avg = a => a.length
      ? a.reduce((s, n) => s + n, 0) / a.length
      : null;

    const ms = n => Number.isFinite(n)
      ? n.toFixed(1) + " мс"
      : "—";

    this.put("rtt_avg", ms(avg(values)));
    this.put("rtt_median", ms(this.median(values)));
    this.put("rtt_max", ms(
      values.length ? Math.max(...values) : null
    ));

    this.put(
      "rtt_count",
      valid.length + "/" + samples.length
    );

    const groups = [
      ["Главная", "home_simple"],
      ["Датчики 1", "entitypage01"],
      ["Датчики 2", "entitypage02"],
      ["Погода", "weather01"],
      ["Устройства 4", "buttonpage04"]
    ];

    const target = this.$("rtt_table");
    target.replaceChildren();

    const table = document.createElement("table");

    const addRow = (values, header = false) => {
      const tr = document.createElement("tr");

      for (const value of values) {
        const cell = document.createElement(
          header ? "th" : "td"
        );

        cell.textContent = value;
        tr.append(cell);
      }

      table.append(tr);
    };

    addRow([
      "Страница",
      "Замеров",
      "Среднее",
      "Медиана",
      "Макс."
    ], true);

    for (const [name, page] of groups) {
      const data = valid.filter(s =>
        s.page === page
      ).map(s => s.rtt_ms);

      addRow([
        name,
        data.length,
        ms(avg(data)),
        ms(this.median(data)),
        ms(data.length ? Math.max(...data) : null)
      ]);
    }

    target.append(table);

    const history = this.$("rtt_history");
    history.replaceChildren();

    for (const item of [...this.rttSessions].reverse().slice(0, 5)) {

      const data = (item.samples || []).filter(
        s => s.status === "ok" &&
        Number.isFinite(s.rtt_ms)
      ).map(s => s.rtt_ms);

      const row = document.createElement("div");
      row.className = "row";

      const left = document.createElement("span");

      left.textContent =
        new Date(item.started).toLocaleString() +
        " • " + item.version;

      const right = document.createElement("strong");

      right.textContent =
        ms(avg(data)) + " • " + data.length +
        " • " + item.status;

      row.append(left, right);
      history.append(row);
    }
  }

  exportRTT() {
    if (!this.rttSessions.length) {
      this.put("rtt_status", "Нет сохранённых тестов RTT");
      return;
    }

    const blob = new Blob(
      [JSON.stringify(this.rttSessions, null, 2)],
      {type: "application/json"}
    );

    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");

    a.href = url;

    a.download =
      "NSPanel-RTT-" +
      this.config.release + "-" +
      new Date().toISOString().slice(0, 10) +
      ".json";

    a.click();

    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

if (!customElements.get("nspanel-performance-v13")) {
  customElements.define(
    "nspanel-performance-v13",
    NSPanelPerformanceV13
  );
}
