import {useEffect,useRef,useState} from 'react'
import {Maximize,Volume2,VolumeX} from 'lucide-react'
import {toast} from 'sonner'
import {Live,Logout,Confirm,Modal,Loading,Brand,Empty,useClock} from '../components/common/UI'
import {Tracker,Lines,advance,stages} from '../components/common/Order'
import {time,useAction,useData} from '../services/api'
import type {Order,Catalog} from '../types'
import '../styles/dashboard.css'
const titles=['New orders','Accepted','Preparing','Ready','Completed']
function Ticket({o,age,late}:{o:Order;age:number;late:boolean}){
 const [open,set]=useState(false),{busy,run}=useAction()
 const i=stages.indexOf(o.status)
 return <article className={'panel stack ticket '+(late?'late':'')}><div className="spread"><h3>Table {o.table}</h3><span className={'badge '+(late?'red':'')}>{late?'Overdue · ':''}{age} min</span></div><div className="spread"><code>{o.number}</code><small>{time(o.createdAt)}</small></div><hr/>
 <Lines o={o}/><button className="secondary" onClick={()=>set(true)}>Details</button>
 {i>=0&&i<3&&<button disabled={busy} className="primary" onClick={()=>run(()=>advance(o,stages[i+1]))}>{['Accept order','Start preparation','Mark ready'][i]}</button>}
 {i===0&&<Confirm label="Reject order" style="danger" question="Why is the kitchen rejecting this order?" reason onConfirm={reason=>advance(o,'REJECTED',reason)}/>}
 {open&&<Modal title="Ticket history" close={()=>set(false)}><Tracker o={o}/></Modal>}</article>
}
export default function Kitchen(){
 const [status,set]=useState('ACTIVE'),[table,filter]=useState(''),[search,find]=useState(''),[old,sort]=useState(true),[sound,toggle]=useState(false)
 const orders=useData<Order[]>('/orders?size=500&status='+(status==='SERVED'?status:'ACTIVE')),menu=useData<Catalog>('/menu')
 const age=useClock(),audio=useRef<AudioContext|null>(null),prior=useRef<Set<string>|null>(null)
 useEffect(()=>{
 const current=orders.data
 if(!current||status==='SERVED')return
 if(sound&&prior.current&&current.some(o=>o.status==='PLACED'&&!prior.current?.has(o.id))&&audio.current&&menu.data?.settings.notifications){
 const a=audio.current,tone=a.createOscillator(),gain=a.createGain();tone.connect(gain);gain.connect(a.destination);gain.gain.value=.12;tone.frequency.value=720;tone.start();tone.stop(a.currentTime+.3)
 }
 prior.current=new Set(current.map(o=>o.id))
 },[orders.data,status,sound,menu.data])
 const list=(orders.data||[]).filter(o=>o.table.includes(table)&&o.number.toLowerCase().includes(search.toLowerCase()))
 if(old)list.reverse()
 return <main className="dark workspace stack"><header className="spread"><div className="row"><Brand/><h2>Kitchen</h2><Live/></div><div className="row"><button className="icon" aria-label="Notification sound" aria-pressed={sound} onClick={()=>{audio.current??=new AudioContext();void audio.current.resume();toggle(!sound)}}>{sound?<Volume2/>:<VolumeX/>}</button><button className="icon" aria-label="Fullscreen" onClick={()=>void (document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()).catch(()=>toast.error('Fullscreen unavailable'))}><Maximize/></button><Logout/></div></header>
 <div className="controls"><input placeholder="Search order ID" aria-label="Order ID" value={search} onChange={e=>find(e.target.value)}/><input placeholder="Table" aria-label="Table" value={table} onChange={e=>filter(e.target.value)}/><select aria-label="Status" value={status} onChange={e=>set(e.target.value)}><option value="ACTIVE">Active tickets</option>{stages.map((s,i)=><option key={s} value={s}>{titles[i]}</option>)}</select><button className="secondary" onClick={()=>sort(!old)}>{old?'Oldest first':'Newest first'}</button></div>
 {orders.error||!orders.data?<Loading error={orders.error}/>:<div className="board">{stages.map((s,i)=>(status===s||status==='ACTIVE'&&i<4)&&<section className="stack" key={s}><div className="spread"><h3>{titles[i]}</h3><span className="badge">{list.filter(o=>o.status===s).length}</span></div>
 {list.filter(o=>o.status===s).map(o=><Ticket key={o.id} o={o} age={age(o.createdAt)} late={i<4&&age(o.createdAt)>(menu.data?.settings.overdue||20)}/>)}{!list.some(o=>o.status===s)&&<Empty>No tickets</Empty>}</section>)}</div>}</main>
}
