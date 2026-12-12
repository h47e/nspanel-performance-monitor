<p align="center">
  <img src="docs/branding/banner.svg" alt="NSPanel Performance Monitor" width="100%">
</p>

# NSPanel Performance Monitor

[![Tests](https://github.com/h47e/nspanel-performance-monitor/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/h47e/nspanel-performance-monitor/actions/workflows/test.yml)

[![Release](https://img.shields.io/github/v/release/h47e/nspanel-performance-monitor?color=238636)](https://github.com/h47e/nspanel-performance-monitor/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/h47e/nspanel-performance-monitor/total)](https://github.com/h47e/nspanel-performance-monitor/releases)
[![Home Assistant](https://img.shields.io/badge/Home%20Assistant-Dashboard-039BE5?logo=homeassistant&logoColor=white)](https://www.home-assistant.io/)
[![ESPHome](https://img.shields.io/badge/ESPHome-Supported-168D97)](https://esphome.io/)
[![License](https://img.shields.io/github/license/h47e/nspanel-performance-monitor)](LICENSE)
[![GitHub Stars](https://img.shields.io/github/stars/h47e/nspanel-performance-monitor)](https://github.com/h47e/nspanel-performance-monitor/stargazers)


[Русская документация](https://github.com/h47e/nspanel-performance-monitor/blob/main/README.ru.md) · [Releases](https://github.com/h47e/nspanel-performance-monitor/releases) · [Report an issue](https://github.com/h47e/nspanel-performance-monitor/issues) · [Changelog](https://github.com/h47e/nspanel-performance-monitor/blob/main/CHANGELOG.md)

A custom Home Assistant dashboard card for measuring NSPanel Easy performance and monitoring ESP32 diagnostics. It helps you see how long Blueprint actions take, measure page transition latency and compare results after updates.

Since version 1.7.0, compatible panels, their automations, Blueprint versions and diagnostic sensors can be discovered automatically. A normal installation does not require SSH, API tokens, custom test scripts or manual device IDs.

## Screenshots

![Overview](docs/images/01-overview.png)

<details>
<summary>Initialization profiler</summary>

![Initialization profiler](docs/images/02-init-profiler.png)

</details>

<details>
<summary>Automated benchmarks</summary>

![Automated benchmarks](docs/images/03-benchmark.png)

</details>

<details>
<summary>Benchmark archive</summary>

![Benchmark archive](docs/images/04-benchmark-archive.png)

</details>

<details>
<summary>Version comparison</summary>

![Version comparison](docs/images/05-version-comparison.png)

</details>

<details>
<summary>Trace history</summary>

![Trace history](docs/images/06-trace-history.png)

</details>

<details>
<summary>RTT measurements</summary>

![RTT measurements](docs/images/07-rtt.png)

</details>

<details>
<summary>ESP32 diagnostics</summary>

![ESP32 diagnostics](docs/images/08-esp32-diagnostics.png)

</details>

## What's new in 1.8.1

A redesigned interface with six dedicated tabs,
compact navigation and built-in language selection.

| Tab | Features |
| --- | --- |
| Overview | Initialization metrics, page performance and device diagnostics |
| Initialization | Single initialization test and API profiling |
| Benchmarks | Automated tests, statistics and recurring delay detection |
| Archive | Benchmark history, baseline comparison and trace history |
| RTT | Page transition latency and configurable test cycles |
| ESP32 | Device diagnostics and 24-hour history charts |

### Interface improvements

- Compact header with device selection.
- Auto, Russian and English language selector.
- Persistent language and navigation preferences.
- Collapsible device settings.
- Grouped performance metrics.
- Collapsible benchmark statistics and detailed results.
- Timestamp-based ESP32 charts with measurement scales.
- Responsive desktop and mobile layouts.

Existing configuration, resource paths and browser
archives are preserved when upgrading from 1.8.0.

## What's new in 1.8.0

| Feature | Description |
| --- | --- |
| Initialization profiler | Direct capture of ESPHome service calls |
| API timeline | Individual intervals with microsecond timestamp precision |
| Automated benchmarks | Repeatable series of 5, 10 or 20 initialization tests |
| Performance statistics | Minimum, maximum, mean, median and P95 |
| Delay analysis | Startup latency and recurring slow intervals |
| Benchmark archive | Up to 100 completed series per panel and automation |
| Baseline comparison | Absolute and percentage performance differences |
| Performance history | Charts of archived benchmark results |
| JSON import and export | Backup and reuse benchmark measurements |

## Real-world benchmark

Tested with H47E NSPanel Easy Blueprint 9.3.2.

| Metric | Result |
| --- | ---: |
| Successful initializations | 40 / 40 |
| Benchmark series | 2 |
| Tests per series | 20 |
| Pause between tests | 3 seconds |
| Mean initialization time across both series | 653.84 ms |
| Initialization API calls per test | 55 |
| Entity bindings per test | 72 |

### Blueprint optimization example

| Configuration | API calls |
| --- | ---: |
| Original measured configuration | 157 |
| Optimized Blueprint 9.3.2 | 55 |
| Reduction | 65.0% |

These results demonstrate Blueprint optimization measured
with the monitor. The monitor itself does not reduce API calls.

Results depend on the Blueprint, firmware, panel configuration
and Home Assistant workload.

## What you can monitor

| Feature | What it shows |
| --- | --- |
| Automation traces | Processing duration, ESPHome calls, errors and duplicate updates where supported by the Blueprint |
| Page statistics | Processing time for the home, entity and weather pages, and other supported pages |
| RTT test | Time from sending a page command to receiving its matching page_changed event |
| ESP32 diagnostics | Free heap, largest free block, Wi-Fi signal, loop time, uptime and firmware/TFT versions, when exposed by ESPHome |
| Version comparison | Performance archives and RTT sessions for different Blueprint versions |
| Data export | JSON import/export for supported archives and RTT export |

## Requirements

- Home Assistant with a working ESPHome-connected NSPanel Easy installation and a compatible Blueprint automation.
- Administrator permissions for discovery and automation traces.
- Diagnostic sensors exposed by the firmware for ESP32 metrics; Recorder history for historical charts.
- Automatic discovery expects a compatible `nspanel_easy_blueprint.yaml` and an unambiguous automation/device binding. The folder name is not important.

Tested with Home Assistant 2026.12, one physical NSPanel, Blueprint 9.2.3, 9.2.5 and 9.3.2, and the [H47E NSPanel Easy modification](https://github.com/h47e/H47E-NSPanel-Easy). Compatibility with other firmware layouts and multiple physical panels has not yet been fully validated.

## Installation through Home Assistant Marketplace

### 1. Install the card

1. Open **Settings → Marketplace** in Home Assistant.
2. Open the option to add a custom repository by link.
3. Enter this repository URL:

   ```text
   https://github.com/h47e/nspanel-performance-monitor
   ```

4. If prompted for a category, select **Dashboard**.
5. Open **NSPanel Performance Monitor** and install the latest release.
6. Reload Home Assistant in your browser. Marketplace registers the JavaScript resource automatically.

> Installation adds a dashboard card resource, not a new sidebar dashboard.

### 2. Create a full-width dashboard

1. Open **Settings → Dashboards** (the menu name can vary by language).
2. Add a new dashboard from scratch. Name it **NSPanel Performance**.
3. Enable **Show in sidebar** if you want a separate menu item. Administrator-only access is recommended.
4. Open the dashboard and enter edit mode.
5. Create a new view with the **Panel (single card)** layout, title **NSPanel** and icon `mdi:speedometer`. If an existing Sections view cannot change its layout, create a new view instead.

### 3. Add the monitor

1. Click **Add card** in the new view.
2. Select the **Cards** tab, not **Entities**.
3. Search for **NSPanel Performance Monitor** and select the community card.
4. Leave the device selection and Blueprint version empty for automatic discovery. Leave the language on Auto.
5. Save the card and finish editing.

The monitor should find the NSPanel and display its Blueprint version. Use **Find panels** to repeat discovery. You can also add the card to an existing dashboard; the Panel layout is recommended because the monitor is wide.

## YAML configuration

YAML is optional. If you prefer to use the dashboard editor's raw configuration, use one of the following examples.

### Single card

Paste this into the **Manual** card editor:

```yaml
type: custom:nspanel-performance-monitor
```

### Complete dashboard

Paste this into the dashboard's **Raw configuration editor** (not the individual card editor). Use a new dashboard, or back up its existing configuration first.

```yaml
title: NSPanel Performance
views:
  - title: NSPanel
    path: nspanel
    icon: mdi:speedometer
    type: panel
    cards:
      - type: custom:nspanel-performance-monitor
```

[Open the full dashboard example](https://github.com/h47e/nspanel-performance-monitor/blob/main/examples/dashboard.yaml)

### Optional settings

```yaml
type: custom:nspanel-performance-monitor
language: en
allow_rtt: true
# release: "9.2.3"
# device_ids:
#   - "YOUR_DEVICE_REGISTRY_ID"
```

| Option | Default / purpose |
| --- | --- |
| `language` | `auto`: use Home Assistant language (English or Russian interface); `en` or `ru` overrides it |
| `device_ids` | Empty: discover all compatible devices; select specific devices in the visual editor |
| `release` | Automatic: read the version from the actual Blueprint name, e.g. a name ending in (9.2.3). Set a quoted version only if detection fails or an override is required |
| `allow_rtt` | Enabled for automatically discovered profiles unless explicitly disabled; tests run only when started |
| `blueprint_path` | Optional exact path relative to the automation Blueprint directory; normally omit it |
| `panels` | Advanced explicit profiles; edit in YAML mode |

[Advanced manual configuration example](https://github.com/h47e/nspanel-performance-monitor/blob/main/examples/dashboard-advanced.yaml). Replace all example identifiers, versions and timestamps with your own values. Existing manual profiles remain supported. Optional indicator scripts must be explicitly configured for the correct panel.

## Using the monitor

1. Select the detected panel and choose the statistics source: live traces, the current-version archive or the traces associated with the latest completed RTT test.
2. Use **Test pages** or the RTT test to switch through supported display pages. Choose 3, 5, 10 or 20 cycles. Keep the dashboard visible and do not touch the panel during the test.
3. Export the archive and RTT results before changing the Blueprint. Repeat the test under similar conditions after an update.

The Blueprint duration is Home Assistant automation processing time. RTT is page-change confirmation latency, **not** complete display rendering time. The ESP32 loop-time sensor may report a maximum delay rather than an average; interpret it according to the firmware.

Page tests change the display. Optional indicator tests can toggle real lights; they still require a configured external script.

### Initialization benchmark

Click **Run initialization test** to request the selected
panel's settings again and capture the resulting trace.
No automation reload or browser console is required.

The monitor shows processing duration, expected subscription
count, ESPHome calls and trace errors. The last result is
stored separately for each panel and Blueprint version.

The API count may include:

- Observed calls recorded in the trace.
- Inferred calls reconstructed from subscription counters.
- An approximation (≈) or lower bound (≥) when required.

The benchmark requires compatible firmware and enabled
performance tests (`allow_rtt`). It does not measure
the complete ESP32 boot or display rendering time.

## Comparing Blueprint versions

1. Select the NSPanel device.
2. Run an initialization benchmark with 20 tests.
3. Set the pause between tests to 3 seconds.
4. Export the completed benchmark as JSON.
5. Select the archived benchmark as the baseline.
6. Update the Blueprint.
7. Repeat the benchmark under the same conditions.
8. Compare the new benchmark with the baseline.

The comparison includes:

- Mean initialization time.
- Startup latency.
- Settings transfer intervals.
- Automation trace duration.
- P95 initialization time.
- API calls and entity bindings.
- Absolute and percentage differences.

### Understanding measurements

Initialization profiling captures Home Assistant service
dispatch events. It does not measure the full execution
time inside ESP32 or Nextion display rendering.

The initialization trigger is included in the captured
event count but excluded from the observed Blueprint API
call counter.

For example, 56 captured events may represent 55 Blueprint
API calls and one initialization trigger.

Use identical test counts, pauses, panel configurations
and similar server workloads for meaningful comparisons.

### Benchmark storage

Completed series are automatically archived in browser
localStorage.

The archive holds up to 100 compact benchmark records
per panel and automation. The selected baseline is
protected from automatic eviction.

Export full JSON reports before clearing browser data.
Compact archive records do not retain all individual
API event payloads.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| Card missing from the picker | Select the Cards tab, reload the browser and verify that the monitor resource is registered as a JavaScript module |
| Custom element doesn't exist | Verify that the JavaScript resource URL is reachable and that only one monitor version is registered |
| Old version after an update | Reload with Ctrl+Shift+R; if necessary, open a fresh browser session or temporarily disable the browser cache in developer tools |
| Marketplace reports the new version but loads the old file | If upgrading from the former repository name, export archives, uninstall the old Marketplace entry, remove its old custom repository registration and add the current repository again. Check for stale monitor resources without removing other cards' resources |
| No panels found | Verify ESPHome is online, the Blueprint automation exists and is linked to the correct device, and your user has administrator access. Use Find panels; check the selected device filter |
| Blueprint version not detected | Specify the actual Blueprint version in the visual editor or set the quoted `release` value |
| Missing charts or diagnostics | Verify the corresponding sensors exist and Recorder retains their history |
| Tests unavailable | Verify the firmware services and current-page sensor are available, RTT is allowed and the panel is not already running a test |

For a standard Marketplace installation, the expected resource path is:

```text
/local/community/nspanel-performance-monitor/nspanel-performance-monitor.js
```

Marketplace can append a version query parameter. Do not register a development resource alongside the Marketplace resource.

## Manual installation (alternative)

1. Download `nspanel-performance-monitor.js` from the [latest release](https://github.com/h47e/nspanel-performance-monitor/releases/latest).
2. Copy it to `/config/www/nspanel-performance/nspanel-performance-monitor.js`.
3. Open **Settings → Dashboards → Resources** (or **Manage resources** in the dashboard menu).
4. Add the following resource as **JavaScript Module**:

```text
/local/nspanel-performance/nspanel-performance-monitor.js?v=1.8.1
```

5. Reload the browser and add the card as described above.

When updating manually, keep the filename and directory unchanged but update the version query parameter to match the new file. Do not use manual installation at the same time as Marketplace. Legacy HACS installation has not yet been validated.

## Data storage and limitations

Archives are stored in the browser's localStorage, not on the Home Assistant server. Data is collected while the dashboard is active. Clearing site data or changing browser profiles can remove or hide existing results. Export JSON backups regularly. Multiple-panel support exists, but testing with multiple physical panels is still pending.

## Development and support

- [Development and automated deployment](https://github.com/h47e/nspanel-performance-monitor/blob/main/DEVELOPMENT.md)
- [Release history](https://github.com/h47e/nspanel-performance-monitor/releases)
- [Issue tracker](https://github.com/h47e/nspanel-performance-monitor/issues)
- [H47E NSPanel Easy](https://github.com/h47e/H47E-NSPanel-Easy)
- [Tested Blueprint branch](https://github.com/h47e/H47E-NSPanel-Easy/tree/h47e/performance-1.6)
- [Original NSPanel Easy project](https://github.com/edwardtfn/NSPanel-Easy)

When reporting a problem, include the monitor version, Home Assistant version, Blueprint version and relevant error messages. Remove private IDs, addresses and access tokens from logs.

[MIT license](https://github.com/h47e/nspanel-performance-monitor/blob/main/LICENSE)
