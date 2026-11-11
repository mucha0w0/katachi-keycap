"use client";

import * as SeparatorPrimitive from "@radix-ui/react-separator";
import { cn } from "@/lib/utils";

export function Separator({ className }: { className?: string }) {
  return (
    <SeparatorPrimitive.Root
      decorative
      className={cn("h-px w-full bg-[#343028]", className)}
    />
  );
}
