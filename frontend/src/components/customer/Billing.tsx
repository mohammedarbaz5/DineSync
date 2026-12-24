import {useState} from 'react'
import {toast} from 'sonner'
import {download,money,request,uid,useAction,useAuth} from '../../services/api'
import {Empty,Confirm} from '../common/UI'
import type {Bill,Session} from '../../types'
export function Summary({bill:b}:{bill:Bill}){
 const {run,busy}=useAction()
 return <div className="stack panel"><div><h3>{b.venue.name}</h3><p>{b.venue.address}</p><small>Table {b.table} · {new Date(b.createdAt).toLocaleString()} · {b.invoice}</small></div>
 {b.orders.filter(o=>!['CANCELLED','REJECTED'].includes(o.status)).flatMap(o=>o.lines.map((l,i)=><div key={o.id+i}><div className="spread"><b>{l.item.qty} × {l.item.name}</b><strong>{money(l.gross)}</strong></div><small>{money(l.item.price)} + {money(l.extras)} extras per item</small></div>))}
 <hr/>{Object.entries({'Subtotal':b.subtotal,'Discount':-b.discount,'Illustrative tax':b.tax,'Service charge':b.service,'Grand total':b.total,'Paid':b.paid,'Remaining':b.total-b.paid}).map(([key,n])=><div key={key} className="spread">{key}<b>{money(n)}</b></div>)}
 {b.payments.map(p=><small key={p.id} className="spread">{p.method} · {p.result}<span>{money(p.amount)}</span></small>)}
 <button className="secondary" disabled={busy} onClick={()=>run(()=>download('/invoices/'+b.id+'/download',b.invoice+'.pdf'))}>Download demo invoice</button></div>
}
function Feedback({b}:{b:Bill}){
 const {busy,run}=useAction()
 const dishes=new Map(b.orders.filter(o=>o.status==='SERVED').flatMap(o=>o.lines.map(l=>[l.item.itemId,l.item.name] as const)))
 return <form className="stack panel" onSubmit={e=>{
 e.preventDefault();const data=new FormData(e.currentTarget)
 run(()=>request('/feedback','POST',{overall:Number(data.get('Overall')),food:Number(data.get('Food')),service:Number(data.get('Service')),comment:data.get('comment'),dishes:Array.from(dishes.keys()).filter(id=>data.get(id)).map(itemId=>({itemId,rating:Number(data.get(itemId))}))}),'Thanks for your feedback!')
 }}><h3>Rate your visit</h3>{[...['Overall','Food','Service'],...dishes.keys()].map(n=><label key={n}>{dishes.get(n)||n}<select name={n} required={!dishes.has(n)} defaultValue=""><option value="">{dishes.has(n)?'Optional':'Choose a rating'}</option>{[5,4,3,2,1].map(v=><option key={v} value={v}>{v} / 5</option>)}</select></label>)}
 <label>Comment<textarea name="comment" maxLength={500}/></label><button className="primary" disabled={busy}>Submit feedback</button></form>
}
export function pay(session:string,owner:string,amount:number,method:string,result='SUCCESS'){
 const storage='payment-'+JSON.stringify([session,owner,amount,method,result])
 const key=sessionStorage.getItem(storage)||uid()
 sessionStorage.setItem(storage,key)
 return request(method==='CASH'?'/payments/cash':'/payments/simulate','POST',{session,owner,amount,method,result},key).then(r=>{sessionStorage.removeItem(storage);return r})
}
export function Billing({b,s}:{b:Bill|null;s:Session}){
 const me=useAuth(a=>a.user!.actor.id)
 const {busy,run}=useAction()
 const [amount,set]=useState(''),[method,pick]=useState('UPI'),[result,outcome]=useState('SUCCESS')
 if(!b||!b.total)return <Empty>No bill yet. Place an order to see the breakdown.</Empty>
 const mine=b.shares.find(x=>x.owner===me),due=mine?mine.amount-mine.paid:0
 const n=amount?Math.round(Number(amount)*100):due
 const served=b.orders.every(o=>['SERVED','CANCELLED','REJECTED'].includes(o.status))
 return <div className="grid2"><div><Summary bill={b}/></div><div className="stack">
 {b.total>b.paid?<div className="panel stack"><h3>Split the bill</h3><p>Each line includes its tax and discount. Shared dishes are divided evenly.</p>
 <div className="row">{Object.entries({FULL:'Pay entire bill',EQUAL:'Split equally',ITEMS:'By item'}).map(([mode,label])=><button disabled={busy||b.paid>0} className={b.mode===mode?'chosen':'secondary'} key={mode} onClick={()=>run(()=>request('/bills/'+b.id+'/split','POST',{mode}))}>{label}</button>)}</div>
 {b.shares.map(x=><div key={x.owner} className="spread"><strong>{x.name}{x.owner===me?' (you)':''}</strong><small>{money(x.paid)} of {money(x.amount)} paid</small></div>)}<hr/>
 <h3>Simulated checkout</h3><p>No real money or banking details. For cash, ask a waiter.</p>
 {!served?<b>Payment opens after service.</b>:due>0?<><label>Amount in ₹<input min=".01" max={due/100} type="number" step=".01" value={amount||String(due/100)} onChange={e=>set(e.target.value)}/></label>
 <label>Method<select value={method} onChange={e=>pick(e.target.value)}><option>UPI</option><option>CARD</option></select></label>
 <label>Simulation result<select value={result} onChange={e=>outcome(e.target.value)}><option>SUCCESS</option><option>FAILED</option><option>CANCELLED</option></select></label>
 <Confirm disabled={n<=0||n>due} label={'Simulate payment · '+money(n)} question={'Simulate '+method+' payment of '+money(n)+'? This locks the split on success.'} onConfirm={async()=>{await pay(b.id,me,n,method,result);set('');if(result==='SUCCESS')toast.success('Simulated payment received');else toast.error('Payment '+result.toLowerCase()+'. Balance unchanged.')}}/></>:<b>Your share is settled.</b>}</div>:s.reviewed?<Empty>Paid in full. Thank you for your feedback.</Empty>:<Feedback b={b}/>}</div></div>
}
