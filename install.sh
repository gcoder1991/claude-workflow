#!/usr/bin/env bash
set -euo pipefail

# Claude Code Workflow Installer
# 交互式安装脚本，支持备份、合并和选择性安装

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CLAUDE_DIR="$HOME/.claude"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
BACKUP_DIR="$CLAUDE_DIR/backup-$TIMESTAMP"

# 颜色
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
NC='\033[0m'

# 默认选项
ALL=false
LINK=false
DRY_RUN=false
MODULES=()

usage() {
  cat <<EOF
Claude Code Workflow Installer

用法: ./install.sh [选项] [模块...]

选项:
  --all         安装所有模块（跳过交互）
  --link        使用符号链接代替复制（开发者模式）
  --dry-run     预览将执行的操作，不实际安装
  -h, --help    显示此帮助信息

模块:
  hooks         Hook 脚本和 hooks.json（31 个脚本）
  commands      命令文件（36 个命令）
  agents        智能体定义（24 个智能体）
  rules         规则文件（8 个规则）
  docs          文档

示例:
  ./install.sh --all              # 一键全装
  ./install.sh hooks commands     # 仅安装 hooks 和 commands
  ./install.sh --link --all       # 符号链接模式全装
  ./install.sh --dry-run --all    # 预览全装操作

EOF
  exit 0
}

log_info()  { echo -e "${BLUE}[INFO]${NC} $*"; }
log_ok()    { echo -e "${GREEN}[OK]${NC} $*"; }
log_warn()  { echo -e "${YELLOW}[WARN]${NC} $*"; }
log_error() { echo -e "${RED}[ERROR]${NC} $*"; }
log_step()  { echo -e "${CYAN}==>${NC} $*"; }

# 解析参数
while [[ $# -gt 0 ]]; do
  case $1 in
    --all)     ALL=true; shift ;;
    --link)    LINK=true; shift ;;
    --dry-run) DRY_RUN=true; shift ;;
    -h|--help) usage ;;
    hooks|commands|agents|rules|docs)
      MODULES+=("$1"); shift ;;
    *)
      log_error "未知参数: $1"
      usage ;;
  esac
done

# 如果既没有 --all 也没有指定模块，进入交互模式
if [[ "$ALL" == false && ${#MODULES[@]} -eq 0 ]]; then
  echo -e "${CYAN}╔══════════════════════════════════════╗${NC}"
  echo -e "${CYAN}║  Claude Code Workflow Installer      ║${NC}"
  echo -e "${CYAN}╚══════════════════════════════════════╝${NC}"
  echo ""
  echo "请选择要安装的模块（输入编号，用空格分隔）："
  echo ""
  echo "  1) hooks      - Hook 脚本（31 个脚本，6 语言）"
  echo "  2) commands   - 命令文件（36 个命令）"
  echo "  3) agents     - 智能体定义（24 个智能体）"
  echo "  4) rules      - 规则文件（8 个规则）"
  echo "  5) docs       - 工作流文档"
  echo "  a) 全部安装"
  echo ""
  read -rp "选择 [1-5/a]: " choices

  if [[ "$choices" == "a" || "$choices" == "A" ]]; then
    ALL=true
  else
    for c in $choices; do
      case $c in
        1) MODULES+=("hooks") ;;
        2) MODULES+=("commands") ;;
        3) MODULES+=("agents") ;;
        4) MODULES+=("rules") ;;
        5) MODULES+=("docs") ;;
        *) log_warn "忽略无效选择: $c" ;;
      esac
    done
  fi
fi

if [[ "$ALL" == true ]]; then
  MODULES=(hooks commands agents rules docs)
fi

if [[ ${#MODULES[@]} -eq 0 ]]; then
  log_error "未选择任何模块"
  exit 1
fi

echo ""
log_info "将安装以下模块: ${MODULES[*]}"
if [[ "$LINK" == true ]]; then
  log_info "模式: 符号链接（开发者模式）"
else
  log_info "模式: 复制"
fi
echo ""

# 确保 ~/.claude 存在
mkdir -p "$CLAUDE_DIR"

# 备份现有配置
backup_needed=false
for mod in "${MODULES[@]}"; do
  case $mod in
    hooks)    [[ -d "$CLAUDE_DIR/hooks" ]] && backup_needed=true ;;
    commands) [[ -d "$CLAUDE_DIR/commands" ]] && backup_needed=true ;;
    agents)   [[ -d "$CLAUDE_DIR/agents" ]] && backup_needed=true ;;
    rules)    [[ -d "$CLAUDE_DIR/rules" ]] && backup_needed=true ;;
    docs)     [[ -d "$CLAUDE_DIR/docs" ]] && backup_needed=true ;;
  esac
done

if [[ "$backup_needed" == true ]]; then
  log_step "备份现有配置到 $BACKUP_DIR"
  if [[ "$DRY_RUN" == false ]]; then
    mkdir -p "$BACKUP_DIR"
    for mod in "${MODULES[@]}"; do
      src="$CLAUDE_DIR/$mod"
      if [[ -d "$src" ]]; then
        cp -R "$src" "$BACKUP_DIR/"
        log_ok "已备份 $mod"
      fi
    done
  else
    log_info "[DRY-RUN] 将备份: ${MODULES[*]}"
  fi
fi

# 复制或链接函数
install_item() {
  local src="$1"
  local dst="$2"

  if [[ "$DRY_RUN" == true ]]; then
    if [[ "$LINK" == true ]]; then
      echo "  [DRY-RUN] ln -sf $src -> $dst"
    else
      echo "  [DRY-RUN] cp $src -> $dst"
    fi
    return
  fi

  local dst_dir
  dst_dir=$(dirname "$dst")
  mkdir -p "$dst_dir"

  if [[ "$LINK" == true ]]; then
    ln -sf "$src" "$dst"
  else
    cp -R "$src" "$dst"
  fi
}

# hooks.json 智能合并
merge_hooks_json() {
  local src="$1"
  local dst="$2"

  if [[ ! -f "$dst" ]]; then
    # 目标不存在，直接复制
    install_item "$src" "$dst"
    return
  fi

  if [[ "$DRY_RUN" == true ]]; then
    log_info "[DRY-RUN] 将智能合并 hooks.json"
    return
  fi

  # 使用 node 进行智能合并
  node -e "
    const fs = require('fs');
    const existing = JSON.parse(fs.readFileSync('$dst', 'utf8'));
    const incoming = JSON.parse(fs.readFileSync('$src', 'utf8'));

    // 合并 hooks 数组，保留用户已有条目
    const events = ['PreToolUse', 'PostToolUse', 'Notification', 'Stop', 'SubagentStop'];
    for (const event of events) {
      if (!incoming[event]) continue;
      if (!existing[event]) {
        existing[event] = incoming[event];
        continue;
      }
      // 按 matcher+command 去重
      const existingKeys = new Set(
        existing[event].map(h => (h.matcher || '') + '|' + h.command)
      );
      for (const hook of incoming[event]) {
        const key = (hook.matcher || '') + '|' + hook.command;
        if (!existingKeys.has(key)) {
          existing[event].push(hook);
        }
      }
    }
    fs.writeFileSync('$dst', JSON.stringify(existing, null, 2) + '\n');
  " 2>/dev/null

  if [[ $? -eq 0 ]]; then
    log_ok "hooks.json 智能合并完成"
  else
    log_warn "hooks.json 合并失败，将覆盖安装"
    install_item "$src" "$dst"
  fi
}

# 安装各模块
for mod in "${MODULES[@]}"; do
  log_step "安装 $mod"

  case $mod in
    hooks)
      mkdir -p "$CLAUDE_DIR/hooks/scripts"
      # 合并 hooks.json
      merge_hooks_json "$SCRIPT_DIR/hooks/hooks.json" "$CLAUDE_DIR/hooks/hooks.json"
      # 复制脚本目录
      for subdir in go java lifecycle pre python rust ts; do
        src_dir="$SCRIPT_DIR/hooks/scripts/$subdir"
        dst_dir="$CLAUDE_DIR/hooks/scripts/$subdir"
        if [[ -d "$src_dir" ]]; then
          if [[ "$DRY_RUN" == false ]]; then
            mkdir -p "$dst_dir"
          fi
          for f in "$src_dir"/*; do
            [[ -f "$f" ]] && install_item "$f" "$dst_dir/$(basename "$f")"
          done
        fi
      done
      # 确保脚本可执行
      if [[ "$DRY_RUN" == false && "$LINK" == false ]]; then
        find "$CLAUDE_DIR/hooks/scripts" -name "*.js" -exec chmod +x {} \;
      fi
      log_ok "hooks 安装完成（31 个脚本）"
      ;;

    commands)
      mkdir -p "$CLAUDE_DIR/commands/zcf"
      for f in "$SCRIPT_DIR/commands"/*.md; do
        [[ -f "$f" ]] && install_item "$f" "$CLAUDE_DIR/commands/$(basename "$f")"
      done
      for f in "$SCRIPT_DIR/commands/zcf"/*.md; do
        [[ -f "$f" ]] && install_item "$f" "$CLAUDE_DIR/commands/zcf/$(basename "$f")"
      done
      log_ok "commands 安装完成（36 个命令）"
      ;;

    agents)
      mkdir -p "$CLAUDE_DIR/agents/zcf/common" "$CLAUDE_DIR/agents/zcf/plan"
      for f in "$SCRIPT_DIR/agents"/*.md; do
        [[ -f "$f" ]] && install_item "$f" "$CLAUDE_DIR/agents/$(basename "$f")"
      done
      for f in "$SCRIPT_DIR/agents/zcf/common"/*.md; do
        [[ -f "$f" ]] && install_item "$f" "$CLAUDE_DIR/agents/zcf/common/$(basename "$f")"
      done
      for f in "$SCRIPT_DIR/agents/zcf/plan"/*.md; do
        [[ -f "$f" ]] && install_item "$f" "$CLAUDE_DIR/agents/zcf/plan/$(basename "$f")"
      done
      log_ok "agents 安装完成（24 个智能体）"
      ;;

    rules)
      mkdir -p "$CLAUDE_DIR/rules"
      for f in "$SCRIPT_DIR/rules"/*.md; do
        [[ -f "$f" ]] && install_item "$f" "$CLAUDE_DIR/rules/$(basename "$f")"
      done
      log_ok "rules 安装完成（8 个规则）"
      ;;

    docs)
      mkdir -p "$CLAUDE_DIR/docs"
      for f in "$SCRIPT_DIR/docs"/*.md; do
        [[ -f "$f" ]] && install_item "$f" "$CLAUDE_DIR/docs/$(basename "$f")"
      done
      log_ok "docs 安装完成"
      ;;
  esac
done

echo ""

# 安装后验证
if [[ "$DRY_RUN" == false ]]; then
  log_step "验证安装"

  errors=0
  for mod in "${MODULES[@]}"; do
    case $mod in
      hooks)
        if [[ -f "$CLAUDE_DIR/hooks/hooks.json" ]]; then
          count=$(find "$CLAUDE_DIR/hooks/scripts" -name "*.js" -type f 2>/dev/null | wc -l | tr -d ' ')
          log_ok "hooks: $count 个脚本已安装"
        else
          log_error "hooks.json 未找到"
          ((errors++))
        fi
        ;;
      commands)
        count=$(find "$CLAUDE_DIR/commands" -name "*.md" -type f 2>/dev/null | wc -l | tr -d ' ')
        log_ok "commands: $count 个命令已安装"
        ;;
      agents)
        count=$(find "$CLAUDE_DIR/agents" -name "*.md" -type f 2>/dev/null | wc -l | tr -d ' ')
        log_ok "agents: $count 个智能体已安装"
        ;;
      rules)
        count=$(find "$CLAUDE_DIR/rules" -name "*.md" -type f 2>/dev/null | wc -l | tr -d ' ')
        log_ok "rules: $count 个规则已安装"
        ;;
      docs)
        [[ -f "$CLAUDE_DIR/docs/workflow-overview.md" ]] && log_ok "docs: 文档已安装" || { log_error "文档未找到"; ((errors++)); }
        ;;
    esac
  done

  if [[ $errors -eq 0 ]]; then
    echo ""
    echo -e "${GREEN}╔══════════════════════════════════════╗${NC}"
    echo -e "${GREEN}║  安装完成！                          ║${NC}"
    echo -e "${GREEN}╚══════════════════════════════════════╝${NC}"
    echo ""
    log_info "备份位置: $BACKUP_DIR"
    log_info "卸载命令: $SCRIPT_DIR/uninstall.sh"
  else
    log_error "安装完成但有 $errors 个错误"
    exit 1
  fi
else
  echo ""
  log_info "[DRY-RUN] 预览完成，未执行任何操作"
fi
