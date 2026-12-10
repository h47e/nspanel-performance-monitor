# NSPanel Performance Monitor

Automatic NSPanel Easy performance monitoring
for Home Assistant.

[Русская документация](README.ru.md)

## Installation

1. Open Home Assistant Marketplace.
2. Add the custom repository:
   https://github.com/h47e/nspanel-performance-monitor
3. Install NSPanel Performance Monitor.
4. Add the card using the dashboard editor.

The monitor automatically discovers compatible panels,
automations, Blueprint versions and diagnostic sensors.

Administrator permissions are required for discovery
and automation trace access.

## Minimal configuration

```yaml
type: custom:nspanel-performance-monitor
```

No manual device IDs or sensor IDs are required.

## Features

- Automatic NSPanel discovery.
- Automatic Blueprint version detection.
- Native visual configuration editor.
- Multiple panel profiles.
- ESP32 diagnostics.
- Automation trace analysis.
- Built-in page transition tests.
- RTT benchmarks.
- Blueprint version comparison.
- Local performance archives.
- JSON import and export.
- English and Russian interfaces.

## Optional configuration

| Option | Description |
|---|---|
| language | auto, ru or en |
| release | Manual Blueprint version override |
| device_ids | Selected devices |
| allow_rtt | Enable page transition tests |
| blueprint_path | Explicit Blueprint path |
| panels | Advanced manual panel profiles |

Examples:

- examples/dashboard.yaml
- examples/dashboard-advanced.yaml

Existing manual configurations remain supported.

## Measurements

Blueprint duration measures automation processing time.

RTT measures page confirmation latency, not complete
display rendering time.

## Storage

Archives are stored in browser localStorage.
Export JSON backups regularly.

Monitoring collects traces while the dashboard is active.
There is no continuous server-side collector.

## Safety

Page tests switch display pages.

Optional indicator tests may toggle real lighting.
Indicator tests require an explicitly configured script.

## Manual installation

Copy dist/nspanel-performance-monitor.js to
/config/www/nspanel-performance/.

Add the following JavaScript module resource:

/local/nspanel-performance/nspanel-performance-monitor.js

Use a version query parameter when updating manually.

## Compatibility

Tested with the current NSPanel Easy modification
on one physical panel.

Multiple physical panels and legacy HACS installation
require further validation.

Marketplace installation of 1.7.0 is pending validation.

## Development

Requirements: Python 3 and Node.js 18 or later.

    python3 build.py
    node tests/monitor.test.cjs

See DEVELOPMENT.md for automated SSH deployment.

## Related project

https://github.com/h47e/NSPanel-Easy

## License

MIT
