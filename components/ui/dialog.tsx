"use client";
import { useEffect, useRef } from "react";
import { X } from "lucide-react";
export function Dialog({title,children,onClose}:{title:string;children:React.ReactNode;onClose:()=>void}) {
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{const el=ref.current; el?.showModal(); return ()=>el?.close();},[]);
  return <dialog ref={ref} className="dialog" onCancel={onClose} onClick={e=>{if(e.target===e.currentTarget) onClose();}}>
    <div className="dialog-inner"><header><h2>{title}</h2><button className="icon-button" aria-label="Close" onClick={onClose}><X size={18}/></button></header>{children}</div>
  </dialog>;
}
