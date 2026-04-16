# T03 多 LLM Provider 抽象

- 状态：done
- 优先级：P0
- 依赖：T02

## 目标

实现 provider registry、路由和统一 usage 输出。

## 工作步骤

1. 定义 `LlmProvider` 接口与标准响应结构。
2. 落地首个 provider（OpenAI）和占位 provider。
3. 增加 phase routing：`debug/patch/review`。
4. 输出 token 统计字段，支持成本估算。

## 产出

- `ProviderRegistry`
- `ModelRouter`
