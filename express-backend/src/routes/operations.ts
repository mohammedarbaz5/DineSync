import {Router} from 'express'
import {z} from 'zod'
import mongoose from 'mongoose'
import {allow,floor} from '../middleware/auth.js'
import {Table,Session,Call,Audit} from '../models/data.js'
import {bill,spring} from '../clients/spring.js'
import {id,type Order} from '../validators/input.js'
import {ok,check} from '../utils/http.js'
import {notify} from '../sockets/live.js'
import {visit} from '../services/checkout.js'
export const operations=Router()
const read=allow('ADMIN','WAITER','GUEST')
const range=z.object({from:z.string().datetime().optional(),until:z.string().datetime().optional()})
operations.get('/orders',allow(),async(req,res)=>{
 const params= z.object({table:z.string().max(10),search:z.string().max(40),status:z.enum(['ACTIVE','PLACED','ACCEPTED','PREPARING','READY','SERVED','REJECTED','CANCELLED']),page:z.coerce.number().int().nonnegative(),size:z.coerce.number().int().min(1).max(500),session:id}).partial().merge(range).parse(req.query)
 if(req.actor.role==='GUEST')params.session=req.actor.session
 ok(res,await spring('/orders?'+new URLSearchParams(params as Record<string,string>)))
})
operations.patch('/orders/:id/status',allow(),async(req,res)=>{
 const {status,reason}=z.object({status:z.enum(['ACCEPTED','PREPARING','READY','SERVED','REJECTED','CANCELLED']),reason:z.string().trim().max(200).optional()}).parse(req.body)
 const role=req.actor.role,key=id.parse(req.params.id)
 if(status==='CANCELLED'){
 check(role==='ADMIN'||role==='GUEST'&&(await bill(req.actor.session))?.orders.some(x=>x.id===key),403)
 }else check(role==='ADMIN'||role===(status==='SERVED'?'WAITER':'KITCHEN'),403)
 check(!['REJECTED','CANCELLED'].includes(status)||reason,422,'Give a reason.')
 const order=await spring<Order>('/orders/'+key,{status,reason},'PATCH',req.trace)
 notify('order:'+status.toLowerCase(),order.session)
 await Audit.create({actor:req.actor.id,action:status,resource:order.id});ok(res,order)
})
operations.get(['/bills/:session','/invoices/:session','/invoices/:session/download'],read,async(req,res)=>{
 const session=id.parse(req.params.session)
 check(req.actor.role!=='GUEST'||req.actor.session===session,403)
 if(req.path.endsWith('download')){
 const pdf=await spring<Buffer>('/invoices/'+session)
 res.attachment('DineSync-'+session+'.pdf').send(pdf)
 }else ok(res,await bill(session))
})
operations.post('/bills/:session/split',read,async(req,res)=>{
 const session=id.parse(req.params.session)
 check(req.actor.role!=='GUEST'||req.actor.session===session,403)
 const s=await visit(session)
 check(!s.pending&&!s.cart.length,409,'Finish the cart before splitting.')
 const mode=z.enum(['FULL','EQUAL','ITEMS']).parse(req.body.mode)
 const guests=s.participants.filter(p=>!p.left).map(({id,name})=>({id,name}))
 const owner=req.actor.role==='GUEST'?req.actor.id:id.parse(req.body.owner)
 const b=await spring('/bills/'+session+'/split',{mode,owner,guests})
 notify('bill:updated',session);ok(res,b)
})
operations.post(['/payments/simulate','/payments/cash'],read,async(req,res)=>{
 const cash=req.path.endsWith('/cash')
 check(cash?req.actor.role!=='GUEST':req.actor.role==='GUEST',403)
 const session=cash?id.parse(req.body.session):req.actor.session
 const s=await visit(session)
 check(!s.pending&&!s.cart.length,409,'Finish the cart before payment.')
 const charge={key:id.parse(req.headers['idempotency-key']),owner:cash?id.parse(req.body.owner):req.actor.id,amount:z.number().int().positive().safe().parse(req.body.amount),method:cash?'CASH':z.enum(['UPI','CARD']).parse(req.body.method),result:cash?'SUCCESS':z.enum(['SUCCESS','FAILED','CANCELLED']).parse(req.body.result)}
 const p=await spring('/bills/'+session+'/payments',charge,'POST',req.trace)
 notify('payment:'+charge.result.toLowerCase(),session);ok(res,p)
})
operations.get('/floor',floor,async(_req,res)=>{
 const [tables,active,requests]=await Promise.all([Table.find().sort('number').select('-token').lean(),Session.find({active:true}).lean(),Call.find({open:true}).lean()])
 ok(res,await Promise.all(tables.map(async t=>{
 const s=active.find(a=>a.table===t._id)
 return {...t,session:s&&{id:s._id,participants:s.participants,createdAt:s.createdAt,cart:s.cart.length},bill:s?await bill(s._id):null,calls:requests.filter(r=>r.session===s?._id)}
 })))
})
operations.post('/sessions/:id/close',floor,async(req,res)=>{
 const session=id.parse(req.params.id),s=await visit(session)
 check(!s.pending&&!s.cart.length,409,'Clear the cart before closing.')
 const b=await bill(session)
 check(!b||b.paid===b.total&&b.orders.every(o=>['SERVED','CANCELLED','REJECTED'].includes(o.status)),409,'Serve all dishes and settle the outstanding balance.')
 await mongoose.connection.transaction(async tx=>{
 check(!await Call.exists({session,open:true}).session(tx),409,'Resolve outstanding requests first.')
 check((await Session.updateOne({_id:session,__v:s.__v,active:true},{$set:{active:false,closedAt:new Date()},$inc:{__v:1}},{session:tx})).modifiedCount)
 await Table.updateOne({_id:s.table},{$set:{dirty:true}},{session:tx})
 })
 notify('session:closed',session);ok(res)
})
operations.post('/tables/:id/clean',floor,async(req,res)=>{
 check(await Table.findOneAndUpdate({_id:id.parse(req.params.id),dirty:true},{dirty:false}));notify('table:updated');ok(res)
})
