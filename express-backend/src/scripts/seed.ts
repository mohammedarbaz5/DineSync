import bcrypt from 'bcryptjs'
import {demo,demoPassword} from '../config/env.js'
import {Menu,Category,Session,Table,Staff,Feedback,Restaurant,Call,uuid,collections} from '../models/data.js'
import {spring} from '../clients/spring.js'
import {snapshot,location} from '../services/checkout.js'
import {notify} from '../sockets/live.js'
import {check} from '../utils/http.js'
const groups=['Starters','Indian Main Course','Biryani','Pizza','Burgers','Pasta','Chinese','Desserts','Beverages','Combos']
const dishes:[number,string,number,number,boolean,string,string][]=[
[0,'Paneer Tikka',269,15,true,'Paneer, peppers, yoghurt, ajwain','Milk'],
[0,'Chicken Tikka',319,18,false,'Chicken, Kashmiri chilli, yoghurt, lemon','Milk'],
[0,'Vegetable Spring Rolls',189,12,true,'Wheat pastry, cabbage, carrots, soy sauce','Wheat, Soy'],
[1,'Butter Chicken',379,22,false,'Tandoori chicken, tomato, cream, fenugreek','Milk, Cashews'],
[1,'Dal Makhani',259,14,true,'Black lentils, kidney beans, butter, cream','Milk'],
[2,'Hyderabadi Chicken Biryani',349,24,false,'Chicken, aged basmati, saffron, fried onions, yoghurt','Milk'],
[2,'Vegetable Dum Biryani',269,20,true,'Basmati, carrots, peas, mint, ghee','Milk'],
[2,'Mutton Biryani',459,25,false,'Slow-cooked lamb, basmati, mace, ghee','Milk'],
[3,'Margherita Pizza',299,16,true,'San Marzano tomato, mozzarella, fresh basil, sourdough','Wheat, Milk'],
[3,'Farmhouse Pizza',379,18,true,'Peppers, mushrooms, olives, mozzarella, sourdough','Wheat, Milk'],
[3,'Chicken Tikka Pizza',429,19,false,'Chicken, onions, mozzarella, coriander, sourdough','Wheat, Milk'],
[4,'Crispy Chicken Burger',249,14,false,'Fried chicken, lettuce, brioche, chilli mayo','Egg, Wheat, Milk, Sesame'],
[4,'Garden Burger',199,12,true,'Vegetable patty, onion, lettuce, sesame bun','Wheat, Sesame'],
[4,'Double Lamb Cheeseburger',389,18,false,'Lamb patties, cheddar, pickles, brioche','Wheat, Milk, Egg, Sesame'],
[5,'Fettuccine Alfredo',329,17,true,'Fettuccine, cream, aged cheese, black pepper','Milk, Wheat'],
[5,'Penne Arrabbiata',279,16,true,'Penne, tomato, chilli flakes, garlic','Wheat'],
[5,'Basil Pesto Spaghetti',329,17,true,'Spaghetti, basil, pine nuts, olive oil, cheese','Milk, Wheat, Pine nuts'],
[6,'Vegetable Hakka Noodles',219,14,true,'Wheat noodles, peppers, spring onions, soy','Wheat, Soy'],
[6,'Chilli Chicken',289,17,false,'Chicken, peppers, garlic, dark soy','Soy, Wheat'],
[6,'Veg Manchurian',239,13,true,'Cabbage, carrots, ginger, soy sauce','Soy, Wheat'],
[7,'Chocolate Brownie',189,8,false,'Dark chocolate, butter, eggs, vanilla ice cream','Egg, Milk, Wheat'],
[7,'Gulab Jamun',129,6,true,'Khoya, cardamom syrup, pistachios','Milk, Wheat, Pistachios'],
[7,'Blueberry Cheesecake',239,6,false,'Blueberries, cream cheese, egg, biscuit base','Milk, Egg, Wheat'],
[8,'Mango Mojito',169,5,true,'Mango, mint, lime, sparkling water',''],
[8,'Cold Coffee',149,6,true,'Espresso, chilled milk, chocolate, cream','Milk'],
[8,'Fresh Lime Soda',109,4,true,'Fresh lime, soda water, mint',''],
[9,'Garden Burger & Fries',289,16,true,'Garden burger, lettuce, cheese, fries','Wheat, Milk, Sesame'],
[9,'Butter Chicken & Naan',469,24,false,'Chicken, creamy tomato gravy, garlic naan','Milk, Wheat, Cashews'],
[9,'Paneer Rice Bowl',329,15,true,'Paneer butter masala, cumin rice, coriander','Milk, Cashews'],
[0,'Golden Fries',139,9,true,'Potatoes, sea salt, cracked pepper','']]
let running:Promise<void>|undefined
export function seed(reset=false){
 check(demo,403,'Demo is disabled.')
 if(!running)running=populate(reset).finally(()=>{running=undefined})
 return running
}
async function populate(reset:boolean){
 if(await Restaurant.exists({_id:'saffron'})&&!reset&&await Session.countDocuments()>=80)return
 await spring('/demo',undefined,'DELETE')
 for(const model of collections)await model.collection.deleteMany({restaurant:'demo'})
 const v=(await Restaurant.create({_id:'saffron',name:'The Saffron Table',address:'Jubilee Hills, Hyderabad, India',contact:'hello@saffron.example',logo:'/logo.svg',currency:'INR',zone:'Asia/Kolkata',tax:500,service:0,overdue:20,minutes:15,notifications:true,hours:'11 am – 11 pm',active:true})).toObject()
 const hash=await bcrypt.hash(demoPassword,12)
 for(const [i,name] of ['Arbaz','Meera','Kabir','Sana','Rohan','Isha'].entries()){
 const role=i===0?'ADMIN':i<3?'KITCHEN':'WAITER'
 await Staff.create({role,name,email:name.toLowerCase()+'@dinesync.example',active:true,hash})
 }
 const tables=await Table.create(Array.from({length:12},(_,i)=>({number:String(i+1).padStart(2,'0'),capacity:[4,6,4,4,2,6][i%6],active:true})))
 const categories=await Category.create(groups.map((name,position)=>({name,position,active:true,archived:false,image:'/food/'+[0,3,5,8,11,14,17,21,23,27][position]+'.webp'})))
 const items=await Menu.create(dishes.map(([g,name,price,minutes,veg,ingredients,allergens],i)=>{
 const sweet=g===7||g===8
 return {name,description:ingredients+'. '+['A house favourite, finished to order.','A generous serving from our kitchen.','Made fresh for your table.'][i%3],price:price*100,minutes,veg,category:categories[g]._id,ingredients:ingredients.split(', '),allergens:allergens?allergens.split(', '):[],archived:false,available:true,popular:[0,5,8,11,20,24].includes(i),special:[3,10,23].includes(i),featured:[5,8,11,23].includes(i),image:'/food/'+(i<15?i:i+1)+'.webp',discount:i===10?1000:0,spices:sweet?['Classic','Less sweet']:['Medium','Mild','Hot'],sizes:[{name:'Regular',price:0},{name:'Large',price:sweet?5000:9500}],extras:sweet?[{name:g===8?'Extra ice':'Berry coulis',price:g===8?0:3500}]:[{name:g===3?'Extra basil':'Mint chutney',price:2500},{name:'Chilli flakes',price:1000}]}
 }))
 const names=['Arjun','Noor','Aditi','Nikhil','Ayesha','Rehan','Lina','Kavya']
 const now=new Date()
 for(let i=0;i<80;i++){
 const live=i<4,table=tables[live?[0,1,5,7][i]:i%12],guest={name:names[i%8],id:uuid()},session=uuid()
 const at=new Date(now.getTime()-(live?(i*7+2)*60000:((i-4)%30)*86400000+(i*137%680+50)*60000))
 const rows=[items[(i*7)%30],items[(i*11+5)%30]]
 const lines=rows.map((d,j)=>snapshot({itemId:d._id,id:uuid(),owner:guest.id,qty:j===1?1:1+i%3,size:'Regular',spice:d.spices[0],note:i%4===1&&!j?'Please serve on the side':'',extras:[],shared:false,stamp:''},d.toObject(),v,groups[categories.findIndex(c=>c._id===d.category)]).item)
 await spring('/demo',{order:{session,key:uuid(),table:table.number,venue:location(v),guests:[guest],items:lines},at,steps:live?i:4,method:['UPI','CARD','UPI','CASH'][i%4]})
 await Session.create({_id:session,table:table._id,number:table.number,participants:[{...guest,left:false}],active:live,createdAt:at,closedAt:live?undefined:new Date(+at+2400000)})
 if(i===1||i===2)await Call.create({session,kind:i===1?'Drinking water':'Napkins',message:'',status:i===1?'PENDING':'ACKNOWLEDGED',open:true,owner:guest.id})
 if(!live&&i%3===0){
 const rating=[5,4,5,3,5,4,2][i%7]
 await Feedback.create({session,owner:guest.id,name:guest.name,overall:rating,food:rating,service:Math.min(5,rating+1),dishes:[{itemId:rows[0]._id,rating}],comment:rating<4?'Lovely staff, though the food took a while.':i%2?'Fresh flavours and very attentive service.':'We loved sharing the meal. Will return!',createdAt:new Date(+at+2200000)})
 }
 }
 notify('reset')
}
