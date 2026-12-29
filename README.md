# 拾知 · 个人学习知识库

ZRL-Knowledge 是一个纯静态的个人学习知识库单页应用，用于记录、整理并按遗忘节奏复习技术与业务知识。

线上地址：https://zhangruilin2020.github.io/ZRL-Knowledge/

## 功能

- 知识分类：技术（LLM、Agent、Data、架构、其他）、业务（基础、类器官、抗体、虚拟细胞）
- 笔记管理：新建、编辑、删除，支持 Markdown 渲染与标签
- 掌握度：待学 / 学习中 / 已掌握
- 复习模式：按 1、2、4、7、15、30、60、90 天间隔安排到期复习
- 搜索：按标题、内容或标签检索
- 概览：统计笔记数量与掌握情况
- 主题切换：浅色 / 深色
- 备份：导出全部笔记为 JSON，或从 JSON 导入

## 本地运行

无需构建，直接用浏览器打开 `index.html` 即可；也可以起一个本地静态服务：

```bash
python3 -m http.server 8000
# 访问 http://localhost:8000
```

## 数据存储

笔记保存在浏览器 `localStorage`（键 `shizhi.notes.v1`），主题偏好保存在 `shizhi.theme.v1`。数据只存在当前浏览器，不会上传服务器；换设备或清理浏览器数据前请先用侧边栏的「导出」备份。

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
