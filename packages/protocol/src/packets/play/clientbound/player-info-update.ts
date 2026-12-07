import {
  Property,
  Reader,
  Writer,
  readChat,
  writeChat,
  readArray,
  writeArray,
  type ChatComponent,
} from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = {
  action: number
  players: {
    uuid: string
    name?: string
    properties?: Property[]
    chatSession?: { sessionId: string; expiresAt: bigint; publicKey: Uint8Array; signature: Uint8Array } | null
    gamemode?: number
    listed?: boolean
    latency?: number
    displayName?: ChatComponent | null
    listOrder?: number
    showHat?: boolean
  }[]
}

export class PlayClientboundPlayerInfoUpdatePacket extends Packet<PacketData, "toClient"> {
  static readonly id = 71
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "player_info_update"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundPlayerInfoUpdatePacket {
    const action = reader.readU8()
    const players = readArray(reader, (rr) => {
      const uuid = rr.readUUID()
      const entry: {
        uuid: string
        name?: string
        properties?: Property[]
        chatSession?: { sessionId: string; expiresAt: bigint; publicKey: Uint8Array; signature: Uint8Array } | null
        gamemode?: number
        listed?: boolean
        latency?: number
        displayName?: ChatComponent | null
        listOrder?: number
        showHat?: boolean
      } = { uuid }
      if (action & 0x01) {
        entry.name = rr.readString(16)
        entry.properties = readArray(rr, (p) => ({
          name: p.readString(),
          value: p.readString(),
          signature: p.readBool() ? p.readString() : undefined,
        }))
      }
      if (action & 0x02) {
        entry.chatSession = rr.readBool()
          ? {
              sessionId: rr.readUUID(),
              expiresAt: rr.readI64(),
              publicKey: rr.readByteArray(),
              signature: rr.readByteArray(),
            }
          : null
      }
      if (action & 0x04) entry.gamemode = rr.readVarInt()
      if (action & 0x08) entry.listed = rr.readBool()
      if (action & 0x10) entry.latency = rr.readVarInt()
      if (action & 0x20) entry.displayName = rr.readBool() ? readChat(rr) : null
      if (action & 0x40) entry.listOrder = rr.readVarInt()
      if (action & 0x80) entry.showHat = rr.readBool()
      return entry
    })
    return new PlayClientboundPlayerInfoUpdatePacket({ action, players })
  }

  write(writer: Writer): void {
    writer.writeU8(this.data.action)
    writeArray(writer, this.data.players, (ww, p) => {
      ww.writeUUID(p.uuid)
      if (this.data.action & 0x01) {
        ww.writeString(p.name ?? "")
        writeArray(ww, p.properties ?? [], (pw, prop) => {
          pw.writeString(prop.name).writeString(prop.value).writeBool(!!prop.signature)
          if (prop.signature) pw.writeString(prop.signature)
        })
      }
      if (this.data.action & 0x02) {
        ww.writeBool(p.chatSession != null)
        if (p.chatSession) {
          ww.writeUUID(p.chatSession.sessionId).writeI64(p.chatSession.expiresAt)
          ww.writeByteArray(p.chatSession.publicKey).writeByteArray(p.chatSession.signature)
        }
      }
      if (this.data.action & 0x04) ww.writeVarInt(p.gamemode ?? 0)
      if (this.data.action & 0x08) ww.writeBool(p.listed ?? true)
      if (this.data.action & 0x10) ww.writeVarInt(p.latency ?? 0)
      if (this.data.action & 0x20) {
        ww.writeBool(p.displayName != null)
        if (p.displayName != null) writeChat(ww, p.displayName)
      }
      if (this.data.action & 0x40) ww.writeVarInt(p.listOrder ?? 0)
      if (this.data.action & 0x80) ww.writeBool(p.showHat ?? true)
    })
  }
}
