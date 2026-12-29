# 项目约定

## Git

- 禁止自动执行任何需要联网的 git 命令（如 `fetch`、`pull`、`push`、`clone`、`ls-remote` 等，以及包含联网 git 命令的脚本）；如需执行，必须事先征得用户明确允许。
- 无需联网的 git 命令（如 `status`、`diff`、`log`、`add`、`commit`、`branch` 等）可直接执行。
- 代码改动默认留在本地工作区，由用户自行检查并决定提交、推送时机。
