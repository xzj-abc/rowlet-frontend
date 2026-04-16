# T04 Playwright 执行链路

- 状态：done
- 优先级：P0
- 依赖：T01, T02

## 目标

启动前端服务并执行用例，产出失败工件。

## 工作步骤

1. project adapter 启动服务并做 health check。
2. 执行 Playwright 测试（按 yaml/json 映射）。
3. 收集 trace、screenshot、console、error stack。
4. 统一失败摘要结构，供 AI 修复使用。

## 产出

- `TestEngine`
- `FailureContext` 规范
