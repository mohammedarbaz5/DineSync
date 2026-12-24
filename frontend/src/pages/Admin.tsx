import {useState} from 'react'
import {PanelLeft,SunMoon,Bell,ChartColumn,BookOpen,Tags,LayoutGrid,Users,MessageSquare,ReceiptText,Settings} from 'lucide-react'
import {Live,Logout,Loading,Brand,Modal} from '../components/common/UI'
import {useAuth,useData} from '../services/api'
import {Insights,Reviews,History} from '../components/admin/Insights'
import {Manage} from '../components/admin/Manage'
import type {Catalog,Call} from '../types'
import '../styles/dashboard.css'
const tabs={Overview:ChartColumn,Orders:ReceiptText,Menu:BookOpen,Categories:Tags,Tables:LayoutGrid,Staff:Users,Feedback:MessageSquare,Settings}
function day(date:Date,zone:string){return date.toLocaleDateString('sv-SE',{timeZone:zone})}
function midnight(date:string,zone:string,offset=0){
 const instant=new Date(Date.parse(date)+offset*86400000)
 const local=instant.toLocaleString('sv-SE',{timeZone:zone}).replace(' ','T')+'Z'
 return new Date(+instant*2-Date.parse(local)).toISOString()
}
export default function Admin(){
 const [tab,go]=useState('Overview'),[dark,theme]=useState(false),[fold,collapse]=useState(false),[notifications,open]=useState(false),[table,select]=useState(''),[period,set]=useState('Last 7 days'),[start,from]=useState(''),[end,until]=useState('')
 const menu=useData<Catalog>('/menu'),calls=useData<Call[]>('/assistance'),user=useAuth(s=>s.user!)
 const c=menu.data
 if(!c)return <Loading error={menu.error}/>
 const zone=c.settings.zone,ago=(n:number)=>day(new Date(Date.now()-n*86400000),zone)
 const first=period==='Custom'?start||ago(0):ago(period==='Yesterday'?1:period==='Today'?0:period==='Last 7 days'?6:29)
 const last=period==='Custom'?end||ago(0):ago(period==='Yesterday'?1:0)
 const range=new URLSearchParams({from:midnight(first,zone),until:midnight(last,zone,1),zone}).toString()
 function links(compact=false){return Object.entries(tabs).map(([name,Icon])=><button aria-label={name} key={name} className={name===tab?'chosen':''} onClick={()=>{select('');go(name)}}><Icon/>{!compact&&name}</button>)}
 return <div className={'admin '+(dark?'dark ':'')+(fold?'fold':'')}><aside><div>{fold?<img src="/logo.svg" width="42" alt="DineSync"/>:<Brand/>}{links(fold)}</div></aside>
 <main className="stack"><header className="spread"><div className="row"><button className="icon collapseBtn" aria-label="Toggle sidebar" onClick={()=>collapse(!fold)}><PanelLeft/></button><h3>{c.settings.name}</h3><Live/></div>
 <div className="row tight"><small>{user.actor.name} · Admin</small><button className="icon" aria-label="Theme" onClick={()=>theme(!dark)}><SunMoon/></button><button className="icon" aria-label="Notifications" onClick={()=>open(true)}><Bell/>{calls.data?.length}</button><Logout/></div></header>
 <nav className="chips">{links()}</nav>
 <div className="spread"><h1>{tab}</h1>{['Overview','Orders','Feedback'].includes(tab)&&<div className="date"><select aria-label="Date range" value={period} onChange={e=>set(e.target.value)}>{['Today','Yesterday','Last 7 days','Last 30 days','Custom'].map(p=><option key={p}>{p}</option>)}</select>{period==='Custom'&&<><input type="date" aria-label="From" value={start} onChange={e=>from(e.target.value)}/><input type="date" aria-label="Through" value={end} onChange={e=>until(e.target.value)}/></>}</div>}</div>
 {tab==='Overview'?<Insights range={range}/>:tab==='Orders'?<History key={range} range={range} initial={table}/>:tab==='Feedback'?<Reviews range={range} c={c}/>:<Manage c={c} key={tab} tab={tab} history={n=>{select(n);set('Last 30 days');go('Orders')}}/>}
 {notifications&&<Modal title="Open service calls" close={()=>open(false)}>{calls.data?.length?calls.data.map(c=><p key={c._id}>{c.kind} · {c.status} {c.message}</p>):'No calls'}</Modal>}</main></div>
}
