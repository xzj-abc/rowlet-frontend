export type TestCase = Record<string, unknown>;

export type TestRunResult = {
  ok: boolean;
  exitCode: number;
  durationMs: number;
  failureSummary?: string;
  artifacts: string[];
};

export type ServerHandle = {
  pid: number;
  stop: () => Promise<void>;
};

