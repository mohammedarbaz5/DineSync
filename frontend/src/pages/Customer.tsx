import {useState} from 'react'
import {Utensils,ShoppingBag,ClipboardList,BellRing,ReceiptText} from 'lucide-react'
import {Menu} from '../components/customer/Menu'
import {Cart} from '../components/customer/Cart'
import {Billing} from '../components/customer/Billing'
import {Tracker} from '../components/common/Order'
import {Loading,Live,Empty,Modal} from '../components/common/UI'
import {useData,useAction,request,useAuth} from '../services/api'
import type {Session,Catalog,Order,Call,Bill} from '../types'
import '../styles/dashboard.css'
function Assistance(){
 const q=useData<Call[]>('/assistance'),{run,busy}=useAction(),actor=useAuth(s=>s.user!.actor)
 return <div className="narrow stack"><h2>Ask your waiter</h2><form className="panel stack" onSubmit={e=>{e.preventDefault();const body=Object.fromEntries(new FormData(e.currentTarget));run(()=>request('/assistance','POST',body),'Request sent')}}>
 <label>Request<select name="kind">{['Call waiter','Drinking water','Extra cutlery','Napkins','Additional plates','Table cleaning','Bill request','Other assistance'].map(k=><option key={k}>{k}</option>)}</select></label>
 <label>Optional message<input name="message" maxLength={240}/></label><button className="primary" disabled={busy}>Send request</button></form>
 {q.data?.map(c=><div key={c._id} className="panel spread"><strong>{c.kind}</strong><span className="badge">{c.status}</span>{actor.id===c.owner&&c.status==='PENDING'&&<button disabled={busy} onClick={()=>run(()=>request('/assistance/'+c._id+'/status','PATCH',{status:'CANCELLED'}))}>Cancel</button>}</div>)}</div>
}
export default function Customer(){
 const actor=useAuth(a=>a.user!.actor)
 const [page,set]=useState('Menu'),[confirmation,show]=useState<Order>()
 const session=useData<Session>('/sessions/current'),menu=useData<Catalog>('/menu'),bill=useData<Bill|null>('/bills/'+actor.session)
 const s=session.data,c=menu.data
 if(!s||!c)return <Loading error={session.error||menu.error}/>
 function go(x:string){show(undefined);set(x);window.scrollTo({top:0})}
 return <main className="customer wrap stack"><header className="spread"><div className="row"><img width="40" height="40" alt="" src={c.settings.logo}/><div><h3>{c.settings.name}</h3><small>Table {s.number}</small></div></div><Live/></header>
 <div><h1>Hello, {actor.name}</h1><p>At your table · {s.participants.filter(x=>!x.left).map(p=>p.name).join(', ')}</p></div>
 {page==='Menu'?<Menu s={s} catalog={c}/>:page==='Cart'?<Cart s={s} catalog={c} placed={o=>{go('Orders');show(o)}}/>:page==='Waiter'?<Assistance/>:bill.data===undefined?<Loading error={bill.error}/>:page==='Bill'?<Billing s={s} b={bill.data}/>:<div className="cards">{bill.data?[...bill.data.orders].reverse().map(o=><Tracker key={o.id} o={o} cancel/>):<Empty>No orders yet.</Empty>}</div>}
 <nav className="dock">{([['Menu',Utensils],['Cart',ShoppingBag],['Orders',ClipboardList],['Waiter',BellRing],['Bill',ReceiptText]] as const).map(([name,Icon])=><button key={name} className={page===name?'chosen':''} onClick={()=>go(name)}><Icon/>{name}{name==='Cart'&&s.cart.length>0&&<b>{s.cart.reduce((n,l)=>n+l.qty,0)}</b>}</button>)}</nav>
 {confirmation&&<Modal title="Order placed" close={()=>show(undefined)}><div className="stack"><Tracker o={confirmation}/><button className="primary" onClick={()=>go('Orders')}>Track order</button><button onClick={()=>go('Menu')}>Order more</button></div></Modal>}</main>
}
