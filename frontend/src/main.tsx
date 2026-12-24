import {Component,lazy,Suspense,type ReactNode} from 'react'
import {createRoot} from 'react-dom/client'
import {BrowserRouter,Routes,Route,Link} from 'react-router-dom'
import {QueryClientProvider} from '@tanstack/react-query'
import {MotionConfig} from 'framer-motion'
import {Toaster} from 'sonner'
import {client,useAuth} from './services/api'
import {Loading,Brand} from './components/common/UI'
import Landing,{Join,Login} from './pages/Landing'
import type {Role} from './types'
import '@fontsource-variable/inter/index.css'
import '@fontsource-variable/plus-jakarta-sans/index.css'
import '@fontsource-variable/jetbrains-mono/index.css'
import './styles/base.css'
const Customer=lazy(()=>import('./pages/Customer')),Kitchen=lazy(()=>import('./pages/Kitchen')),Waiter=lazy(()=>import('./pages/Waiter')),Admin=lazy(()=>import('./pages/Admin'))
class Boundary extends Component<{children:ReactNode}>{
 state={failed:false}
 static getDerivedStateFromError(){return {failed:true}}
 render(){return this.state.failed?<main className="center"><Brand/><h2>Something went wrong</h2><button onClick={()=>location.reload()}>Reload</button></main>:this.props.children}
}
function Guard({role,children}:{role:Role;children:ReactNode}){
 const actor=useAuth(s=>s.user?.actor)
 return actor?.role===role?children:<main className="center"><Brand/><h2>{actor?'Access restricted':role==='GUEST'?'Visit ended. Scan your table to rejoin.':'Sign in to continue'}</h2><Link className="primary" to={role==='GUEST'?'/':'/login'}>Continue</Link></main>
}
createRoot(document.getElementById('root')!).render(<Boundary><MotionConfig reducedMotion="user"><QueryClientProvider client={client}><BrowserRouter><Suspense fallback={<Loading/>}><Routes>
<Route path="/" element={<Landing/>}/><Route path="/table/:token" element={<Join/>}/><Route path="/login" element={<Login/>}/>
<Route path="/menu" element={<Guard role="GUEST"><Customer/></Guard>}/><Route path="/kitchen" element={<Guard role="KITCHEN"><Kitchen/></Guard>}/><Route path="/waiter" element={<Guard role="WAITER"><Waiter/></Guard>}/><Route path="/admin" element={<Guard role="ADMIN"><Admin/></Guard>}/>
<Route path="*" element={<main className="center"><Brand/>Page not found</main>}/>
</Routes></Suspense><Toaster position="top-center" richColors/></BrowserRouter></QueryClientProvider></MotionConfig></Boundary>)
