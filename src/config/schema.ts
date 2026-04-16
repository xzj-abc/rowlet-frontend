import { z } from "zod";

const providerSchema = z.object({
  apiKeyEnv: z.string().min(1),
  baseURL: z.string().url().optional()
});

const testCaseFormatSchema = z.enum(["yaml", "json"]);

export const configSchema = z.object({
  projectRoot: z.string().default("."),
  startCommand: z.string().min(1),
  healthCheckUrl: z.string().url(),
  testCommand: z.string().min(1),
  maxIterations: z.number().int().positive().max(50).default(5),
  llm: z.object({
    defaultProvider: z.string().min(1),
    defaultModel: z.string().min(1),
    providers: z.record(providerSchema).default({}),
    routing: z
      .object({
        debug: z.string().optional(),
        patch: z.string().optional(),
        review: z.string().optional()
      })
      .optional()
  }),
  patch: z.object({
    allowedPaths: z.array(z.string()).min(1),
    blockedPaths: z.array(z.string()).optional()
  }),
  validation: z.object({
    runLint: z.boolean().default(true),
    runTypecheck: z.boolean().default(true)
  }),
  report: z.object({
    dir: z.string().default(".autotest/reports")
  }),
  testCases: z.object({
    format: testCaseFormatSchema,
    path: z.string().min(1)
  })
});

export const testCasesYamlSchema = z.object({
  cases: z.array(z.record(z.any())).default([])
});

export const testCasesJsonSchema = z.array(z.record(z.any()));

export type ResolvedConfig = z.infer<typeof configSchema>;

export type TestCasesRef = ResolvedConfig["testCases"];

