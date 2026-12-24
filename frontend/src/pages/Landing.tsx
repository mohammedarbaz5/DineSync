import {useState,useEffect} from 'react'
import {Link,useNavigate,useParams,useSearchParams} from 'react-router-dom'
import {motion} from 'framer-motion'
import {useForm} from 'react-hook-form'
import {zodResolver} from '@hookform/resolvers/zod'
import {z} from 'zod'
import {ArrowRight,ArrowUpRight,Menu,X,ChefHat,Smartphone,LayoutDashboard,ConciergeBell,ScanLine,Play,Check,UsersRound,ReceiptText,Radio,Utensils,ChevronDown,ShoppingBag,} from 'lucide-react'
import {Brand,Confirm,Loading,Modal} from '../components/common/UI'
import {request,useAction,useData,useAuth} from '../services/api'
import type {Demo,Role,Auth,Settings} from '../types'
import '../styles/landing.css'

const roles=[
 ['GUEST','Customer','Explore the menu and order together.',Smartphone,'/menu'],
 ['KITCHEN','Kitchen','Accept tickets and prepare dishes.',ChefHat,'/kitchen'],
 ['WAITER','Waiter','Serve orders and respond to calls.',ConciergeBell,'/waiter'],
 ['ADMIN','Admin','Manage the restaurant and sales.',LayoutDashboard,'/admin']
] as const
const steps=[
 ['Scan the table QR','Enter a name to join your table. Everyone at the table sees the same cart.',ScanLine],
 ['Build your order','Pick dishes, choose extras and confirm the order together.',ShoppingBag],
 ['Track every dish','See each update as the kitchen cooks and your waiter serves.',ChefHat],
 ['Settle the bill','Choose one payment, split equally or pay by item. Download the invoice.',ReceiptText]
] as const
const linkFor=(role:Role,demo?:Demo)=>role==='GUEST'?'/table/'+demo?.token:'/login?demo='+role
function DemoSection({data}:{data?:Demo}){
 const [preview,set]=useState(0)
 return <section id="demo" className="wrap section">
 <div className="spread"><div><div className="eyebrow"><i/> Live demo</div><h2>Experience every role</h2></div>
 {data?.demo&&<Confirm label="Reset Demo Data" style="quiet" question="Replace all visits, orders, staff and changes in this shared demo? Every demo visitor will be signed out." onConfirm={async()=>{const a=await request<Auth>('/auth/login','POST',{demo:'ADMIN'});useAuth.getState().set(a);await request('/demo/reset','POST');useAuth.getState().set(null);location.reload()}}/>}</div>
 <p>Open each role in a new tab to follow one order from table to kitchen and back.</p>
 <div className="roleGrid">{roles.map(([r,title,copy,Icon],i)=><a key={r} className={'roleCard color'+i} target="_blank" rel="noopener noreferrer" href={data?.demo?linkFor(r,data):'/login'} onMouseEnter={()=>set(i)}><span><Icon/></span><ArrowUpRight/><h3>{title} {i===0?'Experience':'Dashboard'}</h3><p>{copy}</p></a>)}</div>
 <div className="guide"><div><div className="eyebrow">Guided tour</div><h2>Follow a live order</h2>
 {roles.map(([r,title],i)=><button key={r} onClick={()=>set(i)} className={preview===i?'chosen':''}>{i+1}. {title}<ArrowRight/></button>)}</div>
 <div className="showcase"><img loading="lazy" alt={roles[preview][1]+' interface preview'} src={'/previews/'+roles[preview][0]+'.webp'}/><p>{['Join Table 07 and place an order. Keep this tab open.','Accept the ticket for Table 07, start cooking and mark it ready.','Open Table 07, serve the order and resolve any calls. Return to the customer tab to pay.','Check collected revenue and find the new ticket in Orders.'][preview]}</p></div></div>
 </section>
}
export default function Landing(){
 const {data,error}=useData<Demo>('/demo')
 const [open,setOpen]=useState(false),[step,select]=useState(0),[qr,zoom]=useState(false)
 const menu=data?.token?linkFor('GUEST',data):'#demo'
 const Icon=steps[step][2]
 return <div className="landing">
 <header><div className="wrap"><Brand/><nav className={open?'expanded':''} onClick={()=>setOpen(false)}><a href="#features">Features</a><a href="#how">How it works</a><a href="#demo">Live demo</a><Link to="/login" className="mobile">Staff login</Link></nav><div className="row"><Link to="/login" className="loginLink">Staff login</Link><a className="primary" href="#demo">Launch demo <ArrowUpRight/></a><button aria-label="Navigation" className="mobile icon" onClick={()=>setOpen(!open)}>{open?<X/>:<Menu/>}</button></div></div></header>
 <main>
 <section className="hero"><div className="feast"/><div className="wrap">
 <motion.div className="pitch" initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{duration:.35}}>
 <div className="tag"><ScanLine/> Smart QR ordering</div>
 <h1>Great food.<br/><span>Zero waiting.<svg viewBox="0 0 260 17" preserveAspectRatio="none" aria-hidden="true"><path d="M3 14Q96 -3 253 10Q132 4 5 17Z" fill="currentColor"/></svg></span></h1>
 <p>Scan your table, explore the menu, order together and track every dish in real time.</p>
 <div className="actions"><a className="primary" href={menu}><Utensils/> Explore Menu</a><a className="secondary" href="#demo"><Play/> Launch Live Demo</a></div>
 <div className="benefits"><span><Check/> No app required</span><span><Check/> No sign-up</span><span><Check/> Real-time updates</span></div>
 {error&&<Loading error={error}/>}</motion.div>
 <div className="visual">{data?.qr&&<button className="qrCard" onClick={()=>zoom(true)}><img alt="QR code for Table 07" src={data.qr}/><b>Scan to order</b><small>Table 07</small></button>}
 <a className="track" href="#how" onClick={()=>select(2)}><span><ChefHat/></span><div><b>Live order tracking</b><small><i/> From kitchen to table</small></div></a></div>
 </div></section>
 {qr&&<Modal title="Table 07" close={()=>zoom(false)}><div className="stack centerText"><img className="bigQr" src={data?.qr} alt="Scan to join Table 07"/>{data?.local&&<p>This QR uses localhost. For a phone, set PUBLIC_URL to this computer’s LAN address and restart the gateway.</p>}<a className="primary" href={menu}>Open Table 07 <ArrowRight/></a></div></Modal>}
 <DemoSection data={data}/>
 <section id="features" className="tint"><div className="wrap section"><div className="eyebrow">Features</div><h2>One table, one shared experience</h2><div className="featureGrid">
 <article><UsersRound/><h3>Order together</h3><p>Add your favourites from different phones. See who picked each dish before sending the order.</p></article>
 <article><Radio/><h3>Stay in sync</h3><p>Follow real kitchen updates and call your waiter right from the table.</p></article>
 <article><ReceiptText/><h3>Split the bill</h3><p>Divide the bill evenly or by dish, including extras, discounts and tax.</p></article>
 </div></div></section>
 <section id="how" className="wrap section"><div className="eyebrow">How it works</div><h2>Scan. Order. Enjoy.</h2><div className="steps">{steps.map(([name,,Symbol],i)=><button className={step===i?'chosen':''} key={name} onClick={()=>select(i)}><Symbol/>{name}</button>)}</div><div className="walk"><Icon/><div><h3>{steps[step][0]}</h3><p>{steps[step][1]}</p></div><button aria-label="Next step" className="icon" onClick={()=>select((step+1)%4)}><ArrowRight/></button></div></section>
 <section className="wrap section faq"><h2>Frequently asked questions</h2>{[['Do guests need an account?','No. Scan your table code and choose a display name. Access ends when staff close the visit.'],['Can I try all four roles?','Yes. Open the demo cards in separate tabs. The demo restaurant is shared with other visitors.'],['Are payments real?','Every payment is simulated. Never enter banking details. The illustrative invoice is for demonstration only.'],['What if I lose connection?','Keep the tab open. DineSync reconnects and fetches the latest stored order and cart.']].map(([q,a])=><details key={q}><summary>{q}<ChevronDown/></summary><p>{a}</p></details>)}</section>
 </main><footer><div className="wrap spread"><Brand/><span>Scan. Order. Enjoy.</span><Link to="/login">Staff login</Link></div></footer></div>
}
function signIn(auth:Auth){useAuth.getState().set(auth);return roles.find(r=>r[0]===auth.actor.role)![4]}
const nameSchema=z.object({name:z.string().trim().min(1,'Enter your name').max(36)})
export function Join(){
 const {token}=useParams(),nav=useNavigate(),{data,error}=useData<{number:string;settings:Settings}>('/tables/public/'+token)
 const {register,handleSubmit,formState:{errors}}=useForm<{name:string}>({resolver:zodResolver(nameSchema)})
 const {busy,run}=useAction()
 return <main className="entry"><div className="panel stack"><Brand/>{data?<><img className="cover" src="/food/31.webp" alt="Restaurant dining room"/><div className="eyebrow">Table {data.number}</div><h1>{data.settings.name}</h1><p>{data.settings.address}</p><form className="stack" onSubmit={handleSubmit(body=>run(async()=>nav(signIn(await request<Auth>('/sessions/join','POST',{...body,token})),{replace:true})))}><label>Your name<input {...register('name')} placeholder="Enter your name" autoComplete="given-name"/></label>{errors.name&&<small className="danger">{errors.name.message}</small>}<button disabled={busy} className="primary">Join table <ArrowRight/></button></form><small>Your group shares one cart. Any diner can confirm the order for everyone.</small></>:<Loading error={error}/>}</div></main>
}
export function Login(){
 const [params]=useSearchParams(),nav=useNavigate(),{run,busy}=useAction(),mode=params.get('demo')
 const {register,handleSubmit}=useForm<{email:string;password:string}>()
 const login=(body:unknown)=>run(async()=>nav(signIn(await request<Auth>('/auth/login','POST',body)),{replace:true}))
 useEffect(()=>{if(mode)login({demo:mode})},[mode])
 return <main className="entry"><form className="stack panel" onSubmit={handleSubmit(login)}><Brand/><h1>Staff login</h1>{busy&&<Loading/>}<label>Work email<input type="email" required {...register('email')}/></label><label>Password<input type="password" required {...register('password')}/></label><button disabled={busy} className="primary">Sign in <ArrowRight/></button><Link to="/#demo">Explore demo accounts</Link></form></main>
}
