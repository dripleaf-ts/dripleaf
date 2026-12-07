import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { sharedSecret: Uint8Array; verifyToken: Uint8Array }

export class LoginServerboundEncryptionBeginPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 1
  static readonly state = "login" as const
  static readonly direction = "toServer" as const
  static readonly name = "encryption_begin"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): LoginServerboundEncryptionBeginPacket {
    return new LoginServerboundEncryptionBeginPacket({
      sharedSecret: reader.readByteArray(),
      verifyToken: reader.readByteArray(),
    })
  }

  write(writer: Writer): void {
    writer.writeByteArray(this.data.sharedSecret).writeByteArray(this.data.verifyToken)
  }
}
