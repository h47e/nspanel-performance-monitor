const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const storage = new Map();

const context = vm.createContext({
  localStorage: {
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value)
  }
});

const modules = [
  "07-init-profiler.js",
  "08-init-benchmark.js",
  "09-benchmark-archive.js"
];

vm.runInContext(
  modules.map(name =>
    fs.readFileSync("src/" + name, "utf8")
  ).join("\n") + `
    this.key = nspBenchmarkArchiveKey;
    this.record = nspBenchmarkArchiveRecord;
    this.read = nspReadBenchmarkArchive;
    this.add = nspAddBenchmarkArchive;
    this.baseline = nspSetBenchmarkBaseline;
    this.remove = nspDeleteBenchmarkRecord;
    this.compare = nspCompareBenchmarks;
    this.difference = nspBenchmarkDifference;
  `,
  context
);

const config = {
  panel_device_id: "panel-a",
  panel_service_prefix: "nswhite",
  item_id: "automation-a",
  release: "9.3.2"
};

function makeResult(
  version = "9.3.2",
  apiCalls = 55,
  duration = 660,
  date = "2026-12-11T12:00:00Z"
) {
  return {
    schema: 1,
    type: "init-benchmark",
    monitor: "1.8.0-rc.3",
    panel: "nswhite",
    blueprint: version,
    status: "complete",
    requested: 5,
    pause_ms: 3000,
    started: date,
    finished: new Date(
      Date.parse(date) + 20000
    ).toISOString(),

    runs: Array.from({length: 5}, (_, i) => ({
      sequence: i + 1,
      status: "complete",

      trace: {
        version,
        duration_ms: duration - 90,
        observed: apiCalls,
        expected: 72,
        errors: 0
      },

      profile: {
        schema: 1,
        panel: "nswhite",
        blueprint: version,
        status: "complete",
        context_mismatches: 0,

        summary: {
          calls: 3,
          duration_ms: duration,
          max_delta_ms: duration - 100,
          median_delta_ms: duration / 2,
          slow_calls: []
        },

        calls: [
          {
            sequence: 1,
            service: "component_val",
            service_data: {id: "settings_stale"},
            elapsed_ms: 0,
            delta_ms: 0
          },
          {
            sequence: 2,
            service: "component_text_list",
            service_data: {id: "ver_blueprint"},
            elapsed_ms: 100,
            delta_ms: 100
          },
          {
            sequence: 3,
            service: "component_val",
            service_data: {id: "settings_end"},
            elapsed_ms: duration,
            delta_ms: duration - 100
          }
        ]
      }
    }))
  };
}

const original = makeResult();

assert.equal(context.read(config).records.length, 0);
console.log("PASS: Empty benchmark archive");

assert.equal(context.add(config, original), true);
assert.equal(context.read(config).records.length, 1);
console.log("PASS: Benchmark archived");

const first = context.read(config).records[0];

assert.equal(first.api_calls.mean, 55);
assert.equal(first.bindings.mean, 72);
assert.equal(first.total_time.mean, 660);
console.log("PASS: Compact archive statistics");

assert.equal(
  context.read(config).baseline_id,
  first.id
);
console.log("PASS: Automatic baseline selection");

context.add(config, original);
assert.equal(context.read(config).records.length, 1);
console.log("PASS: Duplicate benchmark prevented");

const newer = makeResult(
  "9.3.3",
  48,
  580,
  "2026-12-12T12:00:00Z"
);

assert.equal(context.add(config, newer), true);
assert.equal(context.read(config).records.length, 2);
console.log("PASS: Multiple Blueprint versions");

const archive = context.read(config);
const current = archive.records[0];

assert.equal(current.blueprint, "9.3.3");
console.log("PASS: Archive chronological ordering");

const comparison = context.compare(first, current);

assert.equal(comparison.comparable, true);
assert.equal(comparison.api_calls.delta, -7);
assert.equal(comparison.total_time.delta, -80);

console.log("PASS: Blueprint comparison");

assert.ok(
  Math.abs(
    comparison.total_time.percent -
    (-80 / 660 * 100)
  ) < 0.000001
);

console.log("PASS: Percentage calculation");

assert.equal(
  context.difference(0, 10).percent,
  null
);
console.log("PASS: Zero baseline handled");

assert.equal(
  context.compare(first, {
    ...current,
    pause_ms: 5000
  }).comparable,
  false
);
console.log("PASS: Different test conditions detected");

assert.equal(
  context.read({
    ...config,
    panel_device_id: "panel-b"
  }).records.length,
  0
);
console.log("PASS: Archive panel isolation");

assert.equal(
  context.add(config, {
    ...original,
    status: "failed"
  }),
  false
);
console.log("PASS: Failed series rejected");

assert.equal(
  context.add(config, {
    ...original,
    panel: "other-panel"
  }),
  false
);
console.log("PASS: Foreign panel rejected");

assert.equal(
  context.baseline(config, current.id),
  true
);
assert.equal(
  context.read(config).baseline_id,
  current.id
);
console.log("PASS: Manual baseline selection");

assert.equal(
  context.baseline(config, "invalid-id"),
  false
);
console.log("PASS: Invalid baseline rejected");

assert.equal(
  context.remove(config, current.id),
  true
);
assert.equal(
  context.read(config).baseline_id,
  null
);
console.log("PASS: Baseline deletion handled");

context.baseline(config, first.id);

for (let i = 0; i < 105; i++) {
  const date = new Date(
    Date.UTC(2027, 0, 1) + i * 60000
  ).toISOString();

  assert.equal(
    context.add(config, makeResult(
      "9.3.3",
      48,
      580,
      date
    )),
    true
  );
}

const limited = context.read(config);

assert.equal(limited.records.length, 100);
console.log("PASS: Archive size limit");

assert.ok(
  limited.records.some(r => r.id === first.id)
);
console.log("PASS: Baseline protected from eviction");

storage.set(context.key(config), "{invalid json");

assert.equal(context.read(config).records.length, 0);
console.log("PASS: Corrupted archive handled");

console.log("ALL BENCHMARK ARCHIVE TESTS PASSED");

vm.runInContext(
  "this.importBenchmark = nspImportBenchmark;",
  context
);

storage.clear();

let imported = context.importBenchmark(
  config,
  JSON.stringify(original)
);

assert.equal(imported.ok, true);
assert.equal(imported.duplicate, false);
console.log("PASS: Benchmark JSON imported");

imported = context.importBenchmark(
  config,
  JSON.stringify(original)
);

assert.equal(imported.ok, true);
assert.equal(imported.duplicate, true);
assert.equal(context.read(config).records.length, 1);
console.log("PASS: Duplicate import prevented");

assert.equal(
  context.importBenchmark(
    config,
    "{invalid json"
  ).ok,
  false
);
console.log("PASS: Invalid JSON rejected");

assert.equal(
  context.importBenchmark(
    config,
    JSON.stringify({
      ...original,
      panel: "other-panel"
    })
  ).ok,
  false
);
console.log("PASS: Foreign panel import rejected");

assert.equal(
  context.importBenchmark(
    config,
    JSON.stringify({
      ...original,
      runs: []
    })
  ).ok,
  false
);
console.log("PASS: Incomplete import rejected");

assert.equal(
  context.importBenchmark(
    config,
    "x".repeat(11 * 1024 * 1024)
  ).ok,
  false
);
console.log("PASS: Oversized import rejected");

const modified = makeResult(
  "9.3.4",
  48,
  580,
  "2026-12-13T12:00:00Z"
);

modified.summary = {
  total_time: {mean: 1}
};

imported = context.importBenchmark(
  config,
  JSON.stringify(modified)
);

assert.equal(imported.ok, true);
assert.equal(imported.record.total_time.mean, 580);

console.log("PASS: Imported statistics recalculated");

console.log("ALL BENCHMARK IMPORT TESTS PASSED");
