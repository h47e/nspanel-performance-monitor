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

for (const name of [
  "00-i18n.js",
  "10-navigation.js",
  "11-language.js"
]) {
  vm.runInContext(
    fs.readFileSync("src/" + name, "utf8"),
    context
  );
}

function check(name, code) {
  assert.equal(vm.runInContext(code, context), true);
  console.log("PASS:", name);
}

check("Six navigation tabs", `
  NSP_NAV_TABS.length === 6
`);

check("Unique navigation identifiers", `
  new Set(NSP_NAV_TABS.map(t => t[0])).size === 6
`);

check("Default tab", `
  nspNavigationTab(null) === "overview"
`);

check("Invalid tab fallback", `
  nspNavigationTab("invalid") === "overview"
`);

check("All tabs accepted", `
  NSP_NAV_TABS.every(
    t => nspNavigationTab(t[0]) === t[0]
  )
`);

check("Navigation panel isolation", `
  nspNavigationKey({
    config: {panel_device_id: "a", item_id: "1"}
  }) !== nspNavigationKey({
    config: {panel_device_id: "b", item_id: "1"}
  })
`);

check("Navigation version independence", `
  nspNavigationKey({
    config: {
      panel_device_id: "a",
      item_id: "1",
      release: "9.3.2"
    }
  }) === nspNavigationKey({
    config: {
      panel_device_id: "a",
      item_id: "1",
      release: "9.3.3"
    }
  })
`);

check("Default language preference", `
  nspReadLanguage() === null
`);

check("YAML language respected", `
  nspLanguage({config: {language: "ru"}}) === "ru"
`);

check("Russian preference saved", `
  nspSaveLanguage("ru") &&
  nspReadLanguage() === "ru"
`);

check("English preference saved", `
  nspSaveLanguage("en") &&
  nspReadLanguage() === "en"
`);

check("Manual language overrides YAML", `
  nspLanguage({config: {language: "ru"}}) === "en"
`);

check("Automatic language restored", `
  nspSaveLanguage("auto") &&
  nspReadLanguage() === "auto"
`);

check("Automatic Russian language", `
  nspLanguage({
    _hass: {language: "ru"}
  }) === "ru"
`);

check("Automatic English language", `
  nspLanguage({
    _hass: {language: "en"}
  }) === "en"
`);

check("Invalid language rejected", `
  !nspSaveLanguage("invalid") &&
  nspReadLanguage() === "auto"
`);

check("Idle monitor allows language change", `
  !nspLanguageBusy({})
`);

check("Discovery protection", `
  nspLanguageBusy({scanning: true})
`);

check("Refresh protection", `
  nspLanguageBusy({child: {busy: true}})
`);

check("Benchmark protection", `
  nspLanguageBusy({child: {testRunning: true}})
`);

check("Initialization protection", `
  nspLanguageBusy({child: {initBusy: true}})
`);

check("RTT protection", `
  nspLanguageBusy({child: {rttBusy: true}})
`);

check("Series token protection", `
  nspLanguageBusy({child: {initSeriesToken: true}})
`);

check("Active script protection", `
  nspLanguageBusy({
    child: {scriptsActive: () => true}
  })
`);

console.log("ALL NAVIGATION AND LANGUAGE TESTS PASSED");
