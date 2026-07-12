import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";

const dataHome = await mkdtemp(join(tmpdir(), "moereview-bindings-"));
process.env.MOEREVIEW_DATA_HOME = dataHome;

try {
  const bindings = await import("./bindings.js");

  const first = await bindings.createConversationBinding({
    sessionId: "session_a",
    title: "Session A",
    clientName: "test-agent",
    workspace: "test-workspace",
  });
  const second = await bindings.createConversationBinding({
    sessionId: "session_b",
    title: "Session B",
    clientName: "test-agent",
    workspace: "test-workspace",
  });

  assert.notEqual(first.conversationKey, second.conversationKey);
  assert.equal((await bindings.resolveConversationBinding({ conversationKey: first.conversationKey })).binding.sessionId, "session_a");
  assert.equal((await bindings.resolveConversationBinding({ conversationKey: second.conversationKey })).binding.sessionId, "session_b");

  await assert.rejects(
    () => bindings.resolveConversationBinding({ conversationKey: "" }),
    (error) => error instanceof bindings.ConversationBindingError && error.code === "CONVERSATION_KEY_REQUIRED",
  );
  await assert.rejects(
    () => bindings.resolveConversationBinding({ conversationKey: "mrconv_fake" }),
    (error) => error instanceof bindings.ConversationBindingError && error.code === "CONVERSATION_KEY_INVALID",
  );
  await assert.rejects(
    () => bindings.resolveConversationBinding({ conversationKey: first.conversationKey, expectedSessionId: "session_b" }),
    (error) => error instanceof bindings.ConversationBindingError && error.code === "SESSION_MISMATCH",
  );

  await bindings.markBindingConnected(first.conversationKey, "agent_a", "test-agent");
  await bindings.replaceBindingsForSession("session_a", ["active", "disconnected"]);
  await assert.rejects(
    () => bindings.resolveConversationBinding({ conversationKey: first.conversationKey }),
    (error) => error instanceof bindings.ConversationBindingError && error.code === "BINDING_REPLACED",
  );

  const claimed = await bindings.createConversationBinding({
    sessionId: "session_a",
    title: "Session A claimed",
    clientName: "test-agent-b",
    workspace: "test-workspace",
  });
  assert.notEqual(claimed.conversationKey, first.conversationKey);
  assert.equal((await bindings.resolveConversationBinding({ conversationKey: claimed.conversationKey })).binding.sessionId, "session_a");

  const receipts = await bindings.listConversationReceipts();
  const oldReceipt = receipts.find((receipt) => receipt.conversationKey === first.conversationKey);
  const newReceipt = receipts.find((receipt) => receipt.conversationKey === claimed.conversationKey);
  assert.equal(oldReceipt?.bindingState, "replaced");
  assert.equal(newReceipt?.bindingState, "disconnected");

  await bindings.markBindingDeletedForSession("session_b");
  await assert.rejects(
    () => bindings.resolveConversationBinding({ conversationKey: second.conversationKey }),
    (error) => error instanceof bindings.ConversationBindingError && error.code === "SESSION_DELETED",
  );
} finally {
  await rm(dataHome, { recursive: true, force: true });
}
