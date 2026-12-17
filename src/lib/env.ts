import "server-only";
import { z } from "zod";

/**
 * Server-side environment. Validated lazily so `next build` works without
 * secrets; the first request that needs a value fails loudly if it is missing.
 */
const schema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  NEXT_PUBLIC_SITE_URL: z.string().url().default("http://localhost:3000"),
  PAYMENTS_PROVIDER: z.enum(["mock", "paymob"]).default("mock"),
  PAYMENTS_WEBHOOK_SECRET: z.string().min(16).default("dev-only-webhook-secret-change-me"),
  PAYMOB_SECRET_KEY: z.string().optional(),
  PAYMOB_PUBLIC_KEY: z.string().optional(),
  PAYMOB_HMAC_SECRET: z.string().optional(),
  PAYMOB_CARD_INTEGRATION_ID: z.coerce.number().optional(),
  PAYMOB_WALLET_INTEGRATION_ID: z.coerce.number().optional(),
  CRON_SECRET: z.string().min(16).optional(),
});

export type ServerEnv = z.infer<typeof schema>;
let cached: ServerEnv | null = null;

export function env(): ServerEnv {
  if (cached) return cached;
  const parsed = schema.safeParse({
    ...process.env,
    NEXT_PUBLIC_SUPABASE_ANON_KEY:
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY,
  });
  if (!parsed.success) {
    const fields = parsed.error.issues.map((i) => i.path.join(".")).join(", ");
    throw new Error(`Invalid or missing environment variables: ${fields}. See .env.example`);
  }
  if (process.env.NODE_ENV === "production" && parsed.data.PAYMENTS_PROVIDER === "mock" && process.env.ALLOW_MOCK_PAYMENTS !== "true") {
    throw new Error("PAYMENTS_PROVIDER=mock is not allowed in production");
  }
  cached = parsed.data;
  return cached;
}
