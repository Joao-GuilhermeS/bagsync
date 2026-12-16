"use client";

import {useContext, useId, useRef, useSyncExternalStore, type ReactNode} from "react";
import {createPortal} from "react-dom";
import {Icon, type IconName} from "./icon";
import {menuItemClass, RowMenuContext} from "./dropdown-menu";

type Props = {
 title: string; description?: string; trigger: string; children: ReactNode;
 variant?: "primary" | "secondary" | "danger"; icon?: IconName; compactOnMobile?: boolean;
 triggerLabel?: string; onOpen?: () => void; onClose?: () => void;
};
const subscribe = () => () => {};
const getPortalRoot = () => document.body;
const serverPortalRoot = () => null;

export function FormDrawer({title, description, trigger, children, variant = "primary", icon, compactOnMobile = false, triggerLabel, onOpen, onClose}: Props) {
 const ref = useRef<HTMLDialogElement>(null);
 const id = useId();
 const closeMenu = useContext(RowMenuContext);
 const portalRoot = useSyncExternalStore(subscribe, getPortalRoot, serverPortalRoot);
 function open() {
  const dialog = ref.current;
  if (!dialog) return;
  closeMenu?.();
  dialog.showModal();
  dialog.querySelector<HTMLElement>('input:not([type="hidden"]):not(:disabled),select:not(:disabled),textarea:not(:disabled)')?.focus();
  onOpen?.();
 }
 const buttonClass = closeMenu ? `${menuItemClass} ${variant === "danger" ? "text-red-800" : ""}` :
  variant === "primary" ? "btn-primary" : variant === "danger" ? "btn-secondary text-red-800" : "btn-secondary";

 const drawer = <dialog ref={ref} onClose={onClose} aria-labelledby={id} aria-describedby={description ? `${id}-description` : undefined}
  className="dialog-panel text-left" onClick={event => { if (event.target === ref.current) ref.current.close(); }}>
  <div className="flex min-h-full flex-col">
   <header className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b bg-surface p-6">
    <div><h2 id={id} className="text-xl font-semibold">{title}</h2>
     {description && <p id={`${id}-description`} className="mt-2 text-sm leading-relaxed text-text-secondary">{description}</p>}
    </div>
    <button type="button" onClick={() => ref.current?.close()} aria-label="Fechar painel" className="btn-secondary size-11 shrink-0 p-0"><Icon name="close"/></button>
   </header>
   <div className="flex-1 p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
    <RowMenuContext.Provider value={null}>{children}</RowMenuContext.Provider>
   </div>
  </div>
 </dialog>;

 return <>
  <button type="button" onClick={open} aria-haspopup="dialog" aria-label={triggerLabel} className={buttonClass}>
   {(icon || (!closeMenu && variant === "primary")) && <Icon name={icon ?? "plus"} className="size-4 shrink-0"/>}
   <span className={compactOnMobile && !closeMenu ? "sr-only sm:not-sr-only" : ""}>{trigger}</span>
  </button>
  {closeMenu ? portalRoot && createPortal(drawer, portalRoot) : drawer}
 </>;
}
