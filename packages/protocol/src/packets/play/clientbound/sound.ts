import { Reader, Writer, readSoundHolder, writeSoundHolder, type SteeringSound } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = {
  sound: SteeringSound
  source: number
  x: number
  y: number
  z: number
  volume: number
  pitch: number
  seed: bigint
}

export class PlayClientboundSoundPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 119
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "sound"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundSoundPacket {
    return new PlayClientboundSoundPacket({
      sound: readSoundHolder(reader),
      source: reader.readVarInt(),
      x: reader.readI32(),
      y: reader.readI32(),
      z: reader.readI32(),
      volume: reader.readF32(),
      pitch: reader.readF32(),
      seed: reader.readI64(),
    })
  }

  write(writer: Writer): void {
    writeSoundHolder(writer, this.data.sound)
    writer
      .writeVarInt(this.data.source)
      .writeI32(this.data.x)
      .writeI32(this.data.y)
      .writeI32(this.data.z)
      .writeF32(this.data.volume)
      .writeF32(this.data.pitch)
      .writeI64(this.data.seed)
  }
}
