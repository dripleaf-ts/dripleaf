import {
  Reader,
  Writer,
  readAdvancementDisplay,
  readArray,
  writeAdvancementDisplay,
  writeArray,
  type Advancement,
  type AdvancementEntry,
} from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = {
  reset: boolean
  added: Advancement[]
  removed: string[]
  progress: AdvancementEntry[]
  showAdvancements: boolean
}

export class PlayClientboundUpdateAdvancementsPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 133
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "update_advancements"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundUpdateAdvancementsPacket {
    return new PlayClientboundUpdateAdvancementsPacket({
      reset: reader.readBool(),
      added: readArray(reader, (rr) => ({
        id: rr.readString(),
        parentId: rr.readBool() ? rr.readString() : null,
        display: rr.readBool() ? readAdvancementDisplay(rr) : null,
        requirements: readArray(rr, (r2) => readArray(r2, (r3) => r3.readString())),
        sendsTelemetryEvent: rr.readBool(),
        x: rr.readF32(),
        y: rr.readF32(),
      })),
      removed: readArray(reader, (rr) => rr.readString()),
      progress: readArray(reader, (rr) => ({
        id: rr.readString(),
        criteria: readArray(rr, (r2) => ({ name: r2.readString(), date: r2.readBool() ? r2.readU64() : null })),
      })),
      showAdvancements: reader.readBool(),
    })
  }

  write(writer: Writer): void {
    writer.writeBool(this.data.reset)
    writeArray(writer, this.data.added, (ww, advancement) => {
      ww.writeString(advancement.id)
      ww.writeBool(advancement.parentId !== null)
      if (advancement.parentId !== null) ww.writeString(advancement.parentId)
      ww.writeBool(advancement.display !== null)
      if (advancement.display) writeAdvancementDisplay(ww, advancement.display)
      writeArray(ww, advancement.requirements, (r2, requirement) =>
        writeArray(r2, requirement, (r3, name) => r3.writeString(name)),
      )
      ww.writeBool(advancement.sendsTelemetryEvent).writeF32(advancement.x).writeF32(advancement.y)
    })
    writeArray(writer, this.data.removed, (ww, id) => ww.writeString(id))
    writeArray(writer, this.data.progress, (ww, entry) => {
      ww.writeString(entry.id)
      writeArray(ww, entry.criteria, (r2, criterion) => {
        r2.writeString(criterion.name)
        r2.writeBool(criterion.date !== null)
        if (criterion.date !== null) r2.writeU64(criterion.date)
      })
    })
    writer.writeBool(this.data.showAdvancements)
  }
}
