class NSPanelPerformanceV12 extends NSPanelPerformanceV11 {

  build() {
    super.build();

    this.archiveKey =
      nspStorageKey("nspanel-performance-archive-v1-" + this.config.item_id);

    this.archiveRows = [];
    this.archiveMessage = "";

    try {
      this.archiveRows = this.readArchive();
    } catch (e) {
      this.archiveMessage = "Ошибка чтения архива: " + e.message;
    }

    const section = document.createElement("div");
    section.className = "section";

    section.innerHTML = `
      <h3>Архив производительности</h3>

      <div class="grid">
        <div class="metric">
          <div class="muted">Записей в архиве</div>
          <div class="value" id="archive_count">0</div>
        </div>

        <div class="metric">
          <div class="muted">Версий Blueprint</div>
          <div class="value" id="archive_versions">0</div>
        </div>
      </div>

      <div class="row">
        <span>Версия Blueprint</span>
        <select id="archive_select"
                style="color:var(--primary-text-color);
                       background:var(--card-background-color);
                       padding:8px;
                       border-radius:8px">
        </select>
      </div>

      <div id="archive_summary"></div>
      <div id="archive_table"></div>

      <div class="buttons">
        <button id="archive_import">Импорт истории</button>
        <button id="archive_export">Экспорт архива</button>
      </div>

      <input type="file"
             id="archive_file"
             accept=".json,application/json"
             hidden>

      <div class="muted"
           style="margin-top:12px"
           id="archive_status">
      </div>
    `;

    const card = this.shadowRoot.querySelector("ha-card");

    card.insertBefore(section, this.$("status"));

    this.$("archive_select").onchange = () => {
      this.renderArchive();
    };

    this.$("archive_import").onclick = () => {
      this.$("archive_file").click();
    };

    this.$("archive_file").onchange = e => {
      this.importArchive(e.target.files[0]);
    };

    this.$("archive_export").onclick = () => {
      this.exportArchive();
    };

    this.put(
      "subtitle",
      "NSPanel • Monitor 1.2 • Blueprint " +
      this.config.release
    );

    this.renderArchive();
  }

  validVersion(version) {
    return /^\d+\.\d+\.\d+$/.test(String(version));
  }

  normalizeArchiveRow(r, version) {
    if (!r || typeof r !== "object" ||
        !this.validVersion(version) ||
        typeof r.run_id !== "string" ||
        !r.run_id ||
        !Number.isFinite(Date.parse(r.start)) ||
        !Number.isFinite(r.duration_ms) ||
        r.duration_ms < 0) {
      return null;
    }

    const text = v => typeof v === "string"
      ? v.slice(0, 250) : "";

    const number = v => Number.isFinite(v)
      ? Math.max(0, v) : 0;

    const row = {
      version: String(version),
      run_id: r.run_id,
      start: r.start,
      trigger: text(r.trigger),
      event: text(r.event),
      page: text(r.page),
      entity: text(r.entity),
      duration_ms: r.duration_ms,
      api_calls: number(r.api_calls),
      ...nspApiArchiveFields(r),
      delay_ms: number(r.delay_ms),
      status: text(r.status),
      last_step: text(
        r.last_step || r.timeline?.at?.(-1)?.path
      ),
      errors: number(r.errors)
    };

    const significant =
      ["boot", "page_changed"].includes(row.event) ||
      [
        "left_button_state",
        "left_button_alt_state",
        "right_button_state",
        "right_button_alt_state"
      ].includes(row.trigger) ||
      row.errors > 0 ||
      row.status === "error";

    return significant ? row : null;
  }

  readArchive() {
    const raw = localStorage.getItem(this.archiveKey);

    if (!raw) return [];

    const rows = JSON.parse(raw);

    if (!Array.isArray(rows)) {
      throw new Error("Неверный формат хранилища");
    }

    return rows.map(r =>
      this.normalizeArchiveRow(r, r?.version)
    ).filter(Boolean);
  }

  mergeArchive(rows) {
    let stored;

    try {
      stored = this.readArchive();
    } catch (error) {
      this.archiveMessage =
        "Не удалось прочитать хранилище: " + error.message;

      this.renderArchive();
      return 0;
    }

    const map = new Map();

    for (const row of [...stored, ...this.archiveRows]) {
      map.set(row.run_id, row);
    }

    let added = 0;

    for (const row of rows) {
      if (!row) continue;

      const previous = map.get(row.run_id);

      if (previous) {
        if (previous.api_count_schema !== 1 &&
            row.api_count_schema === 1 &&
            previous.version === row.version &&
            previous.start === row.start &&
            previous.api_calls === row.api_calls) {
          map.set(row.run_id, row);
        }
        continue;
      }

      map.set(row.run_id, row);
      added++;
    }

    const sorted = [...map.values()].sort(
      (a, b) => Date.parse(a.start) - Date.parse(b.start)
    );

    // Keep the latest successful boot for each version.
    const pinned = new Map();

    for (const row of sorted) {
      if (row.event === "boot" &&
          row.status === "finished" &&
          !row.errors) {
        pinned.set(row.version, row);
      }
    }

    const protectedRows = [...pinned.values()].slice(-3000);

    const protectedIds = new Set(
      protectedRows.map(r => r.run_id)
    );

    const remaining = sorted.filter(
      r => !protectedIds.has(r.run_id)
    );

    const capacity = 3000 - protectedRows.length;

    const recent = capacity
      ? remaining.slice(-capacity)
      : [];

    this.archiveRows = [
      ...protectedRows, ...recent
    ].sort(
      (a, b) => Date.parse(a.start) - Date.parse(b.start)
    );

    try {
      localStorage.setItem(
        this.archiveKey,
        JSON.stringify(this.archiveRows)
      );

      this.archiveMessage =
        "Сохранено в браузере • Новых записей: " + added;

    } catch (error) {
      this.archiveMessage =
        "Архив только в памяти! " +
        "Выполни экспорт: " + error.message;
    }

    this.renderArchive();

    return added;
  }

  renderStats() {
    super.renderStats();

    if (!this.$("archive_count")) return;

    // Avoid assigning old traces to a new release.
    if (!this.validVersion(this.config.release) ||
        !Number.isFinite(Date.parse(this.config.since))) {
      this.archiveMessage =
        "Для архива необходимо указать release и since";

      this.renderArchive();
      return;
    }

    const since = Date.parse(this.config.since);

    const rows = this.report
      .filter(r => Date.parse(r.start) >= since)
      .map(r =>
        this.normalizeArchiveRow(r, this.config.release)
      )
      .filter(Boolean);

    this.mergeArchive(rows);
  }

  async importArchive(file) {
    if (!file) return;

    try {
      const rows = JSON.parse(await file.text());

      if (!Array.isArray(rows) || !rows.length) {
        throw new Error("Некорректный JSON");
      }

      let version = file.name.match(/\d+\.\d+\.\d+/)?.[0];

      if (rows.some(r => !this.validVersion(r?.version))) {
        version = nspPrompt(this,
          "Версия Blueprint импортируемого отчёта:",
          version || ""
        );

        if (!this.validVersion(version)) {
          throw new Error("Версия не указана");
        }
      }

      const normalized = rows.map(r =>
        this.normalizeArchiveRow(
          r,
          this.validVersion(r?.version)
            ? r.version : version
        )
      ).filter(Boolean);

      if (!normalized.length) {
        throw new Error("Нет подходящих записей");
      }

      this.mergeArchive(normalized);

    } catch (error) {
      this.archiveMessage =
        "Ошибка импорта: " + error.message;
    }

    this.$("archive_file").value = "";
    this.renderArchive();
  }

  renderArchive() {
    const select = this.$("archive_select");

    if (!select) return;

    const rows = this.archiveRows || [];

    const versions = [...new Set(
      rows.map(r => r.version)
    )].sort((a, b) =>
      a.localeCompare(b, undefined, {numeric: true})
    );

    const selected = select.value ||
      this.config.release;

    select.replaceChildren();

    for (const version of versions) {
      const option = document.createElement("option");

      option.value = version;
      option.textContent = version;

      select.append(option);
    }

    select.value = versions.includes(selected)
      ? selected
      : versions.at(-1) || "";

    this.put("archive_count", rows.length);
    this.put("archive_versions", versions.length);

    const data = rows.filter(
      r => r.version === select.value
    );

    const success = data.filter(
      r => r.status === "finished" && !r.errors
    );

    const boot = success.filter(
      r => r.event === "boot"
    ).at(-1);

    const duplicates = data.filter(r =>
      [
        "left_button_alt_state",
        "right_button_alt_state"
      ].includes(r.trigger) &&
      r.status === "failed_conditions" &&
      r.last_step === "condition/0" &&
      r.api_calls === 0
    ).length;

    const errors = data.reduce(
      (sum, r) => sum + r.errors, 0
    );

    const api = nspApiTotals(data);
    const calls = api.label;

    const summary = this.$("archive_summary");

    summary.textContent =
      "Записей: " + data.length +
      " • Загрузка: " +
      (boot ? (boot.duration_ms / 1000).toFixed(2) + " с" : "—") +
      " • Дубли: " + duplicates +
      " • API: " + calls +
      " • В трассировках: " + api.observed +
      " • Восстановлено: " + api.inferred +
      " • Ошибки: " + errors;

    summary.style.padding = "12px 0";

    const target = this.$("archive_table");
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
      "Страница", "Замеров", "Среднее",
      "Медиана", "Макс."
    ], true);

    const groups = [
      ["Главная", ["home", "home_simple"]],
      ["Устройства 4", ["buttonpage04"]],
      ["Датчики 1", ["entitypage01"]],
      ["Датчики 2", ["entitypage02"]],
      ["Погода", ["weather01"]]
    ];

    for (const [name, pages] of groups) {
      const times = success.filter(r =>
        r.event === "page_changed" &&
        pages.includes(r.page)
      ).map(r => r.duration_ms).sort((a, b) => a - b);

      const n = times.length;

      const average = n
        ? times.reduce((a, b) => a + b, 0) / n
        : null;

      const median = n
        ? (times[Math.floor((n - 1) / 2)] +
           times[Math.floor(n / 2)]) / 2
        : null;

      const ms = v => v === null || v === undefined
        ? "—" : v.toFixed(1) + " мс";

      addRow([
        name,
        n,
        ms(average),
        ms(median),
        ms(times.at(-1))
      ]);
    }

    target.append(table);

    this.put(
      "archive_status",
      this.archiveMessage ||
      "Локальный архив • Лимит: 3000 записей"
    );
  }

  exportArchive() {
    if (!this.archiveRows.length) {
      this.put("archive_status", "Архив пуст");
      return;
    }

    const blob = new Blob(
      [JSON.stringify(this.archiveRows, null, 2)],
      {type: "application/json"}
    );

    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");

    a.href = url;

    a.download =
      "NSPanel-archive-" +
      new Date().toISOString().slice(0, 10) +
      ".json";

    a.click();

    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

if (!customElements.get("nspanel-performance-v12")) {
  customElements.define(
    "nspanel-performance-v12",
    NSPanelPerformanceV12
  );
}
