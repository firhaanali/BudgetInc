// Notes typed without signal wait here on the phone until they can be sent.
// public/offline.html writes to the same key, so keep the format in sync with it.
export const QUEUE_KEY = "budgetinc:queue";
const MAX_AGE = 7 * 24 * 3600_000;

export type QueuedNote = { key: string; text: string; at: number };

export function readQueue(): QueuedNote[] {
  try {
    const list = JSON.parse(localStorage.getItem(QUEUE_KEY) ?? "[]");
    if (!Array.isArray(list)) return [];
    return list.filter(
      (n): n is QueuedNote =>
        typeof n?.key === "string" && typeof n?.text === "string" && typeof n?.at === "number" && n.at > Date.now() - MAX_AGE,
    );
  } catch {
    return [];
  }
}

export const QUEUE_EVENT = "budgetinc:queue";

function writeQueue(list: QueuedNote[]) {
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(list));
    window.dispatchEvent(new Event(QUEUE_EVENT));
    return true;
  } catch {
    return false;
  }
}

export const enqueue = (note: QueuedNote) => writeQueue([...readQueue(), note]);
export const dequeue = (key: string) => writeQueue(readQueue().filter((n) => n.key !== key));

export const newNote = (text: string): QueuedNote => ({ key: crypto.randomUUID(), text, at: Date.now() });

export function subscribeQueue(onChange: () => void) {
  window.addEventListener(QUEUE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(QUEUE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}
