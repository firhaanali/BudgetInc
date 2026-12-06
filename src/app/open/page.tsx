"use client";

import { useEffect, useState } from "react";
import { unlock } from "@/app/actions";

// Access link /open#k=<ACCESS_KEY>. The key stays in the URL fragment so it never reaches server logs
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
