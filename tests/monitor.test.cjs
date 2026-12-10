const fs = require("node:fs");
const vm = require("node:vm");
const assert = require("node:assert/strict");

const registry = new Map();

const context = {
  HTMLElement: class {},
  customElements: {
    get: name => registry.get(name),
    define: (name, cls) => {
      assert(!registry.has(name));
      registry.set(name, cls);
    }
  }
};

vm.runInNewContext(
  fs.readFileSync(
    "dist/nspanel-performance-monitor.js", "utf8"
  ),
  context
);

const names = [
  "nspanel-performance",
  "nspanel-performance-v11",
  "nspanel-performance-v12",
  "nspanel-performance-v13",
  "nspanel-performance-v14-panel",
  "nspanel-performance-v14",
  "nspanel-performance-monitor-panel",
  "nspanel-performance-monitor"
];

for (const name of names) {
  assert(registry.has(name), name);
  console.log("PASS registration:", name);
}

const proto = registry.get(
  "nspanel-performance-monitor-panel"
).prototype;

const sample = (id, version, time) => ({
  run_id: id,
  version,
  start: `2026-12-10T10:00:${time}Z`,
  event: "page_changed",
  duration_ms: 100,
  status: "finished",
  errors: 0
});

const monitor = {
  config: {release: "9.2.3"},

  report: [
    sample("a", "9.2.3", "12"),
    sample("b", "9.2.3", "18")
  ],

  archiveRows: [
    sample("old", "9.2.2", "10"),
    sample("a", "9.2.3", "12"),
    sample("c", "9.2.3", "14"),
    sample("d", "9.2.3", "40")
  ],

  rttSessions: [{
    version: "9.2.3",
    status: "finished",
    started: "2026-12-10T10:00:10Z",
    finished: "2026-12-10T10:00:20Z"
  }],

  latestRTT: proto.latestRTT
};

const rows = mode => proto.statsRows.call(monitor, mode);

assert.equal(rows("live").length, 2);
console.log("PASS live source");

assert.equal(rows("archive").length, 3);
assert(rows("archive").every(
  r => r.version === "9.2.3"
));
console.log("PASS release isolation");

assert.equal(rows("rtt").length, 3);
assert.equal(new Set(
  rows("rtt").map(r => r.run_id)
).size, 3);
assert(!rows("rtt").some(r => r.run_id === "d"));
assert(!rows("rtt").some(r => r.run_id === "old"));
console.log("PASS RTT time window and deduplication");

monitor.rttSessions = [];
assert.equal(rows("rtt").length, 0);
console.log("PASS empty RTT history");

assert.equal(monitor.report.length, 2);
assert.equal(monitor.archiveRows.length, 4);
console.log("PASS original data preserved");

console.log("\nALL TESTS PASSED");

const panel = registry.get(
  "nspanel-performance-v14-panel"
).prototype;

const resolveScript = (config, states, kind) =>
  panel.scriptId.call({
    config,
    _hass: {states}
  }, kind);

assert.equal(
  resolveScript(
    {page_test: "script.test_pages"},
    {},
    "pages"
  ),
  "script.test_pages"
);

console.log("PASS explicit script configuration");

assert.equal(
  resolveScript({}, {}, "pages"),
  undefined
);

console.log("PASS no implicit script fallback");

assert.equal(
  resolveScript(
    {page_test: "light.test"},
    {},
    "pages"
  ),
  undefined
);

console.log("PASS invalid script domain rejected");

const testStates = {
  "script.first": {
    entity_id: "script.first",
    attributes: {
      friendly_name: "Test Panel Pages"
    }
  }
};

assert.equal(
  resolveScript(
    {page_test_name: "Test Panel Pages"},
    testStates,
    "pages"
  ),
  "script.first"
);

console.log("PASS configured script name");

testStates["script.second"] = {
  entity_id: "script.second",
  attributes: {
    friendly_name: "Test Panel Pages"
  }
};

assert.equal(
  resolveScript(
    {page_test_name: "Test Panel Pages"},
    testStates,
    "pages"
  ),
  undefined
);

console.log("PASS ambiguous script rejected");

const wrapper = registry.get(
  "nspanel-performance-v14"
).prototype;

const profile = {
  name: "Test Panel",
  automation: "automation.test_panel",
  item_id: "test-001",
  panel_device_id: "test-device",
  panel_service_prefix: "test_panel",
  release: "1.0.0",
  since: "2026-01-01T00:00:00Z",
  diagnostics: {
    page: "sensor.test_panel_current_page"
  }
};

const validate = panels =>
  wrapper.setConfig.call({
    build() {}
  }, {panels});

assert.doesNotThrow(
  () => validate([profile])
);

console.log("PASS valid panel profile");

assert.throws(
  () => validate([profile, profile])
);

console.log("PASS duplicate panel rejected");

assert.throws(
  () => validate([{
    ...profile,
    panel_service_prefix: ""
  }])
);

console.log("PASS incomplete profile rejected");

console.log("\nRC2 TESTS PASSED");

const translate = context.nspTranslate;

assert.equal(typeof translate, "function");

const en = {config: {language: "en"}};
const ru = {config: {language: "ru"}};

assert.equal(
  translate(en, "Свободная память"),
  "Free memory"
);

console.log("PASS English translation");


assert.equal(
  translate(ru, "Свободная память"),
  "Свободная память"
);

console.log("PASS Russian translation");


assert.equal(
  translate(en, "Архив Blueprint 9.2.3 • Записей: 156"),
  "Blueprint archive 9.2.3 • Records: 156"
);

console.log("PASS dynamic translation");


assert.equal(
  translate(en, "156 мс"),
  "156 ms"
);

assert.equal(
  translate(en, "6.12 с"),
  "6.12 s"
);

assert.equal(
  translate(en, "215.6 КиБ"),
  "215.6 KiB"
);

console.log("PASS translated units");


for (const value of [
  "entitypage01",
  "page_changed",
  "home_simple",
  "finished",
  "failed_conditions",
  "sensor.test_current_page"
]) {
  assert.equal(translate(en, value), value);
}

console.log("PASS technical identifiers preserved");


assert.equal(
  translate(en, "Тест завершён"),
  "Test completed"
);

console.log("PASS status messages");


const translated = translate(
  en, "Источник статистики"
);

assert.equal(
  translate(en, translated),
  translated
);

console.log("PASS translation idempotence");

console.log("\nRC3 TESTS PASSED");

const storage = new Map();

context.localStorage = {
  getItem: key =>
    storage.has(key) ? storage.get(key) : null,

  setItem: (key, value) =>
    storage.set(key, String(value))
};

const storageKey = context.nspStorageKey;

assert.equal(typeof storageKey, "function");

const oldKey = "h47e-performance-archive-v1-test";
const newKey = "nspanel-performance-archive-v1-test";

storage.set(oldKey, '[{"run_id":"test"}]');

assert.equal(storageKey(newKey), newKey);
assert.equal(storage.get(newKey), storage.get(oldKey));
assert(storage.has(oldKey));

console.log("PASS legacy archive migrated");

storage.set(newKey, "new archive");

assert.equal(storageKey(newKey), newKey);
assert.equal(storage.get(newKey), "new archive");

console.log("PASS existing archive preserved");

assert.equal(
  storageKey("nspanel-performance-rtt-empty"),
  "nspanel-performance-rtt-empty"
);

console.log("PASS empty storage");

assert(
  registry.has("nspanel-performance-monitor")
);

console.log("PASS neutral card registration");

assert(
  registry.has("h47e-nspanel-performance-v15")
);

console.log("PASS legacy card compatibility");

console.log("\nNAMING AND MIGRATION TESTS PASSED");
