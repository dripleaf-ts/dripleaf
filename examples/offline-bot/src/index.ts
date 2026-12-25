import { MicrosoftAuth, OfflineAuth, createBot } from "dripleaf"
import { chatPlugin } from "./plugin"

const host = process.argv[2] ?? "localhost"
const port = Number(process.argv[3] ?? 25565)
const username = process.env.MC_USERNAME ?? "DripleafBot"

const auth =
  process.env.MS === "1"
    ? new MicrosoftAuth({ cacheFile: `${process.env.HOME}/.cache/dripleaf/microsoft.json` })
    : new OfflineAuth(username)

const bot = createBot({ host, port, auth, physics: "automatic" })
bot.use(chatPlugin({ prefix: "!" }))

bot.on("spawn", (spawn) => {
  console.log(`spawned as ${bot.profile?.username} in ${spawn.worldState.name} at ${JSON.stringify(spawn.dimension)}`)
  bot.chat("hello from dripleaf")
})

bot.on("message", (message) => {
  if (message.kind !== "actionbar") console.log(`[${message.kind}] ${message.text}`)
})

bot.on("health", (health) => console.log(`health ${health.health}/20 food ${health.food}/20`))

bot.on("packetError", (packet) => {
  console.warn(`could not decode ${packet.state} packet 0x${packet.id.toString(16)}: ${packet.error.message}`)
})

bot.on("kick", (kick) => console.log(`kicked: ${kick.text}`))
bot.on("error", (error) => console.error(error))
bot.on("end", () => {
  console.log("disconnected")
  process.exit(0)
})

await bot.connect()

let yaw = 0
setInterval(() => {
  yaw = (yaw + 15) % 360
  bot.look(yaw, 0)
}, 1000)
