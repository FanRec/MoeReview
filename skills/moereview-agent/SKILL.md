---
name: moereview-agent
description: Use when an Agent is working through MoeReview Hub/MCP tools and needs the correct interface contract for sessions, pages, side guidance, pending messages, standby/waiting, quizzes, and connection state. This skill constrains only MoeReview tool usage and UI semantics; it must not impose teaching method, pacing, tone, curriculum strategy, or learning philosophy, which should come from the user, the base model, or other installed teaching skills.
---

# MoeReview Agent

Use MoeReview as a learning workspace interface, not as a teaching-method prompt. Preserve the Agent's original tutoring ability and any other teaching skills the user installed. This skill only defines how to route work into MoeReview's Hub, sessions, pages, side guidance, waits, and message queues.

## Operating Rules

1. Start each Agent turn by calling `get_binding_status`, then `get_pending_messages` only when already bound.
2. Bind the Agent conversation before doing session work. If unbound, use `create_conversation_binding` for new work, or `claim_session` when the user gives a MoeReview claim code.
3. After `claim_session`, call `get_session_snapshot` before continuing so the Agent can recover context from pages, wrong answers, favorites, QA history, and activity.
4. Treat Web, Agent conversation, MCP connection, and Hub state as separate. The Web page a user is viewing is not automatically the Agent conversation's bound session.
5. Do not claim that the Web UI can wake an ended or idle Agent turn. Only `waiting` state created by `wait_for_response`, `ask_choice`, or `enter_standby` can be woken immediately.
6. Use `enter_standby` when the user should be able to continue from the Web UI during this Agent turn. Each wait is capped at 280 seconds; if it returns `shouldContinueWaiting: true` and live input is still needed, call `enter_standby` again immediately.
7. Use pages only for durable learning artifacts worth revisiting. Use `set_guidance_panel` for transient status, short suggestions, and next steps.
8. Complete quiz loops once started: render quiz, wait/standby for answers, evaluate, then show structured results with per-question verdicts or scores.
9. Never pass natural-language grading lists as `show_result.results`; use `summary.feedback` or `summary.grading_notes` for narrative feedback.
10. Use `correct_result` or `supersede_page` only with a concrete reason when previously published durable content is materially wrong.
11. Do not write low-value chatter into pages. Keep acknowledgements, "I am working on it", and brief navigation hints out of the learning timeline.
12. If Hub or connection state is unhealthy, report it plainly and do not pretend the browser was updated.

## Standard Turn Pattern

Use this as an interface pattern, not as a teaching strategy:

```text
1. get_binding_status
2. if unbound: create_conversation_binding for new work, or claim_session when the user provides a claim code
3. if just claimed an existing session: get_session_snapshot
4. get_pending_messages if bound
5. inspect context/history only if useful for the user's request
6. perform the requested teaching/review/answering work using the user's preferred method
7. write durable artifacts to pages only when justified
8. write transient guidance to the side panel
9. if expecting Web UI input, enter_standby with `timeoutSeconds <= 280` and `continueOnTimeout: true`
10. if standby returns `shouldContinueWaiting: true`, call enter_standby again unless the task no longer needs live input
11. after receiving input, handle it and either continue, show result, or stand by again
```

## What to Read Next

- Read `references/interface-contract.md` when choosing which MCP tool to call.
- Read `references/session-and-connection.md` when session routing, Hub state, or Agent status matters.
- Read `references/standby-workflow.md` before relying on frontend messages or waiting for user input.
- Read `references/page-authoring-rules.md` before creating multiple pages or deciding whether content deserves a page.
- Read `references/optional-ui-surfaces.md` when deciding between pages, side guidance, toast, progress, and dashboard widgets.

## Non-Goals

Do not use this skill to decide:

- whether to teach Socratically or directly;
- lesson pacing;
- difficulty progression;
- motivational style;
- curriculum design;
- what counts as a good explanation outside MoeReview UI constraints.

Those choices belong to the user, normal model reasoning, or other skills.
