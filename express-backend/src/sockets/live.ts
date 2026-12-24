import {Server} from 'socket.io'
import type {Server as Http} from 'node:http'
import {origin,rid} from '../config/env.js'
import {identify} from '../middleware/auth.js'
let io:Server|undefined
const staff=['ADMIN','KITCHEN','WAITER'].map(r=>rid+':'+r)
export function sockets(http:Http){
 io=new Server(http,{cors:{origin},maxHttpBufferSize:1024*16})
 io.use(async(s,next)=>{try{s.data.actor=await identify(s.handshake.auth.access);next()}catch{next(Error('Session expired'))}})
 io.on('connection',s=>{
 const a=s.data.actor
 s.join(a.role==='GUEST'?'session:'+a.session:rid+':'+a.role)
 const timer=setInterval(async()=>{try{await identify(s.handshake.auth.access)}catch{s.disconnect()}},30000)
 s.on('disconnect',()=>clearInterval(timer))
 })
 return io
}
export function notify(event:string,session?:string,version=Date.now()){
 const packet={event,session,version,eventId:crypto.randomUUID()}
 if(session){io?.to([...staff,'session:'+session]).emit('change',packet);if(event==='session:closed')io?.in('session:'+session).disconnectSockets()}
 else if(event.startsWith('menu:')||event==='reset')io?.emit('change',packet)
 else io?.to(staff).emit('change',packet)
}
