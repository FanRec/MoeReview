<h1 align="center">MoeReview</h1>

<p align="center">
  <strong>A local-first learning workspace for MCP-capable AI agents</strong><br />
  Let the agent handle reasoning; let the browser keep the learning workflow stable.
</p>

<p align="center">
  <a href="https://github.com/FanRec/MoeReview">
    <img alt="Agent thinks, browser remembers, learning keeps moving" src="https://readme-typing-svg.demolab.com?font=JetBrains+Mono&amp;weight=600&amp;size=18&amp;duration=2800&amp;pause=900&amp;color=FF75BF&amp;center=true&amp;vCenter=true&amp;repeat=true&amp;width=620&amp;height=34&amp;lines=Agent+thinks.+Browser+remembers.;Learn+deeply.+Review+clearly.;Pages.+Quizzes.+Guidance.+One+workspace." />
  </a>
</p>

<p align="center">
  English
  ·
  <a href="./README.md">简体中文</a>
</p>

<p align="center">
  <img alt="Moe powered" src="https://img.shields.io/badge/Moe_powered-ff8fcf?style=for-the-badge" />
  <img alt="MCP ready" src="https://img.shields.io/badge/MCP_ready-43b3ae?style=for-the-badge" />
  <img alt="Agent friendly" src="https://img.shields.io/badge/Agent_friendly-8b7cf6?style=for-the-badge" />
</p>

<p align="center">
  <img alt="Node.js 20.19+" src="https://img.shields.io/badge/node-%3E%3D20.19-339933?logo=node.js&logoColor=white" />
  <img alt="React" src="https://img.shields.io/badge/react-19-61DAFB?logo=react&logoColor=111" />
  <img alt="Vite" src="https://img.shields.io/badge/vite-8-646CFF?logo=vite&logoColor=white" />
  <img alt="MCP" src="https://img.shields.io/badge/MCP-agent%20tools-8A2BE2" />
  <img alt="Local first" src="https://img.shields.io/badge/storage-local--first-blue" />
  <img alt="License: GPL v3" src="https://img.shields.io/badge/license-GPLv3-blue" />
</p>

<p align="center">
  <img alt="GitHub Stars" src="https://img.shields.io/github/stars/FanRec/MoeReview?style=flat-square&amp;label=Stars&amp;color=ff8fcf" />
  <img alt="Latest Release" src="https://img.shields.io/github/v/release/FanRec/MoeReview?style=flat-square&amp;label=Release&amp;color=43b3ae" />
</p>

<p align="center">
  <sub>Visit counter · third-party Moe Counter requests, not official GitHub Traffic</sub><br />
  <img alt="MoeReview moe-style visit counter" src="https://count.getloli.com/@FanRec_MoeReview?name=FanRec_MoeReview&amp;theme=moebooru&amp;padding=6&amp;offset=0&amp;align=center&amp;scale=1&amp;pixelated=1&amp;darkmode=auto" />
</p>

> MoeReview is not another chat wrapper. It is closer to a cockpit for AI-assisted studying: the agent handles reasoning and tutoring, while the Hub and Web UI keep sessions, quizzes, history, and interaction state stable.

## Product Preview

<p align="center">
  <a href="./docs/assets/moereview-learning-workspace.png"><img alt="MoeReview structured learning workspace" src="./docs/assets/moereview-learning-workspace.png" width="49%" /></a>
  <a href="./docs/assets/moereview-quick-qa.png"><img alt="MoeReview quizzes and contextual Quick QA" src="./docs/assets/moereview-quick-qa.png" width="49%" /></a>
</p>

<p align="center"><sub>Structured learning pages · quizzes and Quick QA · one continuous context</sub></p>

## Table of Contents

- [Product Preview](#product-preview)
- [What it solves](#what-it-solves)
- [Highlights](#highlights)
- [Architecture](#architecture)
- [Repository layout](#repository-layout)
- [Requirements](#requirements)
- [Quick start](#quick-start)
- [Install and build](#install-and-build)
- [Start the Hub](#start-the-hub)
- [Configure the MCP Adapter](#configure-the-mcp-adapter)
- [Optional Agent Skill](#optional-agent-skill)
- [Core interaction model](#core-interaction-model)
- [Useful commands](#useful-commands)
- [Local data](#local-data)
- [Troubleshooting](#troubleshooting)
- [Project status](#project-status)

## What it solves

Many AI learning tools put everything into chat: explanations, questions, answers, status updates, and reminders all end up mixed together. MoeReview separates the learning workflow into more stable UI layers:

- durable content goes into learning pages;
- transient status and next steps go into the side guidance panel;
- the agent can wait for Web UI answers or messages;
- the browser can still open and review history when no agent is connected.

The goal is simple: the learning workspace should not be hostage to the agent process lifecycle.

## Highlights

- Long-lived `MoeReview Hub`; the Web UI does not depend on agent startup.
- Temporary `MCP Agent Adapter`; it only forwards MCP tool calls to the Hub.
- Session-scoped history: pages, favorites, wrong answers, QA history, and activity logs.
- Quiz rendering, answer collection, result pages, and wrong-answer persistence.
- Side `Guidance Panel` for transient status, suggestions, and next steps.
- History review without an active agent connection.
- Local storage by default; no account or cloud service required.

## Architecture

```text
Browser UI  <-- HTTP / WebSocket -->  MoeReview Hub  <-- HTTP -->  MCP Agent Adapter  <-- stdio -->  Agent
```

The backend is split into two roles:

- `MoeReview Hub`: the long-running HTTP/WebSocket service that owns the Web UI, sessions, history, connection state, and event routing.
- `MCP Agent Adapter`: a temporary MCP stdio server that registers an agent and forwards tool calls to the Hub.

This separation means restarting or switching agents should not make the website unavailable.

## Repository layout

```text
.
+-- mcp-server/              # MoeReview Hub and MCP Agent Adapter
|   +-- src/hub.ts            # Hub entry
|   +-- src/index.ts          # MCP Adapter entry
|   +-- src/ws/server.ts      # HTTP, WebSocket, API, and routing
|   +-- src/tools/            # MCP tool implementations
+-- web/                     # React + Vite frontend
+-- skills/
|   +-- moereview-agent/      # Optional Codex skill for using MoeReview correctly
+-- docs/                    # Design notes and specs
+-- scripts/                 # Local quick-start and check scripts
+-- start.cmd                # Windows double-click entry
+-- README.md                # Chinese README
+-- README.en.md             # English README
```

## Requirements

- Node.js 20.19+ or 22.12+
- npm
- An MCP-capable agent/client

The project currently targets local single-user use. Account systems, cloud sync, and permission models are not included yet.

## Quick start

On Windows, double-click:

```text
start.cmd
```

Or run from the repository root:

```powershell
npm run start
```

This will:

1. Check Node.js and npm.
2. Install missing `web` / `mcp-server` dependencies.
3. Build frontend and backend.
4. Check port `3456`.
5. Open the browser.
6. Start the MoeReview Hub.

To check the environment only:

```powershell
npm run check
```

To start without opening a browser:

```powershell
npm run start:no-open
```

The quick-start script does not kill port owners automatically. If `3456` is already in use, stop the old process manually or use:

```powershell
.\scripts\start.ps1 -Port 4567
```

## Install and build

Install dependencies:

```powershell
cd mcp-server
npm install

cd ../web
npm install
```

Build the frontend:

```powershell
cd web
npm run build
```

Build the Hub / MCP Adapter:

```powershell
cd ../mcp-server
npm run build
```

From the repository root, the full build sequence is:

```powershell
cd web
npm run build
cd ../mcp-server
npm run build
```

## Start the Hub

The Hub serves the built `web/dist` and listens on port `3456` by default.

```powershell
cd mcp-server
npm run hub
```

Open:

```text
http://localhost:3456
```

If no agent is connected, MoeReview still opens normally and shows the welcome/history experience.

To use a different port:

```powershell
$env:MOEREVIEW_HUB_PORT="4567"
npm run hub
```

## Configure the MCP Adapter

After building `mcp-server`, configure your MCP client to run:

```text
node <repo>/mcp-server/dist/index.js
```

Example:

```json
{
  "mcpServers": {
    "moereview": {
      "command": "node",
      "args": ["<absolute-path-to-repo>/mcp-server/dist/index.js"]
    }
  }
}
```

Replace `<absolute-path-to-repo>` with your local clone path.

Recommended startup order:

1. Build `web` and `mcp-server`.
2. Start the Hub with `npm run hub`.
3. Start your MCP-capable agent/client.
4. Open `http://localhost:3456`.

## Optional Agent Skill

This repository includes an optional Codex skill:

```text
skills/moereview-agent/
```

The skill does not define a teaching method or tutoring style. It only tells an agent how to use MoeReview correctly:

- bind sessions explicitly;
- read pending messages at the start of each turn;
- be truthful about `idle`, `waiting`, `working`, and `disconnected`;
- create pages only for durable learning artifacts;
- use side guidance for transient status and next steps.

If your agent supports explicit skill invocation, use:

```text
Use $moereview-agent
```

or point it to:

```text
skills/moereview-agent/SKILL.md
```

## Core interaction model

### Pages: durable learning history

Good page content:

- concept explanations;
- structured summaries;
- quiz pages;
- quiz results;
- mistake reviews;
- study plans;
- important corrections.

Poor page content:

- "OK";
- "I am working on it";
- transient suggestions;
- tool status;
- one-line reminders.

### Guidance Panel: transient side guidance

Good side guidance:

- current status;
- next-step suggestions;
- action hints;
- waiting-state explanations;
- lightweight warnings.

The goal is for users to know what to do without reopening the agent chat.

### Agent waiting and wake semantics

MCP cannot reverse-wake an agent turn that has already ended. MoeReview therefore distinguishes these states:

| State | Meaning |
|---|---|
| `offline` | no agent is bound to the session |
| `idle` | the Adapter is online, but the agent is not actively waiting |
| `waiting` | the agent is inside `wait_for_response`, `ask_choice`, or `enter_standby` |
| `working` | the agent is processing or calling tools |
| `disconnected` | the agent heartbeat is stale or disconnected |

Only `waiting` can be woken immediately by Web UI input.  
In `idle` or `working`, Web messages are queued and should be read later with `get_pending_messages`.

## Useful commands

Frontend:

```powershell
cd web
npm run dev
npm run build
npm run lint
```

Backend:

```powershell
cd mcp-server
npm run build
npm run hub
npm run dev:hub
npm run start
```

`npm run start` starts the MCP Adapter, not the Hub.

## Local data

MoeReview stores runtime data under the user's home directory:

```text
~/.examforge/
```

Session data includes:

- `meta.json`
- `pages.json`
- `favorites.json`
- `wrong_answers.json`
- `qa_memory.json`
- `activity_log.json`
- `message_queue.json`
- `guidance.json`

Do not commit local runtime data.

## Troubleshooting

### Port 3456 is already in use

The Hub does not kill port owners automatically. Stop the existing process or set `MOEREVIEW_HUB_PORT`.

### The Hub opens, but the full Web UI is missing

Build the frontend first:

```powershell
cd web
npm run build
```

Then restart the Hub.

### MCP tools say the Hub is not running

Start the Hub before starting the MCP Adapter:

```powershell
cd mcp-server
npm run hub
```

### Web input does not wake the agent

Check the session status:

- `waiting`: input should wake the agent immediately.
- `idle`: input is queued for the next agent turn.
- `working`: input is queued while the agent is busy.
- `disconnected`: restart the MCP Adapter.

## Project status

## Theme system

The top-bar theme settings include a quick mode and a full laboratory. Built-in themes remain immutable; laboratory edits create a custom copy with JSONC/CSS editing, history, import/export, and recovery. Open `/?safe-theme=1` or hold `Shift` during startup to recover from a broken custom theme.

See the [theme authoring guide](./docs/theme/theme-authoring.md) for presets, tokens, variants, stable selectors, and validation commands.

MoeReview is under active development. The most important design rule is:

> The Web workspace must stay stable independently of the agent lifecycle.

Good future improvements:

- one-command local startup scripts;
- connection diagnostics UI;
- pending message count badges;
- standby cancel/extend controls;
- generated MCP tool reference docs.

## License

This project is licensed under the [GNU General Public License v3.0](./LICENSE).
