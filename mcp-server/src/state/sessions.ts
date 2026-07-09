/**
 * 会话管理模块(多会话)。
 *
 * 每个会话对应一门复习科目,数据存放在 ~/.examforge/sessions/<id>/ 下。
 * 本模块只管理会话元数据(meta.json)以及当前激活会话 id;具体的业务数据文件
 * (wrong_answers.json 等)由 persistence.ts 通过 getCurrentSessionId() 定位。
 *
 * 目录结构:
 *   ~/.examforge/
 *     sessions/
 *       default/             默认会话(id 固定 "default")
 *         meta.json          { id, title, created, last_access }
 *         wrong_answers.json ... (由 persistence.ts 管理)
 *       <timestamp-random>/  用户创建的会话
 *         meta.json
 *         ...
 */

import { promises as fs } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

/** 根数据目录:~/.examforge */
const EXAMFORGE_DIR = join(homedir(), ".examforge");
/** 所有会话的父目录:~/.examforge/sessions */
const SESSIONS_DIR = join(EXAMFORGE_DIR, "sessions");

/** 会话元数据。 */
export interface SessionMeta {
  id: string;
  title: string;
  created: number;
  last_access: number;
}

/** 当前激活会话 id(内存状态)。启动时由 initSessions() 绑定。 */
let currentSessionId = "default";

/** 获取当前激活会话 id。persistence.ts 用它定位数据文件。 */
export function getCurrentSessionId(): string {
  return currentSessionId;
}

/**
 * 读取指定会话的 meta.json。文件不存在或解析失败时返回 null,不抛错。
 */
async function readMeta(id: string): Promise<SessionMeta | null> {
  try {
    const raw = await fs.readFile(join(SESSIONS_DIR, id, "meta.json"), "utf-8");
    const parsed = JSON.parse(raw) as Partial<SessionMeta>;
    return {
      id,
      title: parsed.title ?? "Untitled session",
      created: parsed.created ?? 0,
      last_access: parsed.last_access ?? 0,
    };
  } catch {
    return null;
  }
}

/**
 * 原子写指定会话的 meta.json:先写临时文件再 rename,避免半写状态。
 * 同时确保会话目录存在。
 */
async function writeMeta(meta: SessionMeta): Promise<void> {
  const dir = join(SESSIONS_DIR, meta.id);
  await fs.mkdir(dir, { recursive: true });
  const filePath = join(dir, "meta.json");
  const tmpPath = `${filePath}.tmp`;
  await fs.writeFile(tmpPath, JSON.stringify(meta, null, 2), "utf-8");
  await fs.rename(tmpPath, filePath);
}

/**
 * 切换当前会话。更新 currentSessionId 并刷新 meta.json 的 last_access。
 * @param id 目标会话 id,必须已存在
 */
export async function switchSession(id: string): Promise<void> {
  const meta = await readMeta(id);
  if (!meta) {
    throw new Error(`session not found: ${id}`);
  }
  meta.last_access = Date.now();
  await writeMeta(meta);
  currentSessionId = id;
}

/**
 * 创建新会话。生成 id(timestamp + random),创建目录并写入 meta.json。
 * 注意:本函数只创建会话,不切换 currentSessionId。前端可通过 switch_session 切换。
 * @param title 可选标题,默认 "Untitled session"
 * @returns 新会话的元数据
 */
export async function createSession(title?: string): Promise<SessionMeta> {
  const now = Date.now();
  // id = 时间戳 + 随机串,保证唯一
  const id = `${now}-${Math.random().toString(36).slice(2, 8)}`;
  const meta: SessionMeta = {
    id,
    title: title ?? "Untitled session",
    created: now,
    last_access: now,
  };
  await writeMeta(meta);
  return meta;
}

/**
 * 列出所有会话,按 last_access 倒序排列(最近使用的在前)。
 * sessions 目录不存在时返回空数组。
 */
export async function listSessions(): Promise<SessionMeta[]> {
  let entries: string[];
  try {
    entries = await fs.readdir(SESSIONS_DIR);
  } catch {
    return [];
  }

  const metas: SessionMeta[] = [];
  for (const entry of entries) {
    const entryPath = join(SESSIONS_DIR, entry);
    const stat = await fs.stat(entryPath).catch(() => null);
    if (!stat || !stat.isDirectory()) continue;
    const meta = await readMeta(entry);
    if (meta) {
      metas.push(meta);
    }
  }
  // 按 last_access 倒序
  metas.sort((a, b) => b.last_access - a.last_access);
  return metas;
}

/**
 * 删除指定会话(连同其数据目录)。
 * 不允许删除当前激活会话,以免留下悬空的 currentSessionId。
 * @param id 要删除的会话 id
 */
export async function deleteSession(id: string): Promise<void> {
  if (id === currentSessionId) {
    throw new Error("cannot delete the current active session");
  }
  const dir = join(SESSIONS_DIR, id);
  await fs.rm(dir, { recursive: true, force: true });
}

/**
 * 更新当前会话的 meta.json title 字段。供 set_session_title 工具调用。
 * @param title 新标题
 */
export async function updateCurrentSessionTitle(title: string): Promise<void> {
  const meta = await readMeta(currentSessionId);
  if (!meta) {
    return;
  }
  meta.title = title;
  await writeMeta(meta);
}

/**
 * 启动时初始化会话:
 *  - 确保 sessions/ 目录存在
 *  - 确保 default 会话存在(首次启动时创建其目录与 meta.json)
 *  - 绑定 currentSessionId 到最近使用的会话(若存在),否则用 "default"
 *
 * 应在 persistence.ts 的 initStorage() 之前调用,以便 initStorage 能为
 * 当前激活会话创建数据文件。
 */
export async function initSessions(): Promise<void> {
  await fs.mkdir(SESSIONS_DIR, { recursive: true });

  // 确保 default 会话存在
  const defaultMeta = await readMeta("default");
  if (!defaultMeta) {
    const now = Date.now();
    await writeMeta({
      id: "default",
      title: "Untitled session",
      created: now,
      last_access: now,
    });
  }

  // 绑定到最近使用的会话(listSessions 已按 last_access 倒序)
  const sessions = await listSessions();
  if (sessions.length > 0) {
    currentSessionId = sessions[0].id;
  } else {
    currentSessionId = "default";
  }
}
