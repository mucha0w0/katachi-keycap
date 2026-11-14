"use client";

import * as SelectPrimitive from "@radix-ui/react-select";
import { Check, ChevronDown } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Select({
  value,
  onValueChange,
  children,
}: {
  value: string;
  onValueChange: (value: string) => void;
  children: ReactNode;
}) {
  return (
    <SelectPrimitive.Root value={value} onValueChange={onValueChange}>
      {children}
    </SelectPrimitive.Root>
  );
}

export function SelectTrigger({ label, className }: { label: string; className?: string }) {
  return (
    <SelectPrimitive.Trigger
      className={cn(
        "flex min-h-10 w-full items-center justify-between gap-3 rounded-xl border border-[#3a342c] bg-[#141311] px-3 py-2 text-left text-sm text-[#f4efe6] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#ff4d1c]",
        className,
      )}
      aria-label={label}
    >
      <SelectPrimitive.Value />
      <SelectPrimitive.Icon>
        <ChevronDown className="size-4 text-[#a89b8c]" />
      </SelectPrimitive.Icon>
    </SelectPrimitive.Trigger>
  );
}

export function SelectContent({ children }: { children: ReactNode }) {
  return (
    <SelectPrimitive.Portal>
      <SelectPrimitive.Content
        className="z-50 max-h-[min(70vh,36rem)] overflow-hidden rounded-xl border border-[#3a342c] bg-[#1c1a16] text-[#f4efe6] shadow-2xl"
        position="popper"
        sideOffset={6}
      >
        <SelectPrimitive.Viewport className="max-h-[min(70vh,36rem)] overflow-y-auto p-1">
          {children}
        </SelectPrimitive.Viewport>
      </SelectPrimitive.Content>
    </SelectPrimitive.Portal>
  );
}

export function SelectGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <SelectPrimitive.Group>
      <SelectPrimitive.Label className="px-3 pt-2 pb-1 text-[10px] tracking-[0.18em] text-[#8d8274]">
        {label}
      </SelectPrimitive.Label>
      {children}
    </SelectPrimitive.Group>
  );
}

export function SelectItem({ value, children }: { value: string; children: ReactNode }) {
  return (
    <SelectPrimitive.Item
      value={value}
      className="relative flex cursor-pointer items-center rounded-lg py-2 pr-8 pl-3 text-sm outline-none data-[highlighted]:bg-[#2a251f]"
    >
      <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
      <SelectPrimitive.ItemIndicator className="absolute right-2">
        <Check className="size-4 text-[#ff4d1c]" />
      </SelectPrimitive.ItemIndicator>
    </SelectPrimitive.Item>
  );
}
