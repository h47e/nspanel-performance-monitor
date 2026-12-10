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

const autoConfigHost = {
  build() {}
};

wrapper.setConfig.call(autoConfigHost, {
  release: "9.2.3",
  language: "ru"
});

assert.equal(autoConfigHost.profiles.length, 0);

console.log("PASS configuration without panel profiles");

for (const path of [
  "h47e/nspanel_easy_blueprint.yaml",
  "nspanel/nspanel_easy_blueprint.yaml",
  "example/nspanel_easy_blueprint.yaml"
]) {
  assert.equal(
    wrapper.matchesBlueprint.call(
      {config: {}}, {path}
    ),
    true
  );
}

assert.equal(
  wrapper.matchesBlueprint.call(
    {config: {}},
    {path: "other/unknown_blueprint.yaml"}
  ),
  false
);

console.log("PASS Blueprint path independence");

const autoCard = registry.get(
  "nspanel-performance-monitor"
);

assert.equal(
  typeof autoCard.getStubConfig,
  "function"
);

assert.equal(
  typeof autoCard.getConfigForm,
  "function"
);

console.log("PASS visual card editor");

const configReads = [];

const autoHost = Object.assign(
  Object.create(wrapper),
  {
    config: {
      release: "9.2.3",
      language: "ru"
    },

    profiles: [],
    scanning: false,
    scanned: false,

    _hass: {
      states: {
        "automation.example": {
          attributes: {id: "auto-test-001"}
        }
      },

      services: {
        esphome: {
          example_component_text_list: {},
          example_component_val: {}
        }
      },

      callWS: async message => {
        if (message.type === "blueprint/list") {
          return {
            "example/nspanel_easy_blueprint.yaml": {
              name: "NSPanel Easy (9.2.3)"
            },
            "unused/nspanel_easy_blueprint.yaml": {
              name: "NSPanel Easy (9.2.2)"
            }
          };
        }

        if (message.type === "search/related") {
          return {
            automation:
              message.item_id.startsWith("example/")
                ? ["automation.example"]
                : []
          };
        }

        if (message.type === "config/area_registry/list") {
          return [{
            area_id: "hall-test",
            name: "Hall"
          }];
        }
        if (message.type === "config/device_registry/list") {
          return [{
            id: "device-test",
            name: "example",
            model: "NSPanel",
            area_id: "hall-test"
          }];
        }

        return [
          {
            device_id: "device-test",
            platform: "esphome",
            entity_id: "sensor.example_current_page"
          },
          {
            entity_id: "automation.example",
            unique_id: "auto-test-001"
          },
          {
            entity_id: "automation.unrelated",
            unique_id: "unrelated-001"
          }
        ];
      },

      callApi: async (method, path) => {
        configReads.push(path);

        assert.equal(
          path,
          "config/automation/config/auto-test-001"
        );

        return {
          use_blueprint: {
            path: "example/nspanel_easy_blueprint.yaml",
            input: {nspanel_name: "device-test"}
          }
        };
      }
    },

    $: () => ({}),
    put() {},
    fillSelect() {},
    renderComparison() {},

    selectPanel(id) {
      this.selectedId = id;
    }
  }
);

(async () => {
  await autoHost.discover();

  assert.equal(autoHost.profiles.length, 1);

  const p = autoHost.profiles[0];

  assert.equal(p.item_id, "auto-test-001");
  assert.equal(p.panel_device_id, "device-test");
  assert.equal(p.panel_service_prefix, "example");
  assert.equal(p.diagnostics.page, "sensor.example_current_page");
  assert.equal(p.allow_rtt, true);
  assert.equal(autoHost.selectedId, "device-test");

  console.log("PASS automatic panel discovery");
  console.log("PASS correct automation binding");
  console.log("PASS automatic diagnostic mapping");
  console.log("PASS RTT available for discovered panel");
  autoHost.profiles = [];
  autoHost.config = {
    ...autoHost.config,
    device_ids: ["other-device"]
  };

  await autoHost.discover();

  assert.equal(autoHost.profiles.length, 0);
  console.log("PASS unselected device excluded");

  autoHost.config.device_ids = ["device-test"];

  await autoHost.discover();

  assert.equal(autoHost.profiles.length, 1);
  assert.equal(
    autoHost.profiles[0].panel_device_id,
    "device-test"
  );

  console.log("PASS selected device discovered");

  assert(configReads.length > 0);

  assert(configReads.every(path =>
    path === "config/automation/config/auto-test-001"
  ));

  console.log("PASS unrelated automations not requested");

  assert.equal(autoHost.profiles[0].name, "Hall");

  console.log("PASS automatic area name");

  autoHost.profiles = [];
  delete autoHost.config.release;

  await autoHost.discover();

  assert.equal(autoHost.profiles.length, 1);
  assert.equal(autoHost.profiles[0].release, "9.2.3");

  console.log("PASS actual Blueprint version resolved");
  console.log("PASS unused Blueprint ignored");

  console.log("RC5 DISCOVERY TESTS PASSED");

  console.log("\\nAUTO SETUP TESTS PASSED");
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});

const blueprintMetadata = {
  "example/nspanel_easy_blueprint.yaml": {
    name: "NSPanel Easy (9.2.3)"
  },

  "another/nspanel_easy_blueprint.yaml": {
    metadata: {
      name: "NSPanel Easy (9.2.4)"
    }
  },

  "unknown/nspanel_easy_blueprint.yaml": {
    name: "NSPanel Easy"
  }
};

const resolveVersion = (path, config = {}) =>
  wrapper.resolveBlueprintVersion.call(
    {config},
    path,
    blueprintMetadata
  );

assert.equal(
  resolveVersion("example/nspanel_easy_blueprint.yaml"),
  "9.2.3"
);

console.log("PASS automatic Blueprint version");


assert.equal(
  resolveVersion("another/nspanel_easy_blueprint.yaml"),
  "9.2.4"
);

console.log("PASS independent panel versions");


assert.equal(
  resolveVersion(
    "example/nspanel_easy_blueprint.yaml",
    {release: "9.2.5"}
  ),
  "9.2.5"
);

console.log("PASS manual version override");


assert.equal(
  resolveVersion("unknown/nspanel_easy_blueprint.yaml"),
  null
);

console.log("PASS unknown version rejected");


assert.equal(
  resolveVersion("missing/blueprint.yaml"),
  null
);

console.log("PASS missing metadata rejected");


assert.equal(
  context.nspLanguage({
    config: {},
    _hass: {language: "ru"}
  }),
  "ru"
);

assert.equal(
  context.nspLanguage({
    config: {},
    _hass: {language: "en"}
  }),
  "en"
);

console.log("PASS Home Assistant language");

console.log("\nRC2 VERSION DETECTION TESTS PASSED");

const builtinHost = {
  config: {
    panel_device_id: "device-test",
    panel_service_prefix: "example",
    diagnostics: {
      page: "sensor.example_current_page"
    }
  },

  _hass: {
    services: {
      esphome: {
        example_component_text_list: {},
        example_component_val: {}
      }
    },
    states: {
      "sensor.example_current_page": {
        state: "home_simple"
      }
    }
  }
};

const builtinAvailable = () =>
  panel.builtinPagesAvailable.call(builtinHost);

assert.equal(builtinAvailable(), true);

console.log("PASS built-in page test without script");

builtinHost.config.allow_rtt = false;

assert.equal(builtinAvailable(), false);

console.log("PASS explicit RTT disable");

builtinHost.config.allow_rtt = true;
builtinHost.config.page_test = "script.example";

assert.equal(builtinAvailable(), false);

console.log("PASS external script compatibility");

delete builtinHost.config.page_test;

builtinHost._hass.states[
  "sensor.example_current_page"
].state = "unavailable";

assert.equal(builtinAvailable(), false);

console.log("PASS unavailable panel rejected");

builtinHost._hass.states[
  "sensor.example_current_page"
].state = "home_simple";

delete builtinHost._hass.services.esphome
  .example_component_val;

assert.equal(builtinAvailable(), false);

console.log("PASS missing ESPHome service rejected");

console.log("\nRC3 BUILT-IN TESTS PASSED");


const matchesDevice = (config, id) =>
  wrapper.matchesSelectedDevice.call({config}, id);

assert.equal(matchesDevice({}, "panel-a"), true);

assert.equal(
  matchesDevice({device_ids: []}, "panel-a"),
  true
);

assert.equal(
  matchesDevice(
    {device_ids: ["panel-a", "panel-b"]},
    "panel-b"
  ),
  true
);

assert.equal(
  matchesDevice(
    {device_ids: ["panel-a"]},
    "panel-b"
  ),
  false
);

console.log("PASS optional device filter");

assert.throws(() =>
  wrapper.setConfig.call(
    {build() {}},
    {device_ids: "invalid"}
  )
);

console.log("PASS invalid device filter rejected");

const deviceField = registry.get(
  "nspanel-performance-monitor"
).getConfigForm().schema.find(
  field => field.name === "device_ids"
);

assert.equal(
  deviceField.selector.device.multiple,
  true
);

console.log("PASS multi-device editor");

console.log("\nRC4 DEVICE SELECTION TESTS PASSED");

// TRACE ACCOUNTING TESTS

{
  const parser = registry.get(
    "nspanel-performance"
  ).prototype;

  const service = (name, data = {}) => ({
    result: {
      params: {
        domain: "esphome",
        service: "test_" + name,
        service_data: data
      }
    }
  });

  const fixture = ({
    legacy = 20,
    batch = 0,
    expected = 72,
    error = false,
    end = true,
    status = "finished"
  } = {}) => {
    const trace = {
      other: Array.from(
        {length: 84},
        () => service("component_val")
      ),
      subscriptions: Array.from(
        {length: legacy},
        () => service("api_subscribe", {
          push_id: "test-push"
        })
      ),
      batches: Array.from(
        {length: batch},
        () => service("api_subscribe_batch", {
          push_id: "test-push",
          binding_text: Array(64).fill("")
        })
      )
    };

    if (end) {
      trace.end = [
        service("api_subscribe_end", {
          push_id: "test-push",
          count: expected
        })
      ];
    }

    if (error) {
      trace.failure = [{error: "test error"}];
    }

    return {
      run_id: "accounting-test",
      timestamp: {
        start: "2026-12-10T16:30:00Z",
        finish: "2026-12-10T16:30:02Z"
      },
      script_execution: status,
      trace
    };
  };

  const parse = options =>
    parser.parseTrace.call({}, fixture(options));

  const legacy = parse();

  assert.equal(legacy.api_calls, 105);
  assert.equal(legacy.api_calls_inferred, 52);
  assert.equal(legacy.api_calls_estimated, 157);
  console.log("PASS legacy: 105 + 52 = 157");

  const batch = parse({legacy: 0, batch: 9});

  assert.equal(batch.api_calls, 94);
  assert.equal(batch.api_calls_inferred, 0);
  assert.equal(batch.api_calls_estimated, 94);
  console.log("PASS batch: 94, no correction");

  assert.equal(
    parse({expected: 20}).api_calls_inferred, 0
  );

  assert.equal(
    parse({legacy: 19}).api_calls_inferred, 0
  );

  assert.equal(
    parse({error: true}).api_calls_inferred, 0
  );

  assert.equal(
    parse({status: "error"}).api_calls_inferred, 0
  );

  assert.equal(
    parse({end: false}).api_calls_inferred, 0
  );

  assert.equal(
    parse({batch: 1}).api_calls_inferred, 0
  );

  assert.equal(
    parse({expected: null}).api_calls_inferred, 0
  );

  assert.equal(
    parse({expected: "invalid"}).api_calls_inferred, 0
  );

  const mismatched = fixture();

  mismatched.trace.end[0]
    .result.params.service_data.push_id = "another-push";

  assert.equal(
    parser.parseTrace.call({}, mismatched)
      .api_calls_inferred, 0
  );

  console.log("PASS unsafe corrections rejected");

  const archiveProto = registry.get(
    "nspanel-performance-v12"
  ).prototype;

  const normalize = row =>
    archiveProto.normalizeArchiveRow.call(
      archiveProto,
      {...row, event: "boot"},
      "9.2.5"
    );

  const archived = normalize(legacy);

  assert.equal(archived.api_calls, 105);
  assert.equal(archived.api_calls_inferred, 52);
  assert.equal(archived.api_calls_estimated, 157);

  const old = normalize({
    ...legacy,
    api_count_schema: undefined
  });

  assert.equal(old.api_calls, 105);
  assert.equal(old.api_calls_inferred, 0);
  assert.equal(old.api_count_schema, 0);

  console.log("PASS archive compatibility");
  console.log("ALL TRACE ACCOUNTING TESTS PASSED");
}

// INIT CAPTURE TESTS
{
  const capture = context.nspInitResult;

  assert.equal(typeof capture, "function");

  const profile = {
    panel_device_id: "test-device",
    panel_service_prefix: "test"
  };

  const parse = () => ({
    status: "finished",
    duration_ms: 1264,
    api_calls: 94,
    api_calls_inferred: 0,
    api_calls_estimated: 94,
    errors: 0
  });

  const fixture = ({
    device = "test-device",
    step = "reload",
    prefix = "test",
    finish = true,
    end = true
  } = {}) => ({
    timestamp: {
      start: "2026-12-10T16:30:00Z",
      finish: finish
        ? "2026-12-10T16:30:01Z"
        : null
    },
    trace: {
      trigger: [{
        changed_variables: {
          trigger: {
            event: {
              data: {
                type: "boot",
                step,
                device_id: device
              }
            }
          }
        }
      }],
      batch: Array.from({length: 9}, () => ({
        result: {
          params: {
            domain: "esphome",
            service: prefix + "_api_subscribe_batch"
          }
        }
      })),
      end: end ? [{
        result: {
          params: {
            domain: "esphome",
            service: prefix + "_api_subscribe_end",
            service_data: {count: 72}
          }
        }
      }] : []
    }
  });

  const result = capture(fixture(), profile, parse);

  assert.equal(result.expected, 72);
  assert.equal(result.batch, 9);
  assert.equal(result.mode, "batch");
  assert.equal(result.row.duration_ms, 1264);

  console.log("PASS initialization trace captured");

  for (const options of [
    {device: "wrong-device"},
    {prefix: "wrong-panel"},
    {step: "start"},
    {finish: false},
    {end: false}
  ]) {
    assert.equal(
      capture(fixture(options), profile, parse),
      null
    );
  }

  assert.equal(
    capture(fixture(), profile, () => ({
      ...parse(),
      errors: 1
    })),
    null
  );

  assert.equal(
    capture(fixture(), profile, () => ({
      ...parse(),
      status: "error"
    })),
    null
  );

  console.log("PASS unrelated and failed traces rejected");

  const proto = registry.get(
    "nspanel-performance-monitor-panel"
  ).prototype;

  const key = (item_id, release) =>
    proto.initStorageKey.call({
      config: {item_id, release}
    });

  assert.notEqual(
    key("panel-a", "9.2.5"),
    key("panel-b", "9.2.5")
  );

  assert.notEqual(
    key("panel-a", "9.2.5"),
    key("panel-a", "9.2.6")
  );

  console.log("PASS panel and version isolation");
  console.log("ALL INIT CAPTURE TESTS PASSED");
}
