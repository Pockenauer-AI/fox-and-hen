import { server } from '../../rooms/local.mjs'
const room = await server({ port: 8787, persist: '.wrangler/local-rooms' })
console.log('Rooms ready', room.endpoint)
process.on('SIGINT', async () => {
  await room.dispose()
  process.exit(0)
})
