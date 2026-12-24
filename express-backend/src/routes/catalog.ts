import express,{Router} from 'express'
import {z} from 'zod'
import sharp from 'sharp'
import fs from 'node:fs/promises'
import bcrypt from 'bcryptjs'
import QR from 'qrcode'
import PDF from 'pdfkit'
import {staff,table,menu,settings,category,id} from '../validators/input.js'
import {admin,allow} from '../middleware/auth.js'
import {Audit,Category,Login,Menu,Staff,Table,Session,Restaurant,uuid,venue} from '../models/data.js'
import {notify} from '../sockets/live.js'
import {ok,check} from '../utils/http.js'
import {origin,demo} from '../config/env.js'
import {seed} from '../scripts/seed.js'
export const catalog=Router()
export const qrUrl=(token:string)=>origin+'/table/'+token
catalog.get('/demo',async(_req,res)=>{
 const table=demo?await Table.findOne({number:'07',active:true}):null
 const url=table?qrUrl(table.token):null
 ok(res,{demo,url,token:table?.token,qr:url&&await QR.toDataURL(url,{width:300,margin:1}),local:/localhost|127\.0\.0\.1/.test(origin)})
})
catalog.post('/demo/:action',admin,async(req,res)=>{await seed(z.enum(['reset','seed']).parse(req.params.action)==='reset');ok(res)})
catalog.get('/menu',allow(),async(req,res)=>{
 const categories=await Category.find(req.actor.role==='ADMIN'?{}:{active:true,archived:false}).sort('position')
 const items=await Menu.find(req.actor.role==='ADMIN'?{}:{archived:false,category:{$in:categories.map(c=>c._id)}})
 ok(res,{items,categories,settings:await venue()})
})
catalog.get('/categories',allow(),async(_req,res)=>ok(res,await Category.find({active:true,archived:false}).sort('position')))
catalog.get('/menu/:id',allow(),async(req,res)=>ok(res,await Menu.findById(id.parse(req.params.id)).orFail()))
catalog.post('/admin/images',admin,express.raw({type:['image/jpeg','image/png','image/webp'],limit:'4mb'}),async(req,res)=>{
 check(Buffer.isBuffer(req.body),422,'Choose a JPEG, WebP or PNG image.')
 const buffer=await sharp(req.body,{limitInputPixels:20000000}).resize(960,720,{fit:'inside',withoutEnlargement:true}).webp().toBuffer().catch(()=>null)
 check(buffer,422,'Cannot process this image.')
 const file=uuid()+'.webp';await fs.mkdir('uploads',{recursive:true});await fs.writeFile('uploads/'+file,buffer)
 ok(res,'/api/v1/images/'+file,201)
})
catalog.get('/admin/settings',admin,async(_req,res)=>ok(res,await venue()))
catalog.get('/admin/staff',admin,async(_req,res)=>ok(res,{staff:await Staff.find().select('-hash'),activity:await Audit.find().sort('-createdAt').limit(100)}))
catalog.get('/admin/tables',admin,async(_req,res)=>ok(res,{tables:await Table.find().sort('number'),sessions:await Session.find({active:true}).select('table number createdAt participants')}))
catalog.get('/admin/tables/:id/qr',admin,async(req,res)=>{
 const t=await Table.findById(id.parse(req.params.id)).orFail(),url=qrUrl(t.token),name='Table-'+t.number
 if(req.query.type==='svg'){res.attachment(name+'.svg').send(await QR.toString(url,{type:'svg'}));return}
 const png=await QR.toBuffer(url,{width:720})
 if(req.query.type==='pdf'){
 const pdf=new PDF({size:'A5',margin:30});res.attachment(name+'.pdf');pdf.pipe(res)
 pdf.fontSize(24).text((await venue()).name,{align:'center'}).moveDown().text('Table '+t.number,{align:'center'})
 pdf.image(png,49,150,{width:320});pdf.fontSize(16).text('Scan. Order. Enjoy.',30,500,{align:'center'});pdf.end()
 }else res.attachment(name+'.png').send(png)
})
catalog.patch('/menu/:id/availability',admin,async(req,res)=>{
 const d=await Menu.findByIdAndUpdate(id.parse(req.params.id),{available:z.boolean().parse(req.body.available)},{new:true}).orFail()
 notify('menu:availabilityChanged');ok(res,d)
})
async function save(resource:string,key:string|undefined,body:unknown,actor:string){
 switch(resource){
 case 'admin/settings':return Restaurant.findOneAndUpdate({},settings.parse(body),{new:true}).orFail()
 case 'menu':{
 const item=menu.parse(body)
 check(await Category.exists({_id:item.category,archived:false}),422,'Select an active category.')
 for(const group of [item.extras,item.sizes])check(new Set(group.map(o=>o.name)).size===group.length,422,'Use unique option names.')
 return key?Menu.findByIdAndUpdate(key,item,{new:true}).orFail():Menu.create(item)
 }
 case 'categories':{
 const c=category.parse(body)
 if(key&&c.archived)check(!await Menu.exists({category:key,archived:false}),409,'Move or archive dishes in this category first.')
 return key?Category.findByIdAndUpdate(key,c,{new:true}).orFail():Category.create(c)
 }
 case 'admin/tables':{
 const data=table.extend({regenerate:z.boolean().optional()}).parse(body)
 const {regenerate,...input}=data
 if(!key)return Table.create(input)
 const old=await Table.findById(key).orFail()
 if(old.number!==input.number||!input.active||regenerate)check(!await Session.exists({table:key,active:true}),409,'Close the table first.')
 return Table.findByIdAndUpdate(key,{...input,...(regenerate?{token:uuid()}:{})},{new:true})
 }
 case 'admin/staff':{
 const {password,...input}=staff.parse(body)
 check(key||password,422,'Enter a password with 10 or more characters.')
 check(key!==actor||input.active&&input.role==='ADMIN',409,'Keep your own administrator access.')
 const data={...input,...(password?{hash:await bcrypt.hash(password,12)}:{})}
 if(key){await Staff.findByIdAndUpdate(key,data).orFail();await Login.deleteMany({user:key})}
 else await Staff.create(data)
 return input
 }
 }
}
for(const resource of ['admin/tables','admin/staff','admin/settings','menu','categories']){
 catalog.route('/'+resource+'{/:id}').all(admin).all(async(req,res)=>{
 const key=id.optional().parse(req.params.id)
 check(req.method==='PATCH'&&(key||resource==='admin/settings')||req.method==='POST'&&!key||req.method==='DELETE'&&key&&resource==='menu',405)
 const result=req.method==='DELETE'?await Menu.findByIdAndUpdate(key,{archived:true},{new:true}).orFail():await save(resource,key,req.body,req.actor.id)
 await Audit.create({actor:req.actor.id,action:req.method+' '+resource,resource:key||resource})
 notify(resource==='admin/tables'?'table:updated':'menu:updated');ok(res,result)
 })
}
