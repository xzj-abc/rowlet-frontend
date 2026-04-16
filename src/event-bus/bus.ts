import { EventEmitter } from "node:events";

export type RunEvent = {
  runId: string;
  seq: number;
  type: string;
  payload: Record<string, unknown>;
  createdAt: string;
};

export class EventBus {
  private readonly emitter = new EventEmitter();
  private seq = 0;

  emit(runId: string, type: string, payload: Record<string, unknown>): RunEvent {
    const event: RunEvent = {
      runId,
      seq: ++this.seq,
      type,
      payload,
      createdAt: new Date().toISOString()
    };
    this.emitter.emit("event", event);
    return event;
  }

  onEvent(listener: (event: RunEvent) => void): () => void {
    this.emitter.on("event", listener);
    return () => this.emitter.off("event", listener);
  }
}

