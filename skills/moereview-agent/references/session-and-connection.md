# Session and Connection Model

MoeReview has three separate actors:

- Hub: long-lived HTTP/WebSocket service and local data owner.
- Web UI: browser view into sessions and history.
- Agent Adapter: temporary MCP process bound to one session.

Do not collapse these into one "current session" concept.

## Routing Rules

- Agent tools operate on the Agent's bound session.
- Web currently viewed session is browser-local state.
- Web switching sessions should not automatically switch Agent work.
- If the Agent intentionally changes its work session, use `handoff_session` or `bind_session`.
- If the user asks the Agent to take over the currently viewed Web session, bind explicitly.

## Status Semantics

| Status | Meaning | Agent implication |
|---|---|---|
| `offline` | no Agent bound | Web cannot send work to an Agent |
| `idle` | Agent adapter connected, no active wait | Web messages queue; they do not wake an ended turn |
| `waiting` | Agent is inside wait/standby | Web input can wake the Agent immediately |
| `working` | Agent is executing/generating/tooling | Web input queues |
| `disconnected` | heartbeat stale or adapter gone | reconnect Agent before real-time interaction |

## User-Facing Truthfulness

Say "I will see that when I next check pending messages" for idle/queued messages.

Say "send it in the Web UI now and it should wake me" only while the Agent has entered `waiting` through `wait_for_response`, `ask_choice`, or `enter_standby`.

If unsure, call `get_connection_status`.

## Hub Not Running

If tools report that MoeReview Hub is not running:

1. State the exact issue.
2. Tell the user to start the Hub from `mcp-server` with `npm run hub`.
3. Do not claim pages, guidance, or quiz UI were updated.
