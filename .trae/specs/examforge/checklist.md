# Checklist

## 核心哲学

- [x] ExamForge 不规定任何学习流程:是否制定计划、是否提供资料、是否出题、是否追踪进度均由 Agent 决定,工具缺失前置条件不崩溃而降级
- [x] 所有 14 个 MCP 工具均可独立调用,不强制调用顺序
- [x] Agent 不调用某个工具是合法用法,不是错误

## 前端样式边界

- [x] 视觉样式极简苹果风(留白/克制配色/清晰层级/合理圆角),目标"看得过眼"不精雕细琢
- [x] 语义化结构 + 可覆盖样式层(CSS 变量/主题分离),后续 AI 接管布局视觉不需改逻辑
- [x] 动效/复杂渐变/自定义图标体系等留给后续,本期功能可用即可
- [x] 工程扎实度(MCP 工具/通信/持久化/沙箱/状态)优先于视觉打磨

## 架构与通信

- [x] 三层架构:Agent(外部)/ MCP Server(Node.js,stdio+WebSocket+HTTP)/ Web UI(React+Vite)
- [x] Agent → 前端链路:工具调用 → WebSocket 推送 → 前端渲染
- [x] 前端 → Agent 链路:用户操作 → 消息队列 → `wait_for_response` 批量返回
- [x] 前端 → 自定义模型:直连 OpenAI 兼容 API,不经 MCP Server
- [x] 浏览器无 WebSocket 连接时渲染类工具降级不阻塞 Agent

## 渲染类工具

- [x] `show_card(title, content)`:渲染卡片,新卡替换旧卡
- [x] `clear_board()`:清空主内容区
- [x] `show_quiz(mode, questions)`:支持 sequential/batch 两种模式、四种题型
- [x] `show_result(results, summary)`:渲染对错、解析、用户答案、统计
- [x] `update_dashboard(widgets)`:渲染 stat/list/text/progress 四种 widget
- [x] `set_progress(percent, label)`:顶部进度条
- [x] `set_session_title(title)`:会话标题
- [x] `show_toast(text, toastType)`:info/success/warning/error 四种类型(参数名为 toastType,避免与外层 tool 字段冲突)

## 交互读取类工具

- [x] `wait_for_response(timeout)`:阻塞不消耗 Agent token,用户有动作即时唤醒,超时返回空数组
- [x] 消息类型完整:quiz_answer / message / feedback / quiz_action / review_request / choice / session_switch
- [x] `ask_choice(question, options)`:返回 {selected, text, ok}

## 数据读取类工具

- [x] `get_wrong_answers(chapter?, since?)`:按章节/日期筛选错题
- [x] `get_history(limit?)`:学习历史
- [x] `get_qa_history()`:自定义模型问答记录
- [x] `get_pages(limit?)`:读取追加式学习分页时间线
- [x] `get_activity_log(limit?)`:读取不唤醒 Agent 的前端活动日志

## 执行类工具与代码沙箱

- [x] `run_code(language, code, test_cases)`:支持 python/javascript/java/c/cpp
- [x] 安全限制:超时 3 秒(Linux 限内存 256MB)、无网络(JS 沙箱)、无文件写入(JS 沙箱)
- [x] 越权/超时返回错误标记不崩溃
- [x] 沙箱隔离(架构决策已更新):Python 前端 Pyodide(WASM,天然隔离)+ 后端子进程;JS 用 node:vm;C/C++/Java 用受限子进程(Linux ulimit 限内存)。Docker 留待后续加固,当前依赖 Agent 生成可信代码。

## 扩展 Markdown

- [x] 数学公式:行内 `$...$`、块级 `$$...$$`(KaTeX)
- [x] 代码块:语法高亮 + 复制按钮
- [x] 图片:本地路径 + URL,点击放大
- [x] PDF 预览:`!pdf(path, pages=...)`(用 iframe 预览 + 外链打开,不引入 pdfjs-dist 避免体积过大)
- [x] 折叠区域:`!!! 标题 \n 内容 \n !!!`
- [x] 提示框:blockquote + `💡`/`⚠️`/`📌`/`❌` → 带色框
- [ ] 长卡片右侧目录锚点 + 顶部 sticky 跳转(后续增强)

## 做题系统

- [x] 四种题型:choice(自动判)/ fill(模糊匹配)/ short_answer(Agent 判)/ code(前端 Pyodide + 后端 run_code 判)
- [x] sequential 模式:逐题展示、提交即反馈、自动下一题
- [x] batch 模式:全部展示、统一提交、统一出结果
- [x] 答案可见性:隐藏 / 查看答案(不提交)/ 不会直接看解析(跳过入错题本)/ 提交
- [x] 查看/跳过产生 quiz_action 消息(peek_answer / give_up)

## 错题本与收藏

- [x] 做错/跳过题目自动入错题本,含题目原文/用户答案/正确答案/解析/时间戳(chapter 字段预留,Agent 可在 results 里带)
- [x] 重做错题(转 review_request)、移出错题本、错题统计(按章节筛选前端未暴露,后端已支持)
- [x] 收藏(星标)独立于错题本,可快速回顾(题目右上角 ⭐ 按钮 + 收藏列表视图)

## 多会话管理

- [x] 多会话支持,每会话对应一门科目
- [x] 会话间数据隔离:后端文件级隔离(每会话独立目录)
- [x] 切换会话切换全部数据视图(切换时清空内存 wrongAnswers/dashboardWidgets/quiz/card/result/progress)
- [x] Agent 绑定当前激活会话,工具操作限定该会话(切换时推送 session_switch 事件通知 Agent)

## 数据持久化

- [x] `~/.examforge/config.json`(全局配置,当前仅 theme)
- [x] 每会话目录:`meta.json`/`wrong_answers.json`/`favorites.json`/`highlights.json`/`dashboard.json`/`qa_memory.json`/`quiz_history.json`/`card_cache.json`
- [x] 即时问答 API Key 存前端 localStorage(不经过后端 MCP,避免泄露风险;明文存储,权衡:不经过后端 = 不被 Agent 读取)

## 消息队列与即时唤醒

- [x] 用户消息进队列不直接触发 Agent
- [x] `wait_for_response` 一次性批量返回队列消息
- [x] 阻塞中用户有动作立即返回
- [x] 消息发送显示"已记录"无等待感
- [x] 查看答案/翻页等本地交互只写 `activity_log.json`,不进入 `wait_for_response`

## 追加式分页时间线

- [x] 主内容区采用 append-only 分页模型,不再用新内容覆盖旧内容
- [x] `show_card` / `show_quiz` / `show_result` 均追加 `LearningPage`
- [x] `create_pages` 支持 Agent 一次创建多个分页
- [x] `clear_board` 不删除历史,仅追加新阶段标记页
- [x] 分页包含标题、摘要、类型、页码、创建时间和修订状态
- [x] 前端顶部显示当前页标题摘要,左下/右下悬浮翻页按钮,分页列表可快速跳转

## ~~本地知识匹配(已砍掉)~~

~~Task 21 已砍掉~~:关键词匹配太弱,Agent 的 get_history 更可靠。

## 自定义模型即时问答

- [x] 底部输入框左侧模式切换(Agent 模式 / 即时问答模式)
- [x] 直连 OpenAI 兼容 API,streaming 逐字显示
- [x] 配置:base URL / API Key / 模型名 / 系统提示;API Key 存 localStorage 不经过后端
- [x] 记忆开关 ON(上下文窗口)/ OFF(独立)
- [x] 问答历史同步到 qa_memory.json,Agent 可通过 get_qa_history 读取
- [x] 前期支持 DeepSeek,接口可扩展(通用 OpenAI 兼容协议)

## 体验增强

- [x] 深色/浅色模式(快捷键 D),默认跟随系统,持久化到 localStorage
- [x] 专注模式(快捷键 F):隐藏侧边栏全屏
- [x] 状态指示器:Agent 正在思考 / 已连接 / 连接中 / 未连接
- [x] 顶部 3px 进度条
- [x] 纯前端学习计时器(开始/暂停/重置)
- [x] 快捷键:做题(数字/字母/Enter/Shift+Enter/方向键)、Ctrl+Enter 发送、Esc 收起、F/D/? 全局
- [x] 输入框聚焦时除 Ctrl+Enter 和 Esc 外失效

## 技术风险与安全

- [x] Task 1 技术 spike 已完成:`wait_for_response` 长阻塞可行性已验证(基于 Node 事件循环 + Promise 挂起,SDK 层面支持 async handler 不 resolve。阻塞期间不消耗 Agent token,事件触发即时唤醒)
- [x] spike 结论记录在 spec.md(架构决策章节)
- [x] 代码沙箱采用 WASM(Pyodide)+ VM(node:vm)+ 受限子进程(ulimit),比裸子进程更强
- [x] 不做:自研 Agent、规定学习流程、用户系统、移动端、社交功能
