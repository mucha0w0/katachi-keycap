"use client";

import * as SliderPrimitive from "@radix-ui/react-slider";
import { cn } from "@/lib/utils";

export function Slider({
  className,
  ...props
}: SliderPrimitive.SliderProps) {
  return (
    <SliderPrimitive.Root
      className={cn("relative flex h-6 w-full touch-none items-center select-none", className)}
      {...props}
    >
      <SliderPrimitive.Track className="relative h-[3px] grow rounded-full bg-[#3a342c]">
        <SliderPrimitive.Range className="absolute h-full rounded-full bg-[#ff4d1c]" />
      </SliderPrimitive.Track>
      <SliderPrimitive.Thumb
        className="block size-4 rounded-full border border-[#ffb088] bg-[#f4efe6] shadow-[0_0_0_4px_rgba(255,77,28,0.12)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#ff4d1c]"
        aria-label={props["aria-label"]}
      />
    </SliderPrimitive.Root>
  );
}
