import { serve } from "https://deno.land/std@0.224.0/http/server.ts";

serve(async (req) => {
  if (req.method !== "POST") {
    return new Response("Method not allowed", { status: 405 });
  }

  const botToken = Deno.env.get("TELEGRAM_BOT_TOKEN");
  const webhookSecret = Deno.env.get("TELEGRAM_WEBHOOK_SECRET");
  if (!botToken || !webhookSecret) {
    return Response.json({ ok: false, error: "Required server secrets are missing." }, { status: 500 });
  }

  const webhookUrl = "https://xqkjxjefqruclpgnywkx.supabase.co/functions/v1/telegram-webhook";
  const response = await fetch(`https://api.telegram.org/bot${botToken}/setWebhook`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      url: webhookUrl,
      secret_token: webhookSecret,
      allowed_updates: ["message"],
      drop_pending_updates: false
    })
  });

  const result = await response.json().catch(() => ({}));
  if (!response.ok || result.ok !== true) {
    return Response.json({ ok: false, error: "Telegram rejected webhook registration.", telegram_status: response.status }, { status: 502 });
  }

  return Response.json({ ok: true, message: "Telegram webhook registered." });
});
