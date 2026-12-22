"use client";

import { DropdownMenu as Primitive } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "./cn";

export const Dropdown = Primitive.Root;
export const DropdownTrigger = Primitive.Trigger;

export function DropdownContent({ className, ...props }: ComponentProps<typeof Primitive.Content>) {
  return (
    <Primitive.Portal>
      <Primitive.Content
        sideOffset={4}
        className={cn("z-50 min-w-40 rounded-md border border-border bg-panel p-1 text-text shadow-lg", className)}
        {...props}
      />
    </Primitive.Portal>
  );
}

export function DropdownItem({ className, ...props }: ComponentProps<typeof Primitive.Item>) {
  return (
    <Primitive.Item
      className={cn(
        "cursor-pointer rounded px-2 py-1.5 text-sm outline-none select-none data-[highlighted]:bg-border data-[disabled]:opacity-50",
        className,
      )}
      {...props}
    />
  );
}
