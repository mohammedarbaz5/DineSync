import type {RequestHandler} from 'express'
import {Router} from 'express'
import {rateLimit} from 'express-rate-limit'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import {createHash,randomBytes} from 'node:crypto'
import {z} from 'zod'
import {demo,secret,origin,rid} from '../config/env.js'
import {Staff,Session,Login,Audit,uuid} from '../models/data.js'
import {check,ok,Failure} from '../utils/http.js'
import {id,role} from '../validators/input.js'
type Role=z.infer<typeof role>|'GUEST'
export type Actor={id:string,name:string,role:Role,session:string}
declare module 'express-serve-static-core' {interface Request{actor:Actor;trace:string}}
export function token(actor:Actor){return jwt.sign(actor,secret,{expiresIn:actor.role==='GUEST'?'8h':'15m',issuer:rid,algorithm:'HS256'})}
export async function identify(access?:string){
 let a:Actor
 try{a=jwt.verify(access||'',secret,{issuer:rid,algorithms:['HS256']}) as Actor}catch{throw new Failure(401,'Please sign in again.','EXPIRED')}
 if(a.role==='GUEST'){
 check(await Session.exists({_id:a.session,active:true,participants:{$elemMatch:{id:a.id,left:false}}}),401,'This visit has ended. Scan the table again.')
 }else{
 check(await Login.exists({_id:a.session,user:a.id,expires:{$gt:new Date()}})&&await Staff.exists({_id:a.id,role:a.role,active:true}),401,'Please sign in again.')
 }
 return a
}
export function allow(...roles:Role[]):RequestHandler{return async(req,_res,next)=>{
 req.actor=await identify(req.headers.authorization?.replace(/^Bearer /,''))
 check(!roles.length||roles.includes(req.actor.role),403,'You do not have permission for this action.')
 next()
}}
export const admin=allow('ADMIN'),guest=allow('GUEST'),floor=allow('WAITER','ADMIN')
const digest=(v:string)=>createHash('sha256').update(v).digest('hex')
export const auth=Router()
auth.post('/login',rateLimit({windowMs:60000,limit:25,handler:()=>{throw new Failure(429,'Too many attempts. Try again in a minute.')}}),async(req,res)=>{
 const input=z.object({email:z.string().email().toLowerCase(),password:z.string().max(100)}).or(z.object({demo:role})).parse(req.body)
 const staff='demo' in input ? demo&&await Staff.findOne({role:input.demo,active:true}) : await Staff.findOne({email:input.email,active:true})
 check(staff&&('demo' in input||await bcrypt.compare(input.password,staff.hash)),401,'Check your login details.')
 const session=uuid(),refresh=randomBytes(36).toString('hex'),expires=new Date(Date.now()+8*3600000)
 const actor={id:staff._id,name:staff.name,role:staff.role,session}
 await Login.create({_id:session,user:staff._id,digest:digest(refresh),expires})
 await Audit.create({actor:staff._id,action:'Signed in',resource:staff.role})
 res.cookie('ds_'+session,refresh,{httpOnly:true,secure:origin.startsWith('https:'),sameSite:'strict',expires,path:'/api/v1/auth'})
 ok(res,{actor,access:token(actor)})
})
auth.post('/refresh',async(req,res)=>{
 const session=id.parse(req.body.session)
 check(req.headers['x-dinesync']==='1'&&(!req.headers.origin||req.headers.origin===origin),403,'Origin not allowed.')
 const l=await Login.findOne({_id:session,digest:digest(req.cookies['ds_'+session]||''),expires:{$gt:new Date()}})
 check(l,401,'Sign in again.')
 const staff=await Staff.findOne({_id:l.user,active:true});check(staff,401,'Sign in again.')
 const actor={id:staff._id,name:staff.name,role:staff.role,session}
 ok(res,{actor,access:token(actor)})
})
auth.get('/me',allow(),(req,res)=>ok(res,req.actor))
auth.post('/logout',allow('ADMIN','KITCHEN','WAITER'),async(req,res)=>{
 await Login.deleteOne({_id:req.actor.session})
 res.clearCookie('ds_'+req.actor.session,{path:'/api/v1/auth'})
 ok(res)
})
