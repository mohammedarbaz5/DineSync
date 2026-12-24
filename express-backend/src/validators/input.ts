import {z} from 'zod'
export const label=z.string().trim().min(1).max(80),id=z.string().uuid(), role=z.enum(['ADMIN','WAITER','KITCHEN'])
const cost=z.number().int().min(0).max(1000000)
const choice=z.object({name:label,price:cost}).strict()
const image=z.string().regex(/^\/(food\/\d+\.webp|api\/v1\/images\/[a-f0-9-]+\.webp|logo\.svg)$/)
export const category=z.object({name:label,position:z.number().int().min(0).max(1000),active:z.boolean(),archived:z.boolean(),image}).strict()
export const menu=z.object({name:label,description:z.string().trim().min(3).max(500),image,category:id,veg:z.boolean(),price:cost.positive(),discount:z.number().int().min(0).max(9500),minutes:z.number().int().min(1).max(240),ingredients:z.array(label).min(1).max(30),allergens:z.array(label).max(20),available:z.boolean(),archived:z.boolean(),featured:z.boolean(),popular:z.boolean(),special:z.boolean(),spices:z.array(label).min(1).max(10),sizes:z.array(choice).min(1).max(10),extras:z.array(choice).max(15)}).strict()
export const table=z.object({number:z.string().trim().regex(/^[A-Za-z0-9-]{1,10}$/),capacity:z.number().int().min(1).max(40),active:z.boolean()}).strict()
export const staff=z.object({name:label,email:z.string().email().toLowerCase(),role,active:z.boolean(),password:z.string().min(10).max(72).optional()}).strict()
export const settings=z.object({name:label,address:label,contact:label,hours:label,currency:z.literal('INR'),logo:image,active:z.boolean(),zone:label.refine(x=>{try{new Intl.DateTimeFormat('en',{timeZone:x});return true}catch{return false}}),tax:z.number().int().min(0).max(5000),service:z.number().int().min(0).max(3000),overdue:z.number().int().min(1).max(240),minutes:z.number().int().min(1).max(240),notifications:z.boolean()}).strict()
export const line=z.object({itemId:id,qty:z.number().int().min(1).max(30),size:label,spice:label,extras:z.array(label).max(15),note:z.string().trim().max(240),shared:z.boolean()}).strict()
export const calls=z.enum(['Call waiter','Drinking water','Extra cutlery','Napkins','Additional plates','Table cleaning','Bill request','Other assistance'])
const score=z.number().int().min(1).max(5)
export const feedback=z.object({overall:score,food:score,service:score,comment:z.string().trim().max(500),dishes:z.array(z.object({itemId:id,rating:score})).max(100)}).strict()
export const ver=z.number().int().nonnegative()
export type Dish=z.infer<typeof menu>
export type Line=z.infer<typeof line>&{id:string;owner:string;stamp:string}
export type Person={id:string;name:string;left:boolean}
export type Order={session:string;table:string;id:string;status:string;total:number;lines:{item:{itemId:string;name:string}}[]}
export type Bill={id:string;orders:Order[];payments:{id:string}[];total:number;paid:number;shares:{owner:string;amount:number;paid:number}[]}
