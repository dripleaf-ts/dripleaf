import { connect, createServer } from "node:net"
import { pingServer } from "@dripleaf/client"
import { PACKET_CLASSES, FrameDecoder, Reader, decodePacket, packetClassFor } from "@dripleaf/protocol"

type Report = Record<string, Record<string, Record<string, { protocol_id: number }>>>
const [reportPath, upstream] = process.argv.slice(2)
if (!reportPath) throw new Error("usage: bun scripts/packet-parity.ts <packets.json> [vanilla-port]")
const report: Report = await Bun.file(reportPath).json()
const vanilla = new Map<string, number>()
const registered = new Map<string, number>()
const problems = new Set<string>()
const key = (state: string, direction: string, name: string) => `${state}/${direction}/${name}`
const aliases: Partial<Record<string, string>> = {
  "configuration/toServer/client_information": "settings",
  "handshaking/toServer/intention": "set_protocol",
  "login/toClient/custom_query": "login_plugin_request",
  "login/toClient/hello": "encryption_begin",
  "login/toClient/login_compression": "compress",
  "login/toClient/login_disconnect": "disconnect",
  "login/toClient/login_finished": "success",
  "login/toServer/custom_query_answer": "login_plugin_response",
  "login/toServer/hello": "login_start",
  "login/toServer/key": "encryption_begin",
  "status/toClient/pong_response": "ping",
  "status/toClient/status_response": "server_info",
  "status/toServer/ping_request": "ping",
  "status/toServer/status_request": "ping_start",
}
for (const [state, flows] of Object.entries(report)) {
  for (const [flow, entries] of Object.entries(flows)) {
    for (const [identifier, { protocol_id }] of Object.entries(entries)) {
      const phase = state === "handshake" ? "handshaking" : state
      const direction = flow === "clientbound" ? "toClient" : "toServer"
      const name = identifier.replace(/^minecraft:/, "")
      vanilla.set(key(phase, direction, aliases[key(phase, direction, name)] ?? name), protocol_id)
    }
  }
}
const slots = new Set<string>()
for (const packet of PACKET_CLASSES) {
  const name = key(packet.state, packet.direction, packet.name)
  const slot = key(packet.state, packet.direction, String(packet.id))
  if (registered.has(name)) problems.add(`duplicate name ${name}`)
  if (slots.has(slot)) problems.add(`duplicate id ${slot}`)
  registered.set(name, packet.id)
  slots.add(slot)
  if (!vanilla.has(name)) problems.add(`extra ${name} (${packet.id})`)
  else if (vanilla.get(name) !== packet.id)
    problems.add(`id mismatch ${name}: ${packet.id}, vanilla ${vanilla.get(name)}`)
}
for (const [name, id] of vanilla) if (!registered.has(name)) problems.add(`missing ${name} (${id})`)
console.log(
  `registry: ${vanilla.size} vanilla entries, ${PACKET_CLASSES.length} Dripleaf entries, ${problems.size} differences`,
)

if (upstream) {
  const seen = new Set<string>()
  const passed = new Set<string>()
  const failed = new Set<string>()
  let samples = 0
  const sockets = new Set<ReturnType<typeof connect>>()
  const proxy = createServer((client) => {
    const server = connect(Number(upstream), "127.0.0.1")
    sockets.add(client)
    sockets.add(server)
    let state = "handshaking"
    const inspect = (direction: "toClient" | "toServer", frame: Uint8Array) => {
      const { id, payload } = decodePacket(frame)
      const codec = packetClassFor(state, direction, id)
      const name = key(state, direction, codec?.name ?? `unknown:${id}`)
      seen.add(name)
      samples++
      try {
        if (!codec) throw new Error("no codec")
        const reader = new Reader(payload)
        const packet = codec.read(reader)
        if (reader.remaining) throw new Error(`${reader.remaining} trailing bytes`)
        const encoded = packet.toBuffer()
        if (!Buffer.from(payload).equals(encoded)) {
          const offset = payload.findIndex((byte, index) => byte !== encoded[index])
          const start = offset < 0 ? payload.length : offset
          throw new Error(`re-encoded bytes differ at ${start} (${payload.length} → ${encoded.length} bytes)`)
        }
        passed.add(name)
      } catch (error) {
        failed.add(name)
        problems.add(`wire ${name}: ${error instanceof Error ? error.message : String(error)}`)
      }
      if (state === "handshaking" && direction === "toServer" && id === 0) {
        const reader = new Reader(payload)
        reader.readVarInt()
        reader.readString()
        reader.readU16()
        state = reader.readVarInt() === 1 ? "status" : "login"
      } else if (state === "login" && direction === "toClient" && codec?.name === "compress") {
        const threshold = new Reader(payload).readVarIntSigned()
        inbound.compressionThreshold = outbound.compressionThreshold = threshold < 0 ? null : threshold
      } else if (direction === "toServer") {
        if (state === "login" && codec?.name === "login_acknowledged") state = "configuration"
        else if (state === "configuration" && codec?.name === "finish_configuration") state = "play"
        else if (state === "play" && codec?.name === "configuration_acknowledged") state = "configuration"
      }
    }
    const inbound = new FrameDecoder((frame) => inspect("toClient", frame))
    const outbound = new FrameDecoder((frame) => inspect("toServer", frame))
    for (const [source, target, decoder] of [
      [client, server, outbound],
      [server, client, inbound],
    ] as const) {
      source.on("data", (bytes) => {
        try {
          decoder.push(bytes)
        } catch (error) {
          problems.add(`capture framing: ${String(error)}`)
        }
        target.write(bytes)
      })
      source.on("end", () => target.end())
      source.on("error", (error) => {
        problems.add(`capture socket: ${error.message}`)
        target.destroy()
      })
      source.on("close", () => sockets.delete(source))
    }
  })
  await new Promise<void>((resolve, reject) => {
    proxy.once("error", reject)
    proxy.listen(0, "127.0.0.1", resolve)
  })
  const address = proxy.address()
  if (!address || typeof address === "string") throw new Error("proxy did not open a TCP port")
  const env = { ...process.env, MC_HOST: "127.0.0.1", MC_PORT: String(address.port), DRIPLEAF_INTEGRATION: "1" }
  try {
    await pingServer({ host: "127.0.0.1", port: address.port, timeout: 5000 })
    const smoke = Bun.spawn([process.execPath, "test", "tests/integration/join.test.ts"], {
      env,
      stdout: "inherit",
      stderr: "inherit",
    })
    if (await smoke.exited) problems.add("vanilla smoke test failed")
  } finally {
    for (const socket of sockets) socket.destroy()
    proxy.close()
  }
  const unseen = [...vanilla.keys()].filter((name) => !seen.has(name)).sort()
  if (process.env.PACKET_PARITY_REQUIRE_ALL === "1" && unseen.length) {
    problems.add(`coverage: ${unseen.length} vanilla packet types not exercised`)
  }
  console.log(
    `wire: ${samples} frames, ${seen.size} packet types observed, ${[...passed].filter((name) => !failed.has(name)).length} byte-exact types, ${failed.size} differing types, ${unseen.length} vanilla types unobserved`,
  )
  if (process.env.PACKET_PARITY_REPORT) {
    await Bun.write(
      process.env.PACKET_PARITY_REPORT,
      JSON.stringify(
        { samples, observed: [...seen].sort(), failed: [...failed].sort(), unseen, problems: [...problems].sort() },
        null,
        2,
      ) + "\n",
    )
  }
}
for (const problem of [...problems].sort()) console.error(problem)
if (problems.size) process.exitCode = 1
