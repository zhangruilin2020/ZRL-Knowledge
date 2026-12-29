# 拾知 · 个人知识库

ZRL-Knowledge 是一个纯静态的个人知识库查看页面，用于展示技术与业务知识，支持按标签浏览和检索。

线上地址：https://zhangruilin2020.github.io/ZRL-Knowledge/

## 功能

- 只读展示：纯查看页面，不提供新增、编辑、删除等交互
- 概览：笔记总数、标签总数、标签分布、最近更新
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

## 标签定义

标签分类和标签统一在根目录 `tags.json` 中固定定义：

```json
{
  "groups": [
    { "key": "tech", "label": "技术", "color": "#5b67b0", "tags": ["LLM", "Agent", "Data", "架构", "其他"] },
    { "key": "biz", "label": "业务", "color": "#b0526a", "tags": ["基础", "类器官", "抗体", "虚拟细胞"] }
  ]
}
```

- 侧边栏按此顺序展示「技术」「业务」两组及各自标签，即使暂时没有笔记也会显示
- 新增或调整标签只需修改 `tags.json`，再执行 `node scripts/build-notes.mjs`

## 笔记与图片维护

- 笔记：在 `notes/` 目录下新建或编辑 `.md` 文件，文件顶部用 front matter 描述元信息：

```markdown
---
title: 笔记标题
tags: [LLM]
createdAt: 2026-12-24
updatedAt: 2026-12-27
---

正文内容，支持 Markdown。
```

  - `tags`：必须取自 `tags.json` 中已定义的标签；一篇笔记的标签必须属于同一分组，所属分组（技术 / 业务）由标签自动推导
  - `createdAt` / `updatedAt`：日期，格式 `YYYY-MM-DD`
  - `notes/index.json` 由脚本自动生成，无需手动维护；生成时会校验缺少标签、未定义标签、跨分组标签并报错

- 图片：统一放在 `images/` 目录，在笔记中引用为 `![说明](images/文件名.png)`（也兼容 `../images/文件名.png`），支持 png / jpg / svg / webp 等格式

## 目录结构

```
.
├── index.html          # 页面入口
├── styles.css          # 样式
├── app.js              # 应用逻辑
├── tags.json           # 标签分类与标签的固定定义
├── notes/              # 笔记（*.md）与自动生成的 index.json
├── images/             # 笔记引用的图片
├── scripts/
│   └── build-notes.mjs # 校验标签并生成 notes/index.json
└── deploy.sh           # 一键发布脚本（生成索引并推送到 GitHub）
```

## 部署（GitHub Pages）

站点通过 GitHub Pages 从 `main` 分支根目录直接发布，无需构建。

首次使用需在 GitHub 仓库设置中开启一次 Pages：

1. 打开仓库 Settings → Pages
2. Source 选择 **Deploy from a branch**
3. Branch 选择 **main**，目录选择 **/ (root)**，保存

> 免费账号的 GitHub Pages 要求仓库为公开仓库（Public）；私有仓库需要 GitHub Pro/Team。

之后每次发布只需执行：

```bash
./deploy.sh            # 自动生成笔记索引、提交本地改动并推送 main
./deploy.sh "提交说明"  # 自定义提交说明
```

`deploy.sh` 会先运行 `scripts/build-notes.mjs` 重新生成 `notes/index.json`，再提交并推送。推送成功后 GitHub 会自动重新构建，稍等片刻即可访问站点地址。

## 技术栈

原生 HTML / CSS / JavaScript，无第三方依赖与构建步骤。
