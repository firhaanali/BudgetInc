"use client";

import { useActionState, useEffect, useRef } from "react";
import { quickAdd } from "@/app/actions";
import { Icon } from "./icons";

export function QuickAdd() {
  const [state, action, pending] = useActionState(quickAdd, undefined);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state?.ok) formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} action={action}>
      <div className="relative">
        <input
          name="text"
          aria-label="Catat cepat"
          className="field h-12 rounded-2xl pr-12"
          placeholder="Catat: makan 25rb cash"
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
