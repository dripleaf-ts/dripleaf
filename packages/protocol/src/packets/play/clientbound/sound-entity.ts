import { Reader, Writer, readSoundHolder, writeSoundHolder, type SteeringSound } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = {
  sound: SteeringSound
  source: number
  entityId: number
  volume: number
  pitch: number
  seed: bigint
}

export class PlayClientboundSoundEntityPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 118
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "sound_entity"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundSoundEntityPacket {
    return new PlayClientboundSoundEntityPacket({
      sound: readSoundHolder(reader),
      source: reader.readVarInt(),
      entityId: reader.readVarInt(),
      volume: reader.readF32(),
      pitch: reader.readF32(),
      seed: reader.readI64(),
    })
  }

  write(writer: Writer): void {
    writeSoundHolder(writer, this.data.sound)
    writer
      .writeVarInt(this.data.source)
      .writeVarInt(this.data.entityId)
      .writeF32(this.data.volume)
      .writeF32(this.data.pitch)
      .writeI64(this.data.seed)
  }
}
