# MoeReview 自定义主题系统工作包

## 1. 文档目的

本文定义 MoeReview 前端自定义主题系统的产品边界、技术架构、实施任务、验收标准和交付顺序。执行者应能依据本文直接拆分任务并实施，不需要再次决定核心方案。

本工作包只设计两种用户模式：

1. **快速模式**：选择完整预设，并调整少量跨主题舒适度参数。
2. **实验室模式**：编辑全部公开 Token、组件变体、布局配置、主题源码和自定义 CSS。

项目为本地单用户工具，不设计账号、云同步、多人权限、主题审核和远程主题市场。

## 2. 目标

### 2.1 产品目标

- 内置主题必须是完整、独特的视觉风格，而不是只替换强调色。
- 普通调整应在快速模式内完成，设置项少、反馈即时、结果稳定。
- 实验室模式允许从颜色、排版、组件到布局大幅改造页面。
- 自定义 CSS 可以突破结构化配置限制，但不能导致用户永久无法恢复界面。
- 字号分别控制界面文字、学习内容和代码内容。
- 所有配置本地持久化，可导入、导出、复制、恢复和迁移。
- 现有浅色、深色、跟随系统能力保持兼容。

### 2.2 工程目标

- 将当前两套 CSS 变量统一为一套稳定的语义 Token 契约。
- 主题计算、校验、持久化和 DOM 应用彼此解耦。
- 业务组件不得直接依赖具体主题名称或具体颜色值。
- 关键区域提供稳定的主题选择器，降低自定义 CSS 随版本失效的概率。
- 主题配置具有版本号，后续 Token 改名或拆分时可以迁移。
- 主题应用不触发 React 组件树大范围重渲染。

## 3. 非目标

首版不包含：

- 在线主题市场。
- 远程字体、图片或 CSS 的自动下载与托管。
- 任意 JavaScript 主题插件。
- 拖拽式任意 DOM 编排器。
- 为第三方提供长期稳定的公共插件 SDK。
- 多设备同步与冲突合并。
- 对不可信主题文件提供强安全沙箱。

自定义 JavaScript 不纳入主题系统。布局变化通过受控布局配置、组件变体和自定义 CSS 实现。

## 4. 已知现状与前置重构

当前前端同时加载：

- `web/src/index.css`
- `web/src/design-system.css`

两份样式分别使用 `--color-bg / --color-text` 和 `--paper / --ink` 等变量，并且都定义 `:root` 与 `[data-theme="dark"]`。直接在此基础上增加自定义主题会出现以下问题：

- 同一语义存在多个变量来源。
- 后加载的样式可能覆盖前一套主题值。
- 用户修改一套变量时，另一套组件不一定响应。
- 无法定义可靠的主题导入导出格式。

因此，**统一 Token 是所有主题功能的强制前置任务**。不得绕过该任务直接实现设置面板。

## 5. 核心设计决策

### 5.1 预设按风格组织，设置按功能组织

预设表达完整视觉语言，例如“纸上研习”“墨夜专注”，不使用“蓝色主题”“绿色主题”作为主题定位。

设置面板按功能领域组织：

- 外观
- 排版
- 布局
- 组件
- 效果
- 高级源码
- 恢复与数据

### 5.2 配置分为用户偏好和主题定义

用户舒适度参数跨主题保留：

- 明暗偏好
- 界面字号
- 学习内容字号
- 代码字号
- 界面密度
- 学习内容宽度
- 动效偏好

主题定义只描述主题自身：

- 颜色
- 字体族与排版比例
- 间距、圆角和阴影
- 组件变体
- 布局签名
- 背景与材质
- 自定义 CSS

切换主题不应改变用户已经调好的阅读字号和动效偏好。

### 5.3 样式应用优先使用 CSS Variables

主题运行时将最终 Token 写入 `document.documentElement.style`。React 只管理配置状态，不把全部 Token 下发为组件 props。

应用顺序固定为：

```text
系统默认 Token
  -> 预设主题 Token
  -> 当前明暗模式 Token
  -> 用户快速偏好推导值
  -> 实验室 Token 覆盖
  -> 布局与组件变体
  -> 自定义 CSS
```

后层覆盖前层。

### 5.4 自定义 CSS 是最终覆盖层

自定义 CSS 允许彻底改变视觉和大部分布局。主题编辑器必须与被编辑页面隔离，至少保证以下错误不能阻止恢复：

```css
* { display: none; }
```

推荐将实验室编辑器放入 Shadow DOM。若实现阶段确认 Shadow DOM 与现有组件体系冲突，则使用独立 iframe。不得仅依赖高 `z-index`。

## 6. 用户体验定义

### 6.1 设置入口

- 顶栏主题按钮短按：在浅色、深色之间快速切换，保持现有行为。
- 顶栏主题按钮旁提供设置入口，使用图标按钮和 Tooltip。
- 设置入口打开右侧设置抽屉。
- 抽屉顶部使用两个一级页签：`快速`、`实验室`。
- 不设计超过两级的树形菜单。

### 6.2 快速模式

快速模式只包含以下控制项：

### 主题预设

- 使用带真实界面缩略图的预设列表。
- 每个预设展示名称、简短风格标签和明暗支持情况。
- 选择后立即预览并自动保存。
- 支持复制当前主题进入实验室编辑，不直接修改内置预设。

### 明暗模式

- 跟随系统
- 浅色
- 深色

使用三段式 Segmented Control。

### 强调色

- 默认使用主题原生强调色。
- 提供有限色板和自定义颜色。
- 自定义强调色作为用户覆盖，不修改主题源定义。
- Hover、Soft、Focus 等派生色由主题引擎自动计算。

### 字号

分别提供三个滑块，并显示百分比：

| 类型 | 默认范围 | 影响范围 |
|---|---:|---|
| 界面文字 | 90%～115% | 顶栏、侧栏、按钮、标签、设置面板、状态文字 |
| 学习内容 | 85%～150% | Markdown、题目、解析、笔记、表格、正文标题 |
| 代码文字 | 80%～135% | 代码块、行内代码、代码题编辑区、运行结果 |

数学公式默认跟随学习内容缩放，不单独提供快速设置。

### 界面密度

- 紧凑
- 标准
- 宽松

密度只改变控件高度、列表间距、工具栏间距和非内容区 Padding，不改变学习正文行高。

### 学习内容宽度

- 窄：适合长文阅读
- 标准
- 宽：适合表格和复杂内容
- 自定义数值

内部使用 `ch` 与像素上限组合，避免单纯固定像素造成响应式问题。

### 动效

- 减少
- 标准
- 增强

系统检测到 `prefers-reduced-motion: reduce` 时，默认选择减少动效。用户主动设置可覆盖系统偏好。

### 6.3 实验室模式

实验室使用二级页签：

1. `可视化`
2. `主题源码`
3. `自定义 CSS`
4. `历史与恢复`

### 可视化

按折叠分组编辑完整配置：

- 基础颜色
- 语义状态色
- 排版
- 尺寸与间距
- 圆角与边框
- 阴影与材质
- Markdown 与代码
- 组件变体
- 页面布局
- 背景
- 动效参数

每一个字段必须支持：

- 当前值
- 默认值提示
- 单项恢复
- 输入校验
- 即时预览

每一个分组必须支持整组恢复。

### 主题源码

- 使用 JSONC 编辑完整主题定义。
- 支持注释。
- 提供格式化、校验、应用、恢复草稿按钮。
- 可视化编辑与源码编辑双向同步。
- 源码存在语法错误时保留草稿，但不应用到运行时。
- 错误信息必须包含字段路径和可执行修正说明。

### 自定义 CSS

- 使用代码编辑器，提供 CSS 语法高亮和基础补全。
- 支持启用/禁用，不删除原始内容。
- 支持实时预览开关。
- 默认限定在主题根节点作用域内；允许用户明确切换为全局 CSS。
- 显示可用的稳定区域选择器和组件选择器。
- 保存前不要求 CSS 完全合法，但非法规则不得阻止其他合法规则工作。

### 历史与恢复

- 自动保存最近 20 个有效快照。
- 提供撤销、重做。
- 提供恢复当前内置预设。
- 提供只清除自定义 CSS。
- 提供只清除 Token 覆盖。
- 提供导入、导出、复制和删除自定义主题。

## 7. 内置主题要求

首批建议交付 6 套主题家族：

| 主题 | 定位 | 设计约束 |
|---|---|---|
| 原生简约 | 安静的现代工具界面 | 中性底色、轻玻璃、克制阴影、标准密度 |
| 纸上研习 | 长文与笔记阅读 | 暖白纸面、衬线内容字体、细分隔线、窄正文 |
| 墨夜专注 | 长时间夜间学习 | 非纯黑背景、低眩光文字、弱边框、减少材质 |
| 学术出版 | 论文和教材排版 | 强标题层级、宽留白、严格网格、无装饰性玻璃 |
| 终端工作台 | 技术学习与编程 | 紧凑密度、等宽元素、硬朗描边、宽内容区 |
| 瑞士网格 | 高对比现代主义 | 清晰网格、强排版、无阴影、明确色块关系 |

每套主题必须同时定义浅色和深色版本。若某风格天然偏向单一模式，也必须提供经过独立设计的另一模式，不允许用机械反色生成。

### 7.1 独特性验收

两套主题不能只存在颜色差异。任意两套内置主题至少应在以下项目中的四项存在明显差异：

- 内容字体或标题字体
- 页面布局签名
- 导航变体
- 卡片变体
- 输入区变体
- 信息密度
- 圆角体系
- 边框与阴影体系
- Markdown 排版
- 动效节奏
- 背景材质

### 7.2 美感与质量门槛

每套主题进入内置列表前必须完成：

- 欢迎页截图检查。
- 长 Markdown 页面截图检查。
- 测验页截图检查。
- 结果页截图检查。
- 错题和收藏列表截图检查。
- 代码块、表格、公式和 Mermaid 检查。
- 桌面、窄桌面和移动端检查。
- 浅色、深色检查。
- 正常、Hover、Focus、Disabled、Error 状态检查。
- WCAG AA 正文对比度检查；无法满足时必须记录有明确理由的例外。

## 8. Token 架构

### 8.1 Token 分层

### 原始 Token

描述基础值，不应被业务 CSS 直接使用：

```text
palette.neutral.0
palette.neutral.100
palette.blue.500
scale.space.1
scale.radius.2
scale.font.3
```

### 语义 Token

业务 CSS 只依赖语义 Token：

```text
color.page
color.surface
color.surfaceRaised
color.text
color.textSecondary
color.border
color.accent
color.danger
```

### 组件 Token

仅在确有组件特有需求时增加：

```text
component.navigation.background
component.composer.shadow
component.quiz.optionSelected
component.code.background
```

不得为每条 CSS 声明创建 Token。组件 Token 只有在语义 Token 无法表达稳定意图时使用。

### 8.2 首版 Token 范围

### 颜色

```text
color.page
color.pageSecondary
color.surface
color.surfaceMuted
color.surfaceRaised
color.overlay
color.navigation
color.navigationText
color.text
color.textSecondary
color.textTertiary
color.textInverse
color.border
color.borderStrong
color.accent
color.accentHover
color.accentSoft
color.focus
color.success
color.warning
color.danger
color.info
color.selection
color.codeBackground
color.codeText
color.codeMuted
```

### 排版

```text
font.ui
font.content
font.heading
font.code
font.weightRegular
font.weightMedium
font.weightStrong
font.lineHeightUi
font.lineHeightContent
font.headingScale
font.uiScale
font.contentScale
font.codeScale
```

### 形状和空间

```text
radius.control
radius.card
radius.panel
radius.overlay
space.scale
size.controlHeight
size.headerHeight
size.navigationWidth
size.contentMaxWidth
size.composerMaxWidth
```

### 效果

```text
effect.borderWidth
effect.shadowCard
effect.shadowFloating
effect.shadowOverlay
effect.blurSurface
effect.surfaceOpacity
effect.backgroundImage
effect.backgroundOverlay
motion.durationFast
motion.durationNormal
motion.durationSlow
motion.easingStandard
motion.easingExpressive
```

### 8.3 CSS 命名

所有公开 CSS Variables 使用统一前缀：

```css
--mr-color-page
--mr-color-text
--mr-font-content
--mr-radius-card
--mr-size-content-max-width
```

旧变量在迁移期映射到新变量：

```css
--paper: var(--mr-color-page);
--ink: var(--mr-color-text);
--color-bg: var(--mr-color-page);
--color-text: var(--mr-color-text);
```

兼容映射只允许存在一个版本周期。迁移完成后删除旧变量，并使用 `rg` 确认无引用。

## 9. 数据模型

```ts
export type ThemeMode = "light" | "dark" | "system";
export type ResolvedThemeMode = "light" | "dark";
export type Density = "compact" | "comfortable" | "spacious";
export type MotionLevel = "reduced" | "normal" | "expressive";

export interface AppearancePreferences {
  mode: ThemeMode;
  accentOverride: string | null;
  uiScale: number;
  contentScale: number;
  codeScale: number;
  density: Density;
  contentWidth: "narrow" | "standard" | "wide" | number;
  motion: MotionLevel;
}

export interface ThemeModeTokens {
  light: ThemeTokenOverrides;
  dark: ThemeTokenOverrides;
}

export interface ThemeVariants {
  navigation: "rail" | "sidebar" | "floating" | "bottom";
  header: "standard" | "minimal" | "hidden";
  content: "document" | "workspace" | "wide";
  cards: "flat" | "outlined" | "filled" | "elevated";
  composer: "docked" | "floating" | "minimal";
}

export interface ThemeLayout {
  navigationSide: "left" | "right";
  navigationWidth?: number;
  contentAlignment: "left" | "center";
  contentMaxWidth?: number;
  composerMaxWidth?: number;
  headerVisible: boolean;
}

export interface ThemeDefinition {
  schemaVersion: 1;
  id: string;
  name: string;
  description: string;
  builtIn: boolean;
  extends?: string;
  tokens: ThemeModeTokens;
  variants: ThemeVariants;
  layout: ThemeLayout;
  customCss: string;
  customCssEnabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ThemeState {
  schemaVersion: 1;
  activeThemeId: string;
  preferences: AppearancePreferences;
  customThemes: ThemeDefinition[];
  history: ThemeSnapshot[];
}
```

`ThemeTokenOverrides` 必须由一份中心 Token Schema 推导，不允许手写多个互相漂移的接口和校验表。

## 10. 推荐目录结构

```text
web/src/theme/
├── schema/
│   ├── tokenSchema.ts
│   ├── themeSchema.ts
│   └── migrations.ts
├── presets/
│   ├── nativeMinimal.ts
│   ├── paperStudy.ts
│   ├── inkNight.ts
│   ├── academic.ts
│   ├── terminal.ts
│   └── swissGrid.ts
├── runtime/
│   ├── resolveTheme.ts
│   ├── deriveAccent.ts
│   ├── applyTheme.ts
│   ├── customCss.ts
│   └── safeMode.ts
├── storage/
│   ├── themeStorage.ts
│   ├── importTheme.ts
│   └── exportTheme.ts
├── themeStore.ts
├── types.ts
└── constants.ts

web/src/components/theme/
├── ThemeSettingsDrawer.tsx
├── QuickThemePanel.tsx
├── ThemePresetPicker.tsx
├── TypographyControls.tsx
├── ThemeLab.tsx
├── TokenEditor.tsx
├── ThemeSourceEditor.tsx
├── CustomCssEditor.tsx
├── ThemeHistory.tsx
├── ThemePreview.tsx
└── ThemeRecovery.tsx

web/src/styles/theme/
├── tokens.css
├── compatibility.css
├── variants.css
├── regions.css
└── reduced-motion.css
```

## 11. 运行时流程

应用启动：

```text
读取本地主题状态
  -> 校验 schemaVersion
  -> 执行必要迁移
  -> 无效时回退默认状态并保留损坏备份
  -> 解析 system 明暗模式
  -> 合并预设、偏好、覆盖和布局
  -> 写入 data 属性与 CSS Variables
  -> 注入经过作用域处理的自定义 CSS
  -> React 挂载
```

主题切换：

```text
选择主题
  -> 生成候选配置
  -> 校验
  -> 应用 DOM
  -> 更新 Store
  -> 持久化
  -> 创建历史快照
```

必须在 React 首屏渲染前应用已保存的基础主题，避免浅色页面闪烁后再变深色。可在 `index.html` 中加入最小内联启动脚本，只读取受信的模式和主题 ID，不解析自定义 CSS。

## 12. 稳定主题挂载点

关键页面区域添加稳定属性：

```html
<div data-theme-region="app">
  <aside data-theme-region="navigation"></aside>
  <header data-theme-region="header"></header>
  <main data-theme-region="learning-content"></main>
  <aside data-theme-region="context-panel"></aside>
  <footer data-theme-region="composer"></footer>
</div>
```

关键组件添加稳定属性：

```text
data-theme-component="markdown"
data-theme-component="quiz-card"
data-theme-component="quiz-option"
data-theme-component="code-block"
data-theme-component="session-list"
data-theme-component="input-bar"
data-theme-component="progress"
data-theme-component="modal"
```

规则：

- 只给具有稳定产品语义的区域和组件添加属性。
- 不把内部 DOM 细节全部公开为主题 API。
- 属性名称一旦公开，改名必须经过主题 schema 迁移说明。

## 13. 自定义 CSS 作用域与恢复

### 13.1 默认作用域

默认将用户 CSS 包裹或转换到：

```css
[data-custom-theme-root="active"] { }
```

需要使用可靠 CSS Parser 完成作用域转换，不允许用正则拼接 CSS。可选实现应支持 `@media`、`@supports`、`@keyframes` 和嵌套规则。

### 13.2 全局模式

实验室允许明确启用全局 CSS。启用时必须显示不可忽略的说明，但不阻止用户操作。

### 13.3 安全模式

必须同时支持：

- URL 参数：`?safe-theme=1`
- 启动快捷键：应用初始化期间按住 `Shift`
- 设置内“一键禁用自定义 CSS”
- 本地存储恢复标记

安全模式行为：

- 使用默认内置主题。
- 禁用全部自定义 CSS。
- 不删除用户配置。
- 仍允许进入实验室查看和修改问题配置。

## 14. 依赖选型

优先使用成熟库：

- 颜色计算：`culori`
- Schema 校验：`zod`
- JSONC 解析：`jsonc-parser`
- CSS 解析与作用域处理：`postcss` 及必要插件
- 源码编辑器：优先 `@uiw/react-codemirror`，不引入完整 Monaco，除非后续确认需要语言服务级能力

不得手写：

- RGB/HSL 字符串解析器
- JSONC 去注释逻辑
- CSS 作用域正则替换
- 完整撤销重做算法

撤销重做可基于不可变快照和有上限的历史栈实现，不需要引入大型状态历史框架。

## 15. 分阶段实施工作包

### WP-0：现状审计与基线

### 任务

- 列出全部现有 CSS Variables 及引用次数。
- 列出 CSS 中硬编码颜色、圆角、阴影、字体和关键尺寸。
- 标记 `index.css` 与 `design-system.css` 的覆盖关系。
- 记录当前所有主要页面的桌面和移动端截图。
- 建立主题迁移检查清单。

### 交付物

- Token 映射表。
- 硬编码样式清单。
- 当前视觉基线截图。

### 验收

- 每个旧变量都有明确的保留、映射或删除结论。
- 主要页面均有迁移前截图。

### WP-1：统一 Token 契约

### 任务

- 建立 Token Schema 和 `--mr-*` CSS Variables。
- 把两套根变量映射到统一语义 Token。
- 迁移组件 CSS，移除对旧变量的直接依赖。
- 将可主题化的硬编码值改为 Token。
- 保留非主题化结构值，例如必要的最小触控尺寸和可访问性下限。
- 完成后删除兼容层。

### 验收

- `rg` 搜索不到旧变量引用。
- 浅色、深色外观与迁移前基线无非预期差异。
- 业务组件不包含主题名称判断。
- 主题相关硬编码颜色仅允许出现在预设和第三方内容兼容代码中。

### WP-2：主题核心运行时

### 任务

- 实现类型、Schema、默认值和迁移器。
- 实现主题解析与覆盖合并。
- 实现强调色派生与对比度检查。
- 实现 DOM data 属性和 CSS Variables 应用。
- 监听系统明暗模式变化。
- 实现 Zustand Store 和本地持久化。
- 替换现有 `useTheme`，保留兼容 API 或一次性迁移调用方。
- 处理首屏主题闪烁。

### 验收

- 浅色、深色、跟随系统切换正常。
- 刷新页面后状态保持。
- 系统模式变化能即时响应。
- 单个 Token 更新不造成应用组件树整体重渲染。
- 损坏的本地配置能够回退，控制台有明确错误日志。

### WP-3：快速模式

### 任务

- 实现设置抽屉和快速页签。
- 实现主题预设选择。
- 实现三类字号。
- 实现密度、内容宽度、动效和强调色设置。
- 实现恢复快速设置默认值。
- 所有调整实时预览并持久化。

### 验收

- 快速模式不出现底层 Token 名称。
- 所有控件支持键盘操作。
- 数值范围被严格限制。
- 三类字号作用域互不串扰。
- 切换预设后舒适度偏好保持。

### WP-4：内置主题家族

### 任务

- 按第 7 节设计并实现 6 套主题。
- 为每套主题设计浅色和深色方案。
- 为每套主题提供实际界面缩略图。
- 配置布局签名与组件变体。
- 对全部关键页面进行视觉校正。

### 验收

- 每两套主题至少有四项非颜色维度差异。
- 不存在机械反色生成的明暗主题。
- 通过第 7.2 节全部页面检查。
- 主题缩略图与真实应用效果一致。

### WP-5：实验室结构化编辑

### 任务

- 实现 Token 分组编辑器。
- 实现颜色、数字、枚举、字体和阴影字段控件。
- 实现布局与组件变体控制。
- 实现单项、分组和整主题恢复。
- 实现基于内置主题创建副本。
- 实现输入校验和错误展示。

### 验收

- 所有公开 Token 均可编辑。
- 内置主题只读，修改时自动创建副本。
- 无效值不能进入运行时。
- 恢复操作不会误删其他分组配置。

### WP-6：主题源码与自定义 CSS

### 任务

- 集成 JSONC 编辑器。
- 实现源码与可视化编辑双向同步。
- 集成 CSS 编辑器。
- 使用 PostCSS 处理默认作用域。
- 实现 CSS 启用、禁用和实时预览。
- 建立稳定选择器说明面板。
- 隔离实验室编辑器自身样式。

### 验收

- JSONC 语法错误不会覆盖最后一个有效主题。
- CSS 中包含 `* { display: none }` 时仍能进入恢复界面。
- `@media`、`@supports` 和 `@keyframes` 正常工作。
- 可视化编辑后源码同步，源码应用后可视化字段同步。

### WP-7：历史、导入导出与安全模式

### 任务

- 实现最多 20 个有效快照。
- 实现撤销和重做。
- 实现主题 JSONC 导入导出。
- 导入时校验 schemaVersion、ID 冲突和字段合法性。
- 实现安全模式和恢复入口。
- 导入失败时保留原配置并提供错误报告。

### 验收

- 可以从破坏性主题配置恢复。
- 导入旧版本主题时正确迁移或明确拒绝。
- 导入不会静默覆盖同 ID 主题。
- 导出后重新导入可以得到等价配置。

### WP-8：测试与收尾

### 任务

- 单元测试主题合并、派生、校验和迁移。
- 组件测试快速设置和实验室表单。
- E2E 测试主题切换、刷新、导入、恢复和安全模式。
- 视觉回归覆盖关键页面、主题和视口。
- 检查键盘操作、Focus、对比度和减少动效。
- 清理旧主题代码、无用变量和兼容 API。
- 更新 README 和主题开发说明。

### 验收

- 构建、Lint 和全部测试通过。
- 视觉回归差异经过人工确认。
- 不存在无引用的旧主题实现。
- 新增主题可以只添加预设文件和缩略图，不修改业务组件。

## 16. 测试矩阵

### 16.1 单元测试

- Token 默认值完整性。
- 浅色和深色 Token 完整性。
- 多层覆盖优先级。
- 强调色派生结果。
- 数值边界裁剪。
- 非法颜色和 CSS 值拒绝。
- Schema 版本迁移。
- 损坏存储回退。
- 历史栈上限和撤销重做。

### 16.2 组件测试

- 快速设置控件与 Store 同步。
- 三类字号独立生效。
- 内置主题复制行为。
- 单项和分组恢复。
- JSONC 错误定位。
- 自定义 CSS 启用和禁用。

### 16.3 E2E 测试

- 首次访问默认主题。
- 选择主题后刷新保持。
- 跟随系统模式变化。
- 导入、应用、导出主题。
- 注入破坏性 CSS 后进入安全模式。
- 删除当前自定义主题后的回退。
- 移动端设置抽屉操作。

### 16.4 视觉回归组合

最低覆盖：

```text
6 套主题
x 2 种明暗模式
x 3 个代表页面
x 2 个视口
= 72 张基线截图
```

代表页面至少包括：

- 长 Markdown 学习页
- 测验或结果页
- 列表与侧栏展开状态

其他页面使用人工抽查，不要求全部进入自动基线。

## 17. 性能要求

- 主题切换到 CSS Variables 完成写入应在一帧内完成，复杂自定义 CSS 解析除外。
- 滑块拖动使用 `requestAnimationFrame` 合并 DOM 写入。
- 持久化使用 150～300ms 防抖，不在每个指针事件同步写 localStorage。
- 自定义 CSS 和 JSONC 校验放在防抖任务中。
- 主题缩略图使用静态图片，不在列表中渲染多个真实应用 iframe。
- Store 订阅应按字段选择，避免无关组件重渲染。

## 18. 可访问性要求

- 正文和关键控件文字默认满足 WCAG AA。
- Focus Ring 不允许被主题关闭；实验室可改样式，但必须保留可见下限。
- 不允许主题将触控目标尺寸降到产品设定下限以下。
- 状态不能只通过颜色表达。
- 减少动效模式禁用非必要位移和缩放动画。
- 自定义字体加载失败时必须有系统字体回退。

## 19. 错误处理与日志

以下情况必须捕获并记录：

- localStorage 不可用。
- 配置 JSON 损坏。
- schemaVersion 不支持。
- 主题继承出现循环。
- 主题引用不存在的父主题。
- CSS 作用域转换失败。
- 导入文件过大或字段非法。
- 运行时 Token 值无法应用。

错误日志统一带前缀：

```text
[theme]
```

用户可恢复的错误使用 Toast 或字段级错误提示；只有无法继续应用主题时才回退默认主题。

## 20. 完成定义

主题系统在同时满足以下条件时视为完成：

- 快速模式和实验室模式全部可用。
- 两套旧 CSS Token 已统一并删除兼容引用。
- 6 套内置主题完成全部质量检查。
- 三类字号作用域正确。
- 全量 Token、布局变体和自定义 CSS 可编辑。
- JSONC 导入导出和版本迁移可用。
- 破坏性 CSS 下仍可进入安全模式恢复。
- 自动测试、视觉回归、构建和 Lint 通过。
- 新增主题不需要修改业务组件。
- 文档包含新增主题、Token 和布局变体的操作说明。

## 21. 建议执行顺序

严格按以下顺序实施：

```text
WP-0 现状审计
  -> WP-1 统一 Token
  -> WP-2 核心运行时
  -> WP-3 快速模式
  -> WP-4 内置主题
  -> WP-5 实验室结构化编辑
  -> WP-6 源码与 CSS
  -> WP-7 历史与安全模式
  -> WP-8 测试与收尾
```

不得并行开始 WP-3、WP-4、WP-5，直到 WP-1 的 Token 契约稳定。WP-6 开始前必须完成稳定主题挂载点，否则自定义 CSS 会依赖不稳定 DOM 结构。

## 22. 实施时必须坚持的边界

- 快速模式只解决日常舒适度，不塞入全量美术参数。
- 内置主题不可原地修改，所有修改都生成用户副本。
- 业务组件只消费语义 Token 和稳定变体，不读取主题 ID。
- 不使用任意 JavaScript 扩展主题。
- 不用正则解析 JSONC 或 CSS。
- 不因自定义能力而牺牲恢复能力。
- 不以“换颜色”冒充新主题。
- 不为尚未出现的第三方主题生态设计过度复杂的插件协议。
