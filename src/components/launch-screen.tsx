"use client";

import { useEffect, useState } from "react";

// Continues the iOS startup image in the installed app and fades out once the page has loaded
const MIN_VISIBLE_MS = 1100;
const FADE_MS = 600;

export function LaunchScreen() {
  const [phase, setPhase] = useState<"show" | "fade" | "gone">("show");

  useEffect(() => {
    let done = false;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const hide = () => {
      if (done) return;
      done = true;
      // Stay up a moment even on a fast load so the handoff looks intentional
      const wait = Math.max(0, MIN_VISIBLE_MS - performance.now());
      timers.push(setTimeout(() => setPhase("fade"), wait));
      timers.push(setTimeout(() => setPhase("gone"), wait + FADE_MS + 50));
    };
    // load fires after every streamed Suspense boundary has arrived
    const onLoad = () => requestAnimationFrame(hide);
    if (document.readyState === "complete") onLoad();
    else window.addEventListener("load", onLoad);
    timers.push(setTimeout(hide, 6000));
    return () => {
      window.removeEventListener("load", onLoad);
      timers.forEach(clearTimeout);
    };
  }, []);

  if (phase === "gone") return null;
  return (
    <div aria-hidden className={`launch ${phase === "fade" ? "launch-out" : ""}`}>
      <div className="launch-mark">
        <span className="launch-track" />
        <span className="launch-fill" />
        <span className="launch-pin" />
      </div>
      <p className="launch-name">BudgetInc</p>
      <p className="launch-tag">Dari gajian ke gajian</p>
    </div>
  );
}
