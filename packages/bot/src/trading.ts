import { PlayServerboundSelectTradePacket, type DataComponentPatch, type ItemStack } from "@dripleaf/protocol"
import { ClickMode, clickWindow, defaultContainerId, stacksEqual, windowItem, type ContainerHost } from "./containers"
import type { PlayClientboundMerchantOffersPacket } from "@dripleaf/protocol"

type MerchantOffersValue = PlayClientboundMerchantOffersPacket["data"]
export type MerchantOffer = MerchantOffersValue["offers"][number]

export const MERCHANT_PAYMENT_SLOTS = [0, 1] as const
export const MERCHANT_RESULT_SLOT = 2

export interface TradeCost {
  item: number
  count: number
  patch: DataComponentPatch
}

export interface TradeCheck {
  ok: boolean
  index: number
  outOfStock: boolean
  missing: TradeCost[]
}

export function offerCosts(offer: MerchantOffer): TradeCost[] {
  const first = Math.max(1, offer.baseCostA.count + offer.specialPriceDiff)
  const costs: TradeCost[] = [{ item: offer.baseCostA.item, count: first, patch: offer.baseCostA.patch }]
  if (offer.costB) costs.push({ item: offer.costB.item, count: offer.costB.count, patch: offer.costB.patch })
  return costs
}

export function validateOffers(
  host: ContainerHost,
  containerId: number,
  index: number,
  offers: readonly MerchantOffer[],
): TradeCheck {
  const offer = offers[index]
  if (!offer) return { ok: false, index, outOfStock: false, missing: [] }
  const payments = MERCHANT_PAYMENT_SLOTS.map((slot) => windowItem(host, slot, containerId))
  // reserve payment counts per cost so the same stack can't cover both
  // prices when cost A and cost B are the same item
  const available = payments.map((payment) => payment?.count ?? 0)
  const missing: TradeCost[] = []
  for (const cost of offerCosts(offer)) {
    let need = cost.count
    for (let i = 0; i < payments.length && need > 0; i++) {
      const payment = payments[i]
      if (payment && stacksEqual(payment, { id: cost.item, count: cost.count, patch: cost.patch })) {
        const taken = Math.min(available[i]!, need)
        available[i] -= taken
        need -= taken
      }
    }
    if (need > 0) missing.push({ ...cost, count: need })
  }
  return { ok: !offer.outOfStock && missing.length === 0, index, outOfStock: offer.outOfStock, missing }
}

export class MerchantState {
  private readonly offerState = new Map<number, MerchantOffer[]>()
  private readonly details = new Map<number, Readonly<Omit<MerchantOffersValue, "offers" | "containerId">>>()
  private readonly selectionState = new Map<number, number>()
  get offers(): ReadonlyMap<number, readonly MerchantOffer[]> {
    return this.offerState
  }
  get selected(): ReadonlyMap<number, number> {
    return this.selectionState
  }
  constructor(private readonly host: ContainerHost) {}

  forget(containerId: number): void {
    this.offerState.delete(containerId)
    this.details.delete(containerId)
    this.selectionState.delete(containerId)
  }

  reset(): void {
    this.offerState.clear()
    this.selectionState.clear()
    this.details.clear()
  }

  handleOffers(packet: MerchantOffersValue): void {
    this.offerState.set(packet.containerId, packet.offers)
    const { villagerLevel, villagerXp, showProgress, canRestock } = packet
    this.details.set(packet.containerId, { villagerLevel, villagerXp, showProgress, canRestock })
    const current = this.selectionState.get(packet.containerId)
    if (current !== undefined && current >= packet.offers.length) this.selectionState.delete(packet.containerId)
  }

  forContainer(containerId = defaultContainerId(this.host)): MerchantOffer[] {
    return this.offerState.get(containerId) ?? []
  }

  get metadata(): ReadonlyMap<number, Readonly<Omit<MerchantOffersValue, "offers" | "containerId">>> {
    return this.details
  }

  offer(containerId: number, index: number): MerchantOffer | undefined {
    return this.forContainer(containerId)[index]
  }

  selectedIndex(containerId = defaultContainerId(this.host)): number {
    return this.selectionState.get(containerId) ?? -1
  }

  find(containerId: number, predicate: (offer: MerchantOffer) => boolean): number {
    const offers = this.forContainer(containerId)
    return offers.findIndex(predicate)
  }

  findByResult(containerId: number, itemId: number): number {
    return this.find(containerId, (offer) => offer.result?.id === itemId)
  }

  findCheapest(containerId: number, itemId: number): number {
    const offers = this.forContainer(containerId)
    let best = -1
    let bestCost = Infinity
    offers.forEach((offer, index) => {
      if (offer.result?.id !== itemId || offer.outOfStock) return
      const cost = offerCosts(offer).reduce((sum, entry) => sum + entry.count, 0)
      if (cost < bestCost) {
        best = index
        bestCost = cost
      }
    })
    return best
  }

  costs(containerId: number, index: number): TradeCost[] {
    const offer = this.offer(containerId, index)
    return offer ? offerCosts(offer) : []
  }

  resultItem(containerId = defaultContainerId(this.host)): ItemStack | undefined {
    return windowItem(this.host, MERCHANT_RESULT_SLOT, containerId)
  }

  validate(containerId: number, index: number): TradeCheck {
    return validateOffers(this.host, containerId, index, this.forContainer(containerId))
  }

  canAfford(containerId: number, index: number): boolean {
    return this.validate(containerId, index).ok
  }

  select(containerId: number, index: number): void {
    const offers = this.forContainer(containerId)
    if (index < 0 || index >= offers.length) {
      throw new RangeError(`trade index ${index} out of range (${offers.length} offers)`)
    }
    this.host.connection.send(new PlayServerboundSelectTradePacket({ item: index }))
    this.selectionState.set(containerId, index)
  }

  trade(containerId: number, index: number, shift = false): void {
    this.select(containerId, index)
    clickWindow(
      this.host,
      MERCHANT_RESULT_SLOT,
      shift ? ClickMode.Shift : ClickMode.Left,
      { menuType: 19 },
      containerId,
    )
    // a plain click with a full cursor can't pick up the result, so the
    // trade didn't happen; only count it when the result could move
    if (shift || !this.host.inventory.cursor) this.markTraded(containerId, index)
  }

  tradeChecked(containerId: number, index: number, shift = false): TradeCheck {
    const check = this.validate(containerId, index)
    if (check.ok) this.trade(containerId, index, shift)
    return check
  }

  tradeItem(containerId: number, itemId: number, shift = false): number {
    const index = this.findCheapest(containerId, itemId)
    if (index >= 0) this.trade(containerId, index, shift)
    return index
  }

  private markTraded(containerId: number, index: number): void {
    const offer = this.forContainer(containerId)[index]
    if (!offer) return
    offer.uses += 1
    if (offer.uses >= offer.maxUses) offer.outOfStock = true
  }
}
