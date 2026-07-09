# ExamForge Spec

## Why

大学生期末复习/速通场景下,直接盯着 Agent 对话窗口复习体验差、学习效率低:知识点难以结构化呈现、无法像刷题软件一样做题、答案可见性难控制、缺乏进度感知。

ExamForge 解决这个问题:它是一组 **MCP 工具 + Web 前端**,让任意支持 MCP 的 Agent(Claude Desktop / Trae / Cursor 等)能在用户浏览器中渲染结构化内容、出题、收集答案、追踪进度,从而把"用 Agent 复习"从纯文本对话提升为接近刷题软件 + 私教的体验。

## What Changes

- **新增** MCP Server(Node.js,stdio 接 Agent,WebSocket 推前端)
- **新增** Web 前端 SPA(React + Vite),含知识画板、做题系统、仪表盘、错题本、收藏、历史、问答面板
- **新增** 14 个 MCP 工具(渲染类、交互读取类、数据读取类、执行类)
- **新增** 扩展 Markdown 语法(数学公式、代码块、图片、PDF、折叠区、提示框)
- **新增** 多会话管理(数据隔离、切换)
- **新增** 自定义模型即时问答(前端直连 OpenAI 兼容 API)
- **新增** 本地知识匹配(消息拦截回顾)
- **新增** 本地代码沙箱(编程题判题)
- **新增** 本地文件持久化(`~/.examforge/`)

## Impact

- Affected specs: 无(全新项目,工作区当前仅有 `2026-07-10-examforge-design.md` 设计稿)
- Affected code: 全新代码库。关键系统:
  - `mcp-server/` — MCP Server 进程(工具实现、状态、WebSocket、HTTP、代码沙箱)
  - `web/` — React + Vite 前端 SPA
  - `~/.examforge/` — 运行时本地数据目录

## 核心设计哲学(贯穿全部需求)

1. **Agent 是大脑,前端是显示器和输入设备。** Agent 完全掌控学习流程、内容生成、策略调整;前端只负责渲染和收集用户输入。
2. **工具箱,不是流程引擎。** ExamForge 不规定任何学习流程 —— 是否制定计划、是否提供参考资料、是否出题、是否追踪进度,全部由 Agent 自主决定。所有工具都是"可用但不强制"的。
3. **个人工具。** 单用户、本地运行,无后端服务器、无用户系统、无数据隔离需求(除会话间隔离外)。
4. **不干预 Agent 决策。** 任何"建议 Agent 这么做"的流程性设计都应避免。ExamForge 只提供能力,不提供流程。

> 实现含义:任何工具被调用时缺失前置条件(如未先 `show_card` 就 `show_quiz`)不应崩溃,而应给出合理降级;Agent 不调用某个工具是合法用法,不是错误。

## ADDED Requirements

### Requirement: 三层架构与通信

系统 SHALL 由三个组件构成:外部 Agent、ExamForge MCP Server(Node.js)、ExamForge Web UI(浏览器)。MCP Server 通过 stdio 与 Agent 通信,通过 WebSocket 与浏览器通信,并内置 HTTP Server 托管前端静态文件。

通信方向:
- Agent → 前端:Agent 调用 MCP 工具 → MCP Server 经 WebSocket 推送指令 → 前端渲染
- 前端 → Agent:用户操作(提交答案、发消息)存入 MCP Server 消息队列 → Agent 调用 `wait_for_response` 时批量返回
- 前端 → 自定义模型:前端直连 OpenAI 兼容 API,不经 MCP Server、不经 Agent

#### Scenario: Agent 推送卡片到浏览器
- **WHEN** Agent 调用 `show_card`
- **THEN** MCP Server 经 WebSocket 推送渲染指令到浏览器
- **AND** 系统创建一条新的学习分页并追加到当前会话时间线
- **AND** 前端跳转到新分页,旧分页保留可回顾

### Requirement: 追加式学习分页时间线

系统 SHALL 以 append-only 的学习分页时间线作为主内容模型,而非单一画板覆盖模型。Agent 可以一次创建多个分页,也可以在已有分页基础上继续向后追加分页。每个分页 SHALL 包含:

- `id`:分页唯一 id
- `index`:会话内页码,从 0 开始递增
- `title`:分页标题
- `summary`:分页摘要,用于快速定位
- `kind`: `card` / `quiz` / `result` / `mixed` / `system`
- `content`:分页正文数据
- `createdAt`:创建时间
- `source`: `agent` / `system` / `user`
- `status`: `published` / `draft` / `superseded`
- `revision`:修订号
- `previousPageId?` / `supersedesPageId?`:页面关系

已发布分页正文 SHALL 默认不可原地修改。若需要纠错或改写,Agent SHALL 创建新分页并通过 `supersedesPageId` 指向旧分页,旧分页标记为 `superseded`。标题、摘要、标签等定位元数据可后续轻量调整。

前端 SHALL 提供分页导航能力:
- 主内容区顶部显示当前页码、标题、摘要
- 左下角悬浮上一页按钮
- 右下角悬浮下一页按钮
- 分页列表显示页码、标题、摘要和类型,用于快速跳转
- 用户停留在历史页时,新分页追加不应破坏历史数据;当前实现默认跳到最新页

渲染工具兼容策略:
- `show_card(title, content)` SHALL 追加 `kind=card` 分页
- `show_quiz(mode, questions)` SHALL 追加 `kind=quiz` 分页
- `show_result(results, summary)` SHALL 追加 `kind=result` 分页
- `clear_board()` SHALL 不删除历史,仅追加一个 `kind=system` 的新阶段标记页
- `create_pages(pages[])` SHALL 支持 Agent 一次追加多个分页

#### Scenario: 一次生成教学页和练习页
- **WHEN** Agent 调用 `create_pages` 传入两页:基础知识页与练习页
- **THEN** 系统按顺序追加两个分页
- **AND** 前端分页列表中显示两个标题与摘要
- **AND** 用户可用左右悬浮按钮在两页间翻阅

#### Scenario: 提交题目后继续教学
- **WHEN** 用户提交答案,Agent 获取 `quiz_answer` 后调用 `show_result` 与 `show_card`
- **THEN** 系统分别追加结果页与后续讲解页
- **AND** 用户可翻回原题页、结果页和讲解页回顾

### Requirement: 前端事件分级

系统 SHALL 将前端交互分为三类:

1. 本地事件:翻页、展开/折叠、查看答案、打开图片/PDF、切换主题/专注模式。此类事件不通知 Agent。
2. 记录事件:查看答案、页面跳转、停留行为等写入 `activity_log.json`,但不进入 `wait_for_response` 队列。Agent 需要时可通过 `get_activity_log` 主动读取。
3. 唤醒事件:提交答案、主动发消息、请求讲解、重做错题等进入消息队列,并在 Agent 阻塞于 `wait_for_response` 时立即唤醒。

#### Scenario: 查看答案不打断 Agent
- **WHEN** 用户在做题页点击"查看答案"
- **THEN** 前端展示答案
- **AND** MCP Server 将该行为写入 `activity_log.json`
- **AND** 该行为不进入 `wait_for_response` 消息队列,不唤醒 Agent

#### Scenario: 浏览器无 WebSocket 连接时降级
- **WHEN** Agent 调用渲染类工具但浏览器未连接
- **THEN** 工具调用返回成功(指令缓存),不阻塞 Agent
- **AND** 浏览器重连后能获取最近状态

### Requirement: 渲染类 MCP 工具

系统 SHALL 提供以下渲染类工具,均由 Agent 调用、推送至前端:

- `show_card(title, content)`:追加一张 `card` 学习分页,支持扩展 Markdown
- `clear_board()`:追加一个 `system` 新阶段标记页,不删除历史分页
- `show_quiz(mode, questions)`:追加题目组分页并进入做题模式,`mode` ∈ `sequential`(逐题,默认)/ `batch`(批量);`questions` 支持 `choice`/`fill`/`short_answer`/`code` 四种类型
- `show_result(results, summary)`:追加做题结果分页(对错、解析、用户答案、统计)
- `create_pages(pages)`:一次追加多个学习分页,每页包含 `title`/`summary`/`kind`/`content`
- `update_dashboard(widgets)`:更新侧边栏仪表盘,widget 类型 `stat`/`list`/`text`/`progress`
- `set_progress(percent, label)`:设置顶部全局进度条
- `set_session_title(title)`:设置当前会话名称
- `show_toast(text, type)`:弹出轻量提示,`type` ∈ `info`(默认)/`success`/`warning`/`error`

#### Scenario: 出题并展示结果
- **WHEN** Agent 调用 `show_quiz` 渲染 4 道题,用户作答提交,Agent 调用 `show_result`
- **THEN** 前端先进入做题视图展示题目
- **AND** 收到 `show_result` 后展示每题对错、解析与汇总统计

### Requirement: 交互读取类 MCP 工具

系统 SHALL 提供以下交互读取类工具,用于 Agent 获取用户输入:

- `wait_for_response(timeout)`:阻塞等待用户操作,返回消息队列批量内容。消息类型包括 `quiz_answer`/`message`/`feedback`/`quiz_action`/`review_request`。**关键机制:阻塞期间不消耗 Agent token;用户有动作时立即唤醒返回,不等 timeout 到期**
- `ask_choice(question, options)`:弹出选择框,返回用户所选索引与文本

#### Scenario: 即时唤醒
- **WHEN** Agent 阻塞在 `wait_for_response(timeout=300)` 中,用户此时提交做题答案
- **THEN** MCP Server 立即解除阻塞并返回该 `quiz_answer` 消息
- **AND** Agent 不必等到 300 秒超时

#### Scenario: 超时返回空
- **WHEN** `wait_for_response` 到达 timeout 仍无用户动作
- **THEN** 返回空 `messages` 数组,Agent 可决定下一步

### Requirement: 数据读取类 MCP 工具

系统 SHALL 提供以下数据读取类工具,查询前端持久化的本地数据:

- `get_wrong_answers(chapter?, since?)`:读取当前会话错题本
- `get_history(limit?)`:读取当前会话学习历史
- `get_qa_history()`:读取当前会话自定义模型问答记录

#### Scenario: Agent 读取错题本用于针对性复习
- **WHEN** Agent 调用 `get_wrong_answers(chapter="进程管理")`
- **THEN** 返回该章节所有错题(题目原文、用户答案、正确答案、解析、时间戳)
- **AND** Agent 可据此生成针对性练习

### Requirement: 执行类 MCP 工具与代码沙箱

系统 SHALL 提供 `run_code(language, code, test_cases)` 工具,在本地沙箱执行代码用于编程题判题。支持 `python`/`javascript`/`java`/`c`/`cpp`。安全限制:执行时间上限 3 秒、内存上限 256MB、禁止文件系统写入和网络访问、仅支持标准库。

#### Scenario: 编程题判题
- **WHEN** Agent 调用 `run_code` 传入用户代码与测试用例
- **THEN** 返回每个用例的 `passed`/`actual`/`expected`/`time_ms` 及整体 `exit_code`
- **AND** 执行超时或越权时返回错误标记而非崩溃

### Requirement: 扩展 Markdown 语法

`show_card` 的 `content` 字段 SHALL 使用扩展 Markdown,在标准 Markdown 基础上支持:

- 数学公式:行内 `$...$`、块级 `$$...$$`,由 KaTeX 渲染
- 代码块:标准围栏语法,带语言标识的语法高亮 + 复制按钮
- 图片:标准 Markdown 图片语法,支持本地路径和 URL,点击放大
- PDF 预览:自定义语法 `!pdf(path, pages=12-13)`,内嵌 PDF.js 阅读器
- 折叠区域:自定义语法 `!!! 标题 \n 内容 \n !!!`
- 提示框:blockquote + emoji 前缀(`💡`/`⚠️`/`📌`/`❌`),渲染为带色提示框
- 长卡片:渲染单张超长卡片时右侧自动生成目录锚点,顶部 sticky,便于跳转(纯渲染 UX,不增加工作流)

#### Scenario: 渲染带公式与提示框的卡片
- **WHEN** Agent 调用 `show_card` 且 content 包含 `$E=mc^2$` 与 `> ⚠️ 易错点:...`
- **THEN** 前端用 KaTeX 渲染公式,用黄色警告框渲染提示

### Requirement: 做题系统

系统 SHALL 提供四种题型与配套体验:

| 类型 | 前端自动判题 | 说明 |
|------|------------|------|
| `choice` | 是 | 单选题,数字键/字母键快捷选择 |
| `fill` | 模糊匹配 | 去空格、去大小写后匹配 |
| `short_answer` | 否 | Agent 通过 `wait_for_response` 自行判断 |
| `code` | 通过 `run_code` | Agent 调用沙箱判题 |

做题模式:`sequential`(逐题,提交后即时反馈、自动进入下一题)、`batch`(批量,统一提交统一出结果)。

答案可见性控制(用户可控,不强制):隐藏答案(默认)/ 查看答案(不提交)/ "不会直接看解析"(跳过,记入错题本)/ 提交答案。

#### Scenario: 用户查看答案但不提交
- **WHEN** 用户在做题视图点击"查看答案"
- **THEN** 显示正确答案但不计入做题记录
- **AND** 通过 `quiz_action` 消息告知 Agent(action=`peek_answer`)

### Requirement: 错题本与收藏

做错的题与"跳过"的题 SHALL 自动进入错题本。每条错题记录题目原文、用户答案、正确答案、解析、所属章节(若有)、时间戳。用户可按章节筛选、"重做错题"(转为新做题任务经 `wait_for_response` 返回给 Agent)、"移出错题本"、查看错题统计。

用户 SHALL 可标记任意题目为"收藏"(星标),与错题本独立,可快速回顾。

### Requirement: 多会话管理

系统 SHALL 支持多个独立会话,每个会话对应一门科目或一次独立复习过程。会话间数据隔离:错题本、收藏、高亮、仪表盘、问答记忆、历史、卡片缓存各自独立。Agent 连接时绑定当前激活会话,所有工具操作限定该会话内。

#### Scenario: 切换会话切换全部数据
- **WHEN** 用户在侧边栏点击另一会话
- **THEN** 错题本、收藏、仪表盘、历史等全部切换为新会话数据
- **AND** Agent 后续工具操作作用于新会话

### Requirement: 数据持久化

所有数据 SHALL 存储在用户本地文件系统 `~/.examforge/`:

```
~/.examforge/
  config.json              # 全局配置(模型配置、UI 偏好、API Key 加密存储)
  sessions/
    {session-id}/
      meta.json            # {title, created, last_access, total_time}
      wrong_answers.json
      favorites.json
      highlights.json
      dashboard.json
      qa_memory.json
      quiz_history.json
      card_cache.json
```

### Requirement: 消息队列与即时唤醒

用户在底部输入框发送的消息 SHALL 不直接触发 Agent 调用,而是进入 MCP Server 消息队列。Agent 调用 `wait_for_response` 时一次性批量返回。用户感知:消息发送后显示"已记录",无等待感。阻塞中的 `wait_for_response` 在用户有动作时立即返回。

### Requirement: 本地知识匹配

用户发送消息时,前端 SHALL 先在本地已展示的知识卡片中搜索关键词:高匹配度时弹出"你之前学过这个"提示并展示相关卡片(不发送给 Agent);低匹配或无匹配时消息进入队列。此机制零 Agent 调用即可解决回顾性问题。

> 该机制为可选增强,不强制启用;若拦截导致用户困惑可关闭。

### Requirement: 自定义模型即时问答

底部输入框左侧 SHALL 有模型选择器。Agent 模式(默认):消息进队列等 Agent 取。自定义模型模式:前端直连 OpenAI 兼容 API(`/v1/chat/completions`),streaming 逐字返回,展示在输入框上方轻量对话面板,不替换主内容区。支持模型名/API 地址/API Key/模型 ID 配置;API Key 本地加密存储。记忆开关 ON 时维护独立上下文窗口连续追问,OFF 时每次独立;记忆模式回答存入本地知识库供匹配与 `get_qa_history` 使用。

> 前期仅支持 DeepSeek,可扩展。此通道绕过 Agent,与"Agent 是大脑"定位存在张力,作为可选增强存在。

### Requirement: 前端样式与视觉设计边界

前端视觉样式 SHALL 采用**极简苹果风**:大量留白、克制的配色、清晰的层级、合理的圆角与间距。**目标是"看得过眼",不是精雕细琢**。

> 边界划分:
> - ExamForge 本期**只负责把功能做扎实 + 极简过得去的样式**(布局合理、不丑、不干扰学习)。组件用一套基础组件库或简洁手写 CSS 即可,不投入大量精雕细琢。
> - **详细的页面布局与视觉样式由后续另一个 AI 单独负责**,本期产出应方便后续接管(语义化结构、可覆盖的样式层、不把视觉强耦合进逻辑)。
> - 工程扎实度(MCP 工具、通信链路、数据持久化、沙箱安全、状态管理)是本期首要优先级,优先于视觉打磨。

### Requirement: 体验增强(功能性,非视觉打磨)

以下为功能性体验增强,不含视觉精雕:
- 深色/浅色模式(快捷键 `D`),默认跟随系统,偏好持久化(主题切换是功能,配色只需过得去)
- 专注模式(快捷键 `F`):隐藏侧边栏,主内容区全屏,只留做题区/画板与底部输入框
- 状态指示器(左上角):"Agent 正在思考..."/"等待你的操作"/"已连接"
- 顶部进度条(约 3px):`set_progress` 设置,不展开侧边栏也能感知进度
- 学习计时器(可选,纯前端):开始/暂停/重置
- 快捷键体系:做题视图数字/字母选择、Enter 提交、Shift+Enter 看答案、画板 Tab 折叠、Ctrl+Enter 发送、Esc 收起问答、`F`/`D`/`?` 全局快捷键。输入框聚焦时除 Ctrl+Enter 和 Esc 外失效

### Requirement: 技术风险前置验证

由于 `wait_for_response` 的长阻塞机制是整个交互模型的基石,且 MCP 协议默认是请求-响应模式,实现 SHALL 在第一个里程碑先用技术 spike 验证:官方 MCP TypeScript SDK(`@modelcontextprotocol/sdk`)能否干净地实现"工具调用挂起 + WebSocket 事件触发 resolve"的长阻塞模式。

#### Scenario: spike 失败时的应对
- **WHEN** 验证发现 SDK 不支持长阻塞
- **THEN** 改为短轮询(`wait_for_response` 短超时快速返回)或服务端事件流方案,更新本 spec 后再继续

### Requirement: 代码沙箱安全隔离

代码沙箱 SHALL 采用比裸子进程更强的隔离。**架构决策(实现时确认)**:
- **Python**:前端用 Pyodide(WASM)直接在浏览器执行,天然安全隔离(无网络/无文件访问),不经 MCP Server 后端。前端判完直接显示结果。
- **JavaScript**:前端用隔离 VM 上下文或 Web Worker 执行。
- **C/C++/Java**:后端 `run_code` 工具用受限子进程执行(需本地安装对应编译器),统一强制超时 3 秒、内存 256MB、无网络、无文件写入、仅标准库。

> Python/JS 走前端执行的好处:零后端依赖、天然安全、即时反馈。后端 `run_code` 工具保留,主要服务 C/C++/Java。

## 技术选型(已定)

- **MCP Server**:Node.js + 官方 MCP TypeScript SDK(`@modelcontextprotocol/sdk`)+ stdio(对 Agent)+ WebSocket(对前端)+ 内置 HTTP Server(托管前端静态文件)
- **Web 前端**:React + Vite;Markdown 渲染用 `react-markdown` + `rehype-katex`(公式)+ `rehype-highlight`(代码高亮)+ 自定义 AST 变换实现 `!!!`/`!pdf()`/`> 💡` 等扩展语法;PDF 用 PDF.js
- **代码沙箱**:按语言选用 WASM/Docker/受限子进程,统一安全限制
- **自定义模型集成**:前端直连 OpenAI 兼容 API,streaming 响应

## 不做的事情

- 不自研 AI 模型或 Agent
- 不规定学习流程或教学策略(包括是否制定计划、是否提供资料、是否出题)
- 不做用户注册、登录、付费等后端系统
- 不做移动端适配(仅桌面浏览器)
- 不做社区、分享、公开题库等社交功能
