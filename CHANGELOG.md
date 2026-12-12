# Changelog

## 1.8.1 - 2026-12-12

### User interface

- Six dedicated navigation tabs.
- Compact header and collapsible device settings.
- Navigation icons and persistent tab selection.
- Grouped initialization and trace metrics.
- Responsive desktop and mobile layouts.

### Localization

- Built-in Auto, RU and EN language selector.
- Persistent browser language preference.
- Protection against language changes during tests.

### Benchmarks and archive

- Compact primary benchmark statistics.
- Collapsible additional statistics and test results.
- Dedicated benchmark, comparison and trace history tabs.
- Automatic navigation to selected comparisons.

### ESP32 diagnostics

- Two-column desktop layout.
- Timestamp-based history charts.
- Numeric value scales and measurement units.
- Dedicated RTT cycle selector.

### Compatibility

- Existing configuration and resource paths preserved.
- Existing browser archives preserved.
- No Blueprint or ESPHome firmware update required.

### Validation

- 24 navigation and language tests passed.
- Existing regression tests passed.
- Release asset verified using SHA256.
- Tested with Blueprint 9.3.2.

### Known limitations

- Language changes reload the dashboard.
- Archives are stored in browser localStorage.
- Multiple physical panels require further validation.


## 1.8.0 - 2026-12-11

### Initialization profiler

- Direct ESPHome API event capture.
- Microsecond timestamp precision.
- Individual call timing and initialization timeline.
- Slow API interval detection.
- Context validation and incomplete capture detection.
- Persistent profiles isolated by panel and Blueprint version.

### Automated benchmarks

- Configurable series of 5, 10 or 20 initialization tests.
- Configurable pause between tests.
- Safe cancellation and concurrent test protection.
- Minimum, maximum, mean, median and P95 statistics.
- Separate startup and settings transfer timing.
- Recurring delay detection.
- Stacked timing charts.
- Full benchmark JSON export.

### Benchmark archive

- Automatic archiving of completed benchmarks.
- Import of previously exported benchmark JSON.
- Duplicate prevention.
- Compact browser-based storage.
- Up to 100 archived series per panel and automation.
- Baseline selection and protection from automatic eviction.
- Absolute and percentage performance comparison.
- Test condition warnings.
- Historical performance charts.

### Improvements

- Correct initialization API call counter.
- Improved benchmark controls.
- English and Russian localization.
- Backward-compatible dashboard configuration.
- Existing Lovelace resource path preserved.

### Validation

- 68 profiler, benchmark and archive checks passed.
- Existing regression tests passed.
- Tested with H47E NSPanel Easy Blueprint 9.3.2.
- Two benchmark series with 40 successful initializations.
- Real benchmark JSON import and comparison verified.
- Release asset verified using SHA256.

### Known limitations

- API profiling measures Home Assistant service dispatch intervals,
  not complete ESP32 execution or display rendering.
- Compatible Blueprint and ESPHome services are required.
- Data is stored in browser localStorage.
- Continuous server-side monitoring is not provided.
- Multiple physical panels require further validation.


## 1.7.1

- Built-in initialization benchmark.
- Automatic capture of initialization traces.
- Separate results for each panel and Blueprint version.
- Correct accounting for truncated subscription traces.
- Separate observed and inferred API calls.
- Backward-compatible performance archives.
- Russian and English documentation updated.

Validation:

- Tested with Blueprint 9.2.5.
- Legacy and batch subscription modes verified.
- Marketplace upgrade tested.

Known limitations:

- Initialization duration measures Blueprint execution.
- Inferred call counts are estimates.
- Other truncated actions may remain unaccounted for.
- Results are stored in the browser.
- Multiple physical panels require further testing.

## 1.7.1-rc.2

- Built-in NSPanel initialization benchmark.
- Direct settings refresh without automation reload.
- Automatic capture of initialization traces.
- Separate results for each panel and Blueprint version.
- Automatic archive integration.
- Prevent concurrent performance tests.
- Russian and English interface translations.
- Initialization capture regression tests.

Known limitations:

- Measures Blueprint execution, not full device boot.
- Results are stored in the browser.
- Requires a compatible NSPanel Easy firmware.

## 1.7.1-rc.1

- Correct subscription counts in truncated traces.
- Separate observed and inferred ESPHome calls.
- Mark incomplete trace statistics.
- Preserve existing browser archives.
- Upgrade matching archived traces when possible.
- Add trace accounting regression tests.

Known limitations:

- Inferred call counts are estimates.
- Other truncated actions may remain unaccounted for.
- Older archives may contain incomplete statistics.

## 1.7.0

- Automatic NSPanel discovery.
- Automatic Blueprint version detection.
- Automatic diagnostic sensor mapping.
- Blueprint-folder-independent discovery.
- Native visual card editor.
- Optional multi-device selection.
- Built-in page transition tests.
- Home Assistant language detection.
- Targeted automation discovery.
- Automatic development resource updates.
- Backward compatibility with manual profiles.

Known limitations:

- Indicator tests require an external script.
- Multiple physical panels require further testing.
- Blueprint versions without metadata require manual input.
- Marketplace installation verified on Home Assistant 2026.12 with one physical panel. Upgrades from the former repository name may require reinstalling the Marketplace entry and refreshing the browser cache.


## 1.6.1

- Correct release source and asset alignment.
- Correct Marketplace manifest and documentation.
- Neutral project name and installation paths.
- Preserve existing archives and dashboard compatibility.


## 1.6.0

- Neutral project and card names.
- Stable version-independent card type.
- Neutral JavaScript filename and installation path.
- Automatic migration of existing browser archives.
- Backward compatibility with the old card type.
- No changes to the archive JSON format.


## 1.5.0 - 2026-12-10

First stable release.

- Verified Home Assistant Marketplace installation.
- Verified release asset SHA256.
- Local performance archives.
- Page transition RTT measurements.
- Multiple panel profiles.
- English and Russian interfaces.
- Automated build and regression tests.

Known limitations:

- Browser-based archive storage.
- No continuous server-side collector.
- RTT does not measure complete display rendering.
- Multiple physical panels require further testing.

## 1.5.0-rc.4

- Release preparation.
- English and Russian documentation.
- Generic dashboard configuration example.
- HACS manifest.
- Automated build verification.
- Stable JavaScript filename.

## 1.5.0-rc.3

- English and Russian interface.
- Automatic browser language selection.
- Translation tests.

## 1.5.0-rc.2

- Modular source structure.
- Generic panel configuration.
- Removal of personal device identifiers.
- Automated build and deployment.

## 1.5.0-rc.1

- Live and archived statistics sources.
- RTT measurement window.
- Automated JavaScript tests.
- SSH installer.

## 1.4

- Multiple panel profiles.
- Device discovery.
- Configurable RTT cycles.
- Panel performance comparison.

## 1.3

- Page transition RTT measurement.
- RTT history and export.

## 1.2

- Persistent local performance archive.
- Version isolation.
- JSON import and deduplication.

## 1.1

- Diagnostic history charts.
- Blueprint version comparison.
- Sequential performance tests.

## 1.0

- Initial performance dashboard.
- Automation trace analysis.
- ESP32 diagnostics.
