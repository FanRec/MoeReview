/**
 * State store: message queue + pending waiter.
 *
 * This is the SPIKE core. `waitForResponse` returns a Promise that does NOT
 * resolve immediately. It hangs until either:
 *   1. A WebSocket user-event arrives (instant wakeup), or
 *   2. The timeout elapses (returns whatever is queued, possibly empty).
 *
 * The MCP SDK tool handler returns Promise<ToolResult>, so holding this Promise
 * open effectively blocks the Agent call without busy-waiting.
 */

import {
  appendQueuedEvent,
  drainQueuedEvents,
  type QueuedUserEvent,
} from "./persistence.js";

/** A single user action pushed from the browser via WebSocket. */
export interface UserEvent extends QueuedUserEvent {
  /** Event kind: `message` | `quiz_answer` | `feedback` | `quiz_action` | `review_request` | `session_switch` */
  event: string;
  /** Free-form payload. For `message` it's `{ text }`; for `quiz_answer` it's `{ data }`, etc. */
  [key: string]: unknown;
}

interface PendingWaiter {
  resolve: (messages: UserEvent[]) => void;
  timer: NodeJS.Timeout;
}

/** Module-level state (single client / single session for now). */
const messageQueue: UserEvent[] = [];
let pendingWaiter: PendingWaiter | null = null;

/** Session-level metadata. */
const session = {
  title: "Untitled session",
  createdAt: Date.now(),
};

/**
 * Block until user events arrive or timeout elapses.
 *
 * - If the queue already has events, returns them immediately and clears it.
 * - Otherwise parks a Promise + a setTimeout. When `pushEvent` is called,
 *   the timer is cleared and the Promise resolves with the queued events.
 *
 * @param timeoutSeconds Max wait in seconds. Default 300.
 * @returns The batch of user events collected so far (may be empty on timeout).
 */
export async function waitForResponse(timeoutSeconds = 300): Promise<UserEvent[]> {
  const persisted = await drainQueuedEvents();
  if (persisted.length > 0) {
    return persisted as UserEvent[];
  }

  // Fast path: events already queued.
  if (messageQueue.length > 0) {
    const batch = messageQueue.splice(0, messageQueue.length);
    return batch;
  }

  // Slow path: hang until an event arrives, persisted queue changes, or timeout fires.
  return new Promise<UserEvent[]>((resolve) => {
    let poller: NodeJS.Timeout | null = null;
    let done = false;

    const finish = (messages: UserEvent[]) => {
      if (done) return;
      done = true;
      if (poller) clearInterval(poller);
      if (pendingWaiter) {
        pendingWaiter = null;
      }
      resolve(messages);
    };

    const timer = setTimeout(() => {
      // Timeout: drain whatever is in the queue (could be empty).
      const batch = messageQueue.splice(0, messageQueue.length);
      void drainQueuedEvents()
        .then((persistedBatch) => finish([...batch, ...(persistedBatch as UserEvent[])]))
        .catch(() => finish(batch));
    }, Math.max(1, timeoutSeconds) * 1000);

    poller = setInterval(() => {
      void drainQueuedEvents()
        .then((persistedBatch) => {
          if (persistedBatch.length === 0) return;
          clearTimeout(timer);
          const memoryBatch = messageQueue.splice(0, messageQueue.length);
          finish([...memoryBatch, ...(persistedBatch as UserEvent[])]);
        })
        .catch(() => {
          // 轮询失败不结束等待,让 timeout 兜底。
        });
    }, 250);

    pendingWaiter = { resolve: finish, timer };
  });
}

/**
 * Push a user event from the WebSocket. If a waiter is parked, wake it up
 * immediately (cancel its timer) and hand over the queued events.
 */
export async function pushEvent(event: UserEvent): Promise<void> {
  messageQueue.push(event);
  if (pendingWaiter) {
    const waiter = pendingWaiter;
    pendingWaiter = null;
    clearTimeout(waiter.timer);
    const batch = messageQueue.splice(0, messageQueue.length);
    waiter.resolve(batch);
    return;
  }

  await appendQueuedEvent(event);
}

/** Whether a waiter is currently parked (useful for diagnostics). */
export function hasPendingWaiter(): boolean {
  return pendingWaiter !== null;
}

/** Number of events currently buffered in the queue. */
export function queueLength(): number {
  return messageQueue.length;
}

/** Session title getter/setter. */
export function setSessionTitle(title: string): void {
  session.title = title;
}

export function getSessionTitle(): string {
  return session.title;
}
