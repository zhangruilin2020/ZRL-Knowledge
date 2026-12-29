# 拾知 · 个人学习知识库

ZRL-Knowledge 是一个纯静态的个人学习知识库单页应用，用于记录、整理并按遗忘节奏复习技术与业务知识。

线上地址：https://zhangruilin2020.github.io/ZRL-Knowledge/

## 功能

- 只读展示：仅展示知识内容，不提供新增、编辑、删除等交互
- 概览统计：笔记总数、已掌握 / 学习中 / 待学数量、分类分布、最近更新
- 知识分类：技术（LLM、Agent、Data、架构、其他）、业务（基础、类器官、抗体、虚拟细胞）
- 分类与列表：侧边栏按分类查看笔记列表，点开查看 Markdown 详情
- 掌握度：待学 / 学习中 / 已掌握
- 搜索：按标题、内容或标签检索
- 主题：跟随系统浅色 / 深色

## 本地运行

无需构建，直接用浏览器打开 `index.html` 即可；也可以起一个本地静态服务：

```bash
python3 -m http.server 8000
# 访问 http://localhost:8000
```

## 数据维护

知识数据直接写在 [app.js](app.js) 的 `NOTES` 数组中，随代码一起发布，所有访问者看到的内容一致。新增或修改知识时编辑该数组（字段：`id`、`title`、`category`、`tags`、`mastery`、`content`、`createdAt`、`updatedAt`），然后执行 `./deploy.sh` 发布。

## 目录结构

```
.
├── index.html   # 页面入口
├── styles.css   # 样式
├── app.js       # 应用逻辑
└── deploy.sh    # 一键发布脚本（推送到 GitHub）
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
./deploy.sh            # 自动提交本地改动并推送 main
./deploy.sh "提交说明"  # 自定义提交说明
```

推送成功后 GitHub 会自动重新构建，稍等片刻即可访问站点地址。也可以直接用 `git push` 发布。

## 技术栈

原生 HTML / CSS / JavaScript，无第三方依赖与构建步骤。
