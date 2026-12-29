# 拾知 · 个人学习知识库

ZRL-Knowledge 是一个纯静态的个人学习知识库单页应用，用于记录、整理并展示技术与业务知识。

线上地址：https://zhangruilin2020.github.io/ZRL-Knowledge/

## 功能

- 只读展示：仅展示知识内容，不提供新增、编辑、删除等交互
- 概览统计：笔记总数、已掌握 / 学习中 / 待学数量、标签分布、最近更新
- 标签导航：侧边栏分为「技术标签」「业务标签」两组，自动汇总所有笔记挂的标签，点击标签筛选笔记列表
- 文章分类：技术（LLM、Agent、Data、架构、其他）、业务（基础、类器官、抗体、虚拟细胞），用于区分技术/业务及卡片上的分类标记
- 掌握度：待学 / 学习中 / 已掌握
- 搜索：按标题、内容或标签检索
- 主题：跟随系统浅色 / 深色

## 本地运行

无需构建，先生成笔记索引，再起一个本地静态服务：

```bash
node scripts/build-notes.mjs
python3 -m http.server 8000
# 访问 http://localhost:8000
```

## 笔记与图片维护

- 笔记：在 `notes/` 目录下新建或编辑 `.md` 文件，文件顶部用 front matter 描述元信息：

```markdown
---
title: 笔记标题
category: tech.llm
tags: [标签1, 标签2]
mastery: 1
createdAt: 2026-12-24
updatedAt: 2026-12-27
---

正文内容，支持 Markdown。
```

  - `category` 取值：`tech.llm`、`tech.agent`、`tech.data`、`tech.arch`、`tech.other`、`biz.basic`、`biz.organoid`、`biz.antibody`、`biz.virtualcell`，未匹配时归入 `tech.other`；`tech.*` 归入「技术标签」组，`biz.*` 归入「业务标签」组
  - `tags`：文章挂的标签，可自由填写，侧边栏会按所在分组自动汇总（同名标签在不同分组下分别统计）
  - `mastery`：`0` 待学、`1` 学习中、`2` 已掌握
  - `notes/index.json` 由脚本自动生成，无需手动维护

- 图片：统一放在 `images/` 目录，在笔记中引用为 `![说明](images/文件名.png)`（也兼容 `../images/文件名.png`），支持 png / jpg / svg / webp 等格式

## 目录结构

```
.
├── index.html          # 页面入口
├── styles.css          # 样式
├── app.js              # 应用逻辑
├── notes/              # 笔记（*.md）与自动生成的 index.json
├── images/             # 笔记引用的图片
├── scripts/
│   └── build-notes.mjs # 扫描 notes/*.md 生成 index.json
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
