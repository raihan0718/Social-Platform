// Mutual Space — Telegram webhook
// Deploy as a Supabase Edge Function named "telegram-webhook".
// Configure TELEGRAM_BOT_TOKEN and TELEGRAM_WEBHOOK_SECRET as Edge Function secrets.

import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const BOT_TOKEN = Deno.env.get("TELEGRAM_BOT_TOKEN");
const WEBHOOK_SECRET = Deno.env.get("TELEGRAM_WEBHOOK_SECRET");
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i++) {
    mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return mismatch === 0;
}

async function sendMessage(chatId: number, text: string): Promise<void> {
  if (!BOT_TOKEN) throw new Error("TELEGRAM_BOT_TOKEN is not configured");

  const response = await fetch(
    `https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text }),
    },
  );

  if (!response.ok) {
    // Do not log the token or Telegram response body.
    throw new Error(`Telegram sendMessage failed with status ${response.status}`);
  }
}

serve(async (request: Request) => {
  if (request.method !== "POST") {
    return json({ error: "Method not allowed" }, 405);
  }

  if (!BOT_TOKEN || !WEBHOOK_SECRET || !SUPABASE_URL || !SERVICE_ROLE_KEY) {
    return json({ error: "Webhook secrets are not configured" }, 500);
  }

  const receivedSecret = request.headers.get("x-telegram-bot-api-secret-token") ?? "";
  if (!constantTimeEqual(receivedSecret, WEBHOOK_SECRET)) {
    return json({ error: "Unauthorized" }, 401);
  }

  let update: {
    update_id?: number;
    message?: {
      chat?: { id?: number };
      text?: string;
    };
  };

  try {
    update = await request.json();
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }

  if (!Number.isSafeInteger(update.update_id) || (update.update_id ?? -1) < 0) {
    return json({ error: "Invalid Telegram update_id" }, 400);
  }

  // Claim each Telegram update exactly once. A unique primary key makes concurrent
  // deliveries safe; failed sends release the claim so Telegram can retry.
  const updateId = update.update_id as number;
  const { error: claimError } = await supabase
    .from("telegram_webhook_updates")
    .insert({ update_id: updateId, status: "processing" });

  if (claimError) {
    if (claimError.code === "23505") return json({ ok: true, duplicate: true });
    console.error("Unable to claim Telegram update:", claimError.message);
    return json({ error: "Unable to record update" }, 503);
  }

  // Keep the idempotency table bounded without affecting recent deliveries.
  await supabase.from("telegram_webhook_updates")
    .delete()
    .lt("created_at", new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString());

  const message = update.message;
  const chatId = message?.chat?.id;
  const text = message?.text?.trim();

  if (typeof chatId !== "number" || !text) {
    await supabase.from("telegram_webhook_updates")
      .update({ status: "processed" }).eq("update_id", updateId);
    return json({ ok: true });
  }

  try {
    if (text === "/start" || text.startsWith("/start ")) {
      await sendMessage(
        chatId,
        "Welcome to Mutual Space!\n\nYour space to find your people.\n\nThe Mini App is being prepared. Stay tuned!",
      );
    } else {
      await sendMessage(
        chatId,
        "Thanks for reaching Mutual Space! The Mini App is being prepared. Stay tuned.",
      );
    }
  } catch {
    // Telegram may retry failed webhook deliveries; keep logs free of secrets and message data.
    await supabase.from("telegram_webhook_updates").delete().eq("update_id", updateId);
    return json({ error: "Unable to process update" }, 502);
  }

  const { error: finishError } = await supabase.from("telegram_webhook_updates")
    .update({ status: "processed" }).eq("update_id", updateId);
  if (finishError) {
    console.error("Unable to finalize Telegram update:", finishError.message);
    return json({ error: "Unable to finalize update" }, 503);
  }

  return json({ ok: true });
});
