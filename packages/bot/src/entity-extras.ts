import type { Vec3 } from "@dripleaf/protocol"
import type {
  PlayClientboundAnimatePacket,
  PlayClientboundEntityEventPacket,
  PlayClientboundEntityPositionSyncPacket,
  PlayClientboundRotateHeadPacket,
  PlayClientboundSetEntityLinkPacket,
  PlayClientboundSetPassengersPacket,
  PlayClientboundTakeItemEntityPacket,
} from "@dripleaf/protocol"

export type PassengersPacket = PlayClientboundSetPassengersPacket["data"]
export type EntityLinkPacket = PlayClientboundSetEntityLinkPacket["data"]
export type PositionSyncPacket = PlayClientboundEntityPositionSyncPacket["data"]
export type RotateHeadPacket = PlayClientboundRotateHeadPacket["data"]
export type AnimatePacket = PlayClientboundAnimatePacket["data"]
export type EntityEventPacket = PlayClientboundEntityEventPacket["data"]
export type TakeItemPacket = PlayClientboundTakeItemEntityPacket["data"]

export interface PositionSyncState {
  entityId: number
  pathKind: number

  position: Vec3 | null
  steps: { position: Vec3; tickOffset: number }[]

  latest: Vec3 | undefined
  yaw: number
  pitch: number
  onGround: boolean
  receivedAt: number
}

export interface EntityAnimation {
  entityId: number
  action: number
  at: number
}

export interface ItemPickup {
  itemId: number
  playerId: number
  amount: number
  at: number
}

export class EntityTracking {
  private readonly passengerMap = new Map<number, number[]>()
  private readonly vehicleOf = new Map<number, number>()

  private readonly linkMap = new Map<number, number>()
  private readonly positionSyncs = new Map<number, PositionSyncState>()
  private readonly headYaws = new Map<number, number>()
  private readonly lastEntityEvents = new Map<number, number>()
  private readonly _animations: EntityAnimation[] = []
  private readonly _pickups: ItemPickup[] = []
  private readonly historyLimit: number

  constructor(historyLimit = 64) {
    this.historyLimit = historyLimit
  }

  get animations(): readonly EntityAnimation[] {
    return this._animations
  }

  get pickups(): readonly ItemPickup[] {
    return this._pickups
  }

  get links(): ReadonlyMap<number, number> {
    return this.linkMap
  }

  setPassengers(packet: PassengersPacket): void {
    const previous = this.passengerMap.get(packet.vehicle) ?? []
    for (const passenger of previous) {
      if (!packet.passengers.includes(passenger)) this.vehicleOf.delete(passenger)
    }
    for (const passenger of packet.passengers) {
      const oldVehicle = this.vehicleOf.get(passenger)
      if (oldVehicle !== undefined && oldVehicle !== packet.vehicle) {
        const oldList = this.passengerMap.get(oldVehicle)
        if (oldList) {
          const index = oldList.indexOf(passenger)
          if (index >= 0) oldList.splice(index, 1)
          if (oldList.length === 0) this.passengerMap.delete(oldVehicle)
        }
      }
      this.vehicleOf.set(passenger, packet.vehicle)
    }
    if (packet.passengers.length === 0) this.passengerMap.delete(packet.vehicle)
    else this.passengerMap.set(packet.vehicle, [...new Set(packet.passengers)])
  }

  driverOf(vehicle: number): number | undefined {
    return this.passengerMap.get(vehicle)?.[0]
  }

  passengersOf(vehicle: number): readonly number[] {
    return this.passengerMap.get(vehicle) ?? []
  }

  vehicleOfEntity(entityId: number): number | undefined {
    return this.vehicleOf.get(entityId)
  }

  isRiding(entityId: number): boolean {
    return this.vehicleOf.has(entityId)
  }

  setEntityLink(packet: EntityLinkPacket): void {
    if (packet.destId < 0) {
      this.linkMap.delete(packet.sourceId)
      return
    }
    if (packet.sourceId < 0) {
      for (const [source, dest] of this.linkMap) {
        if (dest === packet.destId) this.linkMap.delete(source)
      }
      return
    }
    this.linkMap.set(packet.sourceId, packet.destId)
  }

  linkedTo(sourceId: number): number | undefined {
    return this.linkMap.get(sourceId)
  }

  leashHolderOf(entityId: number): number | undefined {
    for (const [source, dest] of this.linkMap) if (dest === entityId) return source
    return undefined
  }

  positionSync(packet: PositionSyncPacket): boolean {
    // no dedupe against the previous sync: move/teleport/spawn may have
    // moved the entity since, so an identical sync must still re-apply
    const latest = packet.position ?? packet.steps.at(-1)?.position
    this.positionSyncs.set(packet.entityId, {
      entityId: packet.entityId,
      pathKind: packet.pathKind,
      position: packet.position,
      steps: packet.steps.map((step) => ({ position: { ...step.position }, tickOffset: step.tickOffset })),
      latest: latest ? { ...latest } : undefined,
      yaw: packet.yaw,
      pitch: packet.pitch,
      onGround: packet.onGround,
      receivedAt: Date.now(),
    })
    return true
  }

  positionSyncOf(entityId: number): PositionSyncState | undefined {
    return this.positionSyncs.get(entityId)
  }

  positionOf(entityId: number): Vec3 | undefined {
    return this.positionSyncs.get(entityId)?.latest
  }

  rotateHead(packet: RotateHeadPacket): void {
    this.headYaws.set(packet.entityId, packet.headYaw)
  }

  headYawOf(entityId: number): number | undefined {
    return this.headYaws.get(entityId)
  }

  animate(packet: AnimatePacket): void {
    this.push(this._animations, { entityId: packet.entityId, action: packet.action, at: Date.now() })
  }

  animationsOf(entityId: number): EntityAnimation[] {
    return this._animations.filter((animation) => animation.entityId === entityId)
  }

  lastAnimation(): EntityAnimation | undefined {
    return this._animations.at(-1)
  }

  entityEvent(packet: EntityEventPacket): void {
    this.lastEntityEvents.set(packet.entityId, packet.eventId)
  }

  entityEventOf(entityId: number): number | undefined {
    return this.lastEntityEvents.get(entityId)
  }

  takeItemEntity(packet: TakeItemPacket): void {
    this.push(this._pickups, {
      itemId: packet.itemId,
      playerId: packet.playerId,
      amount: packet.amount,
      at: Date.now(),
    })
  }

  collect(packet: TakeItemPacket): void {
    this.takeItemEntity(packet)
  }

  lastPickup(): ItemPickup | undefined {
    return this._pickups.at(-1)
  }

  removeEntity(entityId: number): void {
    const vehicle = this.vehicleOf.get(entityId)
    if (vehicle !== undefined) {
      const list = this.passengerMap.get(vehicle)
      if (list) {
        const index = list.indexOf(entityId)
        if (index >= 0) list.splice(index, 1)
        if (list.length === 0) this.passengerMap.delete(vehicle)
      }
    }
    const riders = this.passengerMap.get(entityId)
    if (riders) {
      for (const rider of riders) this.vehicleOf.delete(rider)
      this.passengerMap.delete(entityId)
    }
    this.vehicleOf.delete(entityId)
    this.linkMap.delete(entityId)
    for (const [source, dest] of this.linkMap) if (dest === entityId) this.linkMap.delete(source)
    this.positionSyncs.delete(entityId)
    this.headYaws.delete(entityId)
    this.lastEntityEvents.delete(entityId)
  }

  reset(): void {
    this.passengerMap.clear()
    this.vehicleOf.clear()
    this.linkMap.clear()
    this.positionSyncs.clear()
    this.headYaws.clear()
    this.lastEntityEvents.clear()
    this._animations.length = 0
    this._pickups.length = 0
  }

  private push<T>(list: T[], value: T): void {
    list.push(value)
    if (list.length > this.historyLimit) list.shift()
  }
}
