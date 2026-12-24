import mongoose from 'mongoose'
import http from 'node:http'
import { demo, uri, service } from './config/env.js'
import { app } from './app.js'
import { collections } from './models/data.js'
import { seed } from './scripts/seed.js'
import { sockets } from './sockets/live.js'
await mongoose.connect(uri, { serverSelectionTimeoutMS: 6000 })
await Promise.all(collections.map((m) => m.createIndexes()))
if (demo) {
  for (let i = 0; i < 60; i++) {
    if (
      await fetch(service + '/actuator/health')
        .then((r) => r.ok)
        .catch(() => false)
    )
      break
    await new Promise((resolve) => setTimeout(resolve, 1000))
  }
  await seed()
}
const server = http.createServer(app)
sockets(server)
server.listen({ port: Number(process.env.PORT || 5000), host: process.env.SERVER_ADDRESS }, () =>
  console.log('DineSync gateway ready'),
)
