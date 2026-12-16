"use client";

import {createContext, useId, useRef, type ReactNode} from "react";

export const RowMenuContext = createContext<(() => void) | null>(null);
export const menuItemClass = "flex min-h-11 w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-foreground hover:bg-surface-hover";

export function DropdownMenu({label, children}: {label: string; children: ReactNode}) {
 const id = useId();
 const trigger = useRef<HTMLButtonElement>(null);
 const content = useRef<HTMLDivElement>(null);
 function close() {
  content.current?.hidePopover();
  trigger.current?.focus({preventScroll: true});
 }

 return <>
  <button ref={trigger} type="button" aria-label={label} popoverTarget={id}
   className="btn-secondary size-11 p-0"
   onClick={event => {
    const panel = content.current;
    if (!panel) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const below = window.innerHeight - rect.bottom - 12;
    const above = rect.top - 12;
    const openUp = below < 236 && above > below;
    panel.style.right = `${Math.max(8, window.innerWidth - rect.right)}px`;
    panel.style.top = openUp ? "auto" : `${rect.bottom + 4}px`;
    panel.style.bottom = openUp ? `${window.innerHeight - rect.top + 4}px` : "auto";
    panel.style.maxHeight = `min(45dvh, ${Math.max(44, openUp ? above : below)}px)`;
   }}>
   <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="currentColor">
    <circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/>
   </svg>
  </button>
  <div id={id} ref={content} popover="auto" role="group" aria-label={label}
   className="fixed inset-auto m-0 w-64 max-w-[calc(100vw-1rem)] overflow-auto rounded-xl border bg-surface p-1 text-foreground shadow-lg"
   onClick={event => {
    if (event.target instanceof Element && event.target.closest("a")) close();
   }}>
   <RowMenuContext.Provider value={close}>{children}</RowMenuContext.Provider>
  </div>
 </>;
}
