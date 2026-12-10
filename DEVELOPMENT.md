# Development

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
