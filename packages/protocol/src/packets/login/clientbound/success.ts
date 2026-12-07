import { Property, Reader, Writer, readArray, writeArray } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { uuid: string; username: string; properties: Property[]; sessionId: string }

export class LoginClientboundSuccessPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 2
  static readonly state = "login" as const
  static readonly direction = "toClient" as const
  static readonly name = "success"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): LoginClientboundSuccessPacket {
    return new LoginClientboundSuccessPacket({
      uuid: reader.readUUID(),
      username: reader.readString(16),
      properties: readArray(
        reader,
        (rr) => new Property(rr.readString(), rr.readString(), rr.readBool() ? rr.readString() : undefined),
      ),
      sessionId: reader.readUUID(),
    })
  }

  write(writer: Writer): void {
    writer.writeUUID(this.data.uuid).writeString(this.data.username)
    writeArray(writer, this.data.properties, (ww, p) => {
      ww.writeString(p.name).writeString(p.value).writeBool(!!p.signature)
      if (p.signature) ww.writeString(p.signature)
    })
    writer.writeUUID(this.data.sessionId)
  }
}
