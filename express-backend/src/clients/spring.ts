import {internal,service} from '../config/env.js'
import {Failure} from '../utils/http.js'
import type {Bill} from '../validators/input.js'
export async function spring<T=unknown>(path:string,body?:unknown,method=body?'POST':'GET',requestId?:string):Promise<T>{
 try{
 const res=await fetch(service+'/internal'+path,{method,headers:{Authorization:'Bearer '+internal,'Content-Type':'application/json','X-Request-Id':requestId||crypto.randomUUID()},body:JSON.stringify(body),signal:AbortSignal.timeout(9000)})
 if(!res.ok){if([409,422,404].includes(res.status))throw new Failure(res.status,(await res.json()).message||'Record unavailable');throw Error()}
 if(res.headers.get('content-type')?.includes('application/pdf'))return Buffer.from(await res.arrayBuffer()) as T
 const raw=await res.text()
 return (raw?JSON.parse(raw):null) as T
 }catch(e){if(e instanceof Failure)throw e;throw new Failure(503,'Order service unavailable. Your cart is safe. Retry shortly.','SERVICE_UNAVAILABLE')}
}
export const bill=(session:string)=>spring<Bill|null>('/bills/'+session)
