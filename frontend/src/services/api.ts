import {QueryClient,useQuery,useMutation} from '@tanstack/react-query'
import {create} from 'zustand'
import {toast} from 'sonner'
import type {Auth} from '../types'
export const client=new QueryClient({defaultOptions:{queries:{retry:1,refetchInterval:20000,refetchOnWindowFocus:true,staleTime:3000}}})
export const useAuth=create<{user:Auth|null;set:(a:Auth|null)=>void}>(set=>({
 user:JSON.parse(sessionStorage.getItem('user')||'null'),
 set:user=>{sessionStorage.setItem('user',JSON.stringify(user));set({user})}
}))
let refreshing:Promise<Auth>|null=null
export async function request<T>(path:string,method='GET',data?:unknown,key?:string,retry=true):Promise<T>{
 const user=useAuth.getState().user
 const headers:Record<string,string>={'X-DineSync':'1'}
 if(user)headers.Authorization='Bearer '+user.access
 if(key)headers['Idempotency-Key']=key
 if(data)headers['Content-Type']=data instanceof File?data.type:'application/json'
 const r=await fetch('/api/v1'+path,{method,headers,body:data instanceof File?data:JSON.stringify(data)})
 if(r.status===401&&user&&path!=='/auth/login'){
 if(retry&&user.actor.role!=='GUEST'&&path!=='/auth/refresh'){
 refreshing??=request<Auth>('/auth/refresh','POST',{session:user.actor.session},undefined,false).finally(()=>{refreshing=null})
 useAuth.getState().set(await refreshing)
 return request(path,method,data,key,false)
 }
 if(user===useAuth.getState().user)useAuth.getState().set(null)
 }
 if(r.ok&&r.headers.get('content-disposition'))return await r.blob() as T
 const json=await r.json().catch(()=>null)
 if(!r.ok||!json?.success)throw Error(json?.error?.message||'Cannot connect. Please retry.')
 return json.data
}
export function useData<T>(path:string,enabled=true){
 const session=useAuth(s=>s.user?.actor.session)
 return useQuery({queryKey:[session,path],queryFn:()=>request<T>(path),enabled})
}
export function refresh(){void client.invalidateQueries()}
export function useAction(){
 const mutation=useMutation({mutationFn:async(fn:()=>Promise<unknown>)=>fn(),onError:(e)=>toast.error(e.message),onSettled:refresh})
 return {busy:mutation.isPending,run:(fn:()=>Promise<unknown>,message?:string)=>{if(!mutation.isPending)mutation.mutate(fn,{onSuccess:()=>{if(message)toast.success(message)}})}}
}
export async function download(path:string,name:string){
 const url=URL.createObjectURL(await request<Blob>(path))
 const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),5000)
}
export async function upload(file:File){return request<string>('/admin/images','POST',file)}
export const money=(n:number)=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',minimumFractionDigits:n%100?2:0}).format(n/100)
export const time=(at:string)=>new Date(at).toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'})
export const uid=()=>crypto.getRandomValues(new Uint8Array(16)).reduce((s,n,i)=>s+([4,6,8,10].includes(i)?'-':'')+(i===6?(n&15)|64:i===8?(n&63)|128:n).toString(16).padStart(2,'0'),'')
