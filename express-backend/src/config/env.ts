import dotenv from 'dotenv'
dotenv.config({path:'../.env',quiet:true})
function required(key:string,n=1){const v=process.env[key];if(!v||v.length<n) throw Error('Configure '+key);return v}
export const demo=process.env.DEMO_MODE==='true', rid=required('RESTAURANT_ID'), uri=required('MONGO_URI'),origin=new URL(required('PUBLIC_URL')).origin,secret=required('JWT_SECRET',32),internal=required('SERVICE_SECRET',32),service=required('SERVICE_URL')
export const demoPassword=demo?required('DEMO_PASSWORD',12):''
if(demo && (!['/dinesync_demo','/dinesync_test'].includes(new URL(uri).pathname)||rid!=='demo'))throw Error('Use a dedicated demo database')
if(!demo && (rid==='demo'||/\/dinesync_(demo|test)\b/.test(uri)))throw Error('Production must use a separate database')
