import './env.mjs'
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
import { mongo } from './mongo.mjs'
process.loadEnvFile()
mkdirSync('.local', { recursive: true })
const jar = 'spring-backend/target/orders-1.0.0.jar'
if (!existsSync(jar) || !existsSync('express-backend/dist/index.js'))
  throw Error('Run npm run build first')
const stopDB =
  process.env.MONGO_URI.startsWith('mongodb://127.0.0.1:27017/') && !process.env.EXTERNAL_MONGO
    ? await mongo()
    : async () => {}
function run(bin, args, cwd = '.') {
  const child = spawn(bin, args, { cwd, stdio: 'inherit', windowsHide: true })
  child.on('exit', (code) => console.log(bin, 'exited', code))
  return child
}
const java = run(process.env.JAVA_HOME ? process.env.JAVA_HOME + '/bin/java' : 'java', [
  '-Xmx384m',
  '-jar',
  jar,
])
const gateway = run(process.execPath, ['dist/index.js'], 'express-backend')
const web = run(
  process.execPath,
  [
    'node_modules/vite/bin/vite.js',
    '--host',
    '0.0.0.0',
    '--port',
    new URL(process.env.PUBLIC_URL).port || '5173',
  ],
  'frontend',
)
for (const signal of ['SIGINT', 'SIGTERM'])
  process.once(signal, async () => {
    gateway.kill()
    web.kill()
    java.kill()
    await stopDB()
    process.exit()
  })
