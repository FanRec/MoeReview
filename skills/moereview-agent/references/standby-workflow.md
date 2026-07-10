# Standby and Pending Message Workflow

MoeReview cannot reverse-wake an Agent turn that already ended. Standby is the supported live-interaction mechanism.

## Start-of-Turn Inbox

At the start of each turn:

```text
get_pending_messages
```

Handle all relevant messages for the bound session before creating new pages or asking new questions.

## Live Waiting

Use `enter_standby` when the user should continue from the Web UI during this same Agent turn.

Recommended timeouts:

- quick choice or confirmation: 120-300 seconds;
- normal quiz or answer entry: 600-900 seconds;
- longer self-study wait: up to 1800 seconds only when useful.

Avoid unbounded wait loops. If standby times out with no messages, either finish the turn or provide a clear next step.

## Quiz Loop

For quizzes:

```text
show_quiz
enter_standby or wait_for_response
evaluate answers
show_result
optionally set_guidance_panel with next steps
```

Do not abandon a quiz after rendering it if answers arrive.

## Pending vs Waiting

- `get_pending_messages` drains queued input from previous idle/working periods.
- `enter_standby` waits for new input in this current Agent turn.
- `wait_for_response` and `ask_choice` also place the session in waiting state.

## Handling Multiple Messages

When multiple messages arrive:

1. Preserve user intent order.
2. Ignore stale UI noise unless useful.
3. If messages conflict, ask for clarification or handle the latest explicit user instruction.
4. Do not consume messages from other sessions.
