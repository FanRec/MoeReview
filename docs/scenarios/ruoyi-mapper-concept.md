# 示例场景:基于若依 Mapper 的实战概念巩固

> 这是 MoeReview "实战概念巩固站" 定位下的真实使用案例。
> 不是"学完若依再复习",是"写若依时遇到 Mapper 不懂 → 让 Agent 读你真实代码 + 沉淀讲解 + 出题验证"。

## 痛点

你在写若依仓储模块时遇到这些情况:

1. **Agent 接不上你上次学到哪**:昨天 Claude 给你讲了 Mapper 接口,今天新开对话,Agent 完全不知道昨天讲过什么,要从头再来
2. **体系大产出废话**:让 Agent "讲一下若依 Mapper",它给你铺 3000 字的"MyBatis 入门 → 注解 → XML → 高级",可高效学习的内容被稀释
3. **不能练实战**:MoeReview 自己跑不了若依项目,但 Agent 可以借力 MCP filesystem 直接读你的真实项目代码
4. **内容散在聊天里**:关掉 Claude 对话,讲解、错题全没了
5. **等待 Agent 慢**:Agent 生成一个 page 要 10-30 秒,期间屏幕黑屏,不知道在干啥

## 你需要什么

让 Agent:
1. 通过 MCP filesystem 读你 `e:\Learn\ruoyi`(或你实际项目路径)里的 Mapper 代码
2. 基于真实代码(不是泛泛而谈)讲清楚 Mapper 是怎么工作的
3. 出 2-3 道题验证你懂了
4. 答错的题沉淀到错题本
5. 第二天再开 Claude,Agent 调 `get_pages` 读回昨天讲解的完整内容,接着讲下一步

## 操作步骤

### 准备

1. 启动 MoeReview Hub:`cd mcp-server && npm run hub`,打开 `http://localhost:3456`
2. 确认 Claude Desktop 已配置两件事:
   - MoeReview MCP adapter(按 README "配置 MCP Adapter" 段)
   - filesystem MCP server(可读你的若依项目目录,需在 Claude Desktop 配置文件里加 `filesystem` server,允许访问若依项目根目录)
3. 在 MoeReview Web UI 创建新会话,记下 claim code
4. Claude Desktop 里说:`use $moereview-agent`,然后给出 claim code 绑定会话

> **TODO: 填实际若依项目路径**(当前 `e:\Learn\ruoyi` 下只有笔记,实际项目代码不在这台机器上。跑 demo 前请把若依项目 clone 到本地,或修改成你实际项目路径)

### 第一天:讲解 + 出题

在 Claude 里说(示例):

```
我在写若依仓储模块,我项目的 Mapper 层在 <你的若依项目路径>/ruoyi-system/src/main/java/com/ruoyi/system/mapper,
帮我读 SysDeptMapper 这个文件,讲清楚它的工作原理,然后出 2-3 道题验证我懂了
```

预期 Agent 行为(在 Task 0.3 SKILL.md 规则生效后):

1. Agent 调 `prepare_turn` 拿到会话状态
2. Agent 调 MCP filesystem 读 `SysDeptMapper.java` 真实代码
3. Agent 调 `set_progress` 显示 "正在生成 Mapper 讲解..."(Task 1 完成前的占位行为)
4. Agent 调 `update_workspace` 生成讲解 page:
   - **基于真实代码**(不是泛泛讲 MyBatis)
   - **字数受控**(200-500 字,不超过 800 字)
   - **不啰嗦**(没有"在这篇文章中我们将讨论...")
5. Agent 调 `show_quiz` 出 2-3 道题
6. Agent 调 `enter_standby` 等你答
7. 你答完,Agent 调 `show_result` 批改 + 错题沉淀到错题本

### 关键截图(请跑完 demo 后填入)

| 截图 | 文件名 | 说明 |
|---|---|---|
| 讲解 page | `scenario-ruoyi-page.png` | 基于真实代码、字数受控、不啰嗦 |
| quiz 页面 | `scenario-ruoyi-quiz.png` | 2-3 道题,不超过 5 道 |
| result + 错题沉淀 | `scenario-ruoyi-result.png` | 批改 + 错题进错题本 |
| Guidance Panel | `scenario-ruoyi-guidance.png` | Agent 调 set_progress 的进度反馈 |

### 第二天:接得上历史

关掉 Claude,第二天重新打开,在 Claude 里说:

```
继续昨天 Mapper 的内容,讲一下我项目里 Service 层是怎么调用 Mapper 的
```

预期 Agent 行为:

1. Agent 调 `prepare_turn` 拿到 session snapshot(只含 page 标题/摘要)
2. Agent 调 `get_pages`(limit=10)读回昨天讲解 page 的**完整内容**(不只标题)
3. Agent 基于昨天讲过的内容继续讲 Service 层调用 Mapper 的关系
4. Agent 不重复昨天讲过的,直接接上

### 关键截图(请跑完 demo 后填入)

| 截图 | 文件名 | 说明 |
|---|---|---|
| Agent 调 get_pages | `scenario-ruoyi-history.png` | 证明 Agent 真的读了昨天讲解完整内容 |
| 第二天讲解 page | `scenario-ruoyi-day2.png` | 接得上,不重复昨天内容 |

## 预期输出

跑完 demo 后,你应该体验到:

| 痛点 | 是否解决 | 怎么验证 |
|---|---|---|
| 1. Agent 不了解学习状况 | ✓ | Agent 调 prepare_turn 拿到 snapshot |
| 2. Agent 接不上以往页面 | ✓ | 第二天 Agent 调 get_pages 读回完整内容 |
| 3. 体系大产出废话 | ✓ | 单次 page 200-500 字,不啰嗦 |
| 4. 不能练实践 | ✓ | Agent 读你真实 Mapper 代码做讲解 |
| 5. 等待 Agent 慢 | 部分 | Task 0.3 长度约束降低单次时间;Task 1 完成后 skeleton+progress 进一步改善 |

## 注意

- 本 demo 依赖 Task 0.3 的 SKILL.md 规则已生效,Agent 行为受规则约束
- Task 1 完成前,Progress/Skeleton 反馈还没有,等待体验改善要等 Task 10
- 若依项目路径需要你跑 demo 前自己填(见上文 TODO)
- 如果 Agent 没按规则行为(比如没调 get_pages),检查 SKILL.md 是否被 Claude Desktop 正确加载
