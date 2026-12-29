#!/usr/bin/env bash
# 拾知 · 一键部署
# 用法：./deploy.sh            首次自动创建站点，之后自动复用并发布新版本
#       ./deploy.sh <site-id>  显式指定要发布的站点
# 需要已安装 trae-remote-official:deployment 插件，并在支持部署的 TRAE 会话中执行。

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
STATE_DIR="$ROOT_DIR/.deploy"
SITE_ID_FILE="$STATE_DIR/site-id"
SITE_NAME="拾知 · 个人学习知识库"
SITE_DESC="应用目录：${ROOT_DIR}；入口：index.html。个人学习知识库「拾知」，用于记录与复习技术与业务知识（技术：LLM、Agent、Data、架构、其他；业务：基础、类器官、抗体、虚拟细胞），纯静态单页应用，数据保存在浏览器本地。"
APP_TAGS="101,289"

PLUGIN_DIR="$(ls -d "$HOME/.trae-cn/plugins/trae-remote-official/deployment"/*/skills/deployment 2>/dev/null | sort -V | tail -n 1 || true)"
if [ -z "$PLUGIN_DIR" ]; then
  echo "未找到 deployment 插件，请在 TRAE 中确认已安装 trae-remote-official:deployment" >&2
  exit 1
fi

deploy_cli() {
  sh "$PLUGIN_DIR/scripts/trae-deploy" "$@"
}

# 从标准输入 JSON 中取点路径字段
jfield() {
  node -e '
    let s = "";
    process.stdin.on("data", (d) => (s += d));
    process.stdin.on("end", () => {
      try {
        let v = JSON.parse(s);
        for (const k of process.argv[1].split(".")) v = v == null ? undefined : v[k];
        if (v === undefined || v === null) process.stdout.write("");
        else if (typeof v === "object") process.stdout.write(JSON.stringify(v));
        else process.stdout.write(String(v));
      } catch (e) { process.stdout.write(""); }
    });
  ' "$1"
}

# 在当前项目站点列表中按名称与描述精确查找站点 ID
jfind_site() {
  node -e '
    let s = "";
    process.stdin.on("data", (d) => (s += d));
    process.stdin.on("end", () => {
      try {
        const o = JSON.parse(s);
        for (const it of (o.data && o.data.items) || []) {
          const name = it.display_name || it.name;
          if (name === process.argv[1] && it.description === process.argv[2]) {
            process.stdout.write(it.deploy_target_id || it.site_id || "");
            return;
          }
        }
      } catch (e) {}
    });
  ' "$1" "$2"
}

# 取 deployments 列表中未进入终态（9 成功 / 10 失败 / 11 取消）的部署 ID
jactive_deployment() {
  node -e '
    let s = "";
    process.stdin.on("data", (d) => (s += d));
    process.stdin.on("end", () => {
      try {
        const o = JSON.parse(s);
        for (const it of (o.data && o.data.items) || []) {
          if ([9, 10, 11].indexOf(it.status) === -1) {
            process.stdout.write(it.deployment_id || "");
            return;
          }
        }
      } catch (e) {}
    });
  '
}

find_site_by_identity() {
  local token="" page found tries=0
  while :; do
    if [ -n "$token" ]; then
      page="$(deploy_cli sites list --page-token "$token" || true)"
    else
      page="$(deploy_cli sites list || true)"
    fi
    found="$(printf '%s' "$page" | jfind_site "$SITE_NAME" "$SITE_DESC")"
    if [ -n "$found" ]; then
      printf '%s' "$found"
      return 0
    fi
    token="$(printf '%s' "$page" | jfield data.next_page_token)"
    [ -z "$token" ] && return 0
    tries=$((tries + 1))
    [ "$tries" -ge 50 ] && return 0
  done
}

# ---------- 1. 确定目标站点 ----------

SITE_ID="${1:-${SITE_ID:-}}"
if [ -z "$SITE_ID" ] && [ -f "$SITE_ID_FILE" ]; then
  SITE_ID="$(cat "$SITE_ID_FILE")"
fi

if [ -n "$SITE_ID" ]; then
  SITE_JSON="$(deploy_cli sites get --site-id "$SITE_ID" || true)"
  if [ "$(printf '%s' "$SITE_JSON" | jfield ok)" != "true" ]; then
    echo "站点 ${SITE_ID} 校验失败：" >&2
    printf '%s' "$SITE_JSON" | jfield error.message >&2 || true
    echo >&2
    exit 1
  fi
else
  SITE_ID="$(find_site_by_identity)"
  if [ -z "$SITE_ID" ]; then
    CREATE_JSON="$(deploy_cli sites create --name "$SITE_NAME" --description "$SITE_DESC" || true)"
    SITE_ID="$(printf '%s' "$CREATE_JSON" | jfield data.deploy_target_id)"
    if [ -z "$SITE_ID" ]; then
      # 写入结果不确定时，先核对列表，避免重复创建站点
      SITE_ID="$(find_site_by_identity)"
    fi
    if [ -z "$SITE_ID" ]; then
      echo "创建站点失败：" >&2
      printf '%s' "$CREATE_JSON" | jfield error.message >&2 || true
      echo >&2
      exit 1
    fi
  fi
  mkdir -p "$STATE_DIR"
  printf '%s\n' "$SITE_ID" > "$SITE_ID_FILE"
fi

# ---------- 2. 等待该站点可能存在的进行中部署 ----------

ACTIVE_ID="$(deploy_cli deployments list --site-id "$SITE_ID" | jactive_deployment)"
if [ -n "$ACTIVE_ID" ]; then
  echo "检测到进行中的部署 ${ACTIVE_ID}，等待其结束..."
  while :; do
    WAIT_JSON="$(deploy_cli deployments wait --deployment-id "$ACTIVE_ID" --timeout-seconds 60 || true)"
    REASON="$(printf '%s' "$WAIT_JSON" | jfield data.wait_reason)"
    [ -z "$REASON" ] && REASON="$(printf '%s' "$WAIT_JSON" | jfield error.details.wait_reason)"
    STATUS="$(printf '%s' "$WAIT_JSON" | jfield data.deployment.status)"
    [ -z "$STATUS" ] && STATUS="$(printf '%s' "$WAIT_JSON" | jfield error.details.deployment.status)"
    if [ "$REASON" = "terminal" ] || [ "$REASON" = "status_match" ]; then break; fi
    if [ "$STATUS" = "9" ] || [ "$STATUS" = "10" ] || [ "$STATUS" = "11" ]; then break; fi
    if [ -z "$REASON" ] && [ -z "$STATUS" ]; then break; fi
    echo "仍在部署中..."
  done
fi

# ---------- 3. 准备临时发布目录 ----------

TEMP_ROOT="${TMPDIR:-/tmp}"
SRC_DIR="$(mktemp -d "${TEMP_ROOT%/}/trae-deploy.XXXXXX")"
CFG_FILE="$(mktemp "${TEMP_ROOT%/}/trae-exec.XXXXXX")"
cleanup() {
  rm -rf "$SRC_DIR" "$CFG_FILE"
}
trap cleanup EXIT

mkdir -p "$SRC_DIR/public"
for f in index.html styles.css app.js; do
  if [ ! -f "$ROOT_DIR/$f" ]; then
    echo "缺少站点文件：${f}" >&2
    exit 1
  fi
  cp "$ROOT_DIR/$f" "$SRC_DIR/public/$f"
done
printf '{}' > "$CFG_FILE"

FILE_COUNT="$(find "$SRC_DIR/public" -type f | wc -l | tr -d ' ')"
TOTAL_BYTES="$(find "$SRC_DIR/public" -type f -exec cat {} + | wc -c | tr -d ' ')"
if [ "$FILE_COUNT" -gt 99 ] || [ "$TOTAL_BYTES" -gt 52428800 ]; then
  echo "静态资源超出可发布上限（文件数 ${FILE_COUNT}，大小 ${TOTAL_BYTES} 字节），请先精简站点文件。" >&2
  exit 1
fi

# ---------- 4. 创建部署并等待完成 ----------

STAMP="$(date '+%Y-%m-%d %H:%M')"
TITLE="更新发布：${STAMP}"
DESC="来源：${ROOT_DIR}（index.html、styles.css、app.js）。部署应用：个人学习知识库「拾知」全站静态页面。此次为重新部署发布最新内容。"

echo "正在部署..."
CREATE_JSON="$(deploy_cli deployments create \
  --site-id "$SITE_ID" \
  --title "$TITLE" \
  --description "$DESC" \
  --type static-web \
  --source-dir "$SRC_DIR" \
  --execution-config "$CFG_FILE" \
  --app-tags "$APP_TAGS" || true)"

DEP_ID="$(printf '%s' "$CREATE_JSON" | jfield data.deployment_id)"
if [ -z "$DEP_ID" ]; then
  echo "创建部署失败：" >&2
  printf '%s' "$CREATE_JSON" | jfield error.message >&2 || true
  echo >&2
  exit 1
fi

echo "部署已创建：${DEP_ID}，等待发布完成..."
STATUS=""
while :; do
  WAIT_JSON="$(deploy_cli deployments wait --deployment-id "$DEP_ID" --timeout-seconds 60 || true)"
  REASON="$(printf '%s' "$WAIT_JSON" | jfield data.wait_reason)"
  [ -z "$REASON" ] && REASON="$(printf '%s' "$WAIT_JSON" | jfield error.details.wait_reason)"
  STATUS="$(printf '%s' "$WAIT_JSON" | jfield data.deployment.status)"
  [ -z "$STATUS" ] && STATUS="$(printf '%s' "$WAIT_JSON" | jfield error.details.deployment.status)"
  if [ "$REASON" = "terminal" ] || [ "$REASON" = "status_match" ]; then break; fi
  if [ "$STATUS" = "9" ] || [ "$STATUS" = "10" ] || [ "$STATUS" = "11" ]; then break; fi
  if [ -z "$REASON" ] && [ -z "$STATUS" ]; then break; fi
  echo "仍在发布中..."
done

if [ "$STATUS" != "9" ]; then
  echo "部署未成功（状态码 ${STATUS:-未知}），可查看详情：" >&2
  echo "  sh \"${PLUGIN_DIR}/scripts/trae-deploy\" deployments get --deployment-id ${DEP_ID}" >&2
  exit 1
fi

SITE_INFO="$(deploy_cli sites get --site-id "$SITE_ID")"
HOST="$(printf '%s' "$SITE_INFO" | jfield data.site_config.hostname)"

echo "部署成功"
echo "访问地址：https://${HOST}"
echo "站点 ID：${SITE_ID}"
echo "部署 ID：${DEP_ID}"
