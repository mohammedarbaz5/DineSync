import {useState} from 'react'
import {UsersRound,BellRing} from 'lucide-react'
import type {Floor} from '../types'
import {useData,useAction,request,money} from '../services/api'
import {Loading,Brand,Live,Logout,Modal,Confirm,useClock} from '../components/common/UI'
import {Lines,advance} from '../components/common/Order'
import {pay,Summary} from '../components/customer/Billing'
import '../styles/dashboard.css'
const active=(t:Floor)=>t.bill?.orders.filter(o=>!['SERVED','REJECTED','CANCELLED'].includes(o.status))||[]
function status(t:Floor){
 if(!t.active)return ['Disabled','red']
 if(t.dirty)return ['Cleaning required','red']
 if(!t.session)return ['Available','green']
 if(t.calls.some(c=>c.kind==='Bill request'))return ['Bill requested','red']
 if(t.calls.length)return ['Assistance requested','red']
 if(active(t).some(o=>o.status==='READY'))return ['Food ready','green']
 if(active(t).length)return ['Order pending','']
 return ['Occupied','blue']
}
function Details({t,close}:{t:Floor;close:()=>void}){
 const {run,busy}=useAction()
 const s=t.session
 return <Modal title={'Table '+t.number} close={close}><div className="stack">
 {t.dirty?<button disabled={busy} className="primary" onClick={()=>run(async()=>{await request('/tables/'+t._id+'/clean','POST');close()})}>Mark cleaned</button>:!s?<p>{status(t)[0]}</p>:<>
 <p>{s.participants.map(x=>x.name).join(', ')} · {s.cart} cart lines</p>
 {t.calls.map(c=><div key={c._id} className="panel stack"><h3>{c.kind}</h3><p>{c.message}</p><button className="secondary" disabled={busy} onClick={()=>run(()=>request('/assistance/'+c._id+'/status','PATCH',{status:c.status==='PENDING'?'ACKNOWLEDGED':'COMPLETED'}))}>{c.status==='PENDING'?'Acknowledge':'Complete request'}</button></div>)}
 {active(t).map(o=><div key={o.id} className="panel stack"><code>{o.number} · {o.status}</code><Lines o={o}/>{o.status==='READY'&&<button disabled={busy} className="primary" onClick={()=>run(()=>advance(o,'SERVED'))}>Mark served</button>}</div>)}
 {t.bill&&<><Summary bill={t.bill}/>{!active(t).length&&t.bill.shares.filter(x=>x.amount>x.paid).map(x=><Confirm key={x.owner} label={'Cash · '+x.name+' · '+money(x.amount-x.paid)} question="Record this entire outstanding share as simulated cash received?" onConfirm={()=>pay(s.id,x.owner,x.amount-x.paid,'CASH')}/>)}</>}
 <Confirm label="Close table" style="secondary danger" question="End this visit and revoke all participant access?" onConfirm={async()=>{await request('/sessions/'+s.id+'/close','POST');close()}}/></>}</div></Modal>
}
export default function Waiter(){
 const floor=useData<Floor[]>('/floor'),age=useClock()
 const [selected,set]=useState(''),[filter,pick]=useState('All tables')
 const current=floor.data?.find(t=>t._id===selected)
 return <main className="workspace stack"><header className="spread"><Brand/><div className="row"><Live/><Logout/></div></header><div className="spread"><h1>Floor plan</h1><span className="badge"><BellRing/>{floor.data?.reduce((n,t)=>n+t.calls.length,0)} open calls</span></div>
 <div className="chips">{['All tables','Assistance','Ready to serve','Cleaning'].map(x=><button key={x} className={x===filter?'primary':'secondary'} onClick={()=>pick(x)}>{x}</button>)}</div>
 {!floor.data?<Loading error={floor.error}/>:<div className="cards">{floor.data.filter(t=>filter==='All tables'||filter==='Assistance'&&t.calls.length||filter==='Ready to serve'&&active(t).some(o=>o.status==='READY')||filter==='Cleaning'&&t.dirty).map(t=>{
 const [label,color]=status(t)
 return <button key={t._id} className="panel stack tableCard" onClick={()=>set(t._id)}><div className="spread"><h2>Table {t.number}</h2><span className="row tight"><UsersRound/>{t.session?.participants.filter(p=>!p.left).length||0}/{t.capacity}</span></div><div className="row"><span className={'badge '+color}>{label}</span>{t.calls.length>0&&<BellRing/>}</div><div className="spread"><p>{active(t).length} active · {t.session?age(t.session.createdAt):0} min</p><b>{money(t.bill?.total||0)}</b></div>{active(t).some(o=>o.status==='READY')&&<b className="positive">Ready to serve</b>}</button>})}</div>}
 {current&&<Details t={current} close={()=>set('')}/>}</main>
}
