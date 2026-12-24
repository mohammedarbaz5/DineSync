import {Router} from 'express'
import {z} from 'zod'
import {Feedback,Session,Table,Call,venue} from '../models/data.js'
import {admin} from '../middleware/auth.js'
import {spring} from '../clients/spring.js'
import {ok,check} from '../utils/http.js'
export const reports=Router()
const range=z.object({from:z.string().datetime(),until:z.string().datetime()})
reports.get('/admin/feedback',admin,async(req,res)=>{
 const {from,until}=range.parse(req.query)
 const rating=z.coerce.number().int().min(1).max(5).optional().parse(req.query.rating)
 ok(res,await Feedback.find({createdAt:{$gte:new Date(from),$lt:new Date(until)},...rating?{overall:rating}:{}}).sort('-createdAt').limit(500))
})
reports.get(['/admin/analytics','/admin/dashboard','/admin/reports','/admin/reports/export'],admin,async(req,res)=>{
 const {from,until}=range.parse(req.query)
 check(from<until,422,'Choose a valid date range.')
 const v=await venue()
 const [stats,active,tables,pending,scores]=await Promise.all([
 spring<{charts:Record<string,Record<string,number>>}>('/analytics?'+new URLSearchParams({from,until,zone:v.zone})),
 Session.find({active:true}).distinct('table'),Table.find({active:true,dirty:false}).lean(),Call.countDocuments({open:true}),
 Feedback.aggregate([{$match:{createdAt:{$gte:new Date(from),$lt:new Date(until)}}},{$group:{_id:'$overall',count:{$sum:1}}}])])
 const count=scores.reduce((n,r)=>n+r.count,0)
 stats.charts.Ratings=Object.fromEntries(scores.map(r=>[r._id+' stars',r.count]))
 if(req.path.endsWith('export')){
 const quote=(s:string)=>'"'+s.replace(/^[=+@\-\s]/,"'$&").replaceAll('"','""')+'"'
 const csv=Object.entries(stats.charts).flatMap(([chart,values])=>Object.entries(values).map(([k,value])=>[quote(chart),quote(k),value].join(',')))
 res.attachment('DineSync.csv').send(['Metric,Label,Value (money in paise)',...csv].join('\r\n'));return
 }
 ok(res,{...stats,active:active.length,available:tables.filter(t=>!active.includes(t._id)).length,pending,rating:count?+(scores.reduce((n,r)=>n+r._id*r.count,0)/count).toFixed(2):null})
})
