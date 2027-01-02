# Coding提瓦特

ZRL-Knowledge 是一个纯静态的个人知识库查看页面，用于展示技术与业务知识，支持按标签浏览和检索。

线上地址：https://zhangruilin2020.github.io/ZRL-Knowledge/

## 功能

- 只读展示：纯查看页面，不提供新增、编辑、删除等交互
- 概览：笔记总数、标签总数、最近更新
- 标签导航：侧边栏按 `tags.json` 定义的「技术」「业务」两组展示标签，点击标签筛选笔记
- 搜索：按标题、正文或标签检索
- 主题：跟随系统浅色 / 深色

## 本地运行

先生成笔记索引，再起一个本地静态服务：

```bash
node scripts/build-notes.mjs
python3 -m http.server 8000
# 访问 http://localhost:8000
```

- `build-notes.mjs` 会把 `styles.css`、`app.js` 的内容哈希写进 `index.html` 的引用，并把 `tags.json`、笔记与图片的内容哈希写入 `<meta name="data-version">`，页面运行时用它作为 `tags.json`、`notes/index.json`、Markdown 与图片请求的版本号；内容不变时浏览器直接命中缓存，重新执行构建后版本号自动更新，无需手动清缓存
- 本地 `localhost` 调试时请求会跳过缓存校验，修改笔记后直接刷新即可看到最新内容

## 标签定义

标签分类和标签统一在根目录 `tags.json` 中固定定义：

```json
{
  "groups": [
    {
      "key": "tech",
      "label": "技术",
      "tags": [
        { "name": "RAG", "color": "#3a72ad" },
        { "name": "Algorithm", "color": "#5b67b0" }
      ]
    }
  ]
}
```

- 侧边栏按此顺序展示「技术」「业务」两组及各自标签，即使暂时没有笔记也会显示
- 新增或调整标签只需修改 `tags.json`，再执行 `node scripts/build-notes.mjs`

### 标签颜色标准

- 每个标签都有自己的颜色，全站不重复；`build-notes.mjs` 会校验颜色格式（`#rrggbb`）与唯一性，重复或缺失会直接报错
- 推荐色板（均为中等明度、中等饱和度，保证浅色与深色主题下都清晰）。新增标签优先从色板中取尚未占用的颜色：

| 颜色 | 色值 | 当前标签 |
| --- | --- | --- |
| 湖蓝 | `#3a72ad` | RAG |
| 靛蓝 | `#5b67b0` | Algorithm |
| 紫罗兰 | `#7b57ac` | AI Agent |
| 青蓝 | `#2c8592` | Big Data |
| 琥珀 | `#9c7620` | Project & Product |
| 松绿 | `#2f8a63` | Bioinformatics |
| 砖橙 | `#b05a2e` | Drug Discovery |
| 橄榄 | `#6b8a2f` | Organoid |
| 紫红 | `#a24a8f` | Virtual Cell |
| 玫瑰 | `#b0526a` | 预留 |

- 色板用完后如需扩展，选与现有颜色色相明显错开、明度接近 `45%–50%` 的中间色，并避开站点强调色 `#b0452c`

## 笔记样式与要求

### 元信息规则（必须遵守）

在 `notes/` 目录下新建或编辑 `.md` 文件，文件顶部必须用 `---` 包裹的 front matter 描述元信息，脚本靠它识别标题、标签和日期：

```markdown
---
title: 笔记标题
tags: [Algorithm]
createdAt: 2026-12-24
updatedAt: 2026-12-27
---

正文内容，支持 Markdown。
```

- `title`：笔记标题；不填时以文件名作为标题
- `tags`：必填，且必须取自 `tags.json` 中已定义的标签；一篇文章可以挂多个标签，也可以同时包含技术标签和业务标签
- `createdAt` / `updatedAt`：日期，格式 `YYYY-MM-DD`；修改已有笔记时同步更新 `updatedAt`
- 缺少 `tags` 或出现未定义标签时，`build-notes.mjs` 会校验失败并报错
- `notes/index.json` 由脚本自动生成，无需手动维护

### 文件与命名

- 文件名用小写英文 kebab-case，如 `function-calling.md`；笔记 id 即文件名（去掉 `.md`），确定后不要随意改名
- 标题简明，常用「主题：一句话说明」的形式，如 `ReAct 循环：思考 → 行动 → 观察`

### 正文样式

1. **开头概述**：用一段话（1–2 句）给出定义或核心结论，关键概念用 `**加粗**`
2. **主体分节**：用 `##` 分小节，按内容选择合适的形式：
   - 流程 / 步骤：有序列表，每步可加粗步骤名，如 `1. **Thought**：...`
   - 要点 / 注意点：无序列表，`**关键词**：解释` 的写法
   - 对比类内容：Markdown 表格
   - 调用 / 配置示例：带语言标注的代码块
3. **记忆锚点**：结尾用引用块写一句话总结，格式为 `> 记忆锚点：**一句话总结**`（内容较长时也可写成 `## 记忆锚点` + 引用块）

写作约定：

- 一篇笔记只讲一个主题，篇幅精简，突出结论与要点，不堆砌背景
- 多用列表、表格和加粗，少写大段连续文字
- 术语首次出现时可附英文或缩写，如 `ReAct（Reason + Act）`
- 中文与英文 / 数字之间加空格，标点使用中文全角

### 图片

- 每篇笔记的图片放在 `images/<笔记 id>/` 子目录下，目录名与笔记文件名（去掉 `.md`）一致，例如 `notes/gene-expression.md` 的图片放在 `images/gene-expression/`
- 在笔记中引用为 `![说明](images/<笔记 id>/文件名.svg)`（也兼容 `../images/...`），支持 png / jpg / svg / webp 等格式
- 图片文件名用简短英文 kebab-case 即可，不必重复笔记名，如 `overview.svg`、`transcription.svg`

## 目录结构

```
.
├── index.html          # 页面入口
├── styles.css          # 样式
├── app.js              # 应用逻辑
├── tags.json           # 标签分类与标签的固定定义
├── notes/              # 笔记（*.md）与自动生成的 index.json
├── images/             # 笔记引用的图片
│   └── <笔记 id>/      # 每篇笔记一个子目录，与笔记文件名一致
└── scripts/
    └── build-notes.mjs # 校验标签、生成 notes/index.json，并更新 index.html 资源与数据版本号
```

## 部署（GitHub Pages）

站点通过 GitHub Pages 从 `main` 分支根目录直接发布，无需构建。

首次使用需在 GitHub 仓库设置中开启一次 Pages：

1. 打开仓库 Settings → Pages
2. Source 选择 **Deploy from a branch**
3. Branch 选择 **main**，目录选择 **/ (root)**，保存

> 免费账号的 GitHub Pages 要求仓库为公开仓库（Public）；私有仓库需要 GitHub Pro/Team。

> 根目录的 `.nojekyll` 文件用于关闭 GitHub Pages 的 Jekyll 构建：`notes/*.md` 带 front matter，若不关闭会被 Jekyll 转成 `.html` 发布，导致页面请求 `.md` 失败、正文与摘要为空，请勿删除该文件。

之后每次发布：

```bash
node scripts/build-notes.mjs   # 重新生成 notes/index.json，并刷新资源与数据版本号
git add -A
git commit -m "提交说明"
git push origin main
```

推送到 `main` 后 GitHub 会自动重新发布，稍等片刻即可访问站点地址。

## 技术栈

原生 HTML / CSS / JavaScript，无第三方依赖与构建步骤。
