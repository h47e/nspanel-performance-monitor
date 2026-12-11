const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const context = vm.createContext({});

vm.runInContext(
  fs.readFileSync("src/07-init-profiler.js", "utf8") +
  "\nthis.Profiler = NSPanelInitProfiler;" +
  "\nthis.timeUs = nspProfileTimeUs;",
  context
);

const profiler = new context.Profiler("nswhite");

function event(service, data, time, id = "boot") {
  return {
    time_fired: "2026-12-11T09:20:53." + time + "+00:00",
    context: {id},
    data: {
      domain: "esphome",
      service,
      service_data: data
    }
  };
}

profiler.ingest(event(
  "nswhite_component_val",
  {page: "mem", id: "other", val: 0},
  "100000"
));

assert.equal(profiler.calls.length, 0);
console.log("PASS: Calls before initialization ignored");

profiler.ingest(event(
  "nswhite_component_val",
  {page: "mem", id: "settings_stale", val: 1},
  "200000", "trigger"
));

profiler.ingest(event(
  "another_component_val",
  {id: "test", val: 1},
  "250000"
));

assert.equal(profiler.calls.length, 1);
console.log("PASS: Other panels ignored");

profiler.ingest(event(
  "nswhite_component_text_list",
  {id: "test"},
  "210125"
));

profiler.ingest(event(
  "nswhite_component_color_batch",
  {ids: ["a", "b"]},
  "680250"
));

profiler.ingest(event(
  "nswhite_component_val",
  {page: "mem", id: "settings_end", val: 256},
  "690375"
));

const r = profiler.result();

assert.equal(r.status, "complete");
assert.equal(r.summary.calls, 4);
assert.equal(r.summary.duration_ms, 490.375);

console.log("PASS: Initialization boundaries");

assert.equal(r.calls[1].delta_ms, 10.125);
assert.equal(r.calls[2].delta_ms, 470.125);

console.log("PASS: Microsecond timestamp precision");

assert.equal(r.summary.max_delta_ms, 470.125);
assert.equal(r.summary.median_delta_ms, 10.125);
assert.equal(r.summary.slow_calls.length, 1);

console.log("PASS: Interval statistics");
console.log("PASS: Slow call detection");

assert.equal(r.context_mismatches, 0);

console.log("PASS: Context tracking");

profiler.ingest(event(
  "nswhite_component_val",
  {id: "after", val: 1},
  "700000"
));

assert.equal(profiler.calls.length, 4);

console.log("PASS: Calls after completion ignored");

const incomplete = new context.Profiler("nswhite");

incomplete.ingest(event(
  "nswhite_component_val",
  {page: "mem", id: "settings_stale", val: 1},
  "200000"
));

assert.equal(incomplete.result().status, "incomplete");

console.log("PASS: Incomplete capture detected");

assert.ok(Number.isNaN(context.timeUs("invalid")));

console.log("PASS: Invalid timestamp rejected");

(async () => {
  let subscribed = false;

  const mock = {
    connection: {
      subscribeEvents: async (cb, type) => {
        assert.equal(type, "call_service");
        subscribed = true;
        return async () => { subscribed = false; };
      }
    }
  };

  const p = new context.Profiler("nswhite");

  await p.start(mock);
  assert.equal(subscribed, true);

  await p.stop();
  assert.equal(subscribed, false);

  console.log("PASS: WebSocket subscription cleanup");
  console.log("ALL INIT PROFILER TESTS PASSED");
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});

vm.runInContext(
  `this.storageKey = nspProfileStorageKey;
   this.saveProfile = nspSaveInitProfile;
   this.loadProfile = nspLoadInitProfile;`,
  vm.createContext(context)
);

const storage = new Map();

context.localStorage = {
  setItem: (key, value) => storage.set(key, value),
  getItem: key => storage.get(key) ?? null
};

const config = {
  panel_device_id: "panel-a",
  panel_service_prefix: "nswhite",
  item_id: "automation-a",
  release: "9.3.2"
};

const savedProfile = {
  ...profiler.result(),
  blueprint: "9.3.2",
  monitor: "1.8.0-rc.2"
};

assert.equal(
  context.saveProfile(config, savedProfile),
  true
);

console.log("PASS: Profile saved");

assert.equal(
  context.loadProfile(config).summary.calls,
  4
);

console.log("PASS: Profile restored");

assert.equal(
  context.loadProfile({
    ...config,
    release: "9.3.3"
  }),
  null
);

console.log("PASS: Profile version isolation");

assert.equal(
  context.loadProfile({
    ...config,
    panel_device_id: "panel-b"
  }),
  null
);

console.log("PASS: Profile panel isolation");

assert.equal(
  context.saveProfile(config, {
    ...savedProfile,
    status: "incomplete"
  }),
  false
);

console.log("PASS: Incomplete profile rejected");

assert.equal(
  context.saveProfile(config, {
    ...savedProfile,
    context_mismatches: 1
  }),
  false
);

console.log("PASS: Contaminated profile rejected");

assert.equal(
  context.loadProfile(config).summary.calls,
  4
);

console.log("PASS: Previous valid profile preserved");

storage.set(
  context.storageKey(config),
  "{invalid json"
);

assert.equal(
  context.loadProfile(config),
  null
);

console.log("PASS: Invalid storage handled");

console.log("ALL PROFILE STORAGE TESTS PASSED");
