import { spawn, type ChildProcess } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { existsSync } from 'node:fs'
import { createServer } from 'node:net'
import { resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import type { MongoMemoryReplSet } from 'mongodb-memory-server-core'
import { testMongo } from '../scripts/mongo.mjs'

// A test worker owns its database and every service it may stop or restart.
export class LocalStack {
  private mongo?: MongoMemoryReplSet
  private spring?: ChildProcess
  private gateway?: ChildProcess
  private web?: ChildProcess
  private env = {
    ...process.env,
    DEMO_MODE: 'true',
    RESTAURANT_ID: 'demo',
    JWT_SECRET: randomUUID(),
    DEMO_PASSWORD: randomUUID(),
    SERVICE_SECRET: randomUUID(),
    SERVICE_URL: 'http://127.0.0.1:8098',
    SPRING_PORT: '8098',
    SERVER_ADDRESS: '127.0.0.1',
    PORT: '5018',
    MONGO_URI: '',
  }

  private run(command: string, args: string[], cwd = '.') {
    return spawn(command, args, { cwd, env: this.env, stdio: 'inherit', windowsHide: true })
  }

  async start() {
    for (const file of [
      'spring-backend/target/orders-1.0.0.jar',
      'express-backend/dist/index.js',
      'frontend/dist/index.html',
    ]) {
      if (!existsSync(file)) throw Error('Run npm run build before the local browser tests.')
    }
    const url = new URL(process.env.PUBLIC_URL!)
    // A running demo on a test port must never satisfy our readiness checks.
    await Promise.all([this.env.SPRING_PORT, this.env.PORT, url.port].map(checkPort))
    this.mongo = await testMongo()
    this.env.MONGO_URI = this.mongo.getUri('dinesync_test')
    await this.startSpring()
    this.gateway = this.run(process.execPath, ['dist/index.js'], 'express-backend')
    await ready(this.gateway, 'http://127.0.0.1:' + this.env.PORT + '/api/v1/health')
    this.web = this.run(
      process.execPath,
      [
        'node_modules/vite/bin/vite.js',
        'preview',
        '--host',
        url.hostname,
        '--port',
        url.port,
        '--strictPort',
      ],
      'frontend',
    )
    await ready(this.web, url.origin + '/api/v1/health')
  }

  async startSpring() {
    const java = process.env.JAVA_HOME ? resolve(process.env.JAVA_HOME, 'bin/java') : 'java'
    this.spring = this.run(java, [
      '-Xmx384m',
      '-jar',
      'spring-backend/target/orders-1.0.0.jar',
      '--logging.level.root=WARN',
    ])
    await ready(this.spring, this.env.SERVICE_URL + '/actuator/health')
  }

  async stopSpring() {
    await stop(this.spring)
  }

  async close() {
    await Promise.all([stop(this.web), stop(this.gateway), this.stopSpring()])
    await this.mongo?.stop()
  }
}

async function checkPort(port: string) {
  const server = createServer().listen(Number(port), '127.0.0.1')
  await once(server, 'listening')
  await new Promise<void>((resolve) => server.close(() => resolve()))
}

async function ready(child: ChildProcess, url: string) {
  for (let i = 0; i < 240; i++) {
    if (child.exitCode !== null || child.signalCode)
      throw Error('Service exited before ' + url + ' was ready')
    if (
      await fetch(url, { signal: AbortSignal.timeout(2500) })
        .then((r) => r.ok)
        .catch(() => false)
    )
      return
    await delay(500)
  }
  throw Error('Timed out waiting for ' + url)
}

async function stop(child?: ChildProcess) {
  if (!child || child.exitCode !== null || child.signalCode) return
  const exited = once(child, 'exit')
  child.kill()
  await exited
}
