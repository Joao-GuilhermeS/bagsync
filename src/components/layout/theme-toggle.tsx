"use client";

import {useSyncExternalStore} from "react";

const isDark=()=>document.documentElement.classList.contains("dark");
const serverTheme=()=>false;
function subscribe(listener:()=>void) {
  const root=document.documentElement;
  const media=window.matchMedia("(prefers-color-scheme: dark)");
  const sync=()=>{
    let preference:string|null=null;
    try {preference=localStorage.getItem("theme");} catch {}
    root.classList.toggle("dark",preference==="dark"||(preference!=="light"&&media.matches));
  };
  const storage=(event:StorageEvent)=>{if(event.key==="theme"||event.key===null)sync();};
  const observer=new MutationObserver(listener);
  observer.observe(root,{attributes:true,attributeFilter:["class"]});
  media.addEventListener("change",sync);
  window.addEventListener("storage",storage);
  return ()=>{observer.disconnect();media.removeEventListener("change",sync);window.removeEventListener("storage",storage);};
}

export function ThemeToggle() {
  const dark=useSyncExternalStore(subscribe,isDark,serverTheme);
  return <button type="button" className="btn-secondary size-11 shrink-0 p-0" aria-label="Tema escuro" aria-pressed={dark} title={dark?"Usar tema claro":"Usar tema escuro"} onClick={()=>{
    const next=!isDark();
    document.documentElement.classList.toggle("dark",next);
    try {localStorage.setItem("theme",next?"dark":"light");} catch { /* Theme still works when storage is unavailable. */ }
  }}><svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{dark?<><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/></>:<path d="M20.5 13A8.5 8.5 0 0 1 11 3.5 8.5 8.5 0 1 0 20.5 13Z"/>}</svg></button>;
}
