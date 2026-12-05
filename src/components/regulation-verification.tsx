"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

type Widget = {
  render: (container: HTMLElement, options: {
    sitekey: string;
    action: "guest_session";
    size: "flexible" | "compact";
    retry: "never";
    "refresh-expired": "never";
    "refresh-timeout": "never";
    appearance: "interaction-only";
    "response-field": false;
    callback: (token: string) => void;
    "error-callback": () => boolean;
    "expired-callback": () => void;
    "timeout-callback": () => void;
  }) => string;
  remove: (id: string) => void;
};
type WidgetWindow = Window & { turnstile?: Widget };

export function RegulationVerification({ siteKey, verify }: {
  siteKey: string;
  verify: (token: string) => Promise<string | undefined>;
}) {
  const container = useRef<HTMLDivElement>(null);
  const latestVerify = useRef(verify);
  const verifying = useRef(false);
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState("Loading human verification…");
  const [error, setError] = useState("");

  useEffect(() => { latestVerify.current = verify; }, [verify]);

  useEffect(() => {
    const host = container.current;
    if (!host) return;
    const browser = window as WidgetWindow;
    let mounted = true;
    let widget: string | undefined;
    let script: HTMLScriptElement | undefined;
    const fail = () => {
      if (mounted && !verifying.current) {
        setState("");
        setError("Human verification couldn’t complete. Try again.");
      }
      return true;
    };
    const timeout = window.setTimeout(fail, 15_000);
    const render = () => {
      window.clearTimeout(timeout);
      if (!mounted || !browser.turnstile) { fail(); return; }
      try {
        setState("Complete the human verification prompt if it appears.");
        widget = browser.turnstile.render(host, {
          sitekey: siteKey, action: "guest_session", size: host.clientWidth < 300 ? "compact" : "flexible",
          appearance: "interaction-only", "response-field": false,
          retry: "never", "refresh-expired": "never", "refresh-timeout": "never",
          callback(token) {
            if (!mounted || verifying.current) return;
            verifying.current = true;
            setError("");
            setState("Verifying…");
            void latestVerify.current(token).then((message) => {
              if (mounted && message) {
                setState("");
                setError(message);
              }
            }).catch(() => {
              verifying.current = false;
              fail();
            }).finally(() => { verifying.current = false; });
          },
          "error-callback": fail, "expired-callback": fail, "timeout-callback": fail,
        });
      } catch { fail(); }
    };
    if (browser.turnstile) render();
    else {
      script = document.createElement("script");
      script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.async = true;
      script.onload = render;
      script.onerror = fail;
      document.head.append(script);
    }
    return () => {
      mounted = false;
      window.clearTimeout(timeout);
      if (widget !== undefined) browser.turnstile?.remove(widget);
      script?.remove();
    };
  }, [attempt, siteKey]);

  return <div className="min-w-0 space-y-2 rounded-lg border border-line p-3">
    <p role="status" className="text-sm text-secondary">{state}</p>
    <div ref={container} hidden={Boolean(error)} />
    {error && <>
      <p role="alert" className="text-sm">{error}</p>
      <Button type="button" variant="outline" onClick={() => {
        setError("");
        setState("Loading human verification…");
        setAttempt((current) => current + 1);
      }}>Retry verification</Button>
    </>}
  </div>;
}
