import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { protocolVersion: number; serverAddress: string; serverPort: number; nextState: number }

export class HandshakingServerboundSetProtocolPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 0
  static readonly state = "handshaking" as const
  static readonly direction = "toServer" as const
  static readonly name = "set_protocol"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): HandshakingServerboundSetProtocolPacket {
    return new HandshakingServerboundSetProtocolPacket({
      protocolVersion: reader.readVarInt(),
      serverAddress: reader.readString(255),
      serverPort: reader.readU16(),
      nextState: reader.readVarInt(),
    })
  }

  write(writer: Writer): void {
    writer
      .writeVarInt(this.data.protocolVersion)
      .writeString(this.data.serverAddress)
      .writeU16(this.data.serverPort)
      .writeVarInt(this.data.nextState)
  }
}
