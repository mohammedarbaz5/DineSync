import fs from 'node:fs'
import {randomBytes} from 'node:crypto'
if(!fs.existsSync('.env'))fs.writeFileSync('.env',fs.readFileSync('.env.example','utf8').replace(/=generate/g,()=> '='+randomBytes(32).toString('hex')),{flag:'wx',mode:0o600})
