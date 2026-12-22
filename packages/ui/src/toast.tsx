"use client";

import { Toaster as Sonner, type ToasterProps } from "sonner";

export { toast } from "sonner";

/** Render once near the root, then call `toast(...)` from anywhere. */
export function Toaster(props: ToasterProps) {
  return (
    <Sonner
      toastOptions={{
        style: { background: "var(--panel)", color: "var(--text)", border: "1px solid var(--border)" },
      }}
      {...props}
    />
  );
}
