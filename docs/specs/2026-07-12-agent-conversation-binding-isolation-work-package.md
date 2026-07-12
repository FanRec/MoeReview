# MoeReview Agent 会话绑定隔离开发工作包

## 1. 文档目的

本文定义 MoeReview Agent 会话与 Hub 学习会话之间的绑定模型、协议调整、持久化方式和实施任务。执行者应能直接依据本文开发，不再重新决定核心绑定语义。

本工作包解决以下严重缺陷：Agent 客户端复用同一个 MCP 进程时，新建的 Agent 会话会继承旧进程中的 `agentId`、`conversationKey` 和 `boundSessionId`，从而继续控制旧 Hub 会话。

## 2. 目标

- 绑定粒度从“MCP 进程”调整为“Agent 内会话”。
- 同一个 MCP 进程可以承载多个互相隔离的 Agent 会话。
- 所有会话级工具必须显式携带 `conversationKey`。
- Agent 自动创建、保存、恢复和校验 `conversationKey`，不要求用户管理该字段。
- 用户继续已有 Hub 会话时，最多只需复制一次接管码。
- Agent 遗忘绑定时可以停止、恢复或新建，但绝不能回退到旧进程绑定。

## 3. 非目标

- 不要求 Agent 客户端为每个聊天单独启动 MCP 进程。
- 不依赖未标准化的宿主 `threadId`、聊天 ID 或私有请求元数据。
- 不支持一个 `conversationKey` 改绑到另一个 Hub 会话。
- 不把 `conversationKey` 暴露为用户日常需要理解或填写的配置。
- 不实现多用户、远程账号或云同步权限系统。

## 4. 当前问题

当前适配器在进程内维护单一状态：

```text
MCP stdio 进程
  -> agentId
  -> conversationKey
  -> boundSessionId
```

当 Agent 客户端在多个内部会话间复用该进程时，Hub 无法判断工具调用来自哪个 Agent 会话。新会话因此继续使用旧 `boundSessionId`。

主要问题位置：

- `mcp-server/src/index.ts`：进程级单一 `agentId`。
- `mcp-server/src/ws/server.ts`：`AgentClient` 持有单一 `conversationKey` 和 `boundSessionId`。
- `createBindingForAgent`：可能复用 `agent.conversationKey`，无法保证新建绑定。
- 会话级工具依赖隐式 `AgentContext`，没有从调用参数校验目标绑定。

## 5. 核心设计

### 5.1 绑定模型

采用严格一对一模型：

```text
一个 Agent 会话
  -> 一个不可变 conversationKey
  -> 一个 Hub 学习会话
```

约束如下：

1. `conversationKey` 创建后只能指向一个 Hub 会话。
2. 一个 Hub 会话同一时刻只能有一个有效 Agent 会话拥有写权限。
3. MCP 连接仅表示传输通道，不拥有默认业务会话。
4. Hub 不得根据最近使用、当前前端页面或进程历史推断目标会话。
5. 缺少或错误的 `conversationKey` 必须失败关闭，不得执行写操作。

### 5.2 主要用户流程

#### 新 Agent 会话开始新学习

```text
Agent 检查当前上下文没有 MoeReview 绑定
  -> 调用 start_conversation
  -> Hub 创建 Hub 会话
  -> Hub 创建 conversationKey
  -> 本地写入恢复凭证
  -> Agent 后续调用自动携带 conversationKey
```

全流程不需要用户参与。

#### 新 Agent 会话继续已有学习

```text
用户从前端复制接管码
  -> Agent 调用 claim_session(code)
  -> Hub 为当前 Agent 会话创建新的 conversationKey
  -> 旧绑定标记为 replaced
  -> 新绑定获得 Hub 会话控制权
  -> 本地写入恢复凭证
```

用户只需提供接管码，不需要选择绑定或填写 `conversationKey`。

#### 原 Agent 会话恢复

```text
Agent 从当前上下文或本地凭证取得 conversationKey
  -> 调用 prepare_turn / get_binding_status 验证
  -> active 或 disconnected：恢复
  -> replaced 或 deleted：停止使用该绑定
```

### 5.3 接管语义

接管是所有权转移，不是复用旧 key：

```text
接管前：Agent 会话 A -> key A -> Hub 会话 1
接管后：Agent 会话 A -> key A -> replaced
        Agent 会话 B -> key B -> Hub 会话 1
```

旧 Agent 会话再次调用时返回 `BINDING_REPLACED`，不得自动抢回控制权。

## 6. 绑定状态机

```text
active ------断线------> disconnected
  |                           |
  | 新 Agent 接管             | 原 Agent 持 key 恢复
  v                           v
replaced                    active

active/disconnected ------删除 Hub 会话------> deleted
```

状态定义：

| 状态 | 含义 | 是否允许恢复 |
| --- | --- | --- |
| `active` | 当前绑定有效 | 是 |
| `disconnected` | 原 Agent 暂时离线 | 原 key 可以恢复 |
| `replaced` | 已被新 Agent 会话接管 | 否 |
| `deleted` | Hub 会话已删除 | 否 |

## 7. 工具协议

### 7.1 会话上下文

所有读取、写入、等待类会话工具增加必填参数：

```ts
interface ConversationContextInput {
  conversationKey: string;
  expectedSessionId?: string;
}
```

`expectedSessionId` 用于防止 Agent 本地状态与 Hub 实际绑定不一致。提供后若不匹配，Hub 返回 `SESSION_MISMATCH`。

以下工具不要求已有 key：

- `start_conversation`
- `claim_session`
- `inspect_conversation_receipts`
- `list_sessions`
- `get_connection_status`

其余会话级工具必须携带 key，包括 `prepare_turn`、页面写入、测验、结果、历史读取、消息等待和前端交互。

### 7.2 start_conversation

替代容易产生歧义的隐式 `create_conversation_binding`：

```ts
start_conversation({
  title?: string;
  taskSummary?: string;
}): {
  ok: true;
  conversationKey: string;
  sessionId: string;
  bindingState: "active";
  receiptPath: string;
}
```

每次调用必须创建新的 key 和新的 Hub 会话，不读取 MCP 进程上的旧状态。

### 7.3 claim_session

```ts
claim_session({
  code: string;
  title?: string;
  taskSummary?: string;
}): {
  ok: true;
  conversationKey: string;
  sessionId: string;
  bindingState: "active";
  receiptPath: string;
  snapshot: SessionSnapshot;
}
```

接管成功后生成新 key，并使目标 Hub 会话的旧绑定失效。接管码仍为一次性且有有效期。

### 7.4 统一响应绑定信息

所有会话级工具响应追加：

```ts
interface BindingEcho {
  conversationKey: string;
  sessionId: string;
  sessionTitle?: string;
  bindingState: "active" | "disconnected" | "replaced" | "deleted";
}
```

该信息用于 Agent 持续保留绑定状态，不依赖用户查看。

### 7.5 统一错误

至少提供以下机器可读错误码：

| 错误码 | 处理方式 |
| --- | --- |
| `CONVERSATION_KEY_REQUIRED` | Agent 自动执行恢复流程 |
| `CONVERSATION_KEY_INVALID` | 检查本地凭证；无法恢复则新建 |
| `SESSION_MISMATCH` | 停止操作并重新验证凭证 |
| `BINDING_DISCONNECTED` | 使用同一 key 恢复连接 |
| `BINDING_REPLACED` | 停止旧会话控制，不得自动恢复 |
| `SESSION_DELETED` | 停止使用该绑定；需要继续时新建 |

错误响应必须明确 `executed: false`，避免 Agent 误以为操作已完成。

## 8. Agent 自动记忆与恢复

### 8.1 上下文内绑定块

`start_conversation` 和 `claim_session` 返回统一绑定块：

```text
MOEREVIEW_BINDING
conversationKey: mrconv_xxx
sessionId: session_xxx
title: TCP/IP 复习
```

MoeReview Skill 必须要求 Agent：

- 将该绑定块视为关键任务状态。
- 上下文压缩或生成摘要时保留该绑定块。
- 每次调用从最近一次工具响应读取 key。
- 不得从 MCP 进程状态、最近会话或前端当前页面猜测 key。

### 8.2 本地恢复凭证

凭证存储到：

```text
~/.moereview/conversations/<conversationKey>.json
```

推荐结构：

```json
{
  "schemaVersion": 1,
  "conversationKey": "mrconv_xxx",
  "sessionId": "session_xxx",
  "title": "TCP/IP 复习",
  "taskSummary": "复习网络层、传输层与综合题",
  "clientName": "MCP Agent",
  "workspace": "E:/WebProject/LearnBuddy/MoeReview",
  "bindingState": "active",
  "createdAt": 1783785600000,
  "lastUsedAt": 1783789200000
}
```

Hub 负责原子写入和更新，Agent 不直接拼接或修改 JSON 文件。

### 8.3 自动恢复算法

Agent 缺少 key 时自动调用 `inspect_conversation_receipts`，按以下顺序处理：

1. 过滤 `replaced`、`deleted` 凭证。
2. 匹配当前工作目录和客户端名称。
3. 使用任务标题、摘要和最近页面标题做语义匹配。
4. 只有一个高置信候选时，调用 `get_binding_status` 验证后恢复。
5. 没有候选或候选不唯一时，自动创建新 Hub 会话。

禁止以“最近使用时间”作为唯一恢复依据。无法确定时允许多创建空会话，不允许误操作旧会话。

### 8.4 Skill 行为要求

更新 `skills/moereview-agent`：

- 新 Agent 会话第一次使用时自动 `start_conversation`，除非用户提供接管码。
- 用户提供接管码时直接 `claim_session`。
- 会话工具调用自动带入当前 `conversationKey` 和 `expectedSessionId`。
- 收到 key 相关错误时先执行恢复工具，不向用户询问 key。
- 仅当用户明确要继续某个前端旧会话时，提示用户复制接管码。
- 收到 `BINDING_REPLACED` 后停止写入，并说明该学习会话已由其他 Agent 会话接管。

## 9. 服务端改造

### 9.1 MCP Adapter

- 保留进程级 `agentId` 仅用于连接诊断和心跳，不再用于业务会话路由。
- 删除适配器进程中的默认 `conversationKey`、`boundSessionId` 回退逻辑。
- 工具调用原样转发参数中的 `conversationKey`。
- 重连后不得自动恢复某个业务绑定。
- 对返回结果统一附加绑定回显。

### 9.2 Hub 路由

- `callTool` 根据输入 `conversationKey` 查找绑定。
- 从绑定解析 `sessionId`，再建立 `AgentContext` 和 `SessionContext`。
- 不再从 `AgentClient.boundSessionId` 获取会话级上下文。
- 写操作前再次校验绑定状态和 `expectedSessionId`。
- 等待、消息队列和前端事件继续按解析后的 `sessionId` 隔离。

### 9.3 持久化

- 保留 `conversation-bindings.json`，但禁止 key 改绑。
- 新增或规范化本地恢复凭证目录。
- 绑定状态变更时同步更新凭证。
- 写入使用临时文件加原子重命名。
- 日志只打印 key 短码，避免终端输出完整凭证。

### 9.4 前端

- 现有接管码入口保持不变。
- 会话连接状态继续来自 Hub 的有效绑定。
- 可在诊断信息中显示 `conversationKey` 短码，不展示完整值。
- 接管完成后旧 Agent 状态应立即显示为已替换或断开。

## 10. 兼容与迁移

迁移期间不得继续支持隐式旧绑定，否则隔离保证无效。

建议协议版本升级并一次性切换：

1. Hub 增加 `bindingProtocolVersion: 2`。
2. 新 Adapter 连接时校验 Hub 协议版本。
3. 旧版会话级调用缺少 key 时返回 `CONVERSATION_KEY_REQUIRED`，不执行。
4. 已有 Hub 会话和页面数据保留。
5. 旧 `active/disconnected` 绑定保留为历史记录，但首次继续学习应通过接管码生成新协议绑定。

不建议提供“临时回退到当前 Agent 绑定”的兼容开关。

## 11. 实施工作包

### WP-1：协议与类型

- 定义 `ConversationContextInput`、`BindingEcho` 和统一错误码。
- 为所有会话级工具 schema 增加必填 `conversationKey`。
- 增加可选 `expectedSessionId`。
- 增加协议版本握手。

### WP-2：Hub 无状态路由

- 将业务路由从 `AgentClient.boundSessionId` 迁移到调用参数。
- 实现按 key 解析绑定和失败关闭校验。
- 移除所有最近会话、活动会话和进程绑定回退。
- 确保消息队列、等待和广播使用解析后的 `sessionId`。

### WP-3：绑定创建与接管

- 实现 `start_conversation`，每次创建独立 key 和 Hub 会话。
- 修改 `claim_session`，每次接管生成独立新 key。
- 使旧绑定原子进入 `replaced`。
- 禁止 `conversationKey` 改绑。

### WP-4：Agent 记忆与恢复

- 实现本地恢复凭证的原子读写。
- 实现 `inspect_conversation_receipts`。
- 所有响应附加绑定回显。
- 更新 MoeReview Skill 的创建、接管、调用和恢复流程。

### WP-5：前端状态同步

- 接管后立即广播新旧绑定状态。
- 会话列表只把当前有效绑定显示为在线。
- 诊断视图展示短 key 和绑定状态。

## 12. 精简验收

必须覆盖以下核心场景：

1. 同一 MCP 进程中的 Agent 会话 A、B 分别创建学习，交错调用不会互相写入。
2. 新 Agent 会话 B 不携带 key 时，不会继承 A 的 Hub 会话。
3. B 使用接管码接管 A 的 Hub 会话后，A 的旧 key 返回 `BINDING_REPLACED`。
4. Agent 丢失 key 时能够从唯一凭证自动恢复；匹配不唯一时自动新建而不误绑。
5. 任意会话级写工具缺少、伪造或错配 key 时均不产生数据变化。
6. Hub 或 Adapter 重启后，原 Agent 会话可凭有效 key 恢复。
7. 构建、Lint 和绑定相关单元测试通过。

不要求为本次工作建立大规模 E2E 或视觉回归矩阵。

## 13. 完成定义

满足以下条件即视为完成：

- Hub 的会话级路由不再依赖 MCP 进程当前绑定。
- 所有会话级工具强制使用 `conversationKey`。
- Agent 可以自动创建、持久化、恢复并携带 key。
- 无法恢复时系统安全新建，不会猜测或继承旧会话。
- 用户继续旧学习时只需提供接管码。
- 新 Agent 会话接管后，旧 Agent 会话立即失去写权限。
- 现有 Hub 学习数据无需删除即可迁移。

