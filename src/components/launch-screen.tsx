"use client";

import { useEffect, useState } from "react";

/**
 * Continues the iOS startup image inside the page: same green screen and mark, shown from the first paint
 * (installed app only) and faded out once the streamed page has finished loading, so there is no flash.
 */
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
      // Keep the screen up for a moment even on a fast load, so the handoff reads as intentional.
      const wait = Math.max(0, MIN_VISIBLE_MS - performance.now());
      timers.push(setTimeout(() => setPhase("fade"), wait));
      timers.push(setTimeout(() => setPhase("gone"), wait + FADE_MS + 50));
    };
    // `load` fires after every streamed Suspense boundary has arrived, i.e. when the data is on screen.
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
