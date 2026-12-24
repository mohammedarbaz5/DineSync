import {useState,useEffect,type ReactNode} from 'react'
import {Link} from 'react-router-dom'
import * as Dialog from '@radix-ui/react-dialog'
import {X,ArrowRight,Minus,Plus,LogOut,WifiOff,Radio} from 'lucide-react'
import {io} from 'socket.io-client'
import {toast} from 'sonner'
import {request,useAuth,refresh,client,useAction} from '../../services/api'
export function Brand(){return <Link className="brand" to="/"><img src="/logo.svg" alt=""/>Dine<span>Sync</span></Link>}
export function Modal({title,close,children,wide=false}:{title:string;close:()=>void;children:ReactNode;wide?:boolean}){
 return <Dialog.Root open onOpenChange={open=>!open&&close()}><Dialog.Portal><Dialog.Overlay className="overlay"/><Dialog.Content aria-describedby={undefined} className={'modal '+(wide?'wide':'')}><div className="modalHead"><Dialog.Title>{title}</Dialog.Title><Dialog.Close className="icon" aria-label="Close"><X/></Dialog.Close></div>{children}</Dialog.Content></Dialog.Portal></Dialog.Root>
}
export function Confirm({label,question,onConfirm,reason=false,disabled=false,style='primary'}:{label:string;question:string;onConfirm:(reason:string)=>Promise<unknown>;reason?:boolean;disabled?:boolean;style?:string}){
 const [show,set]=useState(false),[note,write]=useState('')
 const {run,busy}=useAction()
 return <><button className={style} disabled={disabled||busy} onClick={()=>set(true)}>{label}</button>{show&&<Modal title={label} close={()=>set(false)}><div className="stack"><p>{question}</p>{reason&&<label>Reason<input value={note} maxLength={200} onChange={e=>write(e.target.value)}/></label>}<button className="primary" disabled={busy||reason&&!note.trim()} onClick={()=>run(async()=>{await onConfirm(note);set(false)})}>Confirm <ArrowRight/></button></div></Modal>}</>
}
export function Stepper({qty,set}:{qty:number;set:(n:number)=>void}){
 return <div className="stepper"><button aria-label="Decrease quantity" disabled={qty===1} onClick={()=>set(qty-1)}><Minus/></button><b>{qty}</b><button aria-label="Increase quantity" disabled={qty>=30} onClick={()=>set(qty+1)}><Plus/></button></div>
}
export function Empty({children}:{children:ReactNode}){return <div className="empty">{children}</div>}
export function Loading({error}:{error?:Error|null}){return error?<Empty>{error.message}<button onClick={refresh}>Retry</button></Empty>:<div role="status" aria-label="Loading" className="skeleton"/>}
export function Live(){
 const user=useAuth(s=>s.user),[live,set]=useState(false)
 useEffect(()=>{
 if(!user)return
 const socket=io({auth:{access:user.access}})
 const ping=()=>{set(true);refresh()}
 socket.on('connect',ping)
 socket.on('disconnect',reason=>{set(false);if(reason==='io server disconnect')void request('/auth/me').then(()=>socket.connect()).catch(()=>refresh())})
 socket.on('connect_error',()=>{set(false);void request('/auth/me').catch(()=>refresh())})
 const seen=new Set<string>()
 socket.on('change',({event,eventId})=>{
 if(seen.has(eventId))return
 if(seen.size>500)seen.clear()
 seen.add(eventId)
 if(event==='session:closed'&&user.actor.role==='GUEST'){toast.info('Your visit has ended.');useAuth.getState().set(null)}
 if(event==='order:ready')toast.success('Food is ready for service.')
 if(event==='order:served'&&user.actor.role==='GUEST')toast.success('Order served. Enjoy!')
 if(event==='menu:availabilityChanged')toast.info('Dish availability changed.')
 if(event==='assistance:created'&&user.actor.role==='WAITER')toast.info('New assistance request')
 refresh()
 })
 return ()=>{socket.removeAllListeners();socket.disconnect()}
 },[user])
 return <span className={'live '+(live?'':'offline')}>{live?<Radio/>:<WifiOff/>}{live?'Live':'Reconnecting'}</span>
}
export function Logout(){
 const {run,busy}=useAction()
 return <button disabled={busy} className="icon" aria-label="Sign out" onClick={()=>run(async()=>{await request('/auth/logout','POST');useAuth.getState().set(null);client.clear();location.assign('/')})}><LogOut/></button>
}
export function useClock(){
 const [now,set]=useState(Date.now)
 useEffect(()=>{const timer=setInterval(()=>set(Date.now()),15000);return ()=>clearInterval(timer)},[])
 return (at:string)=>Math.max(0,Math.floor((now-Date.parse(at))/60000))
}
