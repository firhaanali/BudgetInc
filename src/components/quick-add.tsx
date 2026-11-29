"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { quickAdd, scanReceipt, type FormState } from "@/app/actions";
import { Icon } from "./icons";

const MAX_SIDE = 1600;

/** Downscales a photo on the phone so the upload stays small; returns a JPEG data URL. */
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
  const [textState, action, textPending] = useActionState(quickAdd, undefined);
  const [photoState, setPhotoState] = useState<FormState>(undefined);
  const [photoPending, startPhoto] = useTransition();
  const [last, setLast] = useState<"text" | "photo">("text");
  const formRef = useRef<HTMLFormElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const pending = textPending || photoPending;
  const state = last === "photo" ? photoState : textState;

  useEffect(() => {
    if (textState?.ok) formRef.current?.reset();
  }, [textState]);

  const onPhoto = (file: File | undefined) => {
    if (!file) return;
    setLast("photo");
    startPhoto(async () => {
      try {
        const image = await shrink(file);
        const note = (formRef.current?.elements.namedItem("text") as HTMLInputElement | null)?.value ?? "";
        const result = await scanReceipt(image, note);
        setPhotoState(result);
        if (result?.ok) formRef.current?.reset();
      } catch {
        setPhotoState({ message: "Foto tidak bisa dibuka, coba lagi" });
      }
      if (fileRef.current) fileRef.current.value = "";
    });
  };

  return (
    <form ref={formRef} action={action} onSubmit={() => setLast("text")}>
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
      {state?.message && (
        <p className={`mt-2 px-1 text-sm ${state.ok ? "text-income" : "text-expense"}`} role="status">{state.message}</p>
      )}
    </form>
  );
}
