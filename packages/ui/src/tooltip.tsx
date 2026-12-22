"use client";

import { Tooltip as Primitive } from "radix-ui";
import type { ReactNode } from "react";

/** The child must be focusable so keyboard users can reach the tooltip. */
export function Tooltip({ content, children }: { content: ReactNode; children: ReactNode }) {
  return (
    <Primitive.Provider delayDuration={300}>
      <Primitive.Root>
        <Primitive.Trigger asChild>{children}</Primitive.Trigger>
        <Primitive.Portal>
          <Primitive.Content
            sideOffset={4}
            className="z-50 rounded-md border border-border bg-panel px-2 py-1 text-xs text-text shadow-lg"
          >
            {content}
          </Primitive.Content>
        </Primitive.Portal>
      </Primitive.Root>
    </Primitive.Provider>
  );
}
