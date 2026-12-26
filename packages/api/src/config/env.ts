import { z } from 'zod';

const DEFAULT_PORT = 3000;

export const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(DEFAULT_PORT),
});

export type Env = z.infer<typeof envSchema>;

export function validateEnv(raw: Record<string, unknown>): Env {
  return envSchema.parse(raw);
}
