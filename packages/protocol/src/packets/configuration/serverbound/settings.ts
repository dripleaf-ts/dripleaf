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

export class ConfigurationServerboundSettingsPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 0
  static readonly state = "configuration" as const
  static readonly direction = "toServer" as const
  static readonly name = "settings"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): ConfigurationServerboundSettingsPacket {
    return new ConfigurationServerboundSettingsPacket({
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
