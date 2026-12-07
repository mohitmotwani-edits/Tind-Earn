'use client';
import { useEffect,useRef,useId,Children,isValidElement,cloneElement } from 'react';
import { X,LoaderCircle,Inbox,CheckCircle2,AlertTriangle } from 'lucide-react';
import type { ReactNode,ButtonHTMLAttributes } from 'react';
import clsx from 'clsx';
export function Button({children,variant='gold',busy=false,className,...props}:ButtonHTMLAttributes<HTMLButtonElement>&{variant?:'gold'|'ghost'|'danger'|'green';busy?:boolean}) {return <button {...props} disabled={props.disabled||busy} className={clsx('button',variant,className)}>{busy?<LoaderCircle size={17} className="spin"/>:null}{children}</button>;}
export function Badge({children,tone='muted'}:{children:ReactNode;tone?:string}){return <span className={'badge '+tone}>{children}</span>;}
export function Panel({children,className=''}:{children:ReactNode;className?:string}){return <section className={'panel '+className}>{children}</section>;}
export function Empty({title,body,children}:{title:string;body:string;children?:ReactNode}){return <div className="empty"><Inbox size={34}/><h3>{title}</h3><p>{body}</p>{children}</div>;}
export function Metric({label,value,hint,icon}:{label:string;value:ReactNode;hint?:string;icon?:ReactNode}){return <div className="metric"><div className="metric-top"><span>{label}</span>{icon}</div><strong>{value}</strong>{hint&&<small>{hint}</small>}</div>;}
export function Field({label,children,hint}:{label:string;children:ReactNode;hint?:string}){
  const hintId=useId();
  const labelControl=(child:ReactNode):ReactNode=>{
    if(!isValidElement<{children?:ReactNode;'aria-label'?:string;'aria-describedby'?:string}>(child))return child;
    if(typeof child.type==='string'&&['input','select','textarea'].includes(child.type))return cloneElement(child,{'aria-label':child.props['aria-label']||label,...(hint?{'aria-describedby':hintId}:{})});
    return child.props.children?cloneElement(child,{children:Children.map(child.props.children,labelControl)}):child;
  };
  return <label className="field"><span>{label}</span>{Children.map(children,labelControl)}{hint&&<small id={hintId}>{hint}</small>}</label>;
}
export function Modal({title,children,onClose}:{title:string;children:ReactNode;onClose:()=>void}){const ref=useRef<HTMLDialogElement>(null);useEffect(()=>{const dialog=ref.current;dialog?.showModal();return()=>dialog?.close();},[]);return <dialog ref={ref} className="modal" onCancel={e=>{e.preventDefault();onClose();}} aria-labelledby="dialog-title" onClick={e=>{if(e.target===ref.current)onClose();}}><div className="modal-heading"><h2 id="dialog-title">{title}</h2><button className="icon-button" aria-label="Close dialog" onClick={onClose}><X size={20}/></button></div>{children}</dialog>;}
export function Toast({text,error=false}:{text:string;error?:boolean}){return <div className={'toast '+(error?'error':'')} role={error?'alert':'status'}>{error?<AlertTriangle size={20}/>:<CheckCircle2 size={20}/>}<span>{text}</span></div>;}
export function Skeleton(){return <div className="skeleton-wrap" aria-label="Loading your workspace" role="status"><div className="skeleton title"/><div className="metrics">{[1,2,3,4].map(i=><div className="skeleton metric" key={i}/>)}</div><div className="skeleton large"/></div>;}
export function PageHeading({eyebrow,title,description,children}:{eyebrow?:string;title:string;description?:string;children?:ReactNode}){return <div className="page-heading"><div>{eyebrow&&<div className="eyebrow">{eyebrow}</div>}<h1>{title}</h1>{description&&<p>{description}</p>}</div>{children&&<div className="heading-actions">{children}</div>}</div>;}
