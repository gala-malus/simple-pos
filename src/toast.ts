// Minimal toast event bus; the Toaster component in App subscribes.
export type ToastTone = "success" | "error" | "info";

export interface ToastItem {
  id: number;
  text: string;
  tone: ToastTone;
}

type Listener = (item: ToastItem) => void;

const listeners = new Set<Listener>();
let seq = 0;

export function toast(text: string, tone: ToastTone = "success"): void {
  const item: ToastItem = { id: ++seq, text, tone };
  listeners.forEach((fn) => fn(item));
}

export function subscribeToasts(fn: Listener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
