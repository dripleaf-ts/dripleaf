import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { username: string; uuid: string }

export class LoginServerboundLoginStartPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 0
  static readonly state = "login" as const
  static readonly direction = "toServer" as const
  static readonly name = "login_start"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): LoginServerboundLoginStartPacket {
    return new LoginServerboundLoginStartPacket({ username: reader.readString(16), uuid: reader.readUUID() })
  }

  write(writer: Writer): void {
    writer.writeString(this.data.username).writeUUID(this.data.uuid)
  }
}
