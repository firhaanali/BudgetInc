"use client";

import { useEffect, useState } from "react";
import { removePushSubscription, savePushSubscription, sendTestPush } from "@/app/actions";

type State = "loading" | "unsupported" | "denied" | "off" | "on";

const toKey = (base64: string) => {
  const pad = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};

export function PushSettings({ publicKey }: { publicKey: string }) {
  const [state, setState] = useState<State>("loading");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  useEffect(() => {
    (async () => {
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !publicKey) return setState("unsupported");
      if (Notification.permission === "denied") return setState("denied");
      const reg = await navigator.serviceWorker.register("/sw.js");
      const sub = await reg.pushManager.getSubscription();
      setState(sub ? "on" : "off");
    })().catch(() => setState("unsupported"));
  }, [publicKey]);

  const enable = async () => {
    setBusy(true);
    setNote("");
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") return setState(permission === "denied" ? "denied" : "off");
      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toKey(publicKey) });
      await savePushSubscription(sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } });
      setState("on");
    } catch {
      setNote("Gagal mengaktifkan, coba lagi");
    } finally {
      setBusy(false);
    }
  };

  const disable = async () => {
    setBusy(true);
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = await reg?.pushManager.getSubscription();
    if (sub) {
      await removePushSubscription(sub.endpoint);
      await sub.unsubscribe();
    }
    setState("off");
    setBusy(false);
  };

  const test = async () => {
    setBusy(true);
    const sent = await sendTestPush();
    setNote(sent ? "Terkirim, cek notifikasi" : "Tidak ada perangkat yang aktif");
    setBusy(false);
  };

  if (state === "loading") return <p className="text-sm text-muted">Memeriksa…</p>;
  if (state === "unsupported") return <p className="text-sm text-muted">Buka BudgetInc dari ikon di layar utama iPhone untuk mengaktifkan notifikasi</p>;
  if (state === "denied") return <p className="text-sm text-muted">Notifikasi diblokir. Izinkan di Settings → Notifications → BudgetInc</p>;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[15px]">Notifikasi</p>
          <p className="text-xs text-muted">{state === "on" ? "Aktif di perangkat ini" : "Belum aktif"}</p>
        </div>
        {state === "on" ? (
          <button onClick={disable} disabled={busy} className="h-9 rounded-lg px-3 text-sm text-muted active:bg-soft">Matikan</button>
        ) : (
          <button onClick={enable} disabled={busy} className="btn-sm">Aktifkan</button>
        )}
      </div>
      {state === "on" && (
        <button onClick={test} disabled={busy} className="text-sm text-accent">Kirim notifikasi tes</button>
      )}
      {note && <p className="text-sm text-muted">{note}</p>}
    </div>
  );
}
