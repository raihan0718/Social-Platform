import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL || "https://xqkjxjefqruclpgnywkx.supabase.co";
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || "";

export const supabase = anonKey
  ? createClient(url, anonKey, {
      auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
    })
  : null;
