# MoeReview Interface Contract

Use this reference to pick the right MoeReview MCP tool. This is an interface contract, not a teaching methodology.

## Control Tools

### `bind_session`

Bind this Agent connection to a session.

Use when:

- the Agent starts working;
- the user asks to continue a named or historical session;
- the current bound session is uncertain;
- a new learning topic should become a separate session.

Arguments:

```json
{ "sessionId": "optional-existing-id", "title": "optional-title", "create": true }
```

Rules:

- Use `create: true` only when a new Agent-owned session is needed.
- Do not infer that Web session switching changes the Agent binding.

### `list_sessions`

List local sessions and connection status.

Use when:

- the user asks to continue previous work;
- the Agent needs to choose an existing session;
- the user refers to a session title instead of an id.

### `get_connection_status`

Inspect Hub, Agent, Web client, bound session, and queue state.

Use when:

- frontend updates appear missing;
- the user reports connection instability;
- deciding whether waiting, queued messages, or disconnected state explains behavior.

### `handoff_session`

Switch the current Agent connection to another session and notify Web clients.

Use only for explicit Agent work-session changes.

### `append_system_event`

Append a durable lifecycle marker page.

Use sparingly for meaningful lifecycle events such as "review resumed" or "session handed off". Do not use for routine status chatter.

### `get_pending_messages`

Drain Web messages queued while the Agent was not actively waiting.

Use at the start of every turn when available. Treat returned messages as user input for the bound session.

### `enter_standby`

Enter a bounded waiting state so the Web UI can wake the Agent with user input.

Use when the Agent expects the learner to answer, choose, continue, or clarify from the Web UI.

Arguments:

```json
{
  "reason": "waiting for the learner to submit answers",
  "timeoutSeconds": 600,
  "maxMessages": 20
}
```

## Durable Rendering Tools

### `create_pages`

Append multiple immutable learning pages.

Use only for durable artifacts worth revisiting:

- concept explanation;
- structured summary;
- learning plan;
- practice set;
- quiz result;
- correction;
- mistake review.

Do not use for acknowledgements, brief suggestions, status updates, or "next I will..." text.

### `show_card`

Append one durable knowledge page. Prefer it for one focused concept or explanation.

### `show_quiz`

Append a quiz page.

Supported question types:

- `choice`
- `fill`
- `short_answer`
- `code`

After showing a quiz, wait for answers with `wait_for_response` or `enter_standby`, then provide `show_result`.

### `show_result`

Append quiz feedback and results. Include explanations, not just correctness.

### `set_session_title`

Rename the bound session. Use clear subject/topic titles.

## Transient UI Tools

### `set_guidance_panel`

Update side guidance without appending a learning page.

Use for:

- brief status;
- next step suggestions;
- current task explanation;
- lightweight warning;
- "what you can do now" guidance.

Example:

```json
{
  "title": "Next step",
  "content": "Finish the current three questions. I will grade them after submission.",
  "tone": "next_step",
  "nextActions": ["Answer all questions", "Submit", "Review feedback"]
}
```

### `show_toast`

Show a short notification. Use for ephemeral success, warning, or error messages.

### `set_progress`

Set transient Agent task progress. Do not treat it as learning history.

### `update_dashboard`

Update optional dashboard widgets. Use only when a dashboard summary is materially useful.

## Data Tools

Use data tools only when they improve the current answer or avoid repetition.

- `get_pages`: read existing learning pages in the bound session.
- `get_history`: read recent learning events.
- `get_wrong_answers`: read wrong answers for review.
- `get_qa_history`: read quick-QA history.
- `get_activity_log`: read passive frontend activity such as page navigation.

## Execution Tool

### `run_code`

Use for code questions that require execution-based grading. Do not claim code passed unless execution results support it.
