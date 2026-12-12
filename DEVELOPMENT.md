# Development

## Build and regression tests

Clone the repository:

    git clone https://github.com/h47e/nspanel-performance-monitor.git
    cd nspanel-performance-monitor

Build the JavaScript bundle:

    python3 build.py
    node --check dist/nspanel-performance-monitor.js

Run all regression tests:

    node tests/monitor.test.cjs
    node tests/init-profiler.test.cjs
    node tests/init-benchmark.test.cjs
    node tests/benchmark-archive.test.cjs

Verify the release asset:

    sha256sum dist/nspanel-performance-monitor.js

The build produces:

    dist/nspanel-performance-monitor.js

Do not edit the generated bundle directly.

## Source modules

| Module | Responsibility |
| --- | --- |
| 00-i18n.js | Localization |
| 04-rtt.js | RTT measurements |
| 06-statistics.js | Performance statistics |
| 07-init-profiler.js | Initialization profiling |
| 08-init-benchmark.js | Automated benchmarks |
| 09-benchmark-archive.js | Archive and comparison |

## Release workflow

1. Create a development branch.
2. Modify source modules.
3. Build and run regression tests.
4. Publish a GitHub prerelease.
5. Verify the release in Home Assistant.
6. Merge tested changes into main.
7. Publish the stable release.

Keep the production Lovelace resource path unchanged.


Requirements:

- Python 3
- Node.js 18 or later
- Python websocket-client
- SSH access to Home Assistant

For local development configure the SSH alias `hass`.

Create a private configuration directory:

    mkdir -p ~/.config/nspanel-monitor
    chmod 700 ~/.config/nspanel-monitor

Store the Home Assistant WebSocket endpoint in:

    ~/.config/nspanel-monitor/endpoint

Store an administrator access token in:

    ~/.config/nspanel-monitor/token

Restrict permissions to 600.

Never commit access tokens to the repository.
Prefer WSS for authenticated connections.

Configure one development JavaScript module resource:

    /local/nspanel-performance/nspanel-performance-monitor.js

Run:

    ./deploy.sh

The deploy script builds the card, runs tests,
uploads the bundle, verifies SHA256 and updates
the resource URL automatically.

Reload the dashboard after deployment.

Marketplace users do not need this development setup.
