#!/usr/bin/env bash
# 拾知 · 一键发布到 GitHub Pages
# 用法：./deploy.sh [提交说明]
# 将本地改动提交并推送到 main 分支，GitHub Pages 会自动更新站点。
# 首次使用需在仓库 Settings → Pages 中将 Source 设为 Deploy from a branch → main → /(root)。

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT_DIR"

BRANCH="main"
MSG="${1:-更新发布：$(date '+%Y-%m-%d %H:%M')}"

if ! command -v node >/dev/null 2>&1; then
  echo "需要安装 Node.js 以生成笔记索引" >&2
  exit 1
fi

node scripts/build-notes.mjs

if [ -n "$(git status --porcelain)" ]; then
  git add -A
  git commit -m "$MSG"
  echo "已提交本地改动：$MSG"
else
  echo "没有新的本地改动，直接推送..."
fi

git push origin "$BRANCH"

echo "已推送到 origin/${BRANCH}"
echo "站点地址：https://zhangruilin2020.github.io/ZRL-Knowledge/"
