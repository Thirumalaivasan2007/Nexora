import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres, { type Sql } from "postgres";
import * as schema from "./schema";

export type DatabaseProvider = "neon" | "supabase" | "postgres" | "unconfigured";

export interface DatabaseStatus {
  configured: boolean;
  connected: boolean;
  provider: DatabaseProvider;
  supabaseStorageConfigured: boolean;
  aiConfigured: boolean;
  message: string;
}

function resolveConnectionString(): {
  url: string | null;
  provider: DatabaseProvider;
} {
  const url =
    process.env.DATABASE_URL?.trim() ||
    process.env.NEON_DATABASE_URL?.trim() ||
    process.env.SUPABASE_DATABASE_URL?.trim() ||
    "";

  if (!url) {
    return { url: null, provider: "unconfigured" };
  }

  const lower = url.toLowerCase();
  if (lower.includes("neon.tech")) {
    return { url, provider: "neon" };
  }
  if (lower.includes("supabase.co") || lower.includes("supabase.com")) {
    return { url, provider: "supabase" };
  }
  return { url, provider: "postgres" };
}

const globalForDb = globalThis as unknown as {
  __nexoraSql?: Sql;
  __nexoraDb?: PostgresJsDatabase<typeof schema>;
  __nexoraUrl?: string;
};

export function getDbProvider(): DatabaseProvider {
  return resolveConnectionString().provider;
}

export function getDb(): PostgresJsDatabase<typeof schema> | null {
  const { url } = resolveConnectionString();
  if (!url) return null;

  if (globalForDb.__nexoraDb && globalForDb.__nexoraUrl === url) {
    return globalForDb.__nexoraDb;
  }

  const requiresSsl =
    url.includes("sslmode=require") ||
    url.includes("neon.tech") ||
    url.includes("supabase.");

  const sql = postgres(url, {
    max: 10,
    idle_timeout: 20,
    connect_timeout: 8,
    prepare: false, // Required for Supabase PgBouncer transaction mode and safe for Neon
    ssl: requiresSsl ? "require" : undefined,
  });

  const db = drizzle(sql, { schema });
  globalForDb.__nexoraSql = sql;
  globalForDb.__nexoraDb = db;
  globalForDb.__nexoraUrl = url;
  return db;
}

export async function checkDatabaseHealth(): Promise<DatabaseStatus> {
  const { url, provider } = resolveConnectionString();
  const supabaseStorageConfigured = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      (process.env.SUPABASE_SERVICE_ROLE_KEY ||
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
  );
  const aiConfigured = Boolean(
    process.env.OPENAI_API_KEY || process.env.GEMINI_API_KEY
  );

  if (!url) {
    return {
      configured: false,
      connected: false,
      provider: "unconfigured",
      supabaseStorageConfigured,
      aiConfigured,
      message:
        "No cloud PostgreSQL connection string configured yet. Add DATABASE_URL (Neon or Supabase) to .env.local and run npm run db:push.",
    };
  }

  const db = getDb();
  if (!db || !globalForDb.__nexoraSql) {
    return {
      configured: false,
      connected: false,
      provider,
      supabaseStorageConfigured,
      aiConfigured,
      message: "Database client failed to initialize.",
    };
  }

  try {
    await globalForDb.__nexoraSql`SELECT 1`;
    return {
      configured: true,
      connected: true,
      provider,
      supabaseStorageConfigured,
      aiConfigured,
      message: `Connected to ${provider.toUpperCase()} cloud PostgreSQL.`,
    };
  } catch (err) {
    return {
      configured: true,
      connected: false,
      provider,
      supabaseStorageConfigured,
      aiConfigured,
      message:
        err instanceof Error
          ? `PostgreSQL connection error: ${err.message}`
          : "Unable to reach PostgreSQL database.",
    };
  }
}
