import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// This project currently maintains its schema in SQL migrations rather than a
// generated supabase.ts file. Keep the ungenerated surface isolated here so
// RPC argument objects remain type-checkable in the Vercel/Next.js build.
/* eslint-disable @typescript-eslint/no-explicit-any */
type UntypedRow = Record<string, any>;
type ServerDatabase = {
  public: {
    Tables: Record<
      string,
      {
        Row: UntypedRow;
        Insert: UntypedRow;
        Update: UntypedRow;
        Relationships: any[];
      }
    >;
    Views: Record<string, { Row: UntypedRow; Relationships: any[] }>;
    Functions: Record<
      string,
      { Args: Record<string, unknown>; Returns: any }
    >;
  };
};
/* eslint-enable @typescript-eslint/no-explicit-any */

let serverClient: SupabaseClient<ServerDatabase> | undefined;

export function getSupabaseServerClient() {
  if (serverClient) {
    return serverClient;
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const secretKey =
    process.env.SUPABASE_SECRET_KEY ??
    process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !secretKey) {
    throw new Error(
      "SUPABASE_URL and SUPABASE_SECRET_KEY must be configured on the server.",
    );
  }

  serverClient = createClient<ServerDatabase>(supabaseUrl, secretKey, {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false,
    },
  });

  return serverClient;
}
