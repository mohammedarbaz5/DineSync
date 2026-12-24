import {useState} from 'react'
import {Clock,Plus,Search,SlidersHorizontal} from 'lucide-react'
import {Modal,Stepper,Empty} from '../common/UI'
import {money,request,useAction} from '../../services/api'
import type {Catalog,Selection,Line,Dish,Session} from '../../types'
export function estimate(d:Dish,row:Selection){
 const total=(d.price+(d.sizes.find(s=>s.name===row.size)?.price||0)+d.extras.filter(x=>row.extras.includes(x.name)).reduce((n,x)=>n+x.price,0))*row.qty
 return total-Math.round(total*d.discount/10000)
}
export function Customize({dish:d,existing,s,close}:{dish:Dish;existing?:Line;s:Session;close:()=>void}){
 const [row,set]=useState<Selection>({itemId:d._id,qty:existing?.qty||1,spice:existing?.spice||d.spices[0],size:existing?.size||d.sizes[0].name,extras:existing?.extras||[],shared:existing?.shared||false,note:existing?.note||''})
 const {run,busy}=useAction()
 return <Modal title={d.name} close={close}><div className="stack"><img className="cover" src={d.image} alt={d.name}/><div><p>{d.description}</p><small>{d.minutes} min · {d.veg?'Vegetarian':'Non-vegetarian'} · Allergens: {d.allergens.join(', ')||'None listed'}</small></div>
 <div className="grid2"><label>Size<select value={row.size} onChange={e=>set({...row,size:e.target.value})}>{d.sizes.map(x=><option key={x.name} value={x.name}>{x.name} {x.price?'+'+money(x.price):''}</option>)}</select></label>
 <label>Flavour<select value={row.spice} onChange={e=>set({...row,spice:e.target.value})}>{d.spices.map(x=><option key={x}>{x}</option>)}</select></label></div>
 {d.extras.map(x=><label key={x.name}><input type="checkbox" checked={row.extras.includes(x.name)} onChange={e=>set({...row,extras:e.target.checked?[...row.extras,x.name]:row.extras.filter(n=>n!==x.name)})}/>{x.name} +{money(x.price)}</label>)}
 <label>Kitchen instructions<input placeholder="Any special requests?" maxLength={240} value={row.note} onChange={e=>set({...row,note:e.target.value})}/></label>
 <label><input type="checkbox" checked={row.shared} onChange={e=>set({...row,shared:e.target.checked})}/>Share cost equally in item split</label>
 <div className="spread"><Stepper qty={row.qty} set={qty=>set({...row,qty})}/><button disabled={busy||!d.available||!!s.pending} className="primary" onClick={()=>run(async()=>{await request('/cart/items'+(existing?'/'+existing.id:''),existing?'PATCH':'POST',{version:s.version,line:row});close()},'Shared cart updated')}>{existing?'Update item':'Add to cart'} · {money(estimate(d,row))}</button></div></div></Modal>
}
export function Menu({catalog,s}:{catalog:Catalog;s:Session}){
 const [query,search]=useState(''),[veg,veggie]=useState(false),[available,only]=useState(false),[category,select]=useState('All'),[sort,order]=useState('Recommended'),[min,low]=useState(''),[max,high]=useState(''),[filters,toggle]=useState(false),[dish,show]=useState('')
 const items=catalog.items.filter(d=>(!veg||d.veg)&&(!available||d.available)&&d.price>=Number(min)*100&&(!max||d.price<=Number(max)*100)&&[d.name,...d.ingredients].join(' ').toLowerCase().includes(query.toLowerCase().trim())&&(category==='All'||category===d.category||category==='Specials'&&d.special||category==='Popular'&&d.popular||category==='Featured'&&d.featured))
 items.sort((a,b)=>sort==='Price ↑'?a.price-b.price:sort==='Price ↓'?b.price-a.price:sort==='Fastest'?a.minutes-b.minutes:sort==='Popularity'?Number(b.popular)-Number(a.popular):Number(b.featured)-Number(a.featured))
 const current=catalog.items.find(x=>x._id===dish)
 return <div className="stack">
 <div className="row"><div className="search grow"><Search/><input aria-label="Search menu" placeholder="Search dishes or ingredients" value={query} onChange={e=>search(e.target.value)}/></div><button className="secondary" onClick={()=>toggle(!filters)} aria-label="Filters"><SlidersHorizontal/></button><label><input type="checkbox" checked={veg} onChange={e=>veggie(e.target.checked)}/>Veg only</label></div>
 {filters&&<div className="panel grid3"><label>Minimum ₹<input type="number" min="0" value={min} onChange={e=>low(e.target.value)}/></label><label>Maximum ₹<input type="number" min="0" value={max} onChange={e=>high(e.target.value)}/></label><label>Sort by<select value={sort} onChange={e=>order(e.target.value)}>{['Recommended','Price ↑','Price ↓','Popularity','Fastest'].map(x=><option key={x}>{x}</option>)}</select></label><label><input type="checkbox" checked={available} onChange={e=>only(e.target.checked)}/>Available now</label></div>}
 <div className="chips">{[...['All','Featured','Specials','Popular'].map(name=>({_id:name,name})),...catalog.categories].map(c=><button className={category===c._id?'primary':'secondary'} key={c._id} onClick={()=>select(c._id)}>{c.name}</button>)}</div>
 <div className="spread"><h2>{catalog.categories.find(c=>c._id===category)?.name||({All:'Explore the menu',Specials:'Today’s specials'} as Record<string,string>)[category]||category}</h2><small>{items.length} dishes</small></div>
 {!items.length&&<Empty>No matching dishes. Try another category or clear your filters.</Empty>}
 <div className="cards">{items.map(d=><button className="dish" key={d._id} onClick={()=>show(d._id)} disabled={!d.available}><img src={d.image} alt="" loading="lazy"/><div className="stack tight"><div className="spread"><span className={'diet '+(d.veg?'positive':'danger')}>{d.veg?'Veg':'Non-veg'}</span><small className="row tight"><Clock/>{d.minutes} min</small></div>
 <h3>{d.name}</h3><p>{d.ingredients.join(', ')}</p><div className="spread"><strong>{money(d.price-Math.round(d.price*d.discount/10000))}</strong>{d.available?<span className="badge"><Plus/> Add</span>:<span className="danger">Unavailable</span>}</div></div>
 {(d.special||d.featured||d.popular)&&<span className="ribbon">{d.special?'Today’s special':d.featured?'Featured':'Popular'}</span>}</button>)}</div>
 {current&&<Customize dish={current} s={s} close={()=>show('')}/>}</div>
}
