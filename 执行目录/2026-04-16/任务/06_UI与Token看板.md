# T06 UI 实时状态与 Token 看板

- 状态：done
- 优先级：P1
- 依赖：T05

## 目标

提供执行期本地 UI，展示任务进度与 token 消耗。

## 工作步骤

1. 增加 event bus（typed events）。
2. 本地 UI server（ws/sse）推送实时状态。
3. 页面展示：运行概览、迭代时间线、token/cost。
4. 断线重连后补历史事件。

## 产出

- `UiServer`
- `EventBus`
