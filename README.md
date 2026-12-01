# AGY Swarm Ships

A 3D Z-buffered ASCII Capital Carrier & multi-fleet space-swarm visualizer for **Antigravity CLI (`agy`)** and **Antigravity Desktop**.

## Visual Legend

| Element | Represents |
| :--- | :--- |
| **Capital Carrier (center)** | Orchestrator / main agent & repo |
| **Cyan Hangar Bays (sides)** | Worktree / session launch points |
| **Delta-Wing Interceptors** | `pi-subagents` workers (`%TEMP%\pi-logs\`) |
| **Twin-Boom Corvettes** | `opencode-subagents` workers (`%TEMP%\oc-logs\`) |
| **Heavy Cruisers** | Native AGY subagents & `/swarm` workers |
| **Wide 3D circling / banking** | Thinking / streaming |
| **Spinning 3D Octahedron + lasers** | Active tool execution (`edit`, `write`, `bash`, `read`) |
| **Red sparks + roll wobble** | Error / `RATE_LIMITED` / `FROZEN` |
| **Green wingman formation** | Completed (`OK`), ready to merge |

## Usage

### 1. Terminal TUI (for `agy` CLI Split Pane or Full Tab)

Zero runtime dependencies—runs directly with Node.js:

```bash
# Live telemetry mode (tails pi-subagents, opencode-subagents, and native AGY)
npm run tui

# Interactive demo mode (launch, engage, fallback, dock)
npm run tui:demo
```

**Windows Terminal tip:** Run `agy` in the left pane and `node d:\Coding\Projects\AGY_SwarmShips\src\tui\index.mjs` in a right split pane (press `Ctrl+-` in the HUD pane to increase ASCII resolution).

**Controls:** `Arrow keys` / `hjkl` orbit camera · `+`/`-` zoom · `R` reset · `M` toggle Live/Demo · `L`/`E`/`F`/`D` demo actions · `Q` quit.

### 2. Antigravity Desktop Side Pane (MCP App)

Build the self-contained single-file HTML bundle:

```bash
npm run build:desktop
```

Registered as a local Antigravity plugin at `C:\Users\Vay\.gemini\config\plugins\swarm-ships\`. Open **Swarm Ships** from the Desktop side pane **`+`** menu or the left sidebar.

## Architecture

- `src/core/` — Zero-dependency 3D Z-buffered ASCII renderer, meshes, and flight physics
- `src/telemetry/collector.mjs` — Unified passive JSONL tailer (`pi-subagents`, `opencode-subagents`, native AGY)
- `src/tui/index.mjs` — 24-bit ANSI Terminal TUI
- `src/desktop/app.mjs` + `scripts/build-desktop.mjs` — Self-contained MCP App HTML bundle
- `src/mcp/server.mjs` — Local MCP server (`open_swarm_hud` + app-only `poll_swarm_state`)
