const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const context = vm.createContext({});

vm.runInContext(
  fs.readFileSync("src/07-init-profiler.js", "utf8") +
  "\n" +
  fs.readFileSync("src/08-init-benchmark.js", "utf8") +
  "\nthis.stats = nspBenchmarkStats;" +
  "\nthis.summary = nspBenchmarkSummary;",
  context
);

const stats = context.stats([500, 600, 700, 900]);

assert.equal(stats.min, 500);
assert.equal(stats.max, 900);
assert.equal(stats.mean, 675);
assert.equal(stats.median, 650);
assert.equal(stats.p95, 900);

console.log("PASS: Benchmark statistics");

assert.equal(
  context.stats([NaN, -1, Infinity]),
  null
);

console.log("PASS: Invalid samples excluded");

assert.equal(context.stats([]), null);

console.log("PASS: Empty benchmark handled");

function run(sequence, startup, transfer) {
  return {
    sequence,
    status: "complete",
    trace: {
      duration_ms: transfer
    },
    profile: {
      summary: {
        duration_ms: startup + transfer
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
          elapsed_ms: startup,
          delta_ms: startup
        },
        {
          sequence: 3,
          service: "component_color_batch",
          service_data: {ids: ["a", "b"]},
          elapsed_ms: startup + transfer,
          delta_ms: transfer
        }
      ]
    }
  };
}

const runs = [
  run(1, 120, 500),
  run(2, 130, 600),
  run(3, 110, 700),
  {sequence: 4, status: "error"}
];

const result = context.summary(runs);

assert.equal(result.total, 4);
assert.equal(result.successful, 3);
assert.equal(result.failed, 1);

console.log("PASS: Failed runs excluded");

assert.equal(result.startup.mean, 120);
assert.equal(result.transfer.mean, 600);
assert.equal(result.total_time.mean, 720);

console.log("PASS: Timing separation");

assert.equal(result.hotspots.length, 2);
assert.equal(result.hotspots[0].max, 700);
assert.equal(result.hotspots[0].affected_runs, 3);

console.log("PASS: Repeated delay detection");
console.log("PASS: Hotspot sorting");

const empty = context.summary([
  {sequence: 1, status: "error"}
]);

assert.equal(empty.successful, 0);
assert.equal(empty.total_time, null);
assert.equal(empty.hotspots.length, 0);

console.log("PASS: All failed series handled");

console.log("ALL INIT BENCHMARK TESTS PASSED");

vm.runInContext(
  "this.Benchmark = NSPanelInitBenchmark;",
  context
);

function mockPanel(failAt = 0) {
  let calls = 0;

  const panel = {
    isConnected: true,
    config: {
      panel_device_id: "panel-a",
      item_id: "automation-a",
      release: "9.3.2",
      panel_service_prefix: "nswhite"
    },

    initBusy: false,
    testRunning: false,
    rttBusy: false,
    initSeriesToken: null,

    initAvailable: () => true,
    scriptsActive: () => false,
    updateTestButtons: () => {},
    sleep: async () => {},

    async runInitTest(token) {
      assert.equal(this.initSeriesToken, token);
      assert.equal(this.testRunning, true);

      calls++;

      if (calls === failAt)
        throw new Error("Simulated API error");

      const sample = run(calls, 120, 500);

      this.lastInitProfile = {
        ...sample.profile,
        schema: 1,
        status: "complete",
        context_mismatches: 0,
        panel: "nswhite",
        blueprint: "9.3.2",
        summary: {
          calls: 3,
          duration_ms: 620,
          max_delta_ms: 500,
          median_delta_ms: 310,
          slow_calls: []
        }
      };

      return {
        version: "9.3.2",
        duration_ms: 500,
        errors: 0
      };
    }
  };

  return panel;
}

(async () => {
  const panel = mockPanel();

  const benchmark =
    new context.Benchmark(panel, 5, 1000);

  const result = await benchmark.run();

  assert.equal(result.status, "complete");
  assert.equal(result.summary.successful, 5);
  assert.equal(result.runs.length, 5);

  console.log("PASS: Sequential benchmark execution");

  assert.equal(panel.testRunning, false);
  assert.equal(panel.initSeriesToken, null);

  console.log("PASS: Benchmark lock released");

  const stoppedPanel = mockPanel();

  const stopped =
    new context.Benchmark(stoppedPanel, 5, 1000);

  const cancelled = await stopped.run(state => {
    if (state.runs.length === 2)
      stopped.cancel();
  });

  assert.equal(cancelled.status, "cancelled");
  assert.equal(cancelled.runs.length, 2);
  assert.equal(stoppedPanel.testRunning, false);

  console.log("PASS: Safe benchmark cancellation");

  const failedPanel = mockPanel(2);

  const failed =
    new context.Benchmark(failedPanel, 5, 1000);

  const failure = await failed.run();

  assert.equal(failure.status, "failed");
  assert.equal(failure.summary.successful, 1);
  assert.equal(failure.summary.failed, 1);
  assert.equal(failedPanel.testRunning, false);

  console.log("PASS: Benchmark failure handling");

  const busyPanel = mockPanel();
  busyPanel.testRunning = true;

  const busy =
    new context.Benchmark(busyPanel, 5, 1000);

  await assert.rejects(() => busy.run());

  console.log("PASS: Concurrent benchmark rejected");

  const disconnectedPanel = mockPanel();

  const disconnected =
    new context.Benchmark(
      disconnectedPanel, 5, 1000
    );

  const disconnectedResult =
    await disconnected.run(state => {
      if (state.runs.length === 1)
        disconnectedPanel.isConnected = false;
    });

  assert.equal(disconnectedResult.status, "cancelled");
  assert.equal(disconnectedResult.runs.length, 1);

  console.log("PASS: Disconnected panel handled");

  console.log("ALL BENCHMARK CONTROLLER TESTS PASSED");

})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});

vm.runInContext(
  `this.benchmarkKey = nspBenchmarkStorageKey;
   this.saveBenchmark = nspSaveBenchmark;
   this.loadBenchmark = nspLoadBenchmark;`,
  context
);

(async () => {
  const storage = new Map();

  context.localStorage = {
    setItem: (key, value) =>
      storage.set(key, value),

    getItem: key =>
      storage.get(key) ?? null
  };

  const panel = mockPanel();

  const benchmark =
    new context.Benchmark(panel, 5, 1000);

  const result = await benchmark.run();
  const config = panel.config;

  assert.equal(
    context.saveBenchmark(config, result),
    true
  );

  console.log("PASS: Benchmark saved");

  const restored =
    context.loadBenchmark(config);

  assert.equal(restored.runs.length, 5);
  assert.equal(restored.summary.successful, 5);

  console.log("PASS: Benchmark restored");

  assert.equal(
    context.loadBenchmark({
      ...config,
      release: "9.3.3"
    }),
    null
  );

  console.log("PASS: Blueprint version isolation");

  assert.equal(
    context.loadBenchmark({
      ...config,
      panel_device_id: "panel-b"
    }),
    null
  );

  console.log("PASS: Benchmark panel isolation");

  assert.equal(
    context.saveBenchmark(config, {
      ...result,
      status: "cancelled"
    }),
    false
  );

  console.log("PASS: Cancelled benchmark rejected");

  assert.equal(
    context.saveBenchmark(config, {
      ...result,
      status: "failed"
    }),
    false
  );

  console.log("PASS: Failed benchmark rejected");

  assert.equal(
    context.loadBenchmark(config).runs.length,
    5
  );

  console.log("PASS: Previous benchmark preserved");

  storage.set(
    context.benchmarkKey(config),
    "{invalid json"
  );

  assert.equal(
    context.loadBenchmark(config),
    null
  );

  console.log("PASS: Corrupted storage handled");

  console.log("ALL BENCHMARK STORAGE TESTS PASSED");

})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
