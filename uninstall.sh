#!/usr/bin/env bash
set -euo pipefail

# Claude Code Workflow Uninstaller
# 恢复备份或删除已安装的工作流文件

CLAUDE_DIR="$HOME/.claude"

# 颜色
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
NC='\033[0m'

log_info()  { echo -e "${BLUE}[INFO]${NC} $*"; }
log_ok()    { echo -e "${GREEN}[OK]${NC} $*"; }
log_warn()  { echo -e "${YELLOW}[WARN]${NC} $*"; }
log_error() { echo -e "${RED}[ERROR]${NC} $*"; }
log_step()  { echo -e "${CYAN}==>${NC} $*"; }

usage() {
  cat <<EOF
Claude Code Workflow Uninstaller

用法: ./uninstall.sh [选项]

选项:
  --restore     从最近的备份恢复（默认行为）
  --clean       删除已安装的工作流文件（不恢复）
  --list        列出可用的备份
  --backup DIR  指定要恢复的备份目录
  -h, --help    显示此帮助信息

注意:
  - 不会删除用户自己创建的文件（settings.json、sessions/、projects/ 等）
  - 仅影响 hooks/、commands/、agents/、rules/、docs/ 目录

EOF
  exit 0
}

MODE="restore"
BACKUP_PATH=""

while [[ $# -gt 0 ]]; do
  case $1 in
    --restore) MODE="restore"; shift ;;
    --clean)   MODE="clean"; shift ;;
    --list)    MODE="list"; shift ;;
    --backup)  BACKUP_PATH="$2"; shift 2 ;;
    -h|--help) usage ;;
    *) log_error "未知参数: $1"; usage ;;
  esac
done

# 列出备份
list_backups() {
  local backups=()
  for d in "$CLAUDE_DIR"/backup-*/; do
    [[ -d "$d" ]] && backups+=("$d")
  done

  if [[ ${#backups[@]} -eq 0 ]]; then
    log_warn "未找到备份目录"
    return 1
  fi

  echo "可用备份:"
  for b in "${backups[@]}"; do
    local name
    name=$(basename "$b")
    local ts="${name#backup-}"
    echo "  $b  (${ts:0:4}-${ts:4:2}-${ts:6:2} ${ts:9:2}:${ts:11:2}:${ts:13:2})"
  done
  return 0
}

# 工作流管理的目录
MANAGED_DIRS=(hooks commands agents rules docs)

# 安全保护列表：永远不删除的文件/目录
PROTECTED=(
  settings.json
  settings.local.json
  CLAUDE.md
  config.json
  sessions
  projects
  metrics
  session-aliases.json
  task-tracker.json
  history.jsonl
  plugins
  skills
  statsig
  telemetry
  cache
  todos
  debug
  plans
  tests
)

case $MODE in
  list)
    list_backups
    ;;

  restore)
    # 找到最近的备份
    if [[ -z "$BACKUP_PATH" ]]; then
      latest=$(ls -dt "$CLAUDE_DIR"/backup-*/ 2>/dev/null | head -1)
      if [[ -z "$latest" ]]; then
        log_error "未找到备份目录。使用 --clean 模式删除文件，或 --backup 指定备份路径"
        exit 1
      fi
      BACKUP_PATH="$latest"
    fi

    if [[ ! -d "$BACKUP_PATH" ]]; then
      log_error "备份目录不存在: $BACKUP_PATH"
      exit 1
    fi

    log_info "将从以下备份恢复: $BACKUP_PATH"
    echo ""

    read -rp "确认恢复？这将覆盖当前的工作流配置 [y/N]: " confirm
    if [[ "$confirm" != "y" && "$confirm" != "Y" ]]; then
      log_info "已取消"
      exit 0
    fi

    for dir in "${MANAGED_DIRS[@]}"; do
      if [[ -d "$BACKUP_PATH/$dir" ]]; then
        log_step "恢复 $dir"
        rm -rf "$CLAUDE_DIR/$dir"
        cp -R "$BACKUP_PATH/$dir" "$CLAUDE_DIR/$dir"
        log_ok "$dir 已恢复"
      else
        log_warn "备份中无 $dir 目录，跳过"
      fi
    done

    echo ""
    log_ok "恢复完成"
    log_info "备份保留在: $BACKUP_PATH"
    ;;

  clean)
    log_warn "将删除以下目录中的工作流文件:"
    for dir in "${MANAGED_DIRS[@]}"; do
      [[ -d "$CLAUDE_DIR/$dir" ]] && echo "  $CLAUDE_DIR/$dir"
    done
    echo ""
    log_warn "以下文件/目录不会被删除:"
    for p in "${PROTECTED[@]}"; do
      [[ -e "$CLAUDE_DIR/$p" ]] && echo "  $p"
    done
    echo ""

    read -rp "确认删除？[y/N]: " confirm
    if [[ "$confirm" != "y" && "$confirm" != "Y" ]]; then
      log_info "已取消"
      exit 0
    fi

    for dir in "${MANAGED_DIRS[@]}"; do
      if [[ -d "$CLAUDE_DIR/$dir" ]]; then
        rm -rf "$CLAUDE_DIR/$dir"
        log_ok "已删除 $dir"
      fi
    done

    echo ""
    log_ok "清理完成"
    ;;
esac
