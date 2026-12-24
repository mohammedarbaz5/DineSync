import express,{type ErrorRequestHandler} from 'express'
import mongoose from 'mongoose'
import helmet from 'helmet'
import cors from 'cors'
import cookieParser from 'cookie-parser'
import {rateLimit} from 'express-rate-limit'
import {ZodError} from 'zod'
import {origin,service} from './config/env.js'
import {Failure,ok} from './utils/http.js'
import {auth} from './middleware/auth.js'
import {guests} from './routes/guest.js'
import {catalog} from './routes/catalog.js'
import {operations} from './routes/operations.js'
import {reports} from './routes/reports.js'
export const app=express()
app.use(helmet(),cors({origin,credentials:true}),cookieParser(),(req,res,next)=>{
 req.trace=crypto.randomUUID()
 res.setHeader('X-Request-Id',req.trace)
 if(req.method!=='GET'&&req.headers.origin&&req.headers.origin!==origin)return next(new Failure(403,'Open the configured public URL.'))
 next()
},express.json({limit:'128kb'}))
app.use('/api/v1/images',express.static('uploads',{immutable:true,maxAge:'1y'}))
app.get('/api/v1/health',async(_req,res)=>{
 const up=await fetch(service+'/actuator/health',{signal:AbortSignal.timeout(2500)}).then(r=>r.ok).catch(()=>false)
 ok(res,{mongo:mongoose.connection.readyState===1,spring:up},up&&mongoose.connection.readyState===1?200:503)
})
app.use('/api/v1',rateLimit({windowMs:60000,limit:3000,handler:(_req,_res,next)=>next(new Failure(429,'Please slow down.'))}))
app.use('/api/v1/auth',auth)
app.use('/api/v1',guests,operations,catalog,reports)
app.use((_req,_res,next)=>next(new Failure(404,'Not found.')))
const errors:ErrorRequestHandler=(e,req,res,_next)=>{
 let err=new Failure(503,'Temporarily unavailable. Please retry.')
 if(e instanceof Failure)err=e
 else if(e instanceof ZodError)err=new Failure(422,'Check '+(e.issues[0].path.join('.')||'your input')+'. '+e.issues[0].message,'INVALID')
 else if(e instanceof mongoose.Error.VersionError||e.code===11000)err=new Failure(409,'Already in use or updated by another diner. Refresh and try again.','CONFLICT')
 else if(e instanceof mongoose.Error.DocumentNotFoundError)err=new Failure(404,'Record not found.')
 else if(e.status===413||e.status===400)err=new Failure(e.status,'Invalid or oversized request.')
 else console.error(req.trace,e.name,e.code)
 res.status(err.status).json({success:false,error:{message:err.message,code:err.code,requestId:req.trace}})
}
app.use(errors)
