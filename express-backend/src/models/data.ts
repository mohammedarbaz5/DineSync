import mongoose,{Schema} from 'mongoose'
import {randomUUID} from 'node:crypto'
import {z} from 'zod'
import {rid} from '../config/env.js'
import type {settings,staff,category,table,Dish,Line,Person,feedback} from '../validators/input.js'

export const uuid=():string=>randomUUID()
type Base={_id:string,restaurant:string,createdAt:Date,updatedAt:Date,__v:number}
const text={type:String,required:true},flag={type:Boolean,required:true},positive={type:Number,required:true,min:1}
function collection<T>(name:string,fields:Record<string,unknown>,unique?:string){
 const schema=new Schema({_id:{...text,default:uuid},restaurant:{...text,default:rid,enum:[rid]},...fields},{timestamps:true,optimisticConcurrency:true,strict:'throw',collection:name})
 if(unique)schema.index({restaurant:1,[unique]:1},{unique:true})
 return mongoose.model(name,schema) as unknown as mongoose.Model<Base&T>
}
export const Restaurant=collection<z.infer<typeof settings>>('restaurants',{name:text,address:text,contact:text,hours:text,logo:text,active:flag,currency:text,zone:text,tax:Number,service:Number,overdue:positive,minutes:positive,notifications:flag},'name')
export const Staff=collection<Omit<z.infer<typeof staff>,'password'>&{hash:string,revision:number}>('staff',{name:text,email:text,role:text,hash:text,active:flag,revision:{type:Number,default:0}},'email')
export const Category=collection<z.infer<typeof category>>('categories',{name:text,position:Number,active:flag,archived:flag,image:text},'name')
const opts=[{_id:false,name:text,price:{type:Number,min:0,required:true}}]
export const Menu=collection<Dish>('menuItems',{name:text,category:{...text,index:true},description:text,image:text,veg:flag,price:positive,discount:Number,minutes:positive,ingredients:[String],allergens:[String],available:flag,archived:flag,featured:flag,popular:flag,special:flag,spices:[String],sizes:opts,extras:opts},'name')
export const Table=collection<z.infer<typeof table>&{token:string,dirty:boolean}>('tables',{number:text,capacity:positive,active:flag,token:{...text,unique:true,default:uuid},dirty:{type:Boolean,default:false}},'number')
export type Visit={table:string,number:string,active:boolean,participants:Person[],cart:Line[],pending?:{key:string,body:unknown,version:number},last?:{key:string,version:number,order:unknown},closedAt?:Date}
export const Session=collection<Visit>('tableSessions',{table:text,number:text,active:flag,participants:[{_id:false,id:text,name:text,left:flag}],cart:[{_id:false,id:text,itemId:text,qty:{...positive,max:30},owner:text,size:text,spice:text,extras:[String],note:String,shared:flag,stamp:text}],pending:Schema.Types.Mixed,last:Schema.Types.Mixed,closedAt:Date})
Session.schema.index({table:1},{unique:true,partialFilterExpression:{active:true}})
Session.schema.index({active:1,createdAt:-1})
export const Call=collection<{session:string,owner:string,kind:string,message:string,status:string,open:boolean}>('assistanceRequests',{session:text,owner:text,kind:text,message:String,status:text,open:flag})
Call.schema.index({session:1,kind:1},{unique:true,partialFilterExpression:{open:true}})
export const Feedback=collection<z.infer<typeof feedback>&{session:string,owner:string,name:string}>('feedback',{session:text,owner:text,name:text,overall:positive,food:positive,service:positive,comment:String,dishes:[{_id:false,itemId:text,rating:positive}]})
Feedback.schema.index({session:1,owner:1},{unique:true})
Feedback.schema.index({createdAt:-1})
export const Audit=collection<{actor:string,action:string,resource:string}>('auditLogs',{actor:text,action:text,resource:text})
export const Login=collection<{user:string,expires:Date,digest:string}>('logins',{user:text,digest:text,expires:{type:Date,expires:0}})
export const collections:Pick<mongoose.Model<unknown>,"collection"|"createIndexes">[]=[Restaurant,Staff,Category,Menu,Table,Session,Call,Feedback,Audit,Login]
export async function venue(){return Restaurant.findOne({restaurant:rid}).orFail().lean()}
