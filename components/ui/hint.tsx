"use client";

import { useEffect, useId, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";

const subscribers = new Set<(id: string) => void>();

function placeHint(button: HTMLElement): CSSProperties | null {
  const rect = button.getBoundingClientRect();
  let parent = button.parentElement;
  while (parent) {
    const overflow = getComputedStyle(parent).overflowY;
    if (overflow === "auto" || overflow === "scroll") {
      const box = parent.getBoundingClientRect();
      if (rect.bottom < box.top + 4 || rect.top > box.bottom - 4) return null;
    }
    parent = parent.parentElement;
  }
  if (rect.bottom < 0 || rect.top > window.innerHeight) return null;

  const width = 248;
  const margin = 8;
  const left = Math.min(Math.max(margin, rect.left), window.innerWidth - width - margin);
  const spaceBelow = window.innerHeight - rect.bottom - margin;
  const spaceAbove = rect.top - margin;
  if (spaceBelow >= 72 || spaceBelow >= spaceAbove) {
    return {
      top: rect.bottom + 6,
      left,
      width,
      maxHeight: Math.max(48, spaceBelow - 6),
    };
  }
  return {
    bottom: window.innerHeight - rect.top + 6,
    left,
    width,
    maxHeight: Math.max(48, spaceAbove - 6),
  };
}

export function Hint({ label, text }: { label: string; text: string }) {
  const id = useId();
  const tipId = `${id}-tip`;
  const buttonRef = useRef<HTMLButtonElement>(null);
  const tipRef = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const [style, setStyle] = useState<CSSProperties | null>(null);

  useEffect(() => {
    if (!open) return;
    const notify = (other: string) => {
      if (other !== id) setOpen(false);
    };
    subscribers.add(notify);
    subscribers.forEach((fn) => fn(id));
    return () => {
      subscribers.delete(notify);
    };
  }, [open, id]);

  useEffect(() => {
    if (!open) return;
    const update = () => {
      const button = buttonRef.current;
      if (!button) return;
      const next = placeHint(button);
      if (!next) {
        setOpen(false);
        return;
      }
      setStyle(next);
    };
    update();
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (buttonRef.current?.contains(target)) return;
      if (tipRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [open]);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className="inline-grid size-5 shrink-0 place-items-center rounded-sm border border-border text-[10px] leading-none text-muted hover:border-border-strong hover:bg-hover hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
        aria-label={label}
        aria-expanded={open}
        aria-controls={tipId}
        aria-describedby={open ? tipId : undefined}
        onClick={() => setOpen((value) => !value)}
      >
        ?
      </button>
      {open && style
        ? createPortal(
            <span
              ref={tipRef}
              id={tipId}
              role="tooltip"
              style={style}
              className="fixed z-[70] overflow-y-auto rounded-md border border-border bg-elevated px-2 py-1.5 text-left text-[11px] leading-snug text-foreground shadow-md"
            >
              {text}
            </span>,
            document.body,
          )
        : null}
    </>
  );
}
