import React, { useEffect, useState } from "react";
import ReactDOM from "react-dom/client";
import { createClient } from "@supabase/supabase-js";
import App from "./App";
import "./index.css";
import startupLogo from "../assets/brand/MS-NOBG.webp";

declare global {
  interface Window {
    Telegram?: {
      WebApp?: {
        initData: string;
        ready: () => void;
        expand: () => void;
        colorScheme?: string;
      };
    };
  }
}

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || "https://xqkjxjefqruclpgnywkx.supabase.co";
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || "";
const supabase = SUPABASE_ANON_KEY
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
    })
  : null;

function Startup() {
  const [status, setStatus] = useState<"checking" | "preview" | "ready" | "error">("checking");
  const [error, setError] = useState("");

  useEffect(() => {
    const webApp = window.Telegram?.WebApp;
    if (!webApp?.initData) {
      setStatus("preview");
      return;
    }

    webApp.ready();
    webApp.expand();

    let cancelled = false;
    const authenticate = async () => {
      if (!supabase) {
        setError("Supabase public key belum dikonfigurasi. Tambahkan VITE_SUPABASE_ANON_KEY di Vercel.");
        setStatus("error");
        return;
      }

      try {
        const response = await fetch(`${SUPABASE_URL}/functions/v1/telegram-auth`, {
          method: "POST",
          headers: { "content-type": "application/json", apikey: SUPABASE_ANON_KEY },
          body: JSON.stringify({ initData: webApp.initData }),
        });
        const result = await response.json();
        if (!response.ok || !result.token_hash) {
          throw new Error(result.error || "Telegram authentication failed.");
        }

        const { error: sessionError } = await supabase.auth.verifyOtp({
          type: "magiclink",
          token_hash: result.token_hash,
        });
        if (sessionError) throw sessionError;
        if (!cancelled) setStatus("ready");
      } catch (cause) {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : "Unable to sign in with Telegram.");
          setStatus("error");
        }
      }
    };

    void authenticate();
    return () => { cancelled = true; };
  }, []);

  if (status === "ready" || status === "preview") {
    return <>{status === "preview" && <div className="preview-mode-banner">Preview mode · Open Mutual Space inside Telegram to sign in</div>}<App /></>;
  }

  return (
    <main className="auth-startup-screen">
      <div className={`auth-startup-content ${status === "error" ? "has-error" : ""}`}>
        <div className="auth-startup-logo-wrap">
          <span className="auth-startup-orbit auth-startup-orbit-one" />
          <span className="auth-startup-orbit auth-startup-orbit-two" />
          <img className="auth-startup-logo" src={startupLogo} alt="Mutual Space" />
        </div>
        <p className="auth-startup-wordmark">MUTUAL SPACE</p>
        <h1>{status === "checking" ? "Your space is almost ready" : "Unable to connect"}</h1>
        <p className="auth-startup-description">{status === "checking" ? "Securely connecting your Telegram account." : error}</p>
        {status === "checking" ? (
          <div className="auth-startup-progress" role="progressbar" aria-label="Connecting to Mutual Space">
            <span />
          </div>
        ) : (
          <button type="button" onClick={() => window.location.reload()}>Try again</button>
        )}
      </div>
    </main>
  );
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode><Startup /></React.StrictMode>
);
