// Mutual Space — Telegram webhook
// Deploy as a Supabase Edge Function named "telegram-webhook".
// Configure TELEGRAM_BOT_TOKEN and TELEGRAM_WEBHOOK_SECRET as Edge Function secrets.

import { serve } from "https://deno.land/std@0.224.0/http/server.ts";

const BOT_TOKEN = Deno.env.get("TELEGRAM_BOT_TOKEN");
const WEBHOOK_SECRET = Deno.env.get("TELEGRAM_WEBHOOK_SECRET");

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

  if (!BOT_TOKEN || !WEBHOOK_SECRET) {
    return json({ error: "Webhook secrets are not configured" }, 500);
  }

  const receivedSecret = request.headers.get("x-telegram-bot-api-secret-token") ?? "";
  if (!constantTimeEqual(receivedSecret, WEBHOOK_SECRET)) {
    return json({ error: "Unauthorized" }, 401);
  }

  let update: {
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

  const message = update.message;
  const chatId = message?.chat?.id;
  const text = message?.text?.trim();

  if (typeof chatId !== "number" || !text) {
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
    return json({ error: "Unable to process update" }, 502);
  }

  return json({ ok: true });
});
