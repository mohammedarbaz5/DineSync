process.loadEnvFile()
const mode=process.argv[2]
const base=process.env.PUBLIC_URL+'/api/v1'
async function call(path,data,access){
 const r=await fetch(base+path,{method:data?'POST':'GET',headers:{'Content-Type':'application/json',...access?{Authorization:'Bearer '+access}:{}},body:JSON.stringify(data)})
 const json=await r.json()
 if(!r.ok)throw Error(json.error?.message||JSON.stringify(json.data))
 return json.data
}
if(mode!=='health'){
 if(process.env.DEMO_MODE!=='true'||!['seed','reset'].includes(mode))throw Error('Use an isolated demo')
 const {access}=await call('/auth/login',{demo:'ADMIN'})
 await call('/demo/'+mode,{},access)
}
console.log(await call('/health'))
