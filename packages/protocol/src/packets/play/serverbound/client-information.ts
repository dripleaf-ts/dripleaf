import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = {
  locale: string
  viewDistance: number
  chatFlags: number
  chatColors: boolean
  skinParts: number
  mainHand: number
  enableTextFiltering: boolean
  allowsListing: boolean
  particleStatus: number
}

export class PlayServerboundClientInformationPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 14
  static readonly state = "play" as const
  static readonly direction = "toServer" as const
  static readonly name = "client_information"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayServerboundClientInformationPacket {
    return new PlayServerboundClientInformationPacket({
      locale: reader.readString(16),
      viewDistance: reader.readI8(),
      chatFlags: reader.readVarInt(),
      chatColors: reader.readBool(),
      skinParts: reader.readU8(),
      mainHand: reader.readVarInt(),
      enableTextFiltering: reader.readBool(),
      allowsListing: reader.readBool(),
      particleStatus: reader.readVarInt(),
    })
  }

  write(writer: Writer): void {
    writer
      .writeString(this.data.locale)
      .writeI8(this.data.viewDistance)
      .writeVarInt(this.data.chatFlags)
      .writeBool(this.data.chatColors)
    writer
      .writeU8(this.data.skinParts)
      .writeVarInt(this.data.mainHand)
      .writeBool(this.data.enableTextFiltering)
      .writeBool(this.data.allowsListing)
      .writeVarInt(this.data.particleStatus)
  }
}
