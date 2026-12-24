import { MongoMemoryReplSet } from 'mongodb-memory-server-core'
import { resolve } from 'node:path'
import { mkdirSync, existsSync } from 'node:fs'
const file = resolve('.local/mongod.exe')
const binary = { version: '7.0.24', systemBinary: existsSync(file) ? file : undefined }
export function testMongo() {
  return MongoMemoryReplSet.create({ binary, replSet: { count: 1, storageEngine: 'wiredTiger' } })
}
export async function mongo() {
  mkdirSync('.local/db', { recursive: true })
  const repl = await MongoMemoryReplSet.create({
    binary,
    replSet: { name: 'rs0', count: 1, storageEngine: 'wiredTiger' },
    instanceOpts: [{ port: 27017, dbPath: resolve('.local/db') }],
  })
  console.log('MongoDB ready')
  return () => repl.stop({ doCleanup: false })
}
