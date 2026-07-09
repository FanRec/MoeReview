# Tasks

## 里程碑 0:技术风险前置验证

- [x] Task 1: 验证 `wait_for_response` 长阻塞机制可行性
  - [x] SubTask 1.1: 搭建最小 MCP Server(`@modelcontextprotocol/sdk` + stdio),注册一个工具 `wait_for_response`
  - [x] SubTask 1.2: 实现工具内部挂起(Promise 不立即 resolve)+ WebSocket 事件触发 resolve 的最小原型
  - [ ] SubTask 1.3: 用 Claude Desktop / Trae 实测:Agent 调用工具后是否被阻塞、阻塞期间是否不消耗 token、事件触发后是否立即返回
  - [ ] SubTask 1.4: 记录验证结论;若 SDK 不支持长阻塞,评估短轮询/事件流替代方案并更新 spec.md

## 里程碑 1:项目骨架与通信链路

- [x] Task 2: 初始化仓库结构
  - [x] SubTask 2.1: 创建 `mcp-server/`(Node.js + TypeScript)与 `web/`(React + Vite)两个目录
  - [x] SubTask 2.2: 配置 `mcp-server` 的 tsconfig、依赖(`@modelcontextprotocol/sdk`、`ws`、`express`/`http`)
  - [x] SubTask 2.3: 配置 `web` 的 Vite、React、TypeScript、依赖(`react-markdown`、`rehype-katex`、`rehype-highlight`、`katex`、`pdfjs-dist`)
- [x] Task 3: 打通 Agent → MCP Server → WebSocket → 前端链路
  - [x] SubTask 3.1: MCP Server 注册空工具 `show_toast`,stdio 接 Agent
  - [x] SubTask 3.2: MCP Server 内置 HTTP Server 托管 `web/dist` 静态文件 + WebSocket 端点
  - [x] SubTask 3.3: 前端建立 WebSocket 连接,接收指令并 `console.log`
  - [x] SubTask 3.4: 端到端验证:Agent 调用 `show_toast` → 前端收到指令
- [x] Task 3.5: 建立极简苹果风样式基线(后续 AI 接管前的地基)
  - [x] SubTask 3.5.1: 引入一套基础组件库(或简洁手写 CSS),定义留白/配色/圆角/字号等 design tokens,做到"看得过眼、不干扰学习"
  - [x] SubTask 3.5.2: 约定语义化结构 + 可覆盖的样式层(CSS 变量 / 主题层分离),使后续另一个 AI 接管页面布局与视觉时不需改逻辑
  - [x] SubTask 3.5.3: 不做精雕细琢:动效、复杂渐变、自定义图标体系等全部留给后续,本期只要功能可用 + 极简

## 里程碑 2:渲染类工具与扩展 Markdown

- [x] Task 4: 实现扩展 Markdown 渲染器(知识画板)
  - [x] SubTask 4.1: 用 `react-markdown` + `rehype-katex` + `rehype-highlight` 渲染标准 Markdown、公式、代码块(带复制按钮)
  - [x] SubTask 4.2: 自定义 remark/rehype 插件实现折叠区 `!!! 标题 \n 内容 \n !!!`
  - [x] SubTask 4.3: 自定义插件实现提示框(blockquote + `💡`/`⚠️`/`📌`/`❌` 前缀 → 带色框)
  - [x] SubTask 4.4: 自定义插件实现 `!pdf(path, pages=...)`,内嵌 PDF.js 阅读器
  - [x] SubTask 4.5: 图片渲染(本地路径 + URL),点击放大
  - [x] SubTask 4.6: 长卡片右侧目录锚点 + 顶部 sticky 跳转
- [x] Task 5: 实现 `show_card` / `clear_board` 工具
  - [x] SubTask 5.1: MCP Server 注册 `show_card(title, content)` / `clear_board()` 工具,推送 WebSocket 指令
  - [x] SubTask 5.2: 前端主内容区组件,接收指令渲染卡片 / 清空
- [x] Task 6: 实现 `show_toast` / `set_progress` / `set_session_title` 工具
  - [x] SubTask 6.1: `show_toast(text, type)`:前端 toast 组件(info/success/warning/error)
  - [x] SubTask 6.2: `set_progress(percent, label)`:前端顶部 3px 进度条
  - [x] SubTask 6.3: `set_session_title(title)`:前端会话标题更新
- [x] Task 7: 实现 `update_dashboard` 工具
  - [x] SubTask 7.1: MCP Server 注册工具,推送 widgets
  - [x] SubTask 7.2: 前端侧边栏仪表盘,渲染 `stat`/`list`/`text`/`progress` 四种 widget

## 里程碑 3:做题系统

- [x] Task 8: 实现做题视图与四种题型渲染
  - [x] SubTask 8.1: `show_quiz(mode, questions)` 工具注册,推送题目组
  - [x] SubTask 8.2: 前端做题视图框架(sequential / batch 两种模式)
  - [x] SubTask 8.3: `choice` 题型渲染 + 数字/字母快捷键选择
  - [x] SubTask 8.4: `fill` 题型渲染 + 提交时模糊匹配判题
  - [x] SubTask 8.5: `short_answer` 题型渲染(不自动判,答案进队列等 Agent)
  - [x] SubTask 8.6: `code` 题型渲染(代码编辑器,提交后答案进队列等 Agent 调 `run_code`)
- [x] Task 9: 实现答案可见性控制
  - [x] SubTask 9.1: "隐藏答案"(默认)/"查看答案"(不提交)/"不会直接看解析"(跳过,记错题本)/"提交答案"四种交互
  - [x] SubTask 9.2: 查看/跳过产生 `quiz_action` 消息(peek_answer / give_up)
- [x] Task 10: 实现 `show_result` 工具
  - [x] SubTask 10.1: MCP Server 注册工具,推送结果
  - [x] SubTask 10.2: 前端结果视图:每题对错、用户答案、正确答案、解析、`code_output`;汇总(accuracy、time_spent、feedback)

## 里程碑 4:交互读取类工具

- [x] Task 11: 实现消息队列与 `wait_for_response`
  - [x] SubTask 11.1: MCP Server 维护每会话消息队列(线程安全)
  - [x] SubTask 11.2: `wait_for_response(timeout)` 阻塞实现(基于 Task 1 验证结论);事件触发即时唤醒
  - [x] SubTask 11.3: 返回 `messages` 批量(quiz_answer / message / feedback / quiz_action / review_request)
  - [x] SubTask 11.4: 前端底部输入框,发送消息显示"已记录"进队列
- [x] Task 12: 实现 `ask_choice` 工具
  - [x] SubTask 12.1: MCP Server 注册工具,推送选择框
  - [x] SubTask 12.2: 前端选择框组件,返回 {selected, text}

## 里程碑 5:数据持久化与数据读取工具

- [x] Task 13: 实现本地文件持久化
  - [x] SubTask 13.1: `~/.examforge/` 目录结构与 `config.json`(UI 偏好、API Key 加密存储)
  - [x] SubTask 13.2: 每会话目录与各 JSON 文件读写封装
- [x] Task 14: 实现错题本、收藏、历史、高亮
  - [x] SubTask 14.1: 做错/跳过题目自动入错题本(`wrong_answers.json`)
  - [x] SubTask 14.2: 收藏功能(星标,`favorites.json`)
  - [x] SubTask 14.3: 学习历史记录(`quiz_history.json`,含卡片展示、做题记录、时间戳)
  - [ ] SubTask 14.4: 用户高亮标注(`highlights.json`)
  - [x] SubTask 14.5: 错题本视图:按章节筛选、重做错题(转 `review_request` 消息)、移出错题本、错题统计
- [x] Task 15: 实现数据读取类工具
  - [x] SubTask 15.1: `get_wrong_answers(chapter?, since?)`
  - [x] SubTask 15.2: `get_history(limit?)`
  - [x] SubTask 15.3: `get_qa_history()`

## 里程碑 6:多会话管理

- [x] Task 16: 实现多会话
  - [x] SubTask 16.1: 会话创建(前端"新建会话"按钮 / `set_session_title` 自动命名)
  - [x] SubTask 16.2: 会话切换(侧边栏点击,所有数据视图随之切换)
  - [x] SubTask 16.3: Agent 绑定当前激活会话,工具操作限定该会话
  - [x] SubTask 16.4: 会话间数据隔离验证

## 里程碑 7:代码沙箱

- [x] Task 17: 实现 `run_code` 工具与安全沙箱
  - [x] SubTask 17.1: Python:Pyodide(WASM)或受限子进程
  - [x] SubTask 17.2: JavaScript:隔离 VM 上下文
  - [x] SubTask 17.3: Java/C/C++:Docker 容器执行(需本地安装)
  - [x] SubTask 17.4: 统一安全限制:超时 3 秒、内存 256MB、无网络、无文件写入、仅标准库
  - [x] SubTask 17.5: 返回 `results`/`exit_code`,越权或超时返回错误标记不崩溃

## 里程碑 8:体验增强

- [x] Task 18: 实现深色/浅色模式与专注模式
  - [x] SubTask 18.1: 深色/浅色模式(快捷键 `D`),默认跟随系统,持久化到 `config.json`
  - [x] SubTask 18.2: 专注模式(快捷键 `F`),隐藏侧边栏全屏
- [x] Task 19: 实现状态指示器与学习计时器
  - [x] SubTask 19.1: 左上角状态指示器("Agent 正在思考..."/"等待你的操作"/"已连接")
  - [x] SubTask 19.2: 纯前端学习计时器(开始/暂停/重置)
- [x] Task 20: 实现快捷键体系
  - [x] SubTask 20.1: 做题视图快捷键(数字/字母选择、Enter 提交、Shift+Enter 看答案、方向键翻题)
  - [x] SubTask 20.2: 画板 Tab 折叠、Ctrl+Enter 发送、Esc 收起问答、`F`/`D`/`?` 全局快捷键
  - [x] SubTask 20.3: 输入框聚焦时除 Ctrl+Enter 和 Esc 外失效

## 里程碑 9:可选增强(后期)

- [ ] ~~Task 21: 实现本地知识匹配~~ **已砍掉**(关键词匹配太弱,Agent 的 get_history 更可靠)
- [x] Task 22: 实现自定义模型即时问答
  - [x] SubTask 22.1: 配置面板(API Key + base URL + 模型名,存 localStorage,不存后端)
  - [x] SubTask 22.2: 底部输入框左侧模式切换(Agent 模式 / 即时问答模式)
  - [x] SubTask 22.3: 前端直连 OpenAI 兼容 API(/v1/chat/completions),streaming 逐字显示
  - [x] SubTask 22.4: 对话气泡 UI,问答历史同步发后端存 qa_memory.json(Agent 可 get_qa_history 读取)
  - [x] SubTask 22.5: 未配置 API Key 时隐藏即时问答选项,只显示 Agent 模式

## 里程碑 10:追加式分页时间线

- [x] Task 23: 将主内容模型从覆盖式画板改为追加式分页
  - [x] SubTask 23.1: 后端新增 `pages.json` 与 `activity_log.json` 会话级持久化文件
  - [x] SubTask 23.2: `show_card` / `show_quiz` / `show_result` 改为追加 `LearningPage`
  - [x] SubTask 23.3: `clear_board` 改为追加新阶段标记页,不删除历史
  - [x] SubTask 23.4: 新增 `create_pages` 支持 Agent 一次创建多个分页
  - [x] SubTask 23.5: 前端主内容区新增分页导航、标题摘要、左右悬浮翻页按钮
  - [x] SubTask 23.6: 前端切换会话/重连时拉取并显示当前会话分页时间线
- [x] Task 24: 前端事件分级
  - [x] SubTask 24.1: 查看答案改为 `activity_log`,不进入 Agent 消息队列
  - [x] SubTask 24.2: 翻页行为写入 `activity_log`,不唤醒 Agent
  - [x] SubTask 24.3: 新增 `get_pages` / `get_activity_log` 供 Agent 主动读取历史和被动交互记录

# Task Dependencies

- Task 1(技术 spike)是所有后续任务的前置:验证失败需调整交互模型
- Task 3(通信链路)依赖 Task 2
- Task 4-7(渲染类)依赖 Task 3
- Task 8-10(做题)依赖 Task 3;Task 10 依赖 Task 8
- Task 11(`wait_for_response`)依赖 Task 1 验证结论 + Task 3
- Task 13-15(数据)依赖 Task 3;Task 15 依赖 Task 13、Task 14
- Task 16(多会话)依赖 Task 13(持久化)、Task 14(错题本等)
- Task 17(代码沙箱)依赖 Task 3,与 Task 8(code 题型)配合
- Task 18-20(体验增强)依赖 Task 3,可与渲染/做题并行
- Task 21-22(可选增强)依赖 Task 13、Task 15,优先级最低
