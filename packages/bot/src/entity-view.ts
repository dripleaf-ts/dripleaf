import {
  chatToPlain,
  EntityTypes,
  type ChatComponent,
  type ItemStack,
  type MetadataEntry,
  type Vec3,
} from "@dripleaf/protocol"
import { EntityMetadata } from "./entity-metadata"
import {
  EntityState,
  type AttributeValue,
  type AttributesPacket,
  type EffectPacket,
  type EquipmentPacket,
  type MobEffect,
  type RemoveEffectPacket,
} from "./entity-state"
import { EntityTracking, type EntityLinkPacket, type PassengersPacket, type RotateHeadPacket } from "./entity-extras"
import { MerchantState, type MerchantOffer, type TradeCheck } from "./trading"

export class Entity {
  readonly kind: "entity" | "villager" = "entity"
  onGround = false
  actions?: { attack?: (id: number) => void; interact?: (id: number, options: EntityInteractionOptions) => void }

  constructor(
    public id: number,
    public type: number,
    public position: Vec3,
    public yaw: number,
    public pitch: number,
    public velocity: Vec3,
    public metadata: Map<number, unknown>,
    public metadataFields: EntityMetadata,
    public uuid?: string,
    public name?: string,
  ) {}

  attack(): void {
    if (!this.actions?.attack) throw new Error("entity attack transport is not configured")
    this.actions.attack(this.id)
  }

  get attached(): boolean {
    return this.actions?.attack !== undefined || this.actions?.interact !== undefined
  }

  get attackAttached(): boolean {
    return this.actions?.attack !== undefined
  }

  get interactionAttached(): boolean {
    return this.actions?.interact !== undefined
  }

  interact(options?: EntityInteractionOptions): void
  interact(hand?: number): void
  interact(options: EntityInteractionOptions | number = {}): void {
    if (!this.actions?.interact) throw new Error("entity interaction transport is not configured")
    this.actions.interact(this.id, typeof options === "number" ? { hand: options } : options)
  }
}

export interface EntityInteractionOptions {
  hand?: number
  offset?: Vec3
  sneaking?: boolean
}

type EntityMetadataView = Pick<
  EntityMetadata,
  "get" | "raw" | "all" | "health" | "customName" | "pose" | "flags" | "airSupply"
>

export type EntityViewData = Omit<Readonly<Entity>, "position" | "velocity" | "metadata" | "metadataFields"> & {
  position: Readonly<Vec3>
  velocity: Readonly<Vec3>
  metadata: ReadonlyMap<number, unknown>
  metadataFields: EntityMetadataView
}

export class Villager extends Entity {
  override readonly kind = "villager"

  containerId: number | undefined = undefined

  private merchant?: MerchantState
  private onOpenRequest?: (villager: Villager) => void

  attachTrading(merchant: MerchantState, onOpen?: (villager: Villager) => void): void {
    this.merchant = merchant
    this.onOpenRequest = onOpen
  }

  get offers(): readonly MerchantOffer[] {
    return this.containerId === undefined ? [] : (this.merchant?.forContainer(this.containerId) ?? [])
  }
  get selectedIndex(): number {
    return this.containerId === undefined ? -1 : (this.merchant?.selectedIndex(this.containerId) ?? -1)
  }
  get tradeMetadata() {
    return this.containerId === undefined ? undefined : this.merchant?.metadata.get(this.containerId)
  }
  get villagerLevel(): number {
    return this.tradeMetadata?.villagerLevel ?? 0
  }
  get villagerXp(): number {
    return this.tradeMetadata?.villagerXp ?? 0
  }
  get showProgress(): boolean {
    return this.tradeMetadata?.showProgress ?? false
  }
  get canRestock(): boolean {
    return this.tradeMetadata?.canRestock ?? false
  }

  open(options: EntityInteractionOptions = {}): void {
    this.interact(options)
    this.onOpenRequest?.(this)
  }

  clearOffers(): void {
    if (this.containerId !== undefined) this.merchant?.forget(this.containerId)
    this.containerId = undefined
  }

  costs(index: number) {
    return this.merchant?.costs(this.requireContainerId(), index) ?? []
  }

  validate(index: number): TradeCheck {
    return this.requireMerchant().validate(this.requireContainerId(), index)
  }

  canAfford(index: number): boolean {
    return this.validate(index).ok
  }

  select(index: number): void {
    this.requireMerchant().select(this.requireContainerId(), index)
  }

  trade(index: number, shift = false): void {
    this.requireMerchant().trade(this.requireContainerId(), index, shift)
  }

  tradeChecked(index: number, shift = false): TradeCheck {
    const check = this.validate(index)
    if (check.ok) this.trade(index, shift)
    return check
  }

  find(predicate: (offer: MerchantOffer) => boolean): number {
    return this.offers.findIndex(predicate)
  }

  findByResult(itemId: number): number {
    return this.find((offer) => offer.result?.id === itemId)
  }

  findCheapest(itemId: number): number {
    return this.requireMerchant().findCheapest(this.requireContainerId(), itemId)
  }

  tradeItem(itemId: number, shift = false): number {
    return this.requireMerchant().tradeItem(this.requireContainerId(), itemId, shift)
  }

  private requireMerchant(): MerchantState {
    if (!this.merchant) throw new Error("villager trading transport is not configured")
    return this.merchant
  }

  private requireContainerId(): number {
    if (this.containerId === undefined) throw new Error("villager merchant GUI is not open")
    return this.containerId
  }
}

export interface PlayerInfo {
  uuid: string
  name?: string
  properties?: { name: string; value: string; signature?: string }[]
  chatSession?: { sessionId: string; expiresAt: bigint; publicKey: Uint8Array; signature: Uint8Array } | null
  latency?: number
  gamemode?: number
  listed?: boolean
  displayName?: ChatComponent | null
  listOrder?: number
  showHat?: boolean
}

export interface SpawnPayload {
  entityId: number
  uuid: string
  type: number
  x: number
  y: number
  z: number
  yaw: number
  pitch: number
  headPitch?: number
  velocity: Vec3
}

export interface MovePayload {
  entityId: number
  dx: number
  dy: number
  dz: number
  yaw?: number
  pitch?: number
  onGround?: boolean
}

export interface TeleportPayload {
  entityId: number
  x: number
  y: number
  z: number
  yaw: number
  pitch: number
  dx?: number
  dy?: number
  dz?: number
  flags?: number
  onGround?: boolean
}

export interface VelocityPayload {
  entityId: number
  velocity: Vec3
}

export interface MetadataPayload {
  entityId: number
  entries: readonly MetadataEntry[] | null
}

export interface PlayerInfoPayload {
  players: readonly PlayerInfo[]
}

export interface PlayerRemovePayload {
  players: readonly string[]
}

const EMPTY_EQUIPMENT: ReadonlyMap<number, ItemStack | null> = new Map()
const EMPTY_EFFECTS: readonly MobEffect[] = []

const plain = (value: unknown): string | undefined => {
  if (typeof value === "string") return value
  if (value && typeof value === "object") return chatToPlain(value as ChatComponent) || undefined
  return undefined
}

export class EntityView {
  player?: PlayerInfo

  constructor(
    readonly entity: EntityViewData,
    readonly state?: EntityState,
    readonly tracking?: EntityTracking,
    player?: PlayerInfo,
  ) {
    this.player = player
  }

  get id(): number {
    return this.entity.id
  }

  get uuid(): string | undefined {
    return this.entity.uuid
  }

  get type(): number {
    return this.entity.type
  }

  get typeName(): string {
    return EntityTypes.byId[this.entity.type]?.name ?? String(this.entity.type)
  }

  get name(): string | undefined {
    return this.player?.name ?? this.entity.name
  }

  get health(): number | undefined {
    return this.entity.metadataFields.health
  }

  get customName(): unknown {
    return this.entity.metadataFields.customName
  }

  get displayName(): string {
    const chatName = plain(this.player?.displayName)
    const custom = plain(this.customName)
    return chatName ?? custom ?? this.name ?? this.typeName
  }

  get pose(): number | undefined {
    return this.entity.metadataFields.pose
  }

  get flags(): Readonly<Record<string, boolean>> | undefined {
    return this.entity.metadataFields.flags
  }

  get airSupply(): number | undefined {
    return this.entity.metadataFields.airSupply
  }

  get equipment(): ReadonlyMap<number, ItemStack | null> {
    return this.state?.equipmentOf(this.id) ?? EMPTY_EQUIPMENT
  }

  get effects(): readonly MobEffect[] {
    return this.state?.activeEffects(this.id) ?? EMPTY_EFFECTS
  }

  get attributes(): ReadonlyMap<number, AttributeValue> | undefined {
    return this.state?.attributes.get(this.id)
  }

  get passengers(): readonly number[] {
    return this.tracking?.passengersOf(this.id) ?? []
  }

  get vehicle(): number | undefined {
    return this.tracking?.vehicleOfEntity(this.id)
  }

  get leash(): number | undefined {
    return this.tracking?.linkedTo(this.id) ?? this.tracking?.leashHolderOf(this.id)
  }

  get headYaw(): number {
    return this.tracking?.headYawOf(this.id) ?? this.entity.yaw
  }

  get isPlayer(): boolean {
    return this.typeName === "player"
  }

  get isAlive(): boolean {
    const health = this.health
    return health === undefined || health > 0
  }

  get position(): Readonly<Vec3> {
    return this.entity.position
  }

  get velocity(): Readonly<Vec3> {
    return this.entity.velocity
  }

  attack(): void {
    this.entity.attack()
  }

  interact(options?: EntityInteractionOptions): void
  interact(hand?: number): void
  interact(options: EntityInteractionOptions | number = {}): void {
    if (typeof options === "number") this.entity.interact(options)
    else this.entity.interact(options)
  }

  get attached(): boolean {
    return this.entity.attached
  }

  distanceTo(target: Readonly<Vec3> | EntityView): number {
    const other = target instanceof EntityView ? target.position : target
    const dx = other.x - this.entity.position.x
    const dy = other.y - this.entity.position.y
    const dz = other.z - this.entity.position.z
    return Math.sqrt(dx * dx + dy * dy + dz * dz)
  }
}

export interface EntityViewStoreOptions {
  entities?: Map<number, Entity | Villager>
  state?: EntityState
  tracking?: EntityTracking
  interact?: (entityId: number, hand: number, offset?: Vec3, sneaking?: boolean) => void
  attack?: (entityId: number) => void
  bindVillager?: (entity: Villager) => void
}

export class EntityViewStore {
  readonly entities: Map<number, Entity | Villager>
  readonly state: EntityState
  readonly tracking: EntityTracking
  interact?: (entityId: number, hand: number, offset?: Vec3, sneaking?: boolean) => void
  attack?: (entityId: number) => void
  bindVillager?: (entity: Villager) => void
  private readonly views = new Map<number, EntityView>()
  private readonly players = new Map<string, PlayerInfo>()

  constructor(options: EntityViewStoreOptions = {}) {
    this.entities = options.entities ?? new Map()
    this.state = options.state ?? new EntityState()
    this.tracking = options.tracking ?? new EntityTracking()
    this.interact = options.interact
    this.attack = options.attack
    this.bindVillager = options.bindVillager
  }

  spawn(packet: SpawnPayload): EntityView {
    const values = [
      packet.entityId,
      packet.type,
      { x: packet.x, y: packet.y, z: packet.z },
      packet.yaw,
      packet.pitch,
      { ...packet.velocity },
      new Map(),
      new EntityMetadata(packet.type),
      packet.uuid,
    ] as const
    const typeName = EntityTypes.byId[packet.type]?.name
    const entity =
      typeName === "villager" || typeName === "wandering_trader" ? new Villager(...values) : new Entity(...values)
    entity.actions = {
      attack: this.attack,
      interact: this.interact
        ? (id, options) => this.interact!(id, options.hand ?? 0, options.offset, options.sneaking)
        : undefined,
    }
    if (entity instanceof Villager) this.bindVillager?.(entity)
    this.tracking.removeEntity(entity.id)
    if (packet.headPitch !== undefined) this.tracking.rotateHead({ entityId: entity.id, headYaw: packet.headPitch })
    this.entities.set(entity.id, entity)
    this.views.delete(entity.id)
    return this.viewOf(entity)
  }

  despawn(packet: { entityIds: readonly number[] }): void {
    for (const id of packet.entityIds) {
      this.entities.delete(id)
      this.views.delete(id)
      this.state.removeEntity(id)
      this.tracking.removeEntity(id)
    }
  }

  clearEntities(): void {
    this.entities.clear()
    this.views.clear()
    this.state.clear()
    this.tracking.reset()
  }

  clearPlayers(): void {
    this.players.clear()
    for (const view of this.views.values()) view.player = undefined
  }

  move(packet: MovePayload): void {
    // decoded move packets already carry block-unit deltas; see moveBy
    this.moveBy(packet)
  }

  moveBy(packet: MovePayload): void {
    const entity = this.entities.get(packet.entityId)
    if (!entity) return
    entity.position = {
      x: entity.position.x + packet.dx,
      y: entity.position.y + packet.dy,
      z: entity.position.z + packet.dz,
    }
    if (packet.yaw !== undefined) entity.yaw = packet.yaw
    if (packet.pitch !== undefined) entity.pitch = packet.pitch
    if (packet.onGround !== undefined) entity.onGround = packet.onGround
  }

  teleport(packet: TeleportPayload): void {
    const entity = this.entities.get(packet.entityId)
    if (!entity) return
    const flags = packet.flags ?? 0
    entity.position = {
      x: packet.x + (flags & 1 ? entity.position.x : 0),
      y: packet.y + (flags & 2 ? entity.position.y : 0),
      z: packet.z + (flags & 4 ? entity.position.z : 0),
    }
    const yaw = packet.yaw + (flags & 8 ? entity.yaw : 0)
    const pitch = Math.max(-90, Math.min(90, packet.pitch + (flags & 16 ? entity.pitch : 0)))
    if (packet.dx !== undefined && packet.dy !== undefined && packet.dz !== undefined) {
      let velocity = entity.velocity
      if (flags & 256) {
        const pitchChange = ((entity.pitch - pitch) * Math.PI) / 180
        const yawChange = ((entity.yaw - yaw) * Math.PI) / 180
        const rotatedY = velocity.y * Math.cos(pitchChange) + velocity.z * Math.sin(pitchChange)
        const rotatedZ = velocity.z * Math.cos(pitchChange) - velocity.y * Math.sin(pitchChange)
        velocity = {
          x: velocity.x * Math.cos(yawChange) + rotatedZ * Math.sin(yawChange),
          y: rotatedY,
          z: rotatedZ * Math.cos(yawChange) - velocity.x * Math.sin(yawChange),
        }
      }
      entity.velocity = {
        x: packet.dx + (flags & 32 ? velocity.x : 0),
        y: packet.dy + (flags & 64 ? velocity.y : 0),
        z: packet.dz + (flags & 128 ? velocity.z : 0),
      }
    }
    entity.yaw = yaw
    entity.pitch = pitch
    if (packet.onGround !== undefined) entity.onGround = packet.onGround
  }

  velocity(packet: VelocityPayload): void {
    const entity = this.entities.get(packet.entityId)
    if (entity) entity.velocity = packet.velocity
  }

  updateMetadata(packet: MetadataPayload): void {
    const entity = this.entities.get(packet.entityId)
    if (!entity || !packet.entries) return
    for (const entry of packet.entries) entity.metadata.set(entry.index, entry.value)
    entity.metadataFields.apply(packet.entries)
  }

  updatePlayerInfo(packet: PlayerInfoPayload): void {
    for (const info of packet.players) {
      const merged = { ...this.players.get(info.uuid), ...info }
      this.players.set(info.uuid, merged)
      for (const view of this.views.values()) {
        if (view.uuid === info.uuid) view.player = merged
      }
      if (info.name) {
        for (const entity of this.entities.values()) {
          if (entity.uuid === info.uuid) entity.name = info.name
        }
      }
    }
  }

  removePlayers(packet: PlayerRemovePayload): void {
    for (const uuid of packet.players) {
      this.players.delete(uuid)
      for (const view of this.views.values()) {
        if (view.uuid === uuid) view.player = undefined
      }
    }
  }

  setPassengers(packet: PassengersPacket): void {
    this.tracking.setPassengers(packet)
  }

  setEntityLink(packet: EntityLinkPacket): void {
    this.tracking.setEntityLink(packet)
  }

  rotateHead(packet: RotateHeadPacket): void {
    this.tracking.rotateHead(packet)
  }

  updateAttributes(packet: AttributesPacket): void {
    this.state.updateAttributes(packet)
  }

  updateEffect(packet: EffectPacket): void {
    this.state.updateEffect(packet)
  }

  removeEffect(packet: RemoveEffectPacket): void {
    this.state.removeEffect(packet)
  }

  setEquipment(packet: EquipmentPacket): void {
    this.state.setEquipment(packet)
  }

  byId(id: number): EntityView | undefined {
    const entity = this.entities.get(id)
    return entity ? this.viewOf(entity) : undefined
  }

  byUuid(uuid: string): EntityView | undefined {
    const wanted = uuid.toLowerCase()
    for (const entity of this.entities.values()) {
      if (entity.uuid?.toLowerCase() === wanted) return this.viewOf(entity)
    }
    return undefined
  }

  byName(name: string): EntityView | undefined {
    for (const entity of this.entities.values()) {
      const view = this.viewOf(entity)
      if (view.name === name) return view
    }
    return undefined
  }

  get all(): EntityView[] {
    return [...this.entities.values()].map((entity) => this.viewOf(entity))
  }

  player(uuid: string): PlayerInfo | undefined {
    return this.players.get(uuid)
  }

  private viewOf(entity: Entity): EntityView {
    const cached = this.views.get(entity.id)
    if (cached && cached.entity === entity) {
      if (entity.uuid) cached.player = this.players.get(entity.uuid)
      return cached
    }
    const view = new EntityView(entity, this.state, this.tracking)
    if (entity.uuid) view.player = this.players.get(entity.uuid)
    this.views.set(entity.id, view)
    return view
  }
}
