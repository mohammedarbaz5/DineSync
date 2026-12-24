import {useState} from 'react'
import {BarChart,Bar,Tooltip,XAxis,YAxis,ResponsiveContainer,CartesianGrid} from 'recharts'
import {Download} from 'lucide-react'
import type {Catalog,Review,Order,Bill} from '../../types'
import {download,money,useAction,useData} from '../../services/api'
import {Loading,Modal,Empty} from '../common/UI'
import {Tracker,stages} from '../common/Order'
import {Summary} from '../customer/Billing'
type Report={charts:Record<string,Record<string,number>>}&Record<string,unknown>
export function Insights({range}:{range:string}){
 const report=useData<Report>('/admin/analytics?'+range),{run,busy}=useAction()
 const stats=report.data
 if(!stats||report.error)return <Loading error={report.error}/>
 return <><div className="spread"><h2>Restaurant overview</h2><button className="secondary" disabled={busy} onClick={()=>run(()=>download('/admin/reports/export?'+range,'DineSync.csv'))}><Download/>Export CSV</button></div>
 <div className="kpis">{Object.entries({revenue:'Collected revenue',orders:'Orders',average:'Avg. order value',customers:'Customers',minutes:'Avg. prep (min)',completed:'Completed',cancelled:'Cancelled / rejected',rating:'Satisfaction / 5',active:'Active tables now',available:'Available now',pending:'Open calls now'}).map(([k,label])=><article className="panel" key={k}><small>{label}</small><h2>{['average','revenue'].includes(k)?money(Number(stats[k])):String(stats[k]??'—')}</h2></article>)}</div>
 <div className="grid2">{Object.entries(stats.charts).map(([title,values],i)=>{
 const cash=['Revenue','Category sales','Payment methods'].includes(title)
 const data=Object.entries(values).map(([name,value])=>({name,value:value/(cash?100:1)}))
 if(title==='Dishes sold')data.sort((a,b)=>b.value-a.value)
 const peak=title==='Demand by hour'?[...data].sort((a,b)=>b.value-a.value)[0]?.name:''
 return <article key={title} className="panel stack"><h3>{title}{cash?' (₹)':''}{peak?' · Peak '+peak:''}</h3>{!data.length?<Empty>No activity in this period.</Empty>:<div className="chart"><ResponsiveContainer width="100%" height="100%" minWidth={0}><BarChart data={data}><CartesianGrid vertical={false} stroke="var(--edge)"/><XAxis dataKey="name" tickFormatter={v=>String(v).replace(/^\d{4}-/,'').slice(0,11)} axisLine={false} tickLine={false}/><YAxis width={46} axisLine={false} tickLine={false}/><Tooltip contentStyle={{background:'var(--paper)',borderRadius:12}}/><Bar dataKey="value" radius={[5,5,0,0]} fill={['#fb762f','#39846d','#7970cc'][i%3]}/></BarChart></ResponsiveContainer></div>}</article>})}</div></>
}
export function Reviews({range,c}:{range:string;c:Catalog}){
 const [rating,set]=useState('')
 const q=useData<Review[]>('/admin/feedback?'+range+(rating?'&rating='+rating:''))
 const list=q.data||[],scores=list.flatMap(x=>x.dishes)
 return <div className="stack"><div className="controls"><select aria-label="Rating" value={rating} onChange={e=>set(e.target.value)}><option value="">All ratings</option>{[1,2,3,4,5].map(v=><option key={v}>{v}</option>)}</select></div>
 <div className="panel"><h3>Average {list.length?(list.reduce((n,r)=>n+r.overall,0)/list.length).toFixed(2):'—'} / 5</h3>{c.items.map(d=>{
 const low=scores.filter(x=>x.itemId===d._id&&x.rating<=3).length
 return low>=2&&<p className="danger" key={d._id}>{d.name} · {low} ratings of 3 or less</p>
 })}</div>
 {!q.data?<Loading error={q.error}/>:!list.length?<Empty>No reviews for this period.</Empty>:list.map(r=><article className="panel stack tight" key={r._id}><div className="spread"><b>{r.name} · {r.overall}/5</b><small>{new Date(r.createdAt).toLocaleDateString()}</small></div><p>{r.comment}</p><small>Food {r.food} · Service {r.service}</small>{r.dishes.map(x=><small key={x.itemId}>{c.items.find(d=>d._id===x.itemId)?.name} · {x.rating}/5</small>)}</article>)}</div>
}
export function History({range,initial}:{range:string;initial:string}){
 const [page,set]=useState(0),[search,find]=useState(''),[table,select]=useState(initial),[status,filter]=useState(''),[current,show]=useState<Order>()
 const q=useData<Order[]>('/orders?'+range+'&'+new URLSearchParams({page:String(page),size:'15',...search?{search}:{},...status?{status}:{},...table?{table}:{}}))
 const bill=useData<Bill>('/bills/'+current?.session,!!current)
 return <div className="stack"><div className="controls"><input value={search} placeholder="Order number" onChange={e=>{find(e.target.value);set(0)}}/><input value={table} placeholder="Table" onChange={e=>{select(e.target.value);set(0)}}/><select aria-label="Status" value={status} onChange={e=>{filter(e.target.value);set(0)}}><option value="">All orders</option>{[...stages,'CANCELLED','REJECTED'].map(x=><option key={x}>{x}</option>)}</select></div>
 <div className="panel">{!q.data?<Loading error={q.error}/>:!q.data.length?<Empty>No orders found.</Empty>:q.data.map(o=><div className="spread list" key={o.id}><code>{o.number}</code><small>{new Date(o.createdAt).toLocaleString()}</small><b>Table {o.table}</b><span className="badge">{o.status}</span><strong>{money(o.total)}</strong><button className="secondary" onClick={()=>show(o)}>Details</button></div>)}</div>
 <div className="spread"><button disabled={!page} onClick={()=>set(page-1)}>Previous</button>{page+1}<button disabled={q.data?.length!==15} onClick={()=>set(page+1)}>Next</button></div>
 {current&&<Modal title="Order and payment" close={()=>show(undefined)}><Tracker cancel o={bill.data?.orders.find(o=>o.id===current.id)||current}/>{bill.data&&<Summary bill={bill.data}/>}</Modal>}</div>
}
