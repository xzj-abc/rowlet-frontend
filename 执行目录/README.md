# 执行目录规范

目录结构：

- `执行目录/<YYYY-MM-DD>/任务/`：当天任务拆分文件
- `执行目录/<YYYY-MM-DD>/index.json`：机器可读索引（后续迭代读取入口）

约定：

- 任务文件名使用顺序前缀，如 `01_*.md`
- `index.json` 中 `status` 字段可取：`todo`、`in_progress`、`done`、`blocked`
- 每次迭代更新 `index.json.updatedAt` 和对应任务文件中的状态

History 规范（`index.json.history`）：

- `timestamp`: ISO8601 时间（含时区）
- `actor`: 变更执行者（如 `codex`/用户名）
- `summary`: 单行摘要
- `changes`: 字符串数组，记录本次关键改动

每次迭代至少追加 1 条 history 记录。
