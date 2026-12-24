import {useState} from 'react'
import {Pencil,Trash2} from 'lucide-react'
import {money,request,uid,useAction,useAuth} from '../../services/api'
import {Confirm,Stepper,Empty} from '../common/UI'
import {Customize,estimate} from './Menu'
import type {Session,Catalog,Order,Line} from '../../types'
export function Cart({s,catalog,placed}:{s:Session;catalog:Catalog;placed:(o:Order)=>void}){
 const [edit,set]=useState<Line>()
 const current=catalog.items.find(d=>d._id===edit?.itemId)
 const me=useAuth(a=>a.user!.actor.id)
 const {run,busy}=useAction()
 const rows=s.cart.map(row=>{const dish=catalog.items.find(d=>d._id===row.itemId);return {row,dish,value:dish?estimate(dish,row):0}})
 const subtotal=rows.reduce((sum,r)=>sum+r.value,0)
 const fees=(rate:number)=>rows.reduce((sum,r)=>sum+Math.round(r.value*rate/10000),0)
 const tax=fees(catalog.settings.tax),service=fees(catalog.settings.service)
 function update(l:Line,qty:number){
 const {size,spice,itemId,note,extras,shared}=l
 run(()=>request('/cart/items/'+l.id,qty?'PATCH':'DELETE',{version:s.version,line:{size,spice,itemId,note,extras,shared,qty}}))
 }
 return <div className="stack narrow"><h2>Shared cart</h2>{!rows.length?<Empty>Your table’s cart is empty. Pick a dish from the menu.</Empty>:<>
 {s.participants.map(p=>{
 const mine=rows.filter(r=>r.row.owner===p.id)
 return mine.length>0&&<section key={p.id} className="stack panel"><div className="spread"><h3>{p.name}{me===p.id?' · You':''}</h3><b>{money(mine.reduce((n,r)=>n+r.value,0))}</b></div>
 {mine.map(({row,dish,value})=><div className="stack tight" key={row.id}><hr/><div className="spread"><strong>{row.qty} × {dish?.name||'Removed dish'}</strong><b>{money(value)}</b></div>
 {!dish?.available&&<b className="danger">Unavailable. Please remove this dish.</b>}
 <small>{[row.size,row.spice,...row.extras,row.note,row.shared?'Shared cost':''].filter(Boolean).join(' · ')}</small>
 {p.id===me&&!s.pending&&<div className="row"><Stepper qty={row.qty} set={q=>update(row,q)}/><button aria-label="Edit dish" className="icon" disabled={busy||!dish?.available} onClick={()=>set(row)}><Pencil/></button><button className="icon danger" aria-label="Remove dish" disabled={busy} onClick={()=>update(row,0)}><Trash2/></button></div>}</div>)}</section>
 })}
 <div className="panel stack"><div className="spread">Subtotal <b>{money(subtotal)}</b></div><div className="spread">Estimated tax & service <b>{money(tax+service)}</b></div><div className="spread"><h3>Estimated total</h3><h3>{money(subtotal+tax+service)}</h3></div>
 {s.pending&&<p>Checkout pending. Your items are saved. Retry the same submission to check the outcome.</p>}
 <Confirm label={s.pending?'Retry order':'Place order'} question={'Send the whole table’s cart to the kitchen for '+money(subtotal+tax+service)+'? Confirm with everyone first.'} onConfirm={async()=>placed(await request<Order>('/cart/submit','POST',{version:s.version},s.pending||uid()))}/></div></>}
 {edit&&current&&<Customize dish={current} existing={edit} s={s} close={()=>set(undefined)}/>}</div>
}
