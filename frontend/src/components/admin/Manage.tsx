import {useState} from 'react'
import {Plus,Download} from 'lucide-react'
import {Modal,Loading,Confirm} from '../common/UI'
import {upload,money,useAction,useData,request,download} from '../../services/api'
import type {Catalog,Table,Staff,Choice,Demo} from '../../types'

type RecordData=Record<string,unknown>
function editorData(values:RecordData){
 return Object.fromEntries(Object.entries(values).map(([k,v])=>[k,Array.isArray(v)?v.map(x=>typeof x==='string'?x:x.name+'='+x.price/100).join(', '):['price','discount','tax','service'].includes(k)?Number(v)/100:v]))
}
const captions:Record<string,string>={veg:'Vegetarian',price:'Price in ₹',zone:'Timezone',spices:'Flavours / spice levels',minutes:'Prep minutes',extras:'Add-ons',tax:'Illustrative tax %',service:'Service charge %',discount:'Discount %',overdue:'Overdue minutes',regenerate:'Replace QR token',notifications:'Kitchen notifications',popular:'Popular',position:'Display order'}
const resources:Record<string,string>={Menu:'menu',Categories:'categories',Tables:'admin/tables',Settings:'admin/settings',Staff:'admin/staff'}
function defaults(c:Catalog):Record<string,RecordData>{
 const settings={...c.settings} as RecordData
 return {
 Menu:{name:'',price:10000,description:'',category:c.categories[0]?._id||'',image:'',minutes:c.settings.minutes,ingredients:[],allergens:[],spices:['Medium','Mild','Hot'],sizes:[{name:'Regular',price:0}],extras:[],discount:0,veg:true,available:true,popular:false,featured:false,special:false,archived:false},
 Categories:{name:'',image:'',position:c.categories.length,active:true,archived:false},
 Tables:{number:'',capacity:4,active:true,regenerate:false},
 Staff:{name:'',email:'',password:'',role:'WAITER',active:true},
 Settings:Object.fromEntries(['name','address','contact','hours','logo','zone','currency','tax','service','minutes','overdue','notifications','active'].map(k=>[k,settings[k]]))
 }
}
function Editor({data,c,tab,close}:{data:RecordData;c:Catalog;tab:string;close:()=>void}){
 const fields=defaults(c)[tab]
 const init=Object.fromEntries(Object.keys(fields).map(k=>[k,data[k]??fields[k]]))
 const [values,set]=useState(()=>editorData(init))
 const change=(k:string,v:unknown)=>set(old=>({...old,[k]:v}))
 const {run,busy}=useAction()
 const editing=Boolean(data._id)||tab==='Settings'
 function save(){
 run(async()=>{
 const payload:RecordData={}
 for(const [k,defaultValue] of Object.entries(fields)){
 const v=values[k]
 if(k==='password'&&!v&&editing)continue
 if(Array.isArray(defaultValue)){
 const list=String(v).split(',').map(x=>x.trim()).filter(Boolean)
 payload[k]=['extras','sizes'].includes(k)?list.map(x=>{const [name,amount]=x.split('=');return {name:name.trim(),price:Math.round(Number(amount)*100)} satisfies Choice}):list
 }else if(typeof defaultValue==='number')payload[k]=Math.round(Number(v)*(['price','tax','discount','service'].includes(k)?100:1))
 else payload[k]=v
 }
 await request('/'+resources[tab]+(data._id&&tab!=='Settings'?'/'+data._id:''),editing?'PATCH':'POST',payload)
 close()
 },'Changes saved')
 }
 return <Modal wide title={(editing?'Edit ':'Add ')+tab} close={close}><form className="stack" onSubmit={e=>{e.preventDefault();save()}}>
 <div className="grid2">{Object.keys(fields).map(k=>{
 const v=values[k],title=captions[k]||k[0].toUpperCase()+k.slice(1)
 if(typeof fields[k]==='boolean')return <label key={k}><input type="checkbox" checked={Boolean(v)} onChange={e=>change(k,e.target.checked)}/>{title}</label>
 if(k==='logo'||k==='image')return <label key={k}>{title}{!!v&&<img className="thumb" src={String(v)} alt="Current"/>}<input required={!v} type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>{const file=e.target.files?.[0];if(file)run(async()=>change(k,await upload(file)))}}/></label>
 if(k==='role'||k==='category')return <label key={k}>{title}<select value={String(v)} onChange={e=>change(k,e.target.value)}>{(k==='role'?['ADMIN','KITCHEN','WAITER'].map(name=>({_id:name,name})):c.categories.filter(x=>!x.archived)).map(x=><option key={x._id} value={x._id}>{x.name}</option>)}</select></label>
 return <label key={k}>{title}<input required={!['extras','allergens'].includes(k)&&!(k==='password'&&editing)} readOnly={k==='currency'} type={typeof fields[k]==='number'?'number':['email','password'].includes(k)?k:'text'} step="any" value={String(v??'')} onChange={e=>change(k,e.target.value)}/>{Array.isArray(fields[k])&&<small>{['extras','sizes'].includes(k)?'Comma-separated name=₹ amount, e.g. Large=90':'Separate with commas'}</small>}{k==='password'&&<small>10+ characters. Leave blank to keep the current password.</small>}</label>
 })}</div><button disabled={busy} className="primary">Save changes</button></form></Modal>
}
export function Manage({c,tab,history}:{c:Catalog;tab:string;history:(table:string)=>void}){
 const [edit,set]=useState<RecordData>(),[query,search]=useState('')
 const {run,busy}=useAction()
 const tables=useData<{tables:Table[];sessions:{table:string;participants:unknown[]}[]}>('/admin/tables',tab==='Tables')
 const demo=useData<Demo>('/demo',tab==='Tables')
 const team=useData<{staff:Staff[];activity:{_id:string;actor:string;action:string;createdAt:string}[]}>('/admin/staff',tab==='Staff')
 const data:RecordData[]|undefined=tab==='Staff'?team.data?.staff:tab==='Tables'?tables.data?.tables:tab==='Menu'?c.items:tab==='Categories'?c.categories:[c.settings]
 if(!data)return <Loading error={tables.error||team.error}/>
 return <section className="panel stack">
 {tab!=='Settings'&&<div className="spread"><div className="grow"><input aria-label="Search records" placeholder={'Search '+tab.toLowerCase()} value={query} onChange={e=>search(e.target.value)}/></div><button className="primary" onClick={()=>set({})}><Plus/>Add {tab==='Menu'?'dish':tab==='Staff'?'staff':tab==='Tables'?'table':'category'}</button></div>}
 {tab==='Tables'&&demo.data?.local&&<p>Local QR links work on this computer. Set PUBLIC_URL to your LAN address or HTTPS host and restart before printing for phones.</p>}
 {data.filter(d=>String(d.name||d.number).toLowerCase().includes(query.toLowerCase())).map(d=>{
 const key=String(d._id),table=tables.data?.sessions.find(s=>s.table===key)
 return <div className="spread list" key={key}>
 {!!d.image&&<img className="thumb" src={String(d.image)} alt=""/>}<div className="grow"><b>{String(d.name||'Table '+d.number)}</b>
 <p>{String(d.email||d.address||'')} {String(d.role||'')} {d.price?money(Number(d.price)):''} {d.active===false?'Disabled':''}{d.archived?'Archived':''}{tab==='Tables'?(table?table.participants.length+' guests':d.dirty?'Cleaning':'Available')+' · '+d.capacity+' seats':''}</p></div>
 {tab==='Menu'&&<button className={d.available?'positive':'danger'} disabled={busy} onClick={()=>run(()=>request('/menu/'+key+'/availability','PATCH',{available:!d.available}))}>{d.available?'Available':'Unavailable'}</button>}
 {tab==='Tables'&&<div className="row tight"><button onClick={()=>history(String(d.number))}>History</button>{['png','svg','pdf'].map(type=><button key={type} className="secondary" disabled={busy} onClick={()=>run(()=>download('/admin/tables/'+key+'/qr?type='+type,'Table-'+d.number+'.'+type))}><Download/>{type.toUpperCase()}</button>)}</div>}
 <button className="secondary" onClick={()=>set(d)}>Edit</button>
 {tab==='Menu'&&!d.archived&&<Confirm label="Archive" style="danger" question="Remove this dish from the menu? You can restore it by editing the record." onConfirm={()=>request('/menu/'+key,'DELETE')}/>}</div>
 })}
 {tab==='Staff'&&<><h3>Recent activity</h3>{team.data?.activity.map(a=><small key={a._id}>{new Date(a.createdAt).toLocaleString()} · {data.find(x=>x._id===a.actor)?.name as string||'Guest'} · {a.action}</small>)}</>}
 {edit&&<Editor tab={tab} data={edit} c={c} close={()=>set(undefined)}/>}</section>
}
