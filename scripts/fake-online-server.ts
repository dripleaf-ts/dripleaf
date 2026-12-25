import { generateKeyPairSync, randomBytes } from "node:crypto"
import { createServer, type AddressInfo, type Socket } from "node:net"
import {
  ConfigurationClientboundFinishConfigurationPacket,
  ConfigurationClientboundSelectKnownPacksPacket,
  Encryption,
  FrameDecoder,
  FrameEncoder,
  LoginClientboundCompressPacket,
  LoginClientboundEncryptionBeginPacket,
  LoginClientboundSuccessPacket,
  PlayClientboundLoginPacket,
  PlayLogin,
  Reader,
  SpawnInfo,
  Writer,
  decodePacket,
  packetClassFor,
  type State,
} from "@dripleaf/protocol"

export interface FakeOnlineOutcome {
  sharedSecret: Uint8Array
  verifyToken: Uint8Array
  sawSettings: boolean
  sawKnownPacksAck: boolean
  sawFinishAck: boolean
  sawPlayerLoaded: boolean
  compression: number | null
  compressedFramesSent: number
}

export interface FakeOnlineServer {
  port: number
  outcome: Promise<FakeOnlineOutcome>
  close(): Promise<void>
}

const ZERO_UUID = "00000000-0000-0000-0000-000000000000"

function rsaPrivateDecrypt(jwk: JsonWebKey, ciphertext: Uint8Array): Uint8Array {
  const toBigInt = (value: string | undefined) => BigInt(`0x${Buffer.from(value!, "base64url").toString("hex")}`)
  const n = toBigInt(jwk.n)
  const d = toBigInt(jwk.d)
  let base = BigInt(`0x${Buffer.from(ciphertext).toString("hex") || "0"}`) % n
  let exponent = d
  let result = 1n
  while (exponent > 0n) {
    if (exponent & 1n) result = (result * base) % n
    base = (base * base) % n
    exponent >>= 1n
  }
  const size = Math.ceil(n.toString(16).length / 2)
  const padded = Buffer.from(result.toString(16).padStart(size * 2, "0"), "hex")
  const separator = padded.indexOf(0, 2)
  if (padded[0] !== 0 || padded[1] !== 2 || separator < 10) throw new Error("bad RSA padding")
  return new Uint8Array(padded.subarray(separator + 1))
}

export async function startFakeOnlineServer(options: {
  compressionThreshold: number | null
}): Promise<FakeOnlineServer> {
  const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 1024 })
  const privateJwk = privateKey.export({ format: "jwk" })
  const publicKeyDer = new Uint8Array(publicKey.export({ type: "spki", format: "der" }))
  const sockets = new Set<Socket>()
  let settle!: (outcome: FakeOnlineOutcome) => void
  const outcomePromise = new Promise<FakeOnlineOutcome>((resolve) => {
    settle = resolve
  })

  const server = createServer((socket) => {
    sockets.add(socket)
    socket.on("close", () => sockets.delete(socket))

    const encoder = new FrameEncoder()
    const outcome: FakeOnlineOutcome = {
      sharedSecret: new Uint8Array(),
      verifyToken: new Uint8Array(randomBytes(4)),
      sawSettings: false,
      sawKnownPacksAck: false,
      sawFinishAck: false,
      sawPlayerLoaded: false,
      compression: options.compressionThreshold,
      compressedFramesSent: 0,
    }
    let state: State = "handshaking"
    let username = "TestUser"
    let uuid = "00000000-0000-0000-0000-000000000001"

    const send = (packet: { id: number; toBuffer(): Uint8Array }): void => {
      const payload = packet.toBuffer()
      if (encoder.compressionThreshold !== null) {
        const packetBytes = new Writer().writeVarInt(packet.id).writeBytes(payload).finish()
        if (packetBytes.byteLength >= encoder.compressionThreshold) outcome.compressedFramesSent++
      }
      socket.write(encoder.encode(packet.id, payload))
    }

    const startEncryption = (): void => {
      if (options.compressionThreshold !== null) {
        send(new LoginClientboundCompressPacket({ threshold: options.compressionThreshold }))
        encoder.compressionThreshold = options.compressionThreshold
        decoder.compressionThreshold = options.compressionThreshold
      }
      send(
        new LoginClientboundEncryptionBeginPacket({
          serverId: "",
          publicKey: publicKeyDer,
          verifyToken: outcome.verifyToken,
          shouldAuthenticate: false,
        }),
      )
    }

    const finishEncryption = (data: { sharedSecret: Uint8Array; verifyToken: Uint8Array }): void => {
      const decrypt = (bytes: Uint8Array) => rsaPrivateDecrypt(privateJwk, bytes)
      const secret = decrypt(data.sharedSecret)
      if (!decrypt(data.verifyToken).every((byte, i) => byte === outcome.verifyToken[i])) {
        throw new Error("verify token mismatch")
      }
      outcome.sharedSecret = secret
      encoder.encryption = new Encryption(secret)
      decoder.encryption = new Encryption(secret)
      send(new LoginClientboundSuccessPacket({ uuid, username, properties: [], sessionId: ZERO_UUID }))
    }

    const decoder = new FrameDecoder((frame) => {
      const { id, payload } = decodePacket(frame)
      const packetClass = packetClassFor(state, "toServer", id)
      const name = packetClass?.name ?? ""
      const reader = new Reader(payload)
      const data = (packetClass?.read(reader).data ?? undefined) as never

      if (state === "handshaking") {
        state = "login"
        return
      }
      if (state === "login") {
        if (name === "login_start") {
          const start = data as { username: string; uuid?: string }
          username = start.username || username
          if (start.uuid) uuid = start.uuid
          startEncryption()
        } else if (name === "encryption_begin") {
          finishEncryption(data as { sharedSecret: Uint8Array; verifyToken: Uint8Array })
        } else if (name === "login_acknowledged") {
          state = "configuration"
          send(new ConfigurationClientboundSelectKnownPacksPacket({ packs: [] }))
        }
        return
      }
      if (state === "configuration") {
        if (name === "settings") outcome.sawSettings = true
        if (name === "select_known_packs") {
          outcome.sawKnownPacksAck = true
          send(new ConfigurationClientboundFinishConfigurationPacket(undefined))
        } else if (name === "finish_configuration") {
          outcome.sawFinishAck = true
          state = "play"
          send(
            new PlayClientboundLoginPacket(
              new PlayLogin(
                1,
                false,
                ["minecraft:overworld"],
                20,
                8,
                8,
                false,
                true,
                false,
                new SpawnInfo(0, "minecraft:overworld", 0n, "survival", null, false, false, null, 0, 64),
                true,
                false,
              ),
            ),
          )
        }
        return
      }
      if (state === "play" && name === "player_loaded") {
        outcome.sawPlayerLoaded = true
        settle(outcome)
      }
    })
    socket.on("data", (chunk) => decoder.push(Buffer.from(chunk)))
  })

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
  return {
    port: (server.address() as AddressInfo).port,
    outcome: outcomePromise,
    close: () =>
      new Promise<void>((resolve) => {
        for (const socket of sockets) socket.destroy()
        server.close(() => resolve())
      }),
  }
}
