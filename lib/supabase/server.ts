import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { ApiError } from "@/lib/chat/errors";

export function createSupabaseClient(): SupabaseClient {
  if (typeof window !== "undefined") {
    throw new ApiError(500, "misconfigured", "서버에 Supabase 설정이 없습니다.");
  }

  const url = process.env.SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!url || !key) {
    throw new ApiError(500, "misconfigured", "서버에 Supabase 설정이 없습니다.");
  }

  return createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
