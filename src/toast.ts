// Minimal toast event bus; the Toaster component in App subscribes.
import type { ReactNode } from "react";
export type ToastTone = "success" | "error" | "info";

export interface ToastAction {
  label: string;
  /** Icon element rendered by the Toaster (optional; label is the aria-label). */
  icon?: ReactNode;
  run: () => void;
}

export interface ToastItem {
  id: number;
  text: string;
  tone: ToastTone;
  actions?: ToastAction[];
}

type Listener = (item: ToastItem) => void;

const listeners = new Set<Listener>();
let seq = 0;

export function toast(
  text: string,
  tone: ToastTone = "success",
  actions?: ToastAction[]
): void {
  const item: ToastItem = { id: ++seq, text, tone, actions };
  listeners.forEach((fn) => fn(item));
}

export function subscribeToasts(fn: Listener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
