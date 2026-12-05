"use client";

import * as SliderPrimitive from "@radix-ui/react-slider";
import { cn } from "@/lib/utils";

export function Slider({ className, value, min = 0, max = 100, ...props }: SliderPrimitive.SliderProps) {
  const current = value?.[0] ?? min;
  const spansZero = min < 0 && max > 0;
  const span = max - min || 1;
  const origin = ((0 - min) / span) * 100;
  const thumb = ((current - min) / span) * 100;
  const fromCenter = spansZero
    ? { left: `${Math.min(origin, thumb)}%`, width: `${Math.abs(thumb - origin)}%` }
    : null;
  return (
    <SliderPrimitive.Root
      className={cn("relative flex h-6 w-full touch-none items-center select-none", className)}
      value={value}
      min={min}
      max={max}
      {...props}
    >
      <SliderPrimitive.Track className="relative h-px grow bg-border">
        {fromCenter ? (
          <span className="absolute h-full bg-accent" style={fromCenter} />
        ) : (
          <SliderPrimitive.Range className="absolute h-full bg-accent" />
        )}
      </SliderPrimitive.Track>
      <SliderPrimitive.Thumb
        className="block size-3.5 rounded-full border border-border-strong bg-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
        aria-label={props["aria-label"]}
      />
    </SliderPrimitive.Root>
  );
}
