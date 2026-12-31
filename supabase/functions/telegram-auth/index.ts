// Mutual Space — Telegram Mini App authentication
// Validates Telegram WebApp initData, links one Telegram account to one Supabase user,
// and returns a short-lived Supabase magic-link token hash for client-side verification.

import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const BOT_TOKEN = Deno.env.get("TELEGRAM_BOT_TOKEN") ?? "";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const MAX_AUTH_AGE_SECONDS = 10 * 60;

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "access-control-allow-origin": "*",
      "access-control-allow-headers": "authorization, x-client-info, apikey, content-type",
      "access-control-allow-methods": "POST, OPTIONS",
    },
  });

function hex(buffer: ArrayBuffer): string {
  return [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function hmac(key: Uint8Array, value: string): Promise<ArrayBuffer> {
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    key,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return await crypto.subtle.sign("HMAC", cryptoKey, new TextEncoder().encode(value));
}

async function validateInitData(initData: string) {
  if (!BOT_TOKEN) throw new Error("Telegram auth is not configured");

  const params = new URLSearchParams(initData);
  const receivedHash = params.get("hash");
  if (!receivedHash) return null;

  params.delete("hash");
  const entries = [...params.entries()].sort(([a], [b]) => a.localeCompare(b));
  const dataCheckString = entries.map(([key, value]) => `${key}=${value}`).join("\n");

  const secretKey = new Uint8Array(await hmac(
    new TextEncoder().encode("WebAppData"),
    BOT_TOKEN,
  ));
  const calculatedHash = hex(await hmac(secretKey, dataCheckString));

  if (calculatedHash.length !== receivedHash.length) return null;
  let mismatch = 0;
  for (let i = 0; i < calculatedHash.length; i++) {
    mismatch |= calculatedHash.charCodeAt(i) ^ receivedHash.charCodeAt(i);
  }
  if (mismatch !== 0) return null;

  const authDate = Number(params.get("auth_date"));
  const now = Math.floor(Date.now() / 1000);
  if (!Number.isFinite(authDate) || authDate > now + 30 || now - authDate > MAX_AUTH_AGE_SECONDS) {
    return null;
  }

  const rawUser = params.get("user");
  if (!rawUser) return null;
  try {
    const user = JSON.parse(rawUser);
    if (!Number.isSafeInteger(user.id) || user.id <= 0) return null;
    return {
      id: String(user.id),
      username: typeof user.username === "string" ? user.username.toLowerCase() : null,
      firstName: typeof user.first_name === "string" ? user.first_name : "Mutual Space User",
      lastName: typeof user.last_name === "string" ? user.last_name : "",
      photoUrl: typeof user.photo_url === "string" ? user.photo_url : null,
    };
  } catch {
    return null;
  }
}

function makeUsername(_telegramUsername: string | null, telegramId: string): string {
  // Keep the editable Mutual Space username separate from Telegram's changeable @username.
  return `ms_${telegramId}`.slice(0, 24);
}

serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", {
    headers: {
      "access-control-allow-origin": "*",
      "access-control-allow-headers": "authorization, x-client-info, apikey, content-type",
      "access-control-allow-methods": "POST, OPTIONS",
    },
  });
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  if (!SUPABASE_URL || !SERVICE_ROLE_KEY || !BOT_TOKEN) {
    return json({ error: "Authentication service is not configured" }, 500);
  }

  let body: { initData?: string };
  try {
    body = await request.json();
  } catch {
    return json({ error: "Invalid JSON body" }, 400);
  }

  if (typeof body.initData !== "string" || body.initData.length < 20 || body.initData.length > 8192) {
    return json({ error: "Missing Telegram initData" }, 400);
  }

  const telegramUser = await validateInitData(body.initData);
  if (!telegramUser) return json({ error: "Telegram authentication expired or invalid. Reopen the Mini App." }, 401);

  const telegramId = BigInt(telegramUser.id).toString();
  const { data: linked, error: lookupError } = await supabase
    .from("telegram_accounts")
    .select("user_id")
    .eq("telegram_user_id", telegramId)
    .maybeSingle();

  if (lookupError) return json({ error: "Unable to look up Telegram account" }, 500);

  let userId = linked?.user_id as string | undefined;
  const syntheticEmail = `tg_${telegramId}@telegram.mutualspace.invalid`;

  if (!userId) {
    const { data: created, error: createError } = await supabase.auth.admin.createUser({
      email: syntheticEmail,
      email_confirm: true,
      app_metadata: { provider: "telegram", telegram_user_id: telegramId },
      user_metadata: {
        telegram_username: telegramUser.username,
        telegram_first_name: telegramUser.firstName,
        telegram_last_name: telegramUser.lastName,
      },
    });

    if (createError || !created.user) {
      return json({ error: "Unable to create account. Please retry or contact support." }, 500);
    }
    userId = created.user.id;

    const baseUsername = makeUsername(telegramUser.username, telegramId);
    let profileUsername = baseUsername;
    for (let attempt = 0; attempt < 5; attempt++) {
      const { data: existing } = await supabase
        .from("profiles")
        .select("id")
        .eq("username", profileUsername)
        .maybeSingle();
      if (!existing) break;
      profileUsername = `${baseUsername.slice(0, 18)}_${telegramId.slice(-5)}`.slice(0, 24);
    }

    const displayName = [telegramUser.firstName, telegramUser.lastName].filter(Boolean).join(" ").slice(0, 40) || "Mutual Space User";
    const { error: profileError } = await supabase.from("profiles").insert({
      id: userId,
      username: profileUsername,
      display_name: displayName,
      telegram_username: telegramUser.username,
      is_discoverable: true,
    });

    if (profileError) {
      await supabase.auth.admin.deleteUser(userId);
      return json({ error: "Unable to create profile. Please retry." }, 500);
    }

    const { error: linkError } = await supabase.from("telegram_accounts").insert({
      telegram_user_id: telegramId,
      user_id: userId,
      telegram_username: telegramUser.username,
    });
    if (linkError) {
      await supabase.auth.admin.deleteUser(userId);
      return json({ error: "Unable to link Telegram account. Please retry." }, 500);
    }
  } else {
    const { error: accountUpdateError } = await supabase.from("telegram_accounts").update({
      telegram_username: telegramUser.username,
      updated_at: new Date().toISOString(),
    }).eq("telegram_user_id", telegramId);

    if (accountUpdateError) {
      console.error("Telegram account sync failed:", accountUpdateError.message);
      return json({ error: "Unable to sync Telegram account. Please retry." }, 500);
    }

    const { data: existingProfile, error: profileLookupError } = await supabase.from("profiles")
      .select("display_name")
      .eq("id", userId)
      .maybeSingle();

    if (profileLookupError || !existingProfile) {
      console.error("Profile lookup during Telegram login failed:", profileLookupError?.message ?? "Profile not found");
      return json({ error: "Unable to load profile. Please retry." }, 500);
    }
    const update: Record<string, unknown> = {
      telegram_username: telegramUser.username,
    };
    const importedName = [telegramUser.firstName, telegramUser.lastName].filter(Boolean).join(" ").slice(0, 40);
    if (!existingProfile?.display_name || existingProfile.display_name === "Your space") {
      update.display_name = importedName || "Mutual Space User";
    }
    const { error: profileUpdateError } = await supabase.from("profiles").update(update).eq("id", userId);
    if (profileUpdateError) {
      console.error("Profile sync during Telegram login failed:", profileUpdateError.message);
      return json({ error: "Unable to sync profile. Please retry." }, 500);
    }
  }

  // Import the Telegram profile photo when Telegram exposes a photo_url.
  // The URL comes from Telegram's signed initData; store the image in the private profile-media bucket.
  const { data: photoProfile } = await supabase.from("profiles").select("avatar_url").eq("id", userId).maybeSingle();
  if (telegramUser.photoUrl && !photoProfile?.avatar_url) {
    try {
      const isTelegramPhotoHost = (url: URL) =>
        url.protocol === "https:" && !url.username && !url.password && !url.port &&
        (url.hostname === "t.me" || url.hostname === "telegram.org" ||
          url.hostname.endsWith(".telegram.org") || url.hostname === "telegram-cdn.org" ||
          url.hostname.endsWith(".telegram-cdn.org"));
      let photoUrl = new URL(telegramUser.photoUrl);
      if (!isTelegramPhotoHost(photoUrl)) throw new Error("Telegram photo URL host is not allowed");
      let photoResponse: Response | null = null;
      for (let redirectCount = 0; redirectCount <= 3; redirectCount++) {
        photoResponse = await fetch(photoUrl, { redirect: "manual", signal: AbortSignal.timeout(8000) });
        if (![301, 302, 303, 307, 308].includes(photoResponse.status)) break;
        const location = photoResponse.headers.get("location");
        if (!location || redirectCount === 3) throw new Error("Telegram photo redirect is invalid");
        photoUrl = new URL(location, photoUrl);
        if (!isTelegramPhotoHost(photoUrl)) throw new Error("Telegram photo redirect host is not allowed");
      }
      if (!photoResponse) throw new Error("Telegram photo could not be loaded");
      const contentType = photoResponse.headers.get("content-type")?.split(";")[0]?.toLowerCase() ?? "";
      const declaredLength = Number(photoResponse.headers.get("content-length") ?? "0");
      const allowedTypes = ["image/jpeg", "image/png", "image/webp"];
      if (photoResponse.ok && allowedTypes.includes(contentType) &&
          (!declaredLength || declaredLength <= 5 * 1024 * 1024) && photoResponse.body) {
        const reader = photoResponse.body.getReader();
        const chunks: Uint8Array[] = [];
        let total = 0;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          total += value.byteLength;
          if (total > 5 * 1024 * 1024) {
            await reader.cancel();
            throw new Error("Telegram photo exceeds size limit");
          }
          chunks.push(value);
        }
        if (total > 0) {
          const bytes = new Uint8Array(total);
          let offset = 0;
          for (const chunk of chunks) {
            bytes.set(chunk, offset);
            offset += chunk.byteLength;
          }
          const extension = contentType === "image/png" ? "png" : contentType === "image/webp" ? "webp" : "jpg";
          const path = userId + "/telegram-avatar." + extension;
          const { error: uploadError } = await supabase.storage.from("profile-media").upload(path, bytes, {
            upsert: true,
            contentType,
            cacheControl: "3600",
          });
          if (uploadError) throw uploadError;
          const { error: avatarUpdateError } = await supabase.from("profiles").update({ avatar_url: path }).eq("id", userId);
          if (avatarUpdateError) throw avatarUpdateError;
        }
      }
    } catch (photoError) {
      console.error("Telegram profile photo import failed:", photoError instanceof Error ? photoError.message : "unknown error");
    }
  }

  const { data: link, error: linkError } = await supabase.auth.admin.generateLink({
    type: "magiclink",
    email: syntheticEmail,
  });

  if (linkError || !link.properties?.hashed_token) {
    return json({ error: "Unable to create secure session. Please retry." }, 500);
  }

  return json({
    token_hash: link.properties.hashed_token,
    type: "magiclink",
    is_new_user: !linked,
  });
});
