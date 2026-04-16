# T01 初始化 CLI 工程骨架

- 状态：done
- 优先级：P0
- 依赖：无

## 目标

建立 TypeScript CLI 最小可运行框架与目录结构。

## 工作步骤

1. 初始化 `package.json`、`tsconfig.json`、基础脚本。
2. 创建 `src/cli`、`src/types`、`src/orchestrator` 目录。
3. 实现 `autotest init/run/doctor` 命令壳。
4. 增加基础日志与错误退出码规范。

## 产出

- CLI 可执行入口
- 空跑 `autotest run` 的基础流程
