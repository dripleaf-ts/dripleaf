import { Client, type ClientEvents, type ClientOptions, type Plugin } from "@dripleaf/client"
import { Attributes, MobEffects } from "@dripleaf/registry"
import {
  commandTreeFromPacket,
  ComponentTypes,
  Items,
  type ChatComponent,
  type ItemStack,
  type Vec3,
} from "@dripleaf/protocol"
import { Physics, defaultControls, type Controls } from "./physics"
import { World } from "./world"
import { Scoreboard, Statistics } from "./scoreboard"
import { Advancements } from "./advancements"
import { WorldEnvironment } from "./world-extra"
import { WorldEvents } from "./world-events"
import { EntityViewStore, Entity, Villager } from "./entity-view"
import { BlockPrediction } from "./block-prediction"
import { defaultItemTags, ItemTags, applyUpdateTags } from "./item-tags"
import { RecipeBook } from "./recipes"
import { MerchantState } from "./trading"
import { raycastFromLook, type HitResult } from "./raycast"
import { computeMovementModifiers, movementLevelsForEffects, type MovementEffectLevels } from "./effects"
import { applyVehicleMovement, riderPosition, tickBoat, type Boat, type Vehicle } from "./ride"
import { combatTick, createCombatState, DEFAULT_ATTACK_SPEED, registerAttack } from "./combat"
import { CommandRegistry } from "./commands"
import {
  ClickMode,
  clickWindow,
  close,
  setCreativeSlot as applyCreativeSlot,
  selectHotbar as selectInventoryHotbar,
  drag as dragInventorySlots,
  menuLayout,
  PLAYER_WINDOW,
  PLAYER_WINDOW_SLOTS,
  windowSlotToPlayerIndex,
  type ClickOptions,
  type ClickValue,
  type DragKind,
} from "./containers"
import { PlayServerboundPlayerInputPacket } from "@dripleaf/protocol"
import { PlayServerboundClientCommandPacket } from "@dripleaf/protocol"
import { PlayServerboundCommandSuggestionPacket } from "@dripleaf/protocol"
import { PlayServerboundInteractPacket } from "@dripleaf/protocol"
import { PlayServerboundMovePlayerPosRotPacket, PlayServerboundMoveVehiclePacket } from "@dripleaf/protocol"
import { PlayServerboundClientTickEndPacket } from "@dripleaf/protocol"
import { PlayServerboundAttackPacket } from "@dripleaf/protocol"
import { PlayServerboundUseItemPacket } from "@dripleaf/protocol"
import { PlayServerboundPunchPacket } from "@dripleaf/protocol"
import { PlayServerboundPlayerCommandPacket } from "@dripleaf/protocol"
import { PlayServerboundPlayerAbilitiesPacket } from "@dripleaf/protocol"
import { PlayServerboundContainerButtonClickPacket } from "@dripleaf/protocol"
import { PlayServerboundEditBookPacket } from "@dripleaf/protocol"
import { PlayServerboundBundleItemSelectedPacket } from "@dripleaf/protocol"
import { PlayServerboundPickItemFromBlockPacket } from "@dripleaf/protocol"
import { PlayServerboundPickItemFromEntityPacket } from "@dripleaf/protocol"
import { PlayServerboundSpectatorActionPacket } from "@dripleaf/protocol"
import { PlayServerboundTeleportToEntityPacket } from "@dripleaf/protocol"
import { EntityTypes, PlayServerboundPaddleBoatPacket } from "@dripleaf/protocol"

export interface MapDecoration {
  kind: number
  x: number
  y: number
  rotation: number
  name: ChatComponent | null
}

export interface MapState {
  mapId: number
  scale: number
  locked: boolean
  decorations: MapDecoration[]
  colors: Uint8Array
}

export interface BotOptions extends Omit<ClientOptions, "plugins"> {
  plugins?: readonly Plugin<Bot>[]
  physics?: boolean
  autoPhysics?: boolean
}

export { Entity, Villager } from "./entity-view"
export type { EntityId } from "./entity-view"

export class Inventory {
  slots = Array<ItemStack | null>(PLAYER_WINDOW_SLOTS).fill(null)
  selectedSlot = 0
  cursor: ItemStack | null = null
  windows = new Map<number, (ItemStack | null)[]>()
  stateIds = new Map<number, number>()
  data = new Map<number, Map<number, number>>()

  get hotbar(): readonly (ItemStack | null)[] {
    return Array.from({ length: 9 }, (_, i) => this.slots[36 + i] ?? null)
  }

  get armor(): Readonly<{
    boots: ItemStack | null
    leggings: ItemStack | null
    chestplate: ItemStack | null
    helmet: ItemStack | null
  }> {
    return {
      boots: this.slots[8] ?? null,
      leggings: this.slots[7] ?? null,
      chestplate: this.slots[6] ?? null,
      helmet: this.slots[5] ?? null,
    }
  }

  get offhand(): ItemStack | null {
    return this.slots[45] ?? null
  }

  constructor(private readonly bot: Bot) {}

  get held(): { item: NonNullable<(typeof Items.byId)[number]>; stack: ItemStack } | undefined {
    const stack = this.bot.heldItem
    const item = stack && Items.byId[stack.id]
    return item && stack ? { item, stack } : undefined
  }

  click(slot: number, mode: ClickMode, options: ClickOptions = {}): ClickValue {
    return clickWindow(this.bot, slot, mode, options)
  }

  drag(slots: readonly number[], kind: DragKind = "Left"): ClickValue[] {
    return dragInventorySlots(this.bot, slots, kind)
  }

  drop(all = false): void {
    const selected = this.selectedSlot
    const layout = this.bot.window ? menuLayout(this.bot.window.menuType ?? -1) : undefined
    const slot = this.bot.window ? (layout?.containerSlots ?? 0) + 27 + selected : 36 + selected
    this.click(slot, ClickMode.Drop, { all })
  }

  selectHotbar(slot: number): void {
    selectInventoryHotbar(this.bot, slot)
  }

  setCreativeSlot(slot: number, item: ItemStack | null): void {
    applyCreativeSlot(this.bot, slot, item)
  }

  close(): void {
    this.bot.window?.close()
  }
}

export type ControlName = keyof Controls

export class Bot extends Client {
  readonly world: World
  readonly physics: Physics
  readonly scoreboard = new Scoreboard()
  readonly statistics = new Statistics()
  experienceProgress = 0
  experienceLevel = 0
  totalExperience = 0
  readonly maps = new Map<number, MapState>()
  readonly advancements = new Advancements()
  readonly environment = new WorldEnvironment()
  readonly worldEvents = new WorldEvents(64, (sound) =>
    sound.id === 0
      ? sound.soundId || null
      : (this.registryData.byId("minecraft:sound_event", sound.id - 1)?.key ?? null),
  )
  readonly combat = createCombatState()
  commandRegistry?: CommandRegistry
  private suggestionId = 1
  readonly controls: Controls = defaultControls()
  readonly inventory: Inventory
  private readonly entityStore = new EntityViewStore()
  readonly entities = this.entityStore.entities
  get player(): Entity | undefined {
    return this.entityId === undefined ? undefined : this.entities.get(this.entityId)
  }
  readonly entityState = this.entityStore.state
  readonly entityTracking = this.entityStore.tracking
  readonly blockPrediction: BlockPrediction
  readonly itemTags = new ItemTags()
  readonly recipeBook: RecipeBook
  private readonly merchantState: MerchantState
  private pendingVillager: Villager | null = null
  private activeVillager: Villager | null = null
  lastDamageEvent: ClientEvents["damageEvent"] | null = null
  lastHurtAnimation: ClientEvents["hurtAnimation"] | null = null
  readonly itemCooldowns = new Map<string, number>()
  flyingSpeed = 0.05
  walkingSpeed = 0.1
  mountScreenEntityId: number | null = null
  cameraEntityId: number | null = null
  physicsEnabled: boolean
  autoPhysics: boolean
  dead = false

  private tickTimer?: ReturnType<typeof setInterval>
  private positionKnown = false
  private readonly pendingWindowSlots = new Map<number, Map<number, ItemStack | null>>()
  private windowView?: {
    active: NonNullable<Client["openContainer"]>
    view: {
      readonly containerId: number
      readonly menuType?: number
      click(slot: number, mode: ClickMode, options?: ClickOptions): ClickValue
      close(): void
    }
  }
  private vehicleState: Vehicle | null = null
  private movementSpeedAttribute: number | null = null
  private effectModifierKey = ""
  private lastSent = { x: NaN, y: NaN, z: NaN, yaw: NaN, pitch: NaN }
  private sprinting = false
  private sneaking = false

  constructor(options: BotOptions) {
    const { physics: _physics, autoPhysics: _autoPhysics, plugins, ...clientOptions } = options
    super(clientOptions)
    this.inventory = new Inventory(this)
    this.entityStore.interact = (entityId, hand, offset, sneaking) => {
      this.connection.send(
        new PlayServerboundInteractPacket({
          entityId,
          hand,
          location: offset ?? { x: 0, y: 0, z: 0 },
          sneaking: sneaking ?? this.sneaking,
        }),
      )
    }
    this.entityStore.attack = (entityId) => {
      this.connection.send(new PlayServerboundAttackPacket({ entityId }))
      registerAttack(this.combat)
    }
    this.world = new World()
    this.world.setConnection(
      (packet) => this.connection.send(packet),
      (sequence) => this.blockPrediction.allocate(sequence),
    )
    this.physics = new Physics(this.world)
    this.blockPrediction = BlockPrediction.forWorld(this.world)
    this.recipeBook = new RecipeBook(this, this.itemTags)
    this.merchantState = new MerchantState(this)
    this.entityStore.bindVillager = (villager) =>
      villager.attachTrading(this.merchantState, (v) => {
        this.pendingVillager = v
      })
    this.physicsEnabled = options.physics ?? true
    this.autoPhysics = options.autoPhysics ?? true
    this.bind()
    if (plugins) this.use(plugins)
  }

  private resetWorld(preservePlayer = false): void {
    this.positionKnown = false
    this.dead = false
    this.cameraEntityId = null
    this.physics.onGround = false
    this.physics.horizontalCollision = false
    this.physics.fallFlying = false
    this.combat.ticksSinceLastAttack = 0
    this.combat.attackSpeed = DEFAULT_ATTACK_SPEED
    this.movementSpeedAttribute = null
    this.maps.clear()
    this.activeVillager?.clearOffers()
    this.activeVillager = this.pendingVillager = null
    this.merchantState.reset()
    this.pendingWindowSlots.clear()
    this.vehicleState = null
    this.openContainer = undefined
    this.entityStore.clearEntities(preservePlayer ? this.entityId : undefined)
    this.worldEvents.reset()
    this.blockPrediction.clear()
    this.world.clear()
    this.inventory.slots = Array<ItemStack | null>(PLAYER_WINDOW_SLOTS).fill(null)
    this.inventory.windows.clear()
    this.inventory.stateIds.clear()
    this.inventory.data.clear()
    this.inventory.cursor = null
    this.inventory.selectedSlot = 0
  }

  private resetSession(): void {
    this.stopPhysics()
    this.resetWorld()
    this.itemCooldowns.clear()
    this.entityStore.clearPlayers()
    this.itemTags.clear()
    this.scoreboard.reset()
    this.statistics.reset()
    this.advancements.reset()
    this.environment.reset()
    this.recipeBook.reset()
    this.commandRegistry = undefined
    Object.assign(this.controls, defaultControls())
    this.sprinting = false
    this.sneaking = false
    this.dead = false
    this.physics.teleport({ x: 0, y: 0, z: 0 })
    this.physics.yaw = 0
    this.physics.pitch = 0
    this.physics.onGround = false
    this.physics.horizontalCollision = false
    this.physics.fallFlying = false
    this.lastSent = { x: NaN, y: NaN, z: NaN, yaw: NaN, pitch: NaN }
  }

  private applyDimension(dimension: Client["dimension"]): void {
    this.world.setDimension(dimension.minY, dimension.height)
    this.physics.fastLava = dimension.name === "minecraft:the_nether"
  }

  private bind(): void {
    this.on("connect", () => {
      this.resetSession()
    })

    this.on("spawn", (spawn) => {
      this.positionKnown = false
      const player = this.ensurePlayerEntity()
      if (player)
        Object.assign(player, {
          health: this.health,
          food: this.food,
          saturation: this.saturation,
          gameMode: this.gameMode,
        })
      this.applyDimension(spawn.dimension)
      if (this.autoPhysics) this.startPhysics()
    })

    this.on("respawn", () => {
      this.resetWorld(true)
      if (this.player) this.player.gameMode = this.gameMode
      this.applyDimension(this.dimension)
    })

    this.on("openScreen", (screen) => {
      this.openContainer = screen
      this.windowView = undefined
    })

    this.on("position", (position) => {
      this.positionKnown = true
      this.physics.teleport({ x: position.x, y: position.y, z: position.z })
      this.physics.yaw = position.yaw
      this.physics.pitch = position.pitch
      this.syncPlayerEntity()
      this.physics.velocity = { x: position.dx, y: position.dy, z: position.dz }
      this.lastSent = { x: NaN, y: NaN, z: NaN, yaw: NaN, pitch: NaN }
    })

    this.on("chunk", (chunk) => {
      try {
        this.world.loadChunk(chunk)
      } catch (error) {
        this.events.emit("error", error as Error)
      }
    })

    this.on("unloadChunk", (chunk) => {
      this.world.unloadChunk(chunk.x, chunk.z)
      this.blockPrediction.dropChunk(chunk.x, chunk.z)
    })

    this.on("blockChange", (change) => {
      this.blockPrediction.handleBlockUpdate(change)
    })
    this.on("blockChangedAck", (ack) => {
      this.blockPrediction.handleBlockChangedAck(ack)
    })

    this.on("multiBlockChange", (change) => {
      this.blockPrediction.handleSectionBlocksUpdate(change)
    })

    this.on("inventory", (packet) => {
      this.inventory.stateIds.set(packet.windowId, packet.stateId)
      if (packet.windowId === PLAYER_WINDOW) {
        this.inventory.slots = packet.slots.slice()
        for (let slot = 9; slot <= 44; slot++) this.syncPlayerSlot(slot)
      } else {
        this.inventory.windows.set(packet.windowId, packet.slots.slice())
        const pending = this.pendingWindowSlots.get(packet.windowId)
        if (pending) {
          this.pendingWindowSlots.delete(packet.windowId)
          const window = this.inventory.windows.get(packet.windowId)!
          for (const [slot, item] of pending) if (slot < window.length) window[slot] = item
        }
        if (this.openContainer?.containerId === packet.windowId) {
          for (let slot = Math.max(0, packet.slots.length - 36); slot < packet.slots.length; slot++) {
            this.syncWindowSlot(packet.windowId, slot)
          }
        }
      }
    })

    this.on("slot", (packet) => {
      this.inventory.stateIds.set(packet.windowId, packet.stateId)
      if (packet.slot === -1) {
        // carried-item slot: vanilla reports the cursor through set-slot here
        this.inventory.cursor = packet.item
        return
      }
      if (packet.windowId !== PLAYER_WINDOW) {
        const window = this.inventory.windows.get(packet.windowId)
        if (window && packet.slot >= 0 && packet.slot < window.length) {
          window[packet.slot] = packet.item
          this.syncWindowSlot(packet.windowId, packet.slot)
        } else if (packet.slot >= 0) {
          // content for this window hasn't arrived yet; replay on content
          let pending = this.pendingWindowSlots.get(packet.windowId)
          if (!pending) {
            pending = new Map()
            this.pendingWindowSlots.set(packet.windowId, pending)
          }
          pending.set(packet.slot, packet.item)
        }
        return
      }
      if (packet.slot >= 0 && packet.slot < PLAYER_WINDOW_SLOTS) {
        this.inventory.slots[packet.slot] = packet.item
        this.syncPlayerSlot(packet.slot)
      }
    })

    this.on("playerInventory", (packet) => {
      const slot = playerSlotToWindowSlot(packet.slotId)
      if (slot >= 0) {
        this.inventory.slots[slot] = packet.item
        this.syncPlayerSlot(slot)
      }
    })

    this.on("containerData", (packet) => {
      let map = this.inventory.data.get(packet.containerId)
      if (!map) {
        map = new Map()
        this.inventory.data.set(packet.containerId, map)
      }
      map.set(packet.id, packet.value)
    })

    this.on("containerClose", (packet) => {
      this.pendingWindowSlots.delete(packet.containerId)
      this.clearMerchantWindow(packet.containerId)
      this.mountScreenEntityId = null
      this.inventory.windows.delete(packet.containerId)
      this.inventory.stateIds.delete(packet.containerId)
      this.inventory.data.delete(packet.containerId)
      if (this.openContainer?.containerId === packet.containerId) this.windowView = undefined
      if (this.openContainer?.containerId === packet.containerId) this.openContainer = undefined
    })

    this.on("end", () => {
      this.windowView = undefined
      this.openContainer = undefined
    })

    this.on("cursorItem", (packet) => {
      this.inventory.cursor = packet.item
    })

    this.on("heldSlot", (packet) => {
      this.inventory.selectedSlot = packet.slot
    })

    this.on("spawnEntity", (packet) => {
      const entity = this.entityStore.spawn(packet)
      if (entity.id === this.entityId)
        Object.assign(entity, {
          health: this.health,
          food: this.food,
          saturation: this.saturation,
          gameMode: this.gameMode,
        })
    })
    this.on("entityDestroy", (packet) => this.entityStore.despawn(packet))
    this.on("entityMove", (packet) => {
      this.entityStore.moveBy(packet)
      if (packet.entityId === this.entityId) {
        const p = this.physics.position
        this.applySelfPosition({ x: p.x + packet.dx, y: p.y + packet.dy, z: p.z + packet.dz }, packet.yaw, packet.pitch)
      }
    })
    this.on("entityTeleport", (packet) => {
      this.entityStore.teleport(packet)
      if (packet.entityId === this.entityId) {
        const flags = packet.flags ?? 0
        const base = this.physics.position
        const yaw = packet.yaw + (flags & 8 ? this.physics.yaw : 0)
        const pitch = Math.max(-90, Math.min(90, packet.pitch + (flags & 16 ? this.physics.pitch : 0)))
        const velocity = this.entities.get(packet.entityId)?.velocity
        if (velocity) {
          this.velocity = { ...velocity }
          this.physics.velocity = { ...velocity }
        }
        this.applySelfPosition(
          {
            x: packet.x + (flags & 1 ? base.x : 0),
            y: packet.y + (flags & 2 ? base.y : 0),
            z: packet.z + (flags & 4 ? base.z : 0),
          },
          yaw,
          pitch,
        )
      }
    })
    this.on("entityVelocity", (packet) => {
      this.entityStore.velocity(packet)
      if (packet.entityId === this.entityId) {
        this.velocity = { ...packet.velocity }
        this.physics.velocity = { ...packet.velocity }
      }
    })
    this.on("entityMetadata", (packet) => this.entityStore.updateMetadata(packet))
    this.on("playerInfo", (packet) => this.entityStore.updatePlayerInfo(packet))
    this.on("playerRemove", (packet) => this.entityStore.removePlayers(packet))
    this.on("passengers", (packet) => this.entityStore.setPassengers(packet))
    this.on("entityLink", (packet) => this.entityStore.setEntityLink(packet))
    this.on("entityPositionSync", (packet) => {
      if (!this.entityTracking.positionSync(packet)) return
      const position = this.entityTracking.positionSyncOf(packet.entityId)?.latest
      if (packet.entityId === this.entityId && position) {
        this.applySelfPosition(position, packet.yaw, packet.pitch)
      }
      if (position) {
        this.entityStore.teleport({ entityId: packet.entityId, ...position, yaw: packet.yaw, pitch: packet.pitch })
      } else {
        // rotation-only sync (no position/steps): still apply the angles
        this.entityStore.moveBy({
          entityId: packet.entityId,
          dx: 0,
          dy: 0,
          dz: 0,
          yaw: packet.yaw,
          pitch: packet.pitch,
          onGround: packet.onGround,
        })
        if (packet.entityId === this.entityId) {
          this.physics.yaw = packet.yaw
          this.physics.pitch = packet.pitch
        }
      }
    })
    this.on("playerRotation", (packet) => {
      const yaw = packet.relativeYaw ? this.physics.yaw + packet.yaw : packet.yaw
      const pitch = packet.relativePitch ? this.physics.pitch + packet.pitch : packet.pitch
      this.look(yaw, pitch)
    })
    this.on("playerLookAt", (packet) => {
      const target = packet.entity
        ? (this.entities.get(packet.entity.id)?.position ?? packet.position)
        : packet.position
      const p = this.physics.position
      const eye = { x: p.x, y: p.y + (packet.fromAnchor === 1 ? 1.62 : 0), z: p.z }
      const dx = target.x - eye.x
      const dy = target.y - eye.y
      const dz = target.z - eye.z
      const yaw = (Math.atan2(-dx, dz) * 180) / Math.PI
      const pitch = Math.max(-90, Math.min(90, (-Math.atan2(dy, Math.hypot(dx, dz)) * 180) / Math.PI))
      this.physics.yaw = yaw
      this.physics.pitch = pitch
      if (this.entityId !== undefined)
        this.entityStore.moveBy({ entityId: this.entityId, dx: 0, dy: 0, dz: 0, yaw, pitch })
    })
    this.on("rotateHead", (packet) => this.entityStore.rotateHead(packet))
    this.on("animate", (packet) => this.entityTracking.animate(packet))
    this.on("entityEvent", (packet) => this.entityTracking.entityEvent(packet))
    this.on("itemPickup", (packet) => this.entityTracking.takeItemEntity(packet))
    this.on("sound", (packet) => this.worldEvents.sound(packet))
    this.on("soundEntity", (packet) => {
      this.worldEvents.soundEntity(packet)
      const entry = this.worldEvents.recentSounds.at(-1)
      const entity = this.entities.get(packet.entityId)
      if (entry && entity) entry.position = { ...entity.position }
    })
    this.on("stopSound", (packet) => this.worldEvents.stopSound(packet))
    this.on("particles", (packet) => this.worldEvents.levelParticles(packet))
    this.on("explosion", (packet) => this.worldEvents.explode(packet))
    this.on("blockEvent", (packet) => this.worldEvents.blockEvent(packet))
    this.on("levelEvent", (packet) => this.worldEvents.levelEvent(packet))
    this.on("tickingStep", (packet) => this.worldEvents.applyTickingStep(packet))
    this.on("tags", (packet) => {
      this.itemTags.applyUpdateTags(packet)
      // keep the shared default in sync too: free helpers default to it
      applyUpdateTags(packet, defaultItemTags)
    })
    this.on("recipeBookAdd", (packet) => this.recipeBook.handleAdd(packet))
    this.on("recipeBookRemove", (packet) => this.recipeBook.handleRemove(packet))
    this.on("recipeBookSettings", (packet) => this.recipeBook.handleSettings(packet))
    this.on("commands", (packet) => {
      this.commandRegistry = new CommandRegistry(commandTreeFromPacket(packet))
    })
    this.on("health", (health) => {
      this.dead = health.health <= 0
      if (this.player) Object.assign(this.player, health)
    })
    this.on("gameState", () => {
      if (this.player) this.player.gameMode = this.gameMode
    })
    this.on("playerInfo", (packet) => {
      const player = this.player
      if (!player?.uuid) return
      const uuid = player.uuid.replaceAll("-", "").toLowerCase()
      const info = packet.players.find((entry) => entry.uuid.replaceAll("-", "").toLowerCase() === uuid)
      if (info?.gamemode !== undefined)
        player.gameMode = ["survival", "creative", "adventure", "spectator"][info.gamemode] ?? player.gameMode
    })
    this.on("scoreboardObjective", (packet) => this.scoreboard.setObjective(packet))
    this.on("scoreboardScore", (packet) => this.scoreboard.setScore(packet))
    this.on("scoreboardDisplay", (packet) => this.scoreboard.setDisplayObjective(packet))
    this.on("scoreboardReset", (packet) => this.scoreboard.resetScore(packet))
    this.on("team", (packet) => this.scoreboard.setPlayerTeam(packet))
    this.on("stats", (packet) => this.statistics.handleAward(packet))
    this.on("commandSuggestions", (packet) => {
      const resolve = this.pendingSuggestions.get(packet.id)
      if (!resolve) return
      this.pendingSuggestions.delete(packet.id)
      this.pendingSuggestionRejects.delete(packet.id)
      resolve(packet.suggestions.map((suggestion) => suggestion.text))
    })
    this.on("merchantOffers", (packet) => {
      this.merchantState.handleOffers(packet)
    })
    this.on("openScreen", (packet) => {
      this.activeVillager?.clearOffers()
      this.merchantState.forget(packet.containerId)
      const villager = this.pendingVillager
      this.activeVillager = this.pendingVillager = null
      if (villager && packet.menuType === 19 && this.entities.get(villager.id) === villager) {
        villager.containerId = packet.containerId
        this.activeVillager = villager
      }
    })
    this.on("mountScreenOpen", (packet) => {
      this.activeVillager?.clearOffers()
      this.activeVillager = this.pendingVillager = null
      this.mountScreenEntityId = packet.entityId
      this.openContainer = { containerId: packet.containerId, menuType: -3, title: "" }
      this.windowView = undefined
    })
    this.on("setCamera", (packet) => {
      this.cameraEntityId = packet.cameraId
    })
    this.on("vehicleMove", (packet) => {
      if (!this.vehicleState) return
      this.vehicleState.position = { ...packet.position }
      this.vehicleState.yaw = packet.yaw
    })
    this.on("minecartMove", (packet) => {
      const step = packet.steps.at(-1)
      if (!step) return
      this.entityStore.teleport({
        entityId: packet.entityId,
        ...step.position,
        yaw: (step.yaw * 360) / 256,
        pitch: (step.pitch * 360) / 256,
      })
    })
    this.on("updateRecipes", (packet) => this.recipeBook.handleUpdateRecipes(packet))
    this.on("abilities", (packet) => {
      this.userFlying = (packet.flags & 2) !== 0
      this.physics.flying = this.userFlying || this.gameMode === "spectator"
      this.flyingSpeed = packet.flyingSpeed
      this.walkingSpeed = packet.walkingSpeed
    })
    this.on("damageEvent", (packet) => {
      this.lastDamageEvent = packet
    })
    this.on("hurtAnimation", (packet) => {
      this.lastHurtAnimation = packet
    })
    this.on("cooldown", (packet) => {
      this.itemCooldowns.set(packet.group, Date.now() + packet.duration * 50)
      const now = Date.now()
      for (const [group, until] of this.itemCooldowns) if (until <= now) this.itemCooldowns.delete(group)
    })
    this.on("experience", (packet) => {
      this.experienceProgress = packet.progress
      this.experienceLevel = packet.level
      this.totalExperience = packet.total
    })
    this.on("mapItemData", (packet) => {
      let map = this.maps.get(packet.mapId)
      if (!map) {
        map = {
          mapId: packet.mapId,
          scale: packet.scale,
          locked: packet.locked,
          decorations: [],
          colors: new Uint8Array(128 * 128),
        }
        this.maps.set(packet.mapId, map)
      }
      map.scale = packet.scale
      map.locked = packet.locked
      if (packet.decorations !== null) map.decorations = packet.decorations
      const patch = packet.patch
      if (patch) {
        for (let row = 0; row < patch.height; row++) {
          const y = patch.startY + row
          if (y < 0 || y >= 128) continue
          for (let col = 0; col < patch.width; col++) {
            const x = patch.startX + col
            if (x < 0 || x >= 128) continue
            const color = patch.colors[row * patch.width + col]
            if (color !== undefined) map.colors[y * 128 + x] = color
          }
        }
      }
    })
    this.on("advancements", (packet) => this.advancements.handleUpdate(packet))
    this.on("advancementTab", (packet) => this.advancements.handleTab(packet))
    this.on("attributes", (packet) => {
      this.entityStore.updateAttributes(packet)
      if (packet.entityId === this.entityId) {
        for (const snapshot of packet.values) {
          const name =
            this.registryData.byId("minecraft:attribute", snapshot.attribute)?.key ??
            Attributes.byId[snapshot.attribute]?.name
          if (
            name !== "minecraft:attack_speed" &&
            name !== "attack_speed" &&
            name !== "minecraft:movement_speed" &&
            name !== "movement_speed"
          )
            continue
          // vanilla order: add-value, then add-multiplied-base against the
          // running total, then multiply-total
          let total = snapshot.base
          for (const modifier of snapshot.modifiers) if (modifier.operation === 0) total += modifier.amount
          for (const modifier of snapshot.modifiers) if (modifier.operation === 1) total += total * modifier.amount
          for (const modifier of snapshot.modifiers) if (modifier.operation === 2) total *= 1 + modifier.amount
          if (!Number.isFinite(total)) continue
          if (name.endsWith("attack_speed")) {
            this.combat.attackSpeed = total > 0 ? total : DEFAULT_ATTACK_SPEED
          } else {
            this.movementSpeedAttribute = total
          }
        }
      }
    })
    this.on("mobEffect", (packet) => this.entityStore.updateEffect(packet))
    this.on("removeMobEffect", (packet) => this.entityStore.removeEffect(packet))
    this.on("equipment", (packet) => this.entityStore.setEquipment(packet))
    this.on("blockEntityData", (packet) => this.world.setBlockEntity(packet))
    this.on("chunksBiomes", (packet) => this.world.applyChunkBiomes(packet))
    this.on("updateLight", (packet) => {
      try {
        this.world.applyLightUpdate(packet)
      } catch (error) {
        this.events.emit("error", error as Error)
      }
    })
    this.on("tickingState", (packet) => {
      this.environment.applyTickingState(packet)
      this.worldEvents.applyTickingState(packet)
    })
    this.on("simulationDistance", (packet) => this.environment.applySimulationDistance(packet))
    this.on("chunkCacheCenter", (packet) => this.environment.applyChunkCacheCenter(packet))
    this.on("chunkCacheRadius", (packet) => this.environment.applyChunkCacheRadius(packet))
    this.on("gameState", (packet) => this.environment.applyGameEvent(packet))
    this.on("time", (packet) => this.environment.applyTime(packet))
    this.on("kick", () => this.stopPhysics())
    this.on("end", () => {
      this.stopPhysics()
      this.entityStore.clearEntities()
      for (const reject of this.pendingSuggestionRejects.values()) reject(new Error("connection closed"))
      this.pendingSuggestions.clear()
      this.pendingSuggestionRejects.clear()
    })
    this.on("configurationStart", () => this.stopPhysics())
    this.on("configurationEnd", () => {
      if (this.autoPhysics) this.startPhysics()
    })
  }

  private syncWindowSlot(windowId: number, slot: number): void {
    if (this.openContainer?.containerId !== windowId) return
    const window = this.inventory.windows.get(windowId)
    if (!window || window.length < 36) return
    const index = windowSlotToPlayerIndex(slot, window.length - 36)
    if (index === null) return
    this.inventory.slots[playerSlotToWindowSlot(index)] = window[slot] ?? null
  }

  private syncPlayerSlot(slot: number): void {
    const windowId = this.openContainer?.containerId
    if (windowId === undefined || windowId === PLAYER_WINDOW) return
    const window = this.inventory.windows.get(windowId)
    if (!window || window.length < 36) return
    const offset = slot >= 9 && slot <= 35 ? slot - 9 : slot >= 36 && slot <= 44 ? slot - 36 + 27 : -1
    if (offset >= 0) window[window.length - 36 + offset] = this.inventory.slots[slot] ?? null
  }

  get heldItem(): ItemStack | null {
    return (
      this.inventory.slots[36 + this.inventory.selectedSlot] ??
      (this.entityId !== undefined ? (this.entityState.equipmentOf(this.entityId)?.get(0) ?? null) : null)
    )
  }

  get window():
    | {
        readonly containerId: number
        readonly menuType?: number
        click(slot: number, mode: ClickMode, options?: ClickOptions): ClickValue
        close(): void
      }
    | undefined {
    const active = this.openContainer
    if (!active) return undefined
    if (this.windowView?.active === active) return this.windowView.view
    const view = {
      containerId: active.containerId,
      menuType: active.menuType,
      click: (slot: number, mode: ClickMode, options?: ClickOptions) => {
        if (this.openContainer !== active || this.windowView !== thisView) throw new Error("window is no longer active")
        return clickWindow(this, slot, mode, options, active.containerId)
      },
      close: () => {
        if (this.openContainer !== active || this.windowView !== thisView) return
        close(this, active.containerId)
        this.clearMerchantWindow(active.containerId)
      },
    }
    const thisView = { active, view }
    this.windowView = thisView
    return view
  }

  startPhysics(): void {
    if (this.tickTimer) return
    this.tickTimer = setInterval(() => {
      try {
        this.tick()
      } catch (error) {
        this.events.emit("error", error as Error)
      }
    }, 50)
  }

  stopPhysics(): void {
    if (this.tickTimer) clearInterval(this.tickTimer)
    this.tickTimer = undefined
  }

  // while mounted, the vehicle (not player physics) owns movement: simulate
  // it locally and report move_vehicle; player walking packets would
  // desync us from the vehicle and snap back on dismount
  private tickVehicle(): boolean {
    if (!this.physicsEnabled || !this.positionKnown || this.entityId === undefined) return false
    const vehicleId = this.entityStore.tracking.vehicleOfEntity(this.entityId)
    if (vehicleId === undefined) {
      this.vehicleState = null
      this.horseJumpCharge = 0
      this.horseJumpStopPending = false
      this.lastBoatPaddle = null
      return false
    }
    const vehicleEntity = this.entities.get(vehicleId)
    if (!vehicleEntity) return true
    if (!this.vehicleState) {
      this.vehicleState = {
        position: { ...vehicleEntity.position },
        velocity: { ...vehicleEntity.velocity },
        yaw: vehicleEntity.yaw,
        onGround: vehicleEntity.onGround,
      }
    }
    const vehicle = this.vehicleState
    const controls = {
      forward: this.controls.forward,
      backward: this.controls.backward,
      left: this.controls.left,
      right: this.controls.right,
    }
    const typeName = EntityTypes.byId[vehicleEntity.type]?.name ?? ""
    const isBoat = typeName.endsWith("_boat") || typeName.endsWith("_raft")
    const isCart = typeName.includes("minecart")
    const isHorse = /(^|_)(horse|donkey|mule)$/.test(typeName)
    const isLivingMount = isHorse || typeName === "pig" || typeName === "strider" || typeName === "camel"
    // local boat/generic simulation freezes while the vehicle chunk is
    // unloaded (same rule as the player path); server-driven vehicles
    // (carts, living mounts) just follow the tracked position
    const frozen = !isCart && !isLivingMount && !this.world.isLoadedAt(vehicle.position.x, vehicle.position.z)
    if (frozen) {
      // hold position until the chunk streams in
    } else if (isCart || isLivingMount) {
      // carts are server-driven along rails and living mounts are
      // server-simulated from input: follow the tracked position
      // instead of fighting the server with a local simulation
      // (a local Y would cancel e.g. horse jumps every tick)
      vehicle.position = { ...vehicleEntity.position }
      vehicle.velocity = { ...vehicleEntity.velocity }
      vehicle.yaw = isLivingMount ? this.physics.yaw : vehicleEntity.yaw
    } else if (isBoat) {
      tickBoat(vehicle as Boat, this.world, controls)
    } else {
      applyVehicleMovement(vehicle, controls, { world: this.world, turnSpeed: 0.5 })
    }
    if (isHorse) this.tickHorseJump()
    else {
      this.horseJumpCharge = 0
      this.horseJumpStopPending = false
    }
    if (isLivingMount) this.sendPlayerInput()
    if (isBoat) this.tickBoatPaddle(controls)
    const rider = riderPosition(vehicle)
    this.physics.position = { ...rider }
    this.physics.yaw = vehicle.yaw
    this.position = { ...rider }
    this.yaw = vehicle.yaw
    this.syncPlayerEntity()
    if (isLivingMount) {
      // living mounts are steered by rider move packets + input, not by
      // client-authoritative vehicle positions (echoing ground Y here
      // would cancel server-side jumps every tick)
      this.syncPosition()
    } else {
      this.connection.send(
        new PlayServerboundMoveVehiclePacket({
          position: { ...vehicle.position },
          yaw: vehicle.yaw,
          pitch: vehicleEntity.pitch,
          onGround: vehicle.onGround ?? false,
        }),
      )
    }
    return true
  }

  private tick(): void {
    if (!this.spawned || !this.socket || this.socket.destroyed) return
    if (this.tickVehicle()) {
      combatTick(this.combat)
      this.connection.send(new PlayServerboundClientTickEndPacket(undefined))
      return
    }
    // freeze physics while the current chunk hasn't loaded yet: ticking
    // through unloaded terrain (read as air) drops the bot through the
    // world. Once loaded, falling resumes from the teleport height, so
    // the server still sees the full descent for fall damage.
    if (
      this.positionKnown &&
      this.physicsEnabled &&
      this.world.isLoadedAt(this.physics.position.x, this.physics.position.z)
    ) {
      this.physics.noclip = this.gameMode === "spectator"
      // spectators always fly; otherwise gravity sinks them into the void
      this.physics.flying = this.userFlying || this.gameMode === "spectator"
      // only recompute when effects/attributes actually changed, so manual
      // tweaks to physics.modifiers aren't wiped every tick
      const effectKey = JSON.stringify(this.movementEffectLevels()) + "|" + this.movementSpeedAttribute
      if (effectKey !== this.effectModifierKey) {
        this.effectModifierKey = effectKey
        this.physics.modifiers = computeMovementModifiers(this.movementEffectLevels())
        if (this.movementSpeedAttribute !== null) {
          // vanilla movement_speed base is 0.1; scale relative to it
          this.physics.modifiers.speedMultiplier *= this.movementSpeedAttribute / 0.1
        }
      }
      this.physics.tick(this.controls)
      const pushables = [...this.entities.values()].map((entity) => ({
        id: entity.id,
        position: entity.position,
        velocity: entity.velocity,
        width: 0.6,
        height: 1.8,
      }))
      const pushed = this.physics.applyEntityPushing(
        this.physics.position,
        this.physics.velocity,
        pushables,
        this.entityId ?? -1,
      )
      this.physics.velocity.x = pushed.x
      this.physics.velocity.z = pushed.z
      this.velocity = { ...this.physics.velocity }
      this.syncPosition()
    }
    combatTick(this.combat)

    this.connection.send(new PlayServerboundClientTickEndPacket(undefined))
  }

  // self entity syncs/teleports carry the same authority as player_position:
  // move physics and the client.position base together so the next tick
  // doesn't re-send the stale spot and relative teleports resolve correctly
  private applySelfPosition(position: Vec3, yaw?: number, pitch?: number): void {
    this.positionKnown = true
    this.physics.teleport(position)
    if (yaw !== undefined) this.physics.yaw = yaw
    if (pitch !== undefined) this.physics.pitch = pitch
    this.position = { ...position }
    this.yaw = this.physics.yaw
    this.pitch = this.physics.pitch
    this.syncPlayerEntity()
    this.lastSent = { x: NaN, y: NaN, z: NaN, yaw: NaN, pitch: NaN }
  }

  protected syncPosition(force = false): void {
    const physics = this.physics
    const last = this.lastSent
    const moved =
      force ||
      physics.position.x !== last.x ||
      physics.position.y !== last.y ||
      physics.position.z !== last.z ||
      physics.yaw !== last.yaw ||
      physics.pitch !== last.pitch
    if (!moved) return
    const flags = (physics.onGround ? 1 : 0) | (physics.horizontalCollision ? 2 : 0)
    this.connection.send(
      new PlayServerboundMovePlayerPosRotPacket({
        x: physics.position.x,
        y: physics.position.y,
        z: physics.position.z,
        yaw: physics.yaw,
        pitch: physics.pitch,
        flags,
      }),
    )
    this.position = { ...physics.position }
    this.yaw = physics.yaw
    this.pitch = physics.pitch
    this.onGround = physics.onGround
    this.velocity = { ...physics.velocity }
    this.syncPlayerEntity()
    this.lastSent = { ...physics.position, yaw: physics.yaw, pitch: physics.pitch }
  }

  readonly movement = {
    setControls: (controls: Partial<Record<ControlName, boolean>>): void => {
      for (const [name, state] of Object.entries(controls) as [ControlName, boolean][]) {
        this.controls[name] = state
        if (name === "sprint" && state !== this.sprinting) {
          this.sprinting = state
          this.sendPlayerCommand(state ? 1 : 2)
        }
        if (name === "sneak" && state !== this.sneaking) this.sneaking = state
      }
      this.sendPlayerInput()
    },
    clearControls: (): void => {
      this.movement.setControls({
        forward: false,
        backward: false,
        left: false,
        right: false,
        jump: false,
        sprint: false,
        sneak: false,
      })
    },
    setFlying: (flying: boolean): void => {
      this.userFlying = flying
      this.physics.flying = flying || this.gameMode === "spectator"
      this.connection.send(new PlayServerboundPlayerAbilitiesPacket({ flying: this.physics.flying }))
    },
    startFallFlying: (): boolean => {
      if (!this.physics.startFallFlying()) return false
      this.sendPlayerCommand(6)
      return true
    },
  }

  private movementEffectLevels(): MovementEffectLevels {
    if (!this.entityId) return {}
    const active = this.entityState.activeEffects(this.entityId)
    const levels = movementLevelsForEffects(
      active,
      (id) =>
        this.registryData.byId("minecraft:mob_effect", id)?.key.replace("minecraft:", "") ?? MobEffects.byId[id]?.name,
    )
    // Depth Strider comes from boots enchantments, not mob effects
    const boots = this.entityState.equipmentOf(this.entityId)?.get(2)
    const depthStriderId = this.registryData.indexOf("minecraft:enchantment", "minecraft:depth_strider")
    const enchantmentsId = ComponentTypes.byName["enchantments"]?.id
    const enchantments = boots?.patch.added.get(enchantmentsId ?? -1) as Map<number, number> | undefined
    const depthLevel = depthStriderId !== undefined ? enchantments?.get(depthStriderId) : undefined
    if (depthLevel) levels.depthStrider = depthLevel
    return levels
  }

  private sendPlayerCommand(actionId: number, jumpBoost = 0): void {
    if (!this.entityId) return
    this.connection.send(new PlayServerboundPlayerCommandPacket({ entityId: this.entityId, actionId, jumpBoost }))
  }

  private horseJumpCharge = 0
  private lastBoatPaddle: { left: boolean; right: boolean } | null = null

  private horseJumpStopPending = false

  // vanilla horse jumping: hold jump to charge (action 3 with growing
  // boost), release to jump (final boost on release tick, stop next tick
  // so the server's horse tick sees the charge before it clears)
  private tickHorseJump(): void {
    if (this.controls.jump) {
      this.horseJumpStopPending = false
      this.horseJumpCharge = Math.min(10, this.horseJumpCharge + 1)
      this.sendPlayerCommand(3, this.horseJumpCharge * 10)
    } else if (this.horseJumpCharge > 0) {
      this.sendPlayerCommand(3, this.horseJumpCharge * 10)
      this.horseJumpCharge = 0
      this.horseJumpStopPending = true
    } else if (this.horseJumpStopPending) {
      this.sendPlayerCommand(4, 0)
      this.horseJumpStopPending = false
    }
  }

  private tickBoatPaddle(controls: { left: boolean; right: boolean }): void {
    const left = controls.left
    const right = controls.right
    if (this.lastBoatPaddle && this.lastBoatPaddle.left === left && this.lastBoatPaddle.right === right) return
    this.lastBoatPaddle = { left, right }
    this.connection.send(new PlayServerboundPaddleBoatPacket({ left, right }))
  }

  private ensurePlayerEntity(): Entity | undefined {
    if (this.entityId === undefined) return undefined
    const current = this.entities.get(this.entityId)
    if (current) return current
    const type = EntityTypes.byName.player?.id
    const profile = this.profile
    if (type === undefined || !profile) return undefined
    const player = this.entityStore.spawn({
      entityId: this.entityId,
      uuid: profile.uuid,
      type,
      x: this.position.x,
      y: this.position.y,
      z: this.position.z,
      yaw: this.yaw,
      pitch: this.pitch,
      velocity: { ...this.velocity },
    })
    player.name = profile.username
    player.gameMode = this.gameMode
    return player
  }

  private syncPlayerEntity(): void {
    const player = this.player
    if (!player) return
    player.position = { ...this.position }
    player.yaw = this.yaw
    player.pitch = this.pitch
    player.velocity = { ...this.velocity }
    player.onGround = this.onGround
  }

  private sendPlayerInput(): void {
    const inputs =
      (this.controls.forward ? 0x01 : 0) |
      (this.controls.backward ? 0x02 : 0) |
      (this.controls.left ? 0x04 : 0) |
      (this.controls.right ? 0x08 : 0) |
      (this.controls.jump ? 0x10 : 0) |
      (this.controls.sneak ? 0x20 : 0) |
      (this.controls.sprint ? 0x40 : 0)
    this.connection.send(new PlayServerboundPlayerInputPacket({ inputs }))
  }

  look(yaw: number, pitch: number): void {
    this.physics.yaw = normalizeYaw(yaw)
    this.physics.pitch = Math.max(-90, Math.min(90, pitch))
    if (this.player) {
      this.player.yaw = this.physics.yaw
      this.player.pitch = this.physics.pitch
    }
  }

  lookAt(point: Vec3): void {
    const dx = point.x - this.physics.position.x
    const dy = point.y - (this.physics.position.y + 1.62)
    const dz = point.z - this.physics.position.z
    const yaw = (Math.atan2(-dx, dz) * 180) / Math.PI
    const pitch = (-Math.atan2(dy, Math.hypot(dx, dz)) * 180) / Math.PI
    this.look(yaw, pitch)
  }

  chat(message: string): void {
    this.sendChat(message)
  }

  useItem(hand = 0): void {
    this.connection.send(
      new PlayServerboundUseItemPacket({
        hand,
        sequence: this.blockPrediction.allocate(),
        yaw: this.physics.yaw,
        pitch: this.physics.pitch,
      }),
    )
  }

  swingArm(): void {
    this.connection.send(new PlayServerboundPunchPacket(undefined))
  }

  respawn(): void {
    this.connection.send(new PlayServerboundClientCommandPacket({ actionId: 0 }))
  }

  private userFlying = false

  clickContainerButton(buttonId: number, containerId = this.openContainer?.containerId ?? PLAYER_WINDOW): void {
    this.connection.send(new PlayServerboundContainerButtonClickPacket({ containerId, buttonId }))
  }

  editBook(pages: string[], title: string | null, slot: number): void {
    this.connection.send(new PlayServerboundEditBookPacket({ slot, pages, title }))
  }

  selectBundleItem(slotId: number, selectedIndex: number): void {
    this.connection.send(new PlayServerboundBundleItemSelectedPacket({ slotId, selectedIndex }))
  }

  pickBlock(position: Vec3, includeData = false): void {
    this.connection.send(new PlayServerboundPickItemFromBlockPacket({ position, includeData }))
  }

  pickEntity(entityId: number, includeData = false): void {
    this.connection.send(new PlayServerboundPickItemFromEntityPacket({ entityId, includeData }))
  }

  spectate(entityId: number | null): void {
    this.connection.send(new PlayServerboundSpectatorActionPacket({ entityId }))
  }

  teleportToEntity(uuid: string): void {
    this.connection.send(new PlayServerboundTeleportToEntityPacket({ uuid }))
  }

  private clearMerchantWindow(containerId: number): void {
    if (this.activeVillager?.containerId === containerId) {
      this.activeVillager.clearOffers()
      this.activeVillager = null
    } else this.merchantState.forget(containerId)
  }

  private readonly pendingSuggestions = new Map<number, (texts: string[]) => void>()
  private readonly pendingSuggestionRejects = new Map<number, (error: Error) => void>()

  requestCommandSuggestions(text: string): Promise<string[]> {
    const id = this.suggestionId++
    return new Promise<string[]>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pendingSuggestions.delete(id)
        if (this.pendingSuggestionRejects.delete(id)) reject(new Error("command suggestion request timed out"))
      }, 15_000)
      const wrappedResolve = (texts: string[]) => {
        clearTimeout(timer)
        resolve(texts)
      }
      this.pendingSuggestions.set(id, wrappedResolve)
      this.pendingSuggestionRejects.set(id, (error) => {
        clearTimeout(timer)
        reject(error)
      })
      try {
        this.connection.send(new PlayServerboundCommandSuggestionPacket({ id, command: text }))
      } catch (error) {
        clearTimeout(timer)
        this.pendingSuggestions.delete(id)
        this.pendingSuggestionRejects.delete(id)
        throw error
      }
    })
  }

  raycast(distance = 4.5): HitResult | null {
    const eye = { x: this.physics.position.x, y: this.physics.position.y + 1.62, z: this.physics.position.z }
    return raycastFromLook(this.world, eye, this.physics.yaw, this.physics.pitch, distance)
  }

  override quit(reason?: string): void {
    this.stopPhysics()
    super.quit(reason)
  }
}

function playerSlotToWindowSlot(slotId: number): number {
  if (slotId >= 0 && slotId <= 8) return 36 + slotId
  if (slotId >= 9 && slotId <= 35) return slotId
  if (slotId >= 36 && slotId <= 39) return slotId - 31
  if (slotId === 40) return 45
  return -1
}

function normalizeYaw(yaw: number): number {
  let value = yaw % 360
  if (value >= 180) value -= 360
  if (value < -180) value += 360
  return value
}

export function createBot(options: BotOptions): Bot {
  return new Bot(options)
}

export type { ChatComponent }
