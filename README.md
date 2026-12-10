# NSPanel Performance Monitor

A Home Assistant dashboard card for monitoring
NSPanel Easy performance.

[Русская документация](README.ru.md)

## Features

- Home Assistant automation trace analysis.
- ESPHome diagnostic sensors.
- Page processing statistics.
- Page transition round-trip time (RTT).
- Blueprint version comparison.
- Local performance archives.
- JSON import and export.
- Multiple panel profiles.
- English and Russian interfaces.

## Requirements

- Home Assistant with a compatible NSPanel Easy setup.
- An ESPHome-connected NSPanel.
- Access to automation traces.
- Recorder history for diagnostic charts.
- Administrator permissions for discovery and trace access.

## Manual installation

1. Copy `dist/nspanel-performance-monitor.js` to
   `/config/www/nspanel-performance/`.
2. Add the following dashboard resource:

   `/local/nspanel-performance/nspanel-performance-monitor.js`

3. Select JavaScript Module as the resource type.
4. Configure the dashboard using `examples/dashboard.yaml`.
5. Replace all example identifiers with your own values.
6. Reload the browser.

## HACS

The repository is prepared for the HACS Dashboard category.
HACS installation has not yet been validated.

## Configuration

| Option | Description |
|---|---|
| language | auto, en or ru |
| panels | List of panel profiles |
| item_id | Automation trace identifier |
| panel_device_id | Home Assistant device registry ID |
| panel_service_prefix | ESPHome service prefix |
| release | Installed Blueprint version |
| since | Start of the current Blueprint measurement period |
| diagnostics | Diagnostic sensor entity IDs |
| allow_rtt | Enable the page transition test |
| page_test | Optional page test script |
| button_test | Optional indicator test script |

## Measurements

Blueprint duration measures automation processing time.

RTT measures the time between sending a page command
and receiving the corresponding page_changed event.
It does not measure complete display rendering.

## Storage

Archives are stored in browser localStorage.

Clearing browser data removes local archives.
Export JSON backups regularly.

Monitoring collects traces while the dashboard is active.
It is not a continuous server-side collector.

## Safety

RTT tests switch display pages.

Optional indicator tests may toggle real lighting.
Configure scripts for the correct panel.

Do not use the panel during an active RTT test.

## Development

Requirements: Python 3 and Node.js 18 or later.

    python3 build.py
    node tests/monitor.test.cjs

The generated JavaScript is located in dist/.

For SSH deployment:

    ./deploy.sh

Configure the SSH host alias `hass` before deployment.

## Project

Designed for H47E NSPanel Easy.

Related project:
https://github.com/h47e/NSPanel-Easy


## Home Assistant Marketplace

For Home Assistant 2026.11 and later:

1. Open Settings > Marketplace.
2. Select Add from link.
3. Enter h47e/nspanel-performance-monitor.
4. Select Dashboard if prompted.
5. Install the card and reload the browser.

For older Home Assistant versions, use HACS
and add the repository as a custom Dashboard repository.

Marketplace installation has been verified
with Home Assistant 2026.12.

Multi-panel operation with multiple physical devices
and legacy HACS installation require further testing.
