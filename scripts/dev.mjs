import './env.mjs'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { existsSync } from 'node:fs'
import { createConnection } from 'node:net'
import { mongo } from './mongo.mjs'
process.loadEnvFile()
const jar = 'spring-backend/target/orders-1.0.0.jar'
if (!existsSync(jar) || !existsSync('express-backend/dist/index.js'))
  throw Error('Run npm run build first')
const localMongo =
  process.env.MONGO_URI.startsWith('mongodb://127.0.0.1:27017/') && !process.env.EXTERNAL_MONGO
const webPort = new URL(process.env.PUBLIC_URL).port || '5173'
// Check before opening the persistent data directory. A second copy must not
// start on a different Mongo port while the clients still connect to 27017.
const ports = [webPort, process.env.PORT || '5000', process.env.SPRING_PORT || '8080'].map(Number)
if (localMongo) ports.push(27017)
if (new Set(ports).size !== ports.length) throw Error('Give each service a different port in .env')
for (const port of ports) {
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('Invalid port in .env')
  // Windows can allow a wildcard bind even while a loopback listener owns the port.
  const probe = createConnection({ port, host: '127.0.0.1', signal: AbortSignal.timeout(3000) })
  try {
    await once(probe, 'connect')
    throw Error(`Port ${port} is unavailable. Check running services and .env.`)
  } catch (error) {
    if (error.code !== 'ECONNREFUSED') throw error
  } finally {
    probe.destroy()
  }
}

const stopDB = localMongo ? await mongo() : async () => {}
const children = []
let stopping = false

async function stop() {
  if (stopping) return
  stopping = true
  for (const child of children) {
    if (child.pid && child.exitCode === null && child.signalCode === null) child.kill()
  }
  await stopDB()
}
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, stop)

function run(name, bin, args, cwd = '.') {
  const child = spawn(bin, args, { cwd, stdio: 'inherit', windowsHide: true })
  children.push(child)
  child.on('error', (error) => console.error(`${name} failed:`, error.message))
  // A failed spawn also emits close. Tear down the whole demo in either case.
  child.once('close', (code, signal) => {
    if (stopping) return
    console.error(`${name} exited unexpectedly (${signal ?? code}). Stopping DineSync.`)
    process.exitCode = 1
    void stop()
  })
}
run('Spring', process.env.JAVA_HOME ? process.env.JAVA_HOME + '/bin/java' : 'java', [
  '-Xmx384m',
  '-jar',
  jar,
])
run('Gateway', process.execPath, ['dist/index.js'], 'express-backend')
run(
  'Vite',
  process.execPath,
  ['node_modules/vite/bin/vite.js', '--host', '0.0.0.0', '--port', webPort],
  'frontend',
)
