import {money,request,time} from '../../services/api'
import {Confirm} from './UI'
import type {Order} from '../../types'
export const stages=['PLACED','ACCEPTED','PREPARING','READY','SERVED']
export const advance=(o:Order,status:string,reason?:string)=>request('/orders/'+o.id+'/status','PATCH',{status,reason})
export function Lines({o}:{o:Order}){return <>{o.lines.map(({item:i},n)=><div key={n}><b>{i.qty} × {i.name}</b><p>{i.choices.map(x=>x.name).join(' · ')}</p>{i.note&&<strong className="note">{i.note}</strong>}{i.allergens.length>0&&<small className="danger block">Contains {i.allergens.join(', ')}</small>}</div>)}</>}
export function Tracker({o,cancel=false}:{o:Order;cancel?:boolean}){
 const index=stages.indexOf(o.status)
 return <article className="panel stack"><div className="spread"><code>{o.number}</code><b className={'badge '+(index<0?'red':'green')}>{o.status}</b></div>
 {index>=0&&<div className="progress"><div style={{width:(index+1)*20+'%'}}/></div>}
 <div className="spread"><b>Table {o.table}</b><b>{money(o.total)}</b></div>
 {index>=0&&index<3&&<p>{o.minutes} min prep · Estimated around {time(new Date(Date.parse(o.events.find(e=>e.status==='PREPARING')?.at||o.createdAt)+o.minutes*60000).toISOString())}</p>}
 <Lines o={o}/><hr/>{o.events.map(e=><small className="spread" key={e.status}>{e.status} {e.reason}<span>{time(e.at)}</span></small>)}
 {cancel&&index===0&&<Confirm reason label="Cancel order" style="secondary danger" question="Cancel this entire round for the table?" onConfirm={r=>advance(o,'CANCELLED',r)}/>}</article>
}
