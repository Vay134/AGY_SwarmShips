<p align="left">
  <img src="assets/logo.svg" alt="AGY Swarm Ships" width="52" />
</p>

# AGY Swarm Ships

A real-time, 3D Z-buffered ASCII **Capital Carrier & multi-fleet space-swarm visualizer** for **Antigravity Desktop** (native MCP App side pane) and **Antigravity CLI (`agy`)** (zero-dependency 24-bit ANSI TUI).

Passively tails active subagent and swarm telemetry across `pi-subagents`, `opencode-subagents`, and native Antigravity orchestration—with zero LLM token overhead.

## Visual Legend

| Visual Element | Represents |
| :--- | :--- |
| **Capital Carrier (center)** | Orchestrator / main agent & repository |
| **Cyan Hangar Bays (sides)** | Worktree / session launch points |
| **Delta-Wing Interceptors** (`pi`) | `pi-subagents` workers (`%TEMP%/pi-logs/`) |
| **Twin-Boom Corvettes** (`oc`) | `opencode-subagents` workers (`%TEMP%/oc-logs/`) |
| **Heavy Cruisers** (`agy`) | Native Antigravity subagents & `/swarm` workers |
| **Organic 3D patrols & banking** | Worker thinking / streaming |
| **Spinning 3D Octahedron + lasers** | Active tool execution (`edit`, `write`, `bash`, `read`) |
| **Red sparks + roll wobble** | Error / `rate limited` / `frozen` |
| **Ventral belly-bay docking** | Completed (`OK`) — glides under the Carrier and stows cleanly |

## Quick Start

Requires **Node.js 20+**.

```bash
git clone <your-repo-url>
cd AGY_SwarmShips
npm install
```

### 1. Antigravity Desktop (Side Pane / Sidebar)

Build the self-contained MCP App HTML bundle and install the local plugin:

```bash
npm run build:desktop
npm run install:plugin
```

This registers the plugin in `~/.gemini/config/plugins/swarm-ships/` (including `assets/logo.svg`). Open **Swarm Ships** from the Desktop side pane **`+`** menu or the left sidebar.

- **Drag** to orbit the 3D camera · **Scroll** to zoom.

### 2. Antigravity CLI (`agy`) / Terminal TUI

The TUI has **zero runtime dependencies** and runs in any 24-bit color terminal (Windows Terminal, iTerm2, Ghostty, WezTerm, etc.):

```bash
# Run directly
npm run tui

# Or link globally so you can run `swarm-ships` from any directory
npm link
swarm-ships
```

**Windows Terminal split-pane tip:** Open a vertical split pane (`Alt+Shift++`) beside `agy`, run `swarm-ships`, and press `Ctrl+-` in the HUD pane to increase ASCII character density.

**Controls:** `arrows` / `hjkl` orbit · `+` / `-` zoom · `r` reset camera · `q` quit.

## Configuration

Camera orbit direction defaults to **standard (Windows)** orbit (`invertOrbit: false`). To switch to **inverted / macOS "Natural"** drag orbit, create `~/.gemini/config/swarm-ships.json`:

```json
{
  "invertOrbit": true
}
```

Or set the environment variable `SWARM_SHIPS_INVERT_ORBIT=true` (in your shell for CLI, or under `"env"` in `mcp_config.json` for Desktop).

## Architecture

```text
src/
├── core/
│   ├── meshes.mjs        # 3D Capital Carrier, Interceptor, Corvette, and Cruiser meshes
│   └── engine.mjs        # Z-buffered Lambertian ASCII renderer, flight physics, galactic backdrop
├── telemetry/
│   └── collector.mjs     # Unified passive JSONL tailer (pi, opencode, native AGY)
├── tui/
│   └── index.mjs         # Full-bleed 24-bit ANSI terminal renderer
├── desktop/
│   └── app.mjs           # MCP App client (60 FPS HiDPI canvas + app-only polling)
└── mcp/
    └── server.mjs        # Local MCP server (open_swarm_hud + app-only poll_swarm_state)
scripts/
├── build-desktop.mjs     # Bundles src/desktop/app.mjs into dist/swarm-hud.html
└── install-plugin.mjs    # Registers ~/.gemini/config/plugins/swarm-ships/
```

## Development

```bash
npm test                  # Run unit tests (node:test)
npm run build:desktop     # Rebuild dist/swarm-hud.html
npm run tui:demo          # Preview CLI TUI with simulated ships
```

## License

[MIT](LICENSE)
