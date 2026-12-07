import { connect as netConnect } from "node:net"
import {
  FrameDecoder,
  FrameEncoder,
  HandshakingServerboundSetProtocolPacket,
  PROTOCOL_VERSION,
  Reader,
  StatusClientboundPingPacket,
  StatusClientboundServerInfoPacket,
  StatusServerboundPingPacket,
  StatusServerboundPingStartPacket,
  decodePacket,
  type ChatComponent,
} from "@dripleaf/protocol"

export interface ServerStatus {
  version: { name: string; protocol: number }
  players: { max: number; online: number; sample?: { name: string; id: string }[] }
  description: ChatComponent
  favicon?: string
  latency: number
}

export async function pingServer(options: { host: string; port?: number; timeout?: number }): Promise<ServerStatus> {
  const host = options.host
  const port = options.port ?? 25565
  const timeout = options.timeout ?? 5000
  if (!Number.isFinite(timeout) || timeout <= 0)
    throw new RangeError(`timeout must be positive, got ${options.timeout}`)

  return new Promise((resolve, reject) => {
    const socket = netConnect({ host, port })
    const encoder = new FrameEncoder()
    let status: Omit<ServerStatus, "latency"> | undefined
    let ping: { time: bigint; startedAt: number } | undefined
    let settled = false
    const timer = setTimeout(() => fail(new Error(`status ping to ${host}:${port} timed out`)), timeout)

    function fail(error: Error): void {
      if (settled) return
      settled = true
      clearTimeout(timer)
      reject(error)
      socket.destroy()
    }

    const decoder = new FrameDecoder((packet) => {
      if (settled) return
      const { id, payload } = decodePacket(packet)
      const reader = new Reader(payload)
      if (id === StatusClientboundServerInfoPacket.id) {
        status = StatusClientboundServerInfoPacket.read(reader).data
        const probe = status as {
          version?: { name?: unknown; protocol?: unknown }
          players?: { online?: unknown; max?: unknown }
        }
        if (
          typeof probe.version?.name !== "string" ||
          typeof probe.version?.protocol !== "number" ||
          typeof probe.players?.online !== "number" ||
          typeof probe.players?.max !== "number"
        ) {
          fail(new Error("malformed status response"))
          return
        }
        ping = { time: BigInt(Date.now()), startedAt: performance.now() }
        const request = new StatusServerboundPingPacket({ time: ping.time })
        socket.write(encoder.encode(request.id, request.toBuffer()))
      } else if (id === StatusClientboundPingPacket.id) {
        const pong = StatusClientboundPingPacket.read(reader).data
        if (!status || !ping || pong.time !== ping.time) {
          fail(new Error("unexpected status pong"))
          return
        }
        settled = true
        clearTimeout(timer)
        resolve({ ...status, latency: Math.round(performance.now() - ping.startedAt) })
        socket.end()
      }
    })

    socket.on("error", fail)
    socket.on("close", () => {
      fail(new Error(status ? "connection closed before status pong" : "connection closed before status response"))
    })
    socket.once("connect", () => {
      try {
        const handshake = new HandshakingServerboundSetProtocolPacket({
          protocolVersion: PROTOCOL_VERSION,
          serverAddress: host,
          serverPort: port,
          nextState: 1,
        })
        socket.write(encoder.encode(handshake.id, handshake.toBuffer()))
        socket.write(encoder.encode(StatusServerboundPingStartPacket.id, new Uint8Array()))
      } catch (cause) {
        fail(new Error("failed to send status request", { cause }))
      }
    })
    socket.on("data", (chunk) => {
      try {
        decoder.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk)
      } catch (cause) {
        fail(new Error("failed to decode status response", { cause }))
      }
    })
  })
}
