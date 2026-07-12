import { promises as fs } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const DATA_HOME = process.env.MOEREVIEW_DATA_HOME;
const EXAMFORGE_DIR = DATA_HOME ? join(DATA_HOME, ".examforge") : join(homedir(), ".examforge");
const MOEREVIEW_DIR = DATA_HOME ? join(DATA_HOME, ".moereview") : join(homedir(), ".moereview");
const BINDINGS_FILE = join(EXAMFORGE_DIR, "conversation-bindings.json");
const CLAIM_CODES_FILE = join(EXAMFORGE_DIR, "session-claim-codes.json");
const RECEIPTS_DIR = join(MOEREVIEW_DIR, "conversations");
const CLAIM_CODE_TTL_MS = 5 * 60 * 1000;
export const BINDING_PROTOCOL_VERSION = 2;

export type ConversationBindingStatus = "active" | "disconnected" | "replaced" | "deleted";
export type ConversationBindingErrorCode =
  | "CONVERSATION_KEY_REQUIRED"
  | "CONVERSATION_KEY_INVALID"
  | "SESSION_MISMATCH"
  | "BINDING_DISCONNECTED"
  | "BINDING_REPLACED"
  | "SESSION_DELETED";

export interface ConversationContextInput {
  conversationKey: string;
  expectedSessionId?: string;
}

export interface BindingEcho {
  conversationKey: string;
  sessionId: string;
  sessionTitle?: string;
  bindingState: ConversationBindingStatus;
}

export interface ConversationBinding {
  conversationKey: string;
  sessionId: string;
  title: string;
  status: ConversationBindingStatus;
  agentId?: string;
  clientName?: string;
  createdAt: number;
  updatedAt: number;
  lastSeenAt?: number;
  replacedAt?: number;
  deletedAt?: number;
}

export interface SessionClaimCode {
  code: string;
  sessionId: string;
  createdAt: number;
  expiresAt: number;
  usedAt?: number;
  force?: boolean;
}

export interface ConversationReceipt extends BindingEcho {
  schemaVersion: 1;
  taskSummary?: string;
  clientName?: string;
  workspace?: string;
  createdAt: number;
  lastUsedAt: number;
  replacedAt?: number;
  deletedAt?: number;
}

export class ConversationBindingError extends Error {
  constructor(
    public readonly code: ConversationBindingErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "ConversationBindingError";
  }
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function makeClaimCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const part = () =>
    Array.from({ length: 4 }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join("");
  return `MR-${part()}-${part()}`;
}

async function ensureDir(): Promise<void> {
  await fs.mkdir(EXAMFORGE_DIR, { recursive: true });
}

async function ensureReceiptDir(): Promise<void> {
  await fs.mkdir(RECEIPTS_DIR, { recursive: true });
}

async function readJsonFile<T>(file: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await fs.readFile(file, "utf-8")) as T;
  } catch {
    return fallback;
  }
}

async function writeJsonFile<T>(file: string, data: T): Promise<void> {
  await ensureDir();
  const tmp = `${file}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(data, null, 2), "utf-8");
  await fs.rename(tmp, file);
}

async function writeReceiptFile(conversationKey: string, data: ConversationReceipt): Promise<void> {
  await ensureReceiptDir();
  const file = join(RECEIPTS_DIR, `${conversationKey}.json`);
  const tmp = `${file}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(data, null, 2), "utf-8");
  await fs.rename(tmp, file);
}

async function readBindingsMap(): Promise<Record<string, ConversationBinding>> {
  return readJsonFile<Record<string, ConversationBinding>>(BINDINGS_FILE, {});
}

async function writeBindingsMap(bindings: Record<string, ConversationBinding>): Promise<void> {
  await writeJsonFile(BINDINGS_FILE, bindings);
}

export async function listConversationBindings(): Promise<ConversationBinding[]> {
  const bindings = await readBindingsMap();
  return Object.values(bindings).sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getConversationBinding(conversationKey: string): Promise<ConversationBinding | null> {
  const bindings = await readBindingsMap();
  return bindings[conversationKey] ?? null;
}

export async function getActiveBindingBySession(sessionId: string): Promise<ConversationBinding | null> {
  const bindings = await listConversationBindings();
  return bindings.find((binding) => binding.sessionId === sessionId && ["active", "disconnected"].includes(binding.status)) ?? null;
}

export async function assertSessionBindable(sessionId: string, conversationKey?: string): Promise<void> {
  const existing = await getActiveBindingBySession(sessionId);
  if (!existing) return;
  if (conversationKey && existing.conversationKey === conversationKey) return;
  if (existing.status === "disconnected") return;
  throw new Error("session already has an active conversation binding");
}

export async function createConversationBinding(input: {
  sessionId: string;
  title?: string;
  clientName?: string;
  taskSummary?: string;
  workspace?: string;
}): Promise<ConversationBinding> {
  const now = Date.now();
  const conversationKey = makeId("mrconv");
  const bindings = await readBindingsMap();
  await assertSessionBindable(input.sessionId, conversationKey);
  const binding: ConversationBinding = {
    conversationKey,
    sessionId: input.sessionId,
    title: input.title?.trim() || "MoeReview conversation",
    status: "disconnected",
    clientName: input.clientName,
    createdAt: now,
    updatedAt: now,
  };
  bindings[conversationKey] = binding;
  await writeBindingsMap(bindings);
  await writeReceiptFile(conversationKey, {
    schemaVersion: 1,
    conversationKey,
    sessionId: input.sessionId,
    sessionTitle: binding.title,
    bindingState: binding.status,
    clientName: input.clientName,
    workspace: input.workspace ?? process.cwd(),
    taskSummary: input.taskSummary?.trim() || undefined,
    createdAt: now,
    lastUsedAt: now,
  });
  return binding;
}

export async function markBindingConnected(
  conversationKey: string,
  agentId: string,
  clientName: string,
): Promise<ConversationBinding> {
  const bindings = await readBindingsMap();
  const binding = bindings[conversationKey];
  if (!binding || binding.status === "deleted" || binding.status === "replaced") {
    throw new Error("conversation binding not found");
  }
  const now = Date.now();
  bindings[conversationKey] = {
    ...binding,
    status: "active",
    agentId,
    clientName,
    updatedAt: now,
    lastSeenAt: now,
  };
  await writeBindingsMap(bindings);
  const receipt = await getConversationReceipt(conversationKey).catch(() => null);
  if (receipt) {
    await writeReceiptFile(conversationKey, {
      ...receipt,
      bindingState: "active",
      sessionTitle: binding.title,
      clientName,
      lastUsedAt: now,
    });
  }
  return bindings[conversationKey];
}

export async function markBindingDisconnected(agentId: string): Promise<void> {
  const bindings = await readBindingsMap();
  let changed = false;
  for (const [key, binding] of Object.entries(bindings)) {
    if (binding.agentId !== agentId) continue;
    bindings[key] = {
      ...binding,
      status: "disconnected",
      agentId: undefined,
      updatedAt: Date.now(),
      lastSeenAt: Date.now(),
    };
    const receipt = await getConversationReceipt(key).catch(() => null);
    if (receipt) {
      await writeReceiptFile(key, {
        ...receipt,
        bindingState: "disconnected",
        lastUsedAt: Date.now(),
      });
    }
    changed = true;
  }
  if (changed) await writeBindingsMap(bindings);
}

export async function markBindingDeletedForSession(sessionId: string): Promise<void> {
  const bindings = await readBindingsMap();
  let changed = false;
  for (const [key, binding] of Object.entries(bindings)) {
    if (binding.sessionId !== sessionId || binding.status === "deleted") continue;
    bindings[key] = {
      ...binding,
      status: "deleted",
      agentId: undefined,
      updatedAt: Date.now(),
      deletedAt: Date.now(),
    };
    const receipt = await getConversationReceipt(key).catch(() => null);
    if (receipt) {
      await writeReceiptFile(key, {
        ...receipt,
        bindingState: "deleted",
        deletedAt: Date.now(),
        lastUsedAt: Date.now(),
      });
    }
    changed = true;
  }
  if (changed) await writeBindingsMap(bindings);
}

export async function replaceBindingsForSession(sessionId: string, statuses: ConversationBindingStatus[]): Promise<void> {
  const bindings = await readBindingsMap();
  let changed = false;
  const now = Date.now();
  for (const [key, binding] of Object.entries(bindings)) {
    if (binding.sessionId !== sessionId || !statuses.includes(binding.status)) continue;
    bindings[key] = {
      ...binding,
      status: "replaced",
      agentId: undefined,
      updatedAt: now,
      replacedAt: now,
    };
    const receipt = await getConversationReceipt(key).catch(() => null);
    if (receipt) {
      await writeReceiptFile(key, {
        ...receipt,
        bindingState: "replaced",
        replacedAt: now,
        lastUsedAt: now,
      });
    }
    changed = true;
  }
  if (changed) await writeBindingsMap(bindings);
}

export async function replaceActiveBindingForSession(sessionId: string): Promise<void> {
  await replaceBindingsForSession(sessionId, ["active"]);
}

export async function getConversationReceipt(conversationKey: string): Promise<ConversationReceipt | null> {
  try {
    return JSON.parse(await fs.readFile(join(RECEIPTS_DIR, `${conversationKey}.json`), "utf-8")) as ConversationReceipt;
  } catch {
    return null;
  }
}

export async function listConversationReceipts(): Promise<ConversationReceipt[]> {
  await ensureReceiptDir();
  const entries = await fs.readdir(RECEIPTS_DIR).catch(() => []);
  const receipts: ConversationReceipt[] = [];
  for (const entry of entries) {
    if (!entry.endsWith(".json")) continue;
    const receipt = await getConversationReceipt(entry.replace(/\.json$/, ""));
    if (receipt) receipts.push(receipt);
  }
  receipts.sort((a, b) => b.lastUsedAt - a.lastUsedAt);
  return receipts;
}

export async function resolveConversationBinding(input: ConversationContextInput): Promise<{
  binding: ConversationBinding;
  receipt: ConversationReceipt | null;
  bindingEcho: BindingEcho;
}> {
  const conversationKey = input.conversationKey.trim();
  if (!conversationKey) {
    throw new ConversationBindingError("CONVERSATION_KEY_REQUIRED", "conversationKey is required");
  }

  const binding = await getConversationBinding(conversationKey);
  if (!binding) {
    throw new ConversationBindingError("CONVERSATION_KEY_INVALID", "conversationKey is invalid");
  }
  if (binding.status === "deleted") {
    throw new ConversationBindingError("SESSION_DELETED", "bound MoeReview session has been deleted");
  }
  if (binding.status === "replaced") {
    throw new ConversationBindingError("BINDING_REPLACED", "this conversation has been replaced");
  }
  if (input.expectedSessionId && binding.sessionId !== input.expectedSessionId) {
    throw new ConversationBindingError("SESSION_MISMATCH", "conversation binding session mismatch");
  }

  const receipt = await getConversationReceipt(conversationKey);
  const bindingEcho: BindingEcho = {
    conversationKey: binding.conversationKey,
    sessionId: binding.sessionId,
    sessionTitle: binding.title,
    bindingState: binding.status,
  };
  return { binding, receipt, bindingEcho };
}

async function readClaimCodes(): Promise<Record<string, SessionClaimCode>> {
  return readJsonFile<Record<string, SessionClaimCode>>(CLAIM_CODES_FILE, {});
}

async function writeClaimCodes(codes: Record<string, SessionClaimCode>): Promise<void> {
  await writeJsonFile(CLAIM_CODES_FILE, codes);
}

export async function createSessionClaimCode(sessionId: string, force = false): Promise<SessionClaimCode> {
  const codes = await readClaimCodes();
  let code = makeClaimCode();
  while (codes[code]) code = makeClaimCode();

  const now = Date.now();
  const claim: SessionClaimCode = {
    code,
    sessionId,
    createdAt: now,
    expiresAt: now + CLAIM_CODE_TTL_MS,
    force,
  };
  codes[code] = claim;
  await writeClaimCodes(codes);
  return claim;
}

export async function consumeSessionClaimCode(code: string): Promise<SessionClaimCode> {
  const normalized = code.trim().toUpperCase();
  const codes = await readClaimCodes();
  const claim = codes[normalized];
  if (!claim) throw new Error("claim code not found");
  if (claim.usedAt) throw new Error("claim code already used");
  if (claim.expiresAt < Date.now()) throw new Error("claim code expired");

  codes[normalized] = { ...claim, usedAt: Date.now() };
  await writeClaimCodes(codes);
  return codes[normalized];
}
