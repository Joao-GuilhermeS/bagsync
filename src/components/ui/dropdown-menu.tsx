"use client";

import {useId, useRef, type ReactNode} from "react";

export function DropdownMenu({label, children}: {label: string; children: ReactNode}) {
 const id = useId();
 const content = useRef<HTMLDivElement>(null);
 return <>
  <button type="button" aria-label={label} popoverTarget={id}
   className="btn-secondary size-11 p-0"
   onClick={event => {
    const rect = event.currentTarget.getBoundingClientRect();
    const panel = content.current;
    if (!panel) return;
    panel.style.right = `${Math.max(8, window.innerWidth - rect.right)}px`;
    if (window.innerHeight - rect.bottom < 220) {
     panel.style.top = "auto";
     panel.style.bottom = `${window.innerHeight - rect.top + 4}px`;
    } else {
     panel.style.bottom = "auto";
     panel.style.top = `${rect.bottom + 4}px`;
    }
   }}>
   <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="currentColor">
    <circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/>
   </svg>
  </button>
  <div id={id} ref={content} popover="auto" role="group" aria-label={label}
   className="fixed inset-auto m-0 max-h-[45dvh] w-64 max-w-[calc(100vw-1rem)] overflow-auto rounded-xl border bg-surface p-1 text-foreground shadow-lg"
   onClick={event => {
    if (event.target instanceof Element && event.target.closest("a")) content.current?.hidePopover();
   }}>
   {children}
  </div>
 </>;
}
