import { execSync } from 'node:child_process'
import { testMongo } from './mongo.mjs'

const replica = await testMongo()
try {
  execSync('mvn -f spring-backend/pom.xml test', {
    stdio: 'inherit',
    env: { ...process.env, DINESYNC_TEST_MONGO_URI: replica.getUri('dinesync_test') },
  })
} finally {
  await replica.stop()
}
