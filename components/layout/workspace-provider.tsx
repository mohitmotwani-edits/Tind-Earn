'use client';
import { createContext,useContext,useEffect,useState,useCallback,useRef } from 'react';
import type { ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import type { AppData } from '@/types/app';
import { Toast,Button } from '../ui/primitives';
export async function api<T=Record<string,unknown>>(path:string,body:unknown={}):Promise<T>{const form=body instanceof FormData;const response=await fetch('/api/'+path,{method:'POST',headers:{'x-tindearn-client':'web',...(!form?{'Content-Type':'application/json'}:{})},body:form?body:JSON.stringify(body)});const result=await response.json();if(!response.ok)throw new Error(result.error||'Unable to complete request');return result as T;}
type Workspace={data:AppData|null;error:string;busy:boolean;reload:(force?:boolean)=>Promise<void>;act:<T=Record<string,unknown>>(path:string,body?:unknown,message?:string)=>Promise<T|undefined>;toast:(text:string,error?:boolean)=>void};
const Context=createContext<Workspace|null>(null);
export function WorkspaceProvider({children}:{children:ReactNode}){
  const router=useRouter();
  const [data,setData]=useState<AppData|null>(null),[error,setError]=useState(''),[pending,setPending]=useState(0),[message,setMessage]=useState<{text:string;error:boolean}|null>(null);
  const timer=useRef<ReturnType<typeof setTimeout>|null>(null),loading=useRef<Promise<void>|null>(null);
  const toast=useCallback((text:string,error=false)=>{if(timer.current)clearTimeout(timer.current);setMessage({text,error});timer.current=setTimeout(()=>setMessage(null),5000);},[]);
  const reload=useCallback(async(force=false)=>{
    if(loading.current){if(!force)return loading.current;await loading.current;}
    const request=(async()=>{try{const r=await fetch('/api/state',{cache:'no-store'});if(r.status===401){router.replace('/login');router.refresh();return;}if(!r.headers.get('content-type')?.includes('application/json'))throw new Error('The server could not respond. Please retry.');const d=await r.json();if(!r.ok)throw new Error(d.error);setData(d);setError('');}catch(e){setError(e instanceof Error?e.message:'Unable to load workspace');}})();
    loading.current=request;try{await request;}finally{if(loading.current===request)loading.current=null;}
  },[router]);
  useEffect(()=>{void reload();const interval=setInterval(()=>{if(document.visibilityState==='visible')void reload();},6000);return()=>{clearInterval(interval);if(timer.current)clearTimeout(timer.current);};},[reload]);
  const act=useCallback(async<T,>(path:string,body:unknown={},message='Changes saved')=>{setPending(n=>n+1);try{const result=await api<T>(path,body);await reload(true);if(message)toast(message);return result;}catch(e){toast(e instanceof Error?e.message:'Request failed',true);return undefined;}finally{setPending(n=>n-1);}},[reload,toast]);
  return <Context.Provider value={{data,error,busy:pending>0,reload,act,toast}}>{error&&data&&<div className="connection-banner" role="alert">{error} <Button variant="ghost" onClick={()=>void reload()}>Reconnect</Button></div>}{children}{message&&<Toast {...message}/>}</Context.Provider>;
}
export function useWorkspace(){const value=useContext(Context);if(!value)throw new Error('Workspace provider missing');return value;}
