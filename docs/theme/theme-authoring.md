# MoeReview 主题开发指南

## 架构边界

主题系统由 `web/src/theme` 负责 Schema、预设、解析、持久化和 DOM 应用；业务组件只消费 `--mr-*` 语义变量与稳定的 `data-theme-*` 挂载点。不得在业务组件中判断主题 ID，也不得新增主题专属颜色分支。

主题应用顺序为：内置 Token、明暗 Token、自定义主题覆盖、快速偏好、组件变体与布局、自定义 CSS。后层覆盖前层。

## 新增内置主题

1. 在 `web/src/theme/presets` 新建一个 `ThemeDefinition` 文件，同时独立设计 `light` 与 `dark` Token。
2. 在 `web/src/theme/presets/index.ts` 注册主题。
3. 在 `web/public/theme-previews` 添加同 ID 的 PNG 缩略图。
4. 执行 `npm test`、`npm run build` 和 `npm run lint`。

新增主题不应修改 `App`、业务页面或题型组件。若必须修改业务组件才能识别主题，说明抽象层级有误，应扩展语义 Token、受控变体或稳定挂载点。

## ThemeDefinition

主题必须包含：

- `schemaVersion: 1`
- 唯一的小写短横线 `id`
- 名称、描述及 `builtIn`
- `tokens.light` 与 `tokens.dark`
- `variants`、`layout`
- `customCss`、`customCssEnabled`
- ISO 8601 创建和更新时间

自定义主题可使用 `extends` 指向内置主题。导入发生 ID 冲突时，运行时会生成新的 ID，不会静默覆盖。

## Token 分组

公开 Token 由 `web/src/theme/schema/tokenSchema.ts` 唯一定义，并由 `runtime/applyTheme.ts` 映射为 CSS Variables：

- `color`：页面、表面、文本、边框、强调色、状态色和代码色
- `font`：界面、正文、标题、代码字体及字重、行高、缩放
- `radius`：控件、卡片、面板、浮层和全圆角
- `space`：全局间距倍率与基础间距
- `size`：控件、顶栏、导航、内容及提问栏尺寸
- `effect`：边框、阴影、模糊、透明度和背景材质
- `motion`：持续时间与缓动

颜色会通过 `culori` 验证，尺寸和数字由 Zod 校验。无效值不得进入运行时。

## 组件变体与布局

受控变体包括：

- 导航：`rail | sidebar | floating | bottom`
- 顶栏：`standard | minimal | hidden`
- 内容：`document | workspace | wide`
- 卡片：`flat | outlined | filled | elevated`
- 提问栏：`docked | floating | minimal`

布局可设置导航侧、导航宽度、内容对齐、内容最大宽度、提问栏最大宽度及顶栏可见性。变体样式统一放在 `web/src/styles/theme/variants.css`。

## 自定义 CSS

默认 CSS 使用 PostCSS 转换到 `[data-custom-theme-root="active"]`。`@media`、`@supports` 和 `@keyframes` 均受支持。全局模式仍会排除主题设置面板及其祖先，确保恢复入口不被破坏性规则隐藏。

稳定区域：`app`、`navigation`、`header`、`learning-content`、`context-panel`、`composer`。

稳定组件：`markdown`、`quiz-card`、`quiz-option`、`code-block`、`session-list`、`input-bar`、`progress`、`modal`。

不要依赖稳定挂载点内部的 DOM 层级。

## 恢复与安全模式

- URL：`?safe-theme=1`
- 启动时按住 `Shift`
- 实验室“恢复”页签中的安全模式开关

安全模式保留配置，但运行默认主题并禁用全部自定义 CSS。损坏的持久化数据会备份到 `moereview-theme-corrupted-backup` 后回退默认状态。

## 验证

```powershell
cd web
npm test
npm run build
npm run lint
```

测试覆盖预设 Schema、非法 Token、迁移、继承覆盖、强调色派生、CSS 作用域、历史上限、撤销重做和实验室复制行为。
