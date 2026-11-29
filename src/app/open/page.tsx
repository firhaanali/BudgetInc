"use client";

import { useEffect, useState } from "react";
import { unlock } from "@/app/actions";

/**
 * Access link: /open#k=<ACCESS_KEY>. The key lives in the URL fragment so it is never
 * sent to the server in the request line or written to access logs; it is posted instead.
 */
export default function OpenPage() {
  const [message, setMessage] = useState("Membuka…");

  useEffect(() => {
    const key = new URLSearchParams(window.location.hash.slice(1)).get("k");
    history.replaceState(null, "", "/open");
    if (!key) {
      window.location.replace("/locked");
      return;
    }
    const form = new FormData();
    form.set("key", key);
    unlock(undefined, form).then((state) => setMessage(state?.message ?? "Membuka…"));
  }, []);

  return <p className="py-24 text-center text-sm text-muted">{message}</p>;
}
