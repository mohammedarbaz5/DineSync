import mongoose from 'mongoose'
import {Router} from 'express'
import {z} from 'zod'
import {Session,Table,Feedback,Call,uuid,venue} from '../models/data.js'
import {check,ok} from '../utils/http.js'
import {guest,allow,token} from '../middleware/auth.js'
import {id,line,label,ver,calls,feedback} from '../validators/input.js'
import {notify} from '../sockets/live.js'
import {bill} from '../clients/spring.js'
import {price,submit,visit} from '../services/checkout.js'

export const guests=Router()
async function publicTable(key:string){
 const table=await Table.findOne({token:key})
 check(table,404,'Unknown QR code. Ask your waiter for a new one.')
 check(table.active&&!table.dirty,409,'This table is unavailable. Please ask your waiter.')
 const settings=await venue()
 check(settings.active,409,'The restaurant is closed for now.')
 return {number:table.number,settings,id:table._id}
}
guests.get('/tables/public/:token',async(req,res)=>ok(res,await publicTable(id.parse(req.params.token))))
guests.post('/sessions/join',async(req,res)=>{
 const {name,token:key}=z.object({name:label.max(36),token:id}).parse(req.body)
 const table=await publicTable(key)
 const person={id:uuid(),name,left:false}
 const s=await mongoose.connection.transaction(async tx=>{
 const t=await Table.findOneAndUpdate({token:key,active:true,dirty:false},{$inc:{__v:1}},{session:tx,new:true})
 check(t)
 const session=await Session.findOne({table:t._id,active:true}).session(tx)??new Session({table:t._id,number:table.number,active:true})
 check(!session.pending,409,'Order in progress. Join in a moment.')
 check(session.participants.length<40&&session.participants.filter(x=>!x.left).length<t.capacity,409,'This table is full.')
 session.participants.push(person)
 return session.save({session:tx})
 })
 const actor={id:person.id,name,role:'GUEST' as const,session:s._id}
 notify('participant:joined',s._id,s.__v)
 ok(res,{actor,access:token(actor)},201)
})
guests.get(['/sessions/current','/cart','/sessions/:id/participants'],guest,async(req,res)=>{
 const s=await visit(req.actor.session)
 check(!req.params.id||req.params.id===s._id,403)
 ok(res,{id:s._id,number:s.number,participants:s.participants,cart:s.cart,version:s.__v,pending:s.pending?.key,reviewed:!!await Feedback.exists({session:s._id,owner:req.actor.id})})
})
guests.post('/sessions/:id/leave',guest,async(req,res)=>{
 const s=await visit(req.actor.session)
 check(req.params.id===s._id&&!s.pending&&!s.cart.some(l=>l.owner===req.actor.id),409,'Clear your items first.')
 const b=await bill(s._id)
 check(!b||b.total===b.paid,409,'Settle the table first.')
 s.participants.find(p=>p.id===req.actor.id)!.left=true
 await s.save();notify('participant:left',s._id);ok(res)
})
guests.route('/cart/items{/:item}').all(guest).all(async(req,res)=>{
 const s=await visit(req.actor.session)
 check(!s.pending,409,'An order is being confirmed. Retry it before editing.')
 check(s.__v===ver.parse(req.body.version),409,'Another diner changed the cart. Review and retry.')
 const key=req.params.item
 const previous=s.cart.find(x=>x.id===key)
 if(req.method==='POST')check(!key&&s.cart.length<100,422,'Cart is full.')
 else check(previous&&previous.owner===req.actor.id,403,'You can only edit your own items.')
 if(req.method==='DELETE')s.cart=s.cart.filter(x=>x.id!==key)
 else {
 check(['POST','PATCH'].includes(req.method),405)
 const row={...line.parse(req.body.line),owner:req.actor.id,id:key||uuid(),stamp:''}
 const settings=await venue()
 check(settings.active,409,'Ordering is paused.')
 row.stamp=(await price(row,settings)).stamp
 if(previous)Object.assign(previous,row)
 else s.cart.push(row)
 }
 await s.save()
 notify('cart:updated',s._id,s.__v)
 ok(res,s.cart)
})
guests.post(['/cart/submit','/orders'],guest,async(req,res)=>{
 ok(res,await submit(req.actor.session,id.parse(req.headers['idempotency-key']),ver.parse(req.body.version),req.trace),201)
})
guests.post('/assistance',guest,async(req,res)=>{
 const {kind,message}=z.object({kind:calls,message:z.string().trim().max(240).default('')}).parse(req.body)
 const session=req.actor.session
 const request=await mongoose.connection.transaction(async tx=>{
 check(await Session.updateOne({_id:session,active:true},{$inc:{__v:1}},{session:tx}).then(r=>r.matchedCount))
 return new Call({kind,message,session,status:'PENDING',owner:req.actor.id,open:true}).save({session:tx})
 })
 notify('assistance:created',session);ok(res,request,201)
})
guests.get('/assistance',allow('GUEST','ADMIN','WAITER'),async(req,res)=>{
 const filter=req.actor.role==='GUEST'?{session:req.actor.session}:{open:true}
 ok(res,await Call.find(filter).sort('-createdAt').limit(300))
})
guests.patch('/assistance/:id/status',allow('GUEST','ADMIN','WAITER'),async(req,res)=>{
 const c=await Call.findById(id.parse(req.params.id));check(c,404)
 const status=z.enum(['ACKNOWLEDGED','COMPLETED','CANCELLED']).parse(req.body.status)
 if(req.actor.role==='GUEST')check(c.owner===req.actor.id&&c.session===req.actor.session&&status==='CANCELLED',403)
 else check(status!=='CANCELLED',403)
 check(c.status===(status==='COMPLETED'?'ACKNOWLEDGED':'PENDING'))
 c.status=status;c.open=status==='ACKNOWLEDGED'
 await c.save();notify('assistance:updated',c.session);ok(res,c)
})
guests.post('/feedback',guest,async(req,res)=>{
 const input=feedback.parse(req.body),session=req.actor.session,b=await bill(session)
 check(b&&b.total>0&&b.paid===b.total,409,'Settle your bill first.')
 const valid=new Set(b.orders.filter(o=>o.status==='SERVED').flatMap(o=>o.lines.map(l=>l.item.itemId)))
 check(input.dishes.every(d=>valid.delete(d.itemId)),422,'Review only dishes you were served.')
 ok(res,await Feedback.create({...input,session,name:req.actor.name,owner:req.actor.id}),201)
 notify('feedback:created',session)
})
