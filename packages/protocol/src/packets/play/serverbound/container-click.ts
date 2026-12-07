import {
  Reader,
  Writer,
  hashedStack,
  hashedStackToItem,
  readArray,
  readHashedStack,
  writeArray,
  writeHashedStack,
  type HashedStack,
  type ItemStack,
  type StackLike,
} from "../../../packet-payloads"
import { Packet } from "../../packet"

interface ComponentChecksums {
  readonly componentChecksums?: readonly Readonly<HashedStack["added"][number]>[]
}

type PacketData = {
  containerId: number
  stateId: number
  slot: number
  button: number
  mode: number
  changedSlots?: { slot: number; item: (ItemStack & ComponentChecksums) | null }[]
  carried: (StackLike & ComponentChecksums) | null
}

function readClickStack(reader: Reader): (ItemStack & ComponentChecksums) | null {
  const wire = readHashedStack(reader)
  const item = hashedStackToItem(wire)
  return item && wire?.added.length ? { ...item, componentChecksums: wire.added } : item
}

function writeClickStack(writer: Writer, item: (StackLike & ComponentChecksums) | null): void {
  const wire = hashedStack(item)
  if (wire && item?.componentChecksums) {
    const inherited = item.componentChecksums.filter(
      ({ kind }) => !item.patch?.added.has(kind) && !item.patch?.removed.has(kind),
    )
    wire.added = inherited.concat(wire.added)
  }
  writeHashedStack(writer, wire)
}

export class PlayServerboundContainerClickPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 18
  static readonly state = "play" as const
  static readonly direction = "toServer" as const
  static readonly name = "container_click"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayServerboundContainerClickPacket {
    const containerId = reader.readVarInt()
    const stateId = reader.readVarInt()
    const slot = reader.readI16()
    const button = reader.readI8()
    const mode = reader.readVarInt()
    const changedSlots = readArray(reader, (rr) => {
      const changedSlot = rr.readI16()
      return { slot: changedSlot, item: readClickStack(rr) }
    })
    const carried = readClickStack(reader)
    const value = { containerId, stateId, slot, button, mode, carried }
    return new PlayServerboundContainerClickPacket(changedSlots.length ? { ...value, changedSlots } : value)
  }

  write(writer: Writer): void {
    writer
      .writeVarInt(this.data.containerId)
      .writeVarInt(this.data.stateId)
      .writeI16(this.data.slot)
      .writeI8(this.data.button)
      .writeVarInt(this.data.mode)
    writeArray(writer, this.data.changedSlots ?? [], (ww, entry) => {
      ww.writeI16(entry.slot)
      writeClickStack(ww, entry.item)
    })
    writeClickStack(writer, this.data.carried)
  }
}
