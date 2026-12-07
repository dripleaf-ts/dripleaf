import { Reader, Writer, readArray, readSlot, writeArray, writeSlot, type ItemStack } from "../../../packet-payloads"
import {
  DataComponentPatch,
  readDataComponents,
  writeDataComponents,
  type DataComponentExactPredicate,
} from "@dripleaf/components"
import { Packet } from "../../packet"

type PacketData = {
  containerId: number
  offers: {
    baseCostA: { item: number; count: number; patch: DataComponentExactPredicate }
    result: ItemStack | null
    costB: { item: number; count: number; patch: DataComponentExactPredicate } | null
    outOfStock: boolean
    uses: number
    maxUses: number
    xp: number
    specialPriceDiff: number
    priceMultiplier: number
    demand: number
  }[]
  villagerLevel: number
  villagerXp: number
  showProgress: boolean
  canRestock: boolean
}

export class PlayClientboundMerchantOffersPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 53
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "merchant_offers"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundMerchantOffersPacket {
    const readCost = (rr: Reader) => {
      const item = rr.readVarInt()
      const count = rr.readVarInt()
      const components = readDataComponents(rr)
      return { item, count, patch: new DataComponentPatch(components) }
    }
    const containerId = reader.readVarInt()
    const offers = readArray(reader, (rr) => ({
      baseCostA: readCost(rr),
      result: readSlot(rr),
      costB: rr.readBool() ? readCost(rr) : null,
      outOfStock: rr.readBool(),
      uses: rr.readI32(),
      maxUses: rr.readI32(),
      xp: rr.readI32(),
      specialPriceDiff: rr.readI32(),
      priceMultiplier: rr.readF32(),
      demand: rr.readI32(),
    }))
    return new PlayClientboundMerchantOffersPacket({
      containerId,
      offers,
      villagerLevel: reader.readVarInt(),
      villagerXp: reader.readVarInt(),
      showProgress: reader.readBool(),
      canRestock: reader.readBool(),
    })
  }

  write(writer: Writer): void {
    const writeCost = (
      ww: Writer,
      cost: {
        item: number
        count: number
        patch: DataComponentExactPredicate
      },
    ) => {
      ww.writeVarInt(cost.item).writeVarInt(cost.count)
      writeDataComponents(ww, cost.patch.added)
    }
    writer.writeVarInt(this.data.containerId)
    writeArray(writer, this.data.offers, (ww, offer) => {
      writeCost(ww, offer.baseCostA)
      writeSlot(ww, offer.result)
      ww.writeBool(offer.costB !== null)
      if (offer.costB) writeCost(ww, offer.costB)
      ww.writeBool(offer.outOfStock)
      ww.writeI32(offer.uses).writeI32(offer.maxUses).writeI32(offer.xp)
      ww.writeI32(offer.specialPriceDiff).writeF32(offer.priceMultiplier).writeI32(offer.demand)
    })
    writer
      .writeVarInt(this.data.villagerLevel)
      .writeVarInt(this.data.villagerXp)
      .writeBool(this.data.showProgress)
      .writeBool(this.data.canRestock)
  }
}
