import {describe,it,beforeAll,afterAll,expect} from 'vitest'
import mongoose from 'mongoose'
import {MongoMemoryReplSet} from 'mongodb-memory-server-core'
import {existsSync} from 'node:fs'
import {resolve} from 'node:path'
import {createServer} from 'node:http'
import request from 'supertest'
import {io} from 'socket.io-client'
import bcrypt from 'bcryptjs'
import {randomUUID} from 'node:crypto'
let repl:MongoMemoryReplSet
let api:ReturnType<typeof request>,http:ReturnType<typeof createServer>
let sockets:ReturnType<typeof import('../src/sockets/live').sockets>
let waiter:string,a:string,b:string,c:string,session:string,itemId:string,key:string
const auth=(x:string)=>({Authorization:'Bearer '+x})
const line=()=>({itemId,qty:1,size:'Regular',spice:'Mild',note:'',extras:[],shared:false})
beforeAll(async()=>{
 const file=resolve('../.local/mongod.exe')
 repl=await MongoMemoryReplSet.create({binary:{version:'7.0.24',systemBinary:existsSync(file)?file:undefined},replSet:{count:1,storageEngine:'wiredTiger'}})
 const uri=repl.getUri('dinesync_test')
 Object.assign(process.env,{DEMO_MODE:'true',MONGO_URI:uri,RESTAURANT_ID:'demo',JWT_SECRET:randomUUID(),SERVICE_SECRET:randomUUID(),SERVICE_URL:'http://127.0.0.1:1',PUBLIC_URL:'http://localhost:5173',DEMO_PASSWORD:randomUUID()})
 const {app}=await import('../src/app')
 const models=await import('../src/models/data')
 await mongoose.connect(uri)
 await Promise.all(models.collections.map(x=>x.createIndexes()))
 await models.Restaurant.create({name:'Cafe',address:'Hyderabad',zone:'Asia/Kolkata',currency:'INR',tax:500,service:0,contact:'Cafe',hours:'Daily',logo:'/logo.svg',active:true,minutes:10,overdue:20,notifications:true})
 const cat=await models.Category.create({name:'Mains',image:'/food/1.webp',active:true,archived:false})
 const d=await models.Menu.create({name:'Pasta',description:'Pesto pasta',category:cat._id,price:20000,discount:0,image:'/food/16.webp',available:true,veg:true,minutes:10,spices:['Mild'],sizes:[{name:'Regular',price:0}],featured:true,archived:false,special:false,popular:true})
 itemId=d._id
 const t=await models.Table.create({number:'01',capacity:4,active:true})
 const u=await models.Table.create({number:'02',capacity:4,active:true})
 key=t.token
 await models.Staff.create({role:'WAITER',email:'w@example.org',name:'W',active:true,hash:await bcrypt.hash('test-password',4)})
 http=createServer(app)
 sockets=(await import('../src/sockets/live')).sockets(http)
 await new Promise<void>(r=>http.listen(0,()=>r()))
 api=request(http)
 async function join(name:string,token:string){const r=await api.post('/api/v1/sessions/join').send({name,token}).expect(201);return r.body.data.access}
 a=await join('A',key);b=await join('B',key);c=await join('C',u.token)
 session=(await api.get('/api/v1/cart').set(auth(a))).body.data.id
},120000)
afterAll(async()=>{await sockets?.close();await mongoose.disconnect();await repl?.stop()},40000)
describe('Gateway and replica set',()=>{
 it('checks bcrypt and roles',async()=>{
 await api.post('/api/v1/auth/login').send({email:'w@example.org',password:'bad'}).expect(401)
 const result=await api.post('/api/v1/auth/login').send({email:'w@example.org',password:'test-password'}).expect(200)
 waiter=result.body.data.access
 await api.get('/api/v1/admin/staff').set(auth(waiter)).expect(403)
 await api.get('/api/v1/auth/me').set(auth(waiter)).expect(200)
 })
 it('requires the refresh cookie and header, then revokes both tokens on logout', async () => {
  const signed = await api.post('/api/v1/auth/login').send({demo:'WAITER'}).expect(200)
  const session = signed.body.data.actor.session
  const cookie = signed.headers['set-cookie'][0].split(';')[0]
  const refresh = () => api.post('/api/v1/auth/refresh').send({session})
  await refresh().set('Cookie',cookie).expect(403)
  await refresh().set('X-DineSync','1').expect(401)
  const renewed = await refresh().set('Cookie',cookie).set('X-DineSync','1').expect(200)
  const headers = auth(renewed.body.data.access)
  await api.get('/api/v1/auth/me').set(headers).expect(200)
  await api.post('/api/v1/auth/logout').set(headers).expect(200)
  await api.get('/api/v1/auth/me').set(headers).expect(401)
  await refresh().set('Cookie',cookie).set('X-DineSync','1').expect(401)
 })
 it('validates QR and session scope',async()=>{
 await api.get('/api/v1/tables/public/'+key).expect(200)
 await api.get('/api/v1/tables/public/'+randomUUID()).expect(404)
 await api.get('/api/v1/bills/'+session).set(auth(c)).expect(403)
 })
 it('rejects unknown menu choices and quantities',async()=>{
 for(const change of [{qty:0},{size:'Huge'},{extras:['secret']},{price:1}]){
 const version=(await api.get('/api/v1/cart').set(auth(a))).body.data.version
 await api.post('/api/v1/cart/items').set(auth(a)).send({version,line:{...line(),...change}}).expect(422)
 }
 })
 it('serializes concurrent edits, shares one cart and isolates guests',async()=>{
 const v=(await api.get('/api/v1/cart').set(auth(a))).body.data.version
 const results=await Promise.all([a,b].map(x=>api.post('/api/v1/cart/items').set(auth(x)).send({version:v,line:line()})))
 expect(results.map(x=>x.status).sort()).toEqual([200,409])
 const state=(await api.get('/api/v1/cart').set(auth(b))).body.data
 expect(state.cart.length).toBe(1)
 expect((await api.get('/api/v1/cart').set(auth(c))).body.data.cart).toEqual([])
 const owner=results[0].status===200?a:b,path='/api/v1/cart/items/'+state.cart[0].id
 await api.delete(path).set(auth(owner===a?b:a)).send({version:state.version}).expect(403)
 await api.patch(path).set(auth(owner)).send({version:state.version,line:{...line(),qty:2}}).expect(200)
 })
 it('authenticates sockets and refuses arbitrary credentials',async()=>{
 const address=http.address()
 if(!address||typeof address==='string')throw Error()
 for(const access of ['invalid',a]){
 const s=io('http://127.0.0.1:'+address.port,{auth:{access},reconnection:false})
 const result=await new Promise<boolean>(r=>{s.on('connect',()=>r(true));s.on('connect_error',()=>r(false))})
 s.disconnect()
 expect(result).toBe(access===a)
 }
 })
 it('deduplicates waiter calls and requires acknowledgement',async()=>{
 const call=()=>api.post('/api/v1/assistance').set(auth(a)).send({kind:'Napkins'})
 const r=await call().expect(201)
 await call().expect(409)
 const path='/api/v1/assistance/'+r.body.data._id+'/status'
 await api.patch(path).set(auth(waiter)).send({status:'COMPLETED'}).expect(409)
 for(const status of ['ACKNOWLEDGED','COMPLETED'])await api.patch(path).set(auth(waiter)).send({status}).expect(200)
 })
 it('persists the frozen cart on an unavailable Spring service',async()=>{
 const version=(await api.get('/api/v1/cart').set(auth(a))).body.data.version,key=randomUUID()
 await api.post('/api/v1/cart/submit').set(auth(a)).set('Idempotency-Key',key).send({version}).expect(503)
 const state=(await api.get('/api/v1/cart').set(auth(a))).body.data
 expect(state.pending).toBe(key);expect(state.cart[0].qty).toBe(2)
 })
})
