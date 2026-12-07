import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { serverId: string; publicKey: Uint8Array; verifyToken: Uint8Array; shouldAuthenticate: boolean }

export class LoginClientboundEncryptionBeginPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 1
  static readonly state = "login" as const
  static readonly direction = "toClient" as const
  static readonly name = "encryption_begin"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): LoginClientboundEncryptionBeginPacket {
    return new LoginClientboundEncryptionBeginPacket({
      serverId: reader.readString(20),
      publicKey: reader.readByteArray(),
      verifyToken: reader.readByteArray(),
      shouldAuthenticate: reader.readBool(),
    })
  }

  write(writer: Writer): void {
    writer
      .writeString(this.data.serverId)
      .writeByteArray(this.data.publicKey)
      .writeByteArray(this.data.verifyToken)
      .writeBool(this.data.shouldAuthenticate)
  }
}
