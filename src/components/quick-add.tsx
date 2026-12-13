"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, useTransition, type FormEvent } from "react";
import { quickAdd, readReceipt, scanReceipt, type FormState, type ReceiptDraft } from "@/app/actions";
import { dequeue, enqueue, newNote, readQueue, subscribeQueue, type QueuedNote } from "@/lib/note-queue";
import { Icon } from "./icons";
import { SplitBill } from "./split-bill";

const MAX_SIDE = 1600;

// Shrinks the photo on the phone so the upload stays small
async function shrink(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.72);
}

export function QuickAdd() {
  const [textState, setTextState] = useState<FormState>(undefined);
  const [textPending, startText] = useTransition();
  const [photoState, setPhotoState] = useState<FormState>(undefined);
  const [photoPending, startPhoto] = useTransition();
  const [last, setLast] = useState<"text" | "photo">("text");
  // A photo waits here until the user says whether the bill was only theirs or shared
  const [photo, setPhoto] = useState<string | null>(null);
  const [draft, setDraft] = useState<ReceiptDraft | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const flushing = useRef(false);
  const waiting = useSyncExternalStore(subscribeQueue, () => readQueue().length, () => 0);
  const pending = textPending || photoPending;
  const state = last === "photo" ? photoState : textState;

  const keepOffline = (note: QueuedNote) => {
    if (enqueue(note)) {
      formRef.current?.reset();
      setTextState({ ok: true, message: "Tidak ada sinyal. Catatan disimpan di HP dan dikirim otomatis saat online" });
    } else {
      setTextState({ message: "Tidak ada sinyal dan catatan tidak bisa disimpan. Coba lagi nanti" });
    }
  };

  // Sends queued notes oldest first and stops at the first one that still fails
  const flush = useCallback(async () => {
    if (flushing.current || !navigator.onLine) return;
    const list = readQueue();
    if (!list.length) return;
    flushing.current = true;
    let sent = 0;
    let unreadable = 0;
    try {
      for (const note of list) {
        const r = await quickAdd(note.text, note.key, note.at);
        if (r?.retry) break;
        dequeue(note.key);
        if (r?.ok) sent++;
        else unreadable++;
      }
    } catch {
      // Still offline, the rest waits for the next try
    } finally {
      flushing.current = false;
    }
    if (sent || unreadable) {
      setLast("text");
      setTextState({
        ok: unreadable === 0,
        message: [sent && `${sent} catatan tertunda sudah tercatat`, unreadable && `${unreadable} tidak terbaca nominalnya`]
          .filter(Boolean)
          .join(", "),
      });
    }
  }, []);

  useEffect(() => {
    const onVisible = () => document.visibilityState === "visible" && flush();
    // Right after the page settles, send anything left from the last time without signal
    const first = setTimeout(flush, 0);
    window.addEventListener("online", flush);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(first);
      window.removeEventListener("online", flush);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [flush]);

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLast("text");
    const text = String(new FormData(e.currentTarget).get("text") ?? "").trim();
    if (!text) return setTextState({ message: "Tulis dulu, misal: makan 25rb" });
    const note = newNote(text);
    if (!navigator.onLine) return keepOffline(note);
    startText(async () => {
      try {
        const r = await quickAdd(note.text, note.key, note.at);
        setTextState(r);
        if (r?.ok) formRef.current?.reset();
      } catch {
        keepOffline(note);
      }
    });
  };

  const photoFailed = () =>
    setPhotoState({ message: navigator.onLine ? "Foto tidak bisa dibuka, coba lagi" : "Foto struk butuh sinyal. Coba lagi saat online" });

  const onPhoto = (file: File | undefined) => {
    if (fileRef.current) fileRef.current.value = "";
    if (!file) return;
    setLast("photo");
    setPhotoState(undefined);
    startPhoto(async () => {
      try {
        setPhoto(await shrink(file));
      } catch {
        photoFailed();
      }
    });
  };

  const scanAlone = (image: string) => {
    setPhoto(null);
    startPhoto(async () => {
      try {
        const note = (formRef.current?.elements.namedItem("text") as HTMLInputElement | null)?.value ?? "";
        const result = await scanReceipt(image, note);
        setPhotoState(result);
        if (result?.ok) formRef.current?.reset();
      } catch {
        photoFailed();
      }
    });
  };

  const scanShared = (image: string) => {
    setPhoto(null);
    startPhoto(async () => {
      try {
        const r = await readReceipt(image);
        if (r.draft) setDraft(r.draft);
        else setPhotoState({ message: r.message });
      } catch {
        photoFailed();
      }
    });
  };

  return (
    <>
    <form ref={formRef} onSubmit={onSubmit}>
      <div className="relative">
        <button
          type="button"
          aria-label="Foto struk"
          disabled={pending}
          onClick={() => fileRef.current?.click()}
          className="absolute top-1.5 left-1.5 flex h-9 w-9 items-center justify-center rounded-xl text-muted transition-colors active:bg-soft disabled:opacity-50"
        >
          <Icon name="camera" />
        </button>
        <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => onPhoto(e.target.files?.[0])} />
        <input
          name="text"
          aria-label="Catat cepat"
          className="field h-12 rounded-2xl pr-12 pl-12"
          placeholder={photoPending ? "Membaca struk…" : "Catat: makan 25rb cash"}
          autoComplete="off"
          enterKeyHint="send"
          disabled={pending}
        />
        <button
          aria-label="Catat"
          disabled={pending}
          className="absolute top-1.5 right-1.5 flex h-9 w-9 items-center justify-center rounded-xl bg-accent text-accent-ink transition-opacity active:opacity-80 disabled:opacity-50"
        >
          {pending ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" /> : <Icon name="send" />}
        </button>
      </div>
      {photo && !pending && (
        <div className="mt-2 flex items-center gap-2 px-1 text-sm">
          <span className="text-muted">Struk ini</span>
          <button type="button" className="chip" onClick={() => scanAlone(photo)}>Sendiri</button>
          <button type="button" className="chip" onClick={() => scanShared(photo)}>Bareng teman</button>
          <button type="button" aria-label="Batal" className="ml-auto text-muted" onClick={() => setPhoto(null)}>
            <Icon name="close" className="h-4 w-4" />
          </button>
        </div>
      )}
      {waiting > 0 && !pending && (
        <p className="mt-2 flex items-center gap-1.5 px-1 text-sm text-muted" role="status">
          <span className="h-1.5 w-1.5 rounded-full bg-muted" />
          {waiting} catatan menunggu sinyal
        </p>
      )}
      {state?.message && (
        <p className={`mt-2 px-1 text-sm ${state.ok ? "text-income" : "text-expense"}`} role="status">{state.message}</p>
      )}
    </form>
    {draft && (
      <SplitBill
        key={draft.key}
        draft={draft}
        onDone={(result) => {
          setDraft(null);
          if (result) setPhotoState(result);
        }}
      />
    )}
    </>
  );
}
