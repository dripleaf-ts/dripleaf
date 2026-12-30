import { constants, createPublicKey, publicEncrypt, randomBytes } from "node:crypto"
import { connect as netConnect, type Socket } from "node:net"
import {
  Encryption,
  FrameDecoder,
  FrameEncoder,
  CommandDispatcher,
  Reader,
  ProtocolError,
  packetClassFor,
  decodePacket,
  PROTOCOL_VERSION,
  commandTreeFromPacket,
  type ChatComponent,
  type ChunkData,
  type ItemStack,
  type PlayLogin,
  type MetadataEntry,
  type PacketCommandNode,
  type PositionUpdate,
  type SectionBlockUpdate,
  type SpawnInfo,
  type State,
  type UpdateLight,
  type Vec3,
} from "@dripleaf/protocol"
import { RegistryData, type RegistryEntry } from "@dripleaf/protocol"
export type { RegistryEntry } from "@dripleaf/protocol"
import {
  ChatSession,
  LastSeenTracker,
  OfflineAuth,
  buildChatCommandSigned,
  fetchMojangChatSession,
  minecraftServerHash,
  type Auth,
  type AuthProfile,
} from "@dripleaf/auth"
import { Emitter } from "./events"
import { Packet } from "@dripleaf/protocol"
import { ProtocolFlows, type ResourcePackInfo } from "./flows"
import { ChatSocialState } from "./chat-social"
import { Connection } from "./connection"
import { fail, handleEncryption, receiveFrame } from "./internal"
import type { Plugin } from "./plugins"
import { dispatchPacket, type RegisteredPacket } from "./dispatch"
import type {
  PlayClientboundAnimatePacket,
  PlayClientboundAwardStatsPacket,
  PlayClientboundSetExperiencePacket,
  PlayClientboundMerchantOffersPacket,
  PlayClientboundUpdateRecipesPacket,
  PlayClientboundChangeDifficultyPacket,
  PlayClientboundGameRuleValuesPacket,
  PlayClientboundLowDiskSpaceWarningPacket,
  PlayClientboundPlayerRotationPacket,
  PlayClientboundWaypointPacket,
  PlayClientboundCooldownPacket,
  PlayClientboundBlockDestructionPacket,
  PlayClientboundProjectilePowerPacket,
  PlayClientboundClearTitlesPacket,
  PlayClientboundBlockEntityDataPacket,
  PlayClientboundBlockEventPacket,
  PlayClientboundChunksBiomesPacket,
  PlayClientboundDamageEventPacket,
  PlayClientboundEntityEventPacket,
  PlayClientboundEntityPositionSyncPacket,
  PlayClientboundExplodePacket,
  PlayClientboundHurtAnimationPacket,
  PlayClientboundMountScreenOpenPacket,
  PlayClientboundMoveMinecartAlongTrackPacket,
  PlayClientboundMoveVehiclePacket,
  PlayClientboundOpenBookPacket,
  PlayClientboundSetCameraPacket,
  PlayClientboundLevelEventPacket,
  PlayClientboundLevelParticlesPacket,
  PlayClientboundCustomPayloadPacket,
  PlayClientboundMapItemDataPacket,
  PlayClientboundOpenSignEditorPacket,
  PlayClientboundPongResponsePacket,
  PlayClientboundTagQueryPacket,
  PlayClientboundPlayerLookAtPacket,
  PlayClientboundRecipeBookAddPacket,
  PlayClientboundRecipeBookRemovePacket,
  PlayClientboundRecipeBookSettingsPacket,
  PlayClientboundRemoveMobEffectPacket,
  PlayClientboundResetScorePacket,
  PlayClientboundRotateHeadPacket,
  PlayClientboundSelectAdvancementsTabPacket,
  PlayClientboundSetChunkCacheCenterPacket,
  PlayClientboundSetChunkCacheRadiusPacket,
  PlayClientboundSetDisplayObjectivePacket,
  PlayClientboundSetEntityLinkPacket,
  PlayClientboundSetEquipmentPacket,
  PlayClientboundSetObjectivePacket,
  PlayClientboundSetPassengersPacket,
  PlayClientboundSetPlayerTeamPacket,
  PlayClientboundSetScorePacket,
  PlayClientboundSoundEntityPacket,
  PlayClientboundSoundPacket,
  PlayClientboundStopSoundPacket,
  PlayClientboundTakeItemEntityPacket,
  PlayClientboundTickingStatePacket,
  PlayClientboundTickingStepPacket,
  PlayClientboundUpdateAdvancementsPacket,
  PlayClientboundUpdateAttributesPacket,
  PlayClientboundUpdateMobEffectPacket,
} from "@dripleaf/protocol"
import { LoginServerboundEncryptionBeginPacket } from "@dripleaf/protocol"
import { PlayServerboundChatCommandPacket } from "@dripleaf/protocol"
import { PlayServerboundChatCommandSignedPacket } from "@dripleaf/protocol"
import { PlayServerboundChatSessionUpdatePacket } from "@dripleaf/protocol"
import { PlayServerboundChatPacket } from "@dripleaf/protocol"
import { LoginServerboundLoginStartPacket } from "@dripleaf/protocol"
import {
  ConfigurationServerboundCustomClickActionPacket,
  ConfigurationServerboundSettingsPacket,
  PlayServerboundBlockEntityTagQueryPacket,
  PlayServerboundCustomClickActionPacket,
  PlayServerboundEntityTagQueryPacket,
  type NbtValue,
} from "@dripleaf/protocol"
import type { Dialog } from "./dialogs"
import { HandshakingServerboundSetProtocolPacket } from "@dripleaf/protocol"

export interface ClientPlayerInfo {
  uuid: string
  chatSession?: { sessionId: string; expiresAt: bigint; publicKey: Uint8Array; signature: Uint8Array } | null
  name?: string
  latency?: number
  gamemode?: number
  displayName?: ChatComponent | null
}

export interface ChatMessageEvent {
  text: string
  component: ChatComponent
  kind: "chat" | "system" | "actionbar"
  senderUuid?: string
  senderName?: string
}

export interface InventoryEvent {
  windowId: number
  slots: (ItemStack | null)[]
  stateId: number
  carriedItem: ItemStack | null
}

export interface SlotEvent {
  windowId: number
  slot: number
  stateId: number
  item: ItemStack | null
}

export interface PlayerInventoryEvent {
  slotId: number
  item: ItemStack | null
}

export interface CursorItemEvent {
  item: ItemStack | null
}

export interface RawPacketInfo {
  name: string
  state: State
  id: number
  data: Uint8Array
  payload: Uint8Array
}

export interface ClientEvents {
  connect: void
  login: AuthProfile
  compression: { threshold: number }
  encrypted: void
  registry: { id: string; entries: RegistryEntry[] }
  configurationStart: void
  configurationEnd: void
  tick: void
  dialog: Dialog | null
  spawn: PlayLogin & { dimension: { name: string; minY: number; height: number } }
  position: PositionUpdate
  chunk: ChunkData
  unloadChunk: { x: number; z: number }
  updateLight: UpdateLight
  blockChange: { position: Vec3; stateId: number }
  blockChangedAck: { sequence: number }
  multiBlockChange: SectionBlockUpdate
  health: { health: number; food: number; saturation: number }
  death: { message: ChatComponent; playerId: number }
  merchantOffers: PlayClientboundMerchantOffersPacket["data"]
  updateRecipes: PlayClientboundUpdateRecipesPacket["data"]
  cooldown: PlayClientboundCooldownPacket["data"]
  blockDestruction: PlayClientboundBlockDestructionPacket["data"]
  projectilePower: PlayClientboundProjectilePowerPacket["data"]
  clearTitles: PlayClientboundClearTitlesPacket["data"]
  playerRotation: PlayClientboundPlayerRotationPacket["data"]
  waypoint: PlayClientboundWaypointPacket["data"]
  gameRuleValues: PlayClientboundGameRuleValuesPacket["data"]
  changeDifficulty: PlayClientboundChangeDifficultyPacket["data"]
  lowDiskSpaceWarning: PlayClientboundLowDiskSpaceWarningPacket["data"]
  pluginError: { error: unknown; event: string }
  resourcePack: ResourcePackInfo
  abilities: { flags: number; flyingSpeed: number; walkingSpeed: number }
  gameState: { reason: number; value: number }
  keepAlive: { id: bigint }
  message: ChatMessageEvent
  chatSessionReady: { sessionId: string }
  playerInfo: { action: number; players: ClientPlayerInfo[] }
  playerRemove: { players: string[] }
  spawnEntity: {
    entityId: number
    uuid: string
    type: number
    x: number
    y: number
    z: number
    yaw: number
    pitch: number
    headPitch: number
    velocity: { x: number; y: number; z: number }
  }
  entityDestroy: { entityIds: number[] }

  entityMove: { entityId: number; dx: number; dy: number; dz: number; yaw?: number; pitch?: number; onGround: boolean }
  entityTeleport: {
    entityId: number
    x: number
    y: number
    z: number
    dx: number
    dy: number
    dz: number
    yaw: number
    pitch: number
    flags: number
    onGround: boolean
  }
  entityVelocity: { entityId: number; velocity: Vec3 }
  entityMetadata: { entityId: number; raw: Uint8Array; entries: MetadataEntry[] | null }
  entityPositionSync: PlayClientboundEntityPositionSyncPacket["data"]
  passengers: PlayClientboundSetPassengersPacket["data"]
  entityLink: PlayClientboundSetEntityLinkPacket["data"]
  animate: PlayClientboundAnimatePacket["data"]
  entityEvent: PlayClientboundEntityEventPacket["data"]
  itemPickup: PlayClientboundTakeItemEntityPacket["data"]
  rotateHead: PlayClientboundRotateHeadPacket["data"]
  playerLookAt: PlayClientboundPlayerLookAtPacket["data"]
  hurtAnimation: PlayClientboundHurtAnimationPacket["data"]
  mountScreenOpen: PlayClientboundMountScreenOpenPacket["data"]
  setCamera: PlayClientboundSetCameraPacket["data"]
  vehicleMove: PlayClientboundMoveVehiclePacket["data"]
  minecartMove: PlayClientboundMoveMinecartAlongTrackPacket["data"]
  openBook: PlayClientboundOpenBookPacket["data"]
  mapItemData: PlayClientboundMapItemDataPacket["data"]
  damageEvent: PlayClientboundDamageEventPacket["data"]
  blockEvent: PlayClientboundBlockEventPacket["data"]
  levelEvent: PlayClientboundLevelEventPacket["data"]
  sound: PlayClientboundSoundPacket["data"]
  soundEntity: PlayClientboundSoundEntityPacket["data"]
  stopSound: PlayClientboundStopSoundPacket["data"]
  particles: PlayClientboundLevelParticlesPacket["data"]
  explosion: PlayClientboundExplodePacket["data"]
  tickingStep: PlayClientboundTickingStepPacket["data"]
  inventory: InventoryEvent
  slot: SlotEvent
  playerInventory: PlayerInventoryEvent
  cursorItem: CursorItemEvent
  heldSlot: { slot: number }
  respawn: { worldState: SpawnInfo; copyMetadata: number }
  serverData: { motd: ChatComponent; icon: Uint8Array | null }
  bossBar: {
    id: string
    operation: number
    name?: ChatComponent
    progress?: number
    color?: number
    overlay?: number
    properties?: number
  }
  tabList: { header: ChatComponent; footer: ChatComponent }
  title: { text: ChatComponent }
  subtitle: { text: ChatComponent }
  titlesAnimation: { fadeIn: number; stay: number; fadeOut: number }
  worldBorder: {
    centerX: number
    centerZ: number
    size: number
    warningBlocks: number
    warningDelay: number
    lerpFromSize?: number
    lerpDurationTicks?: number
  }
  openScreen: { containerId: number; menuType: number; title: ChatComponent }
  containerClose: { containerId: number }
  containerData: { containerId: number; id: number; value: number }
  scoreboardObjective: PlayClientboundSetObjectivePacket["data"]
  scoreboardScore: PlayClientboundSetScorePacket["data"]
  scoreboardDisplay: PlayClientboundSetDisplayObjectivePacket["data"]
  scoreboardReset: PlayClientboundResetScorePacket["data"]
  team: PlayClientboundSetPlayerTeamPacket["data"]
  advancements: PlayClientboundUpdateAdvancementsPacket["data"]
  advancementTab: PlayClientboundSelectAdvancementsTabPacket["data"]
  stats: PlayClientboundAwardStatsPacket["data"]
  experience: PlayClientboundSetExperiencePacket["data"]
  customPayload: PlayClientboundCustomPayloadPacket["data"]
  openSignEditor: PlayClientboundOpenSignEditorPacket["data"]
  pongResponse: PlayClientboundPongResponsePacket["data"]
  tagQuery: PlayClientboundTagQueryPacket["data"]
  attributes: PlayClientboundUpdateAttributesPacket["data"]
  mobEffect: PlayClientboundUpdateMobEffectPacket["data"]
  removeMobEffect: PlayClientboundRemoveMobEffectPacket["data"]
  equipment: PlayClientboundSetEquipmentPacket["data"]
  blockEntityData: PlayClientboundBlockEntityDataPacket["data"]
  chunksBiomes: PlayClientboundChunksBiomesPacket["data"]
  tickingState: PlayClientboundTickingStatePacket["data"]
  simulationDistance: { distance: number }
  chunkCacheCenter: PlayClientboundSetChunkCacheCenterPacket["data"]
  chunkCacheRadius: PlayClientboundSetChunkCacheRadiusPacket["data"]
  commands: { nodes: PacketCommandNode[]; rootIndex: number }
  tags: { tags: { id: string; tags: { name: string; elements: number[] }[] }[] }
  recipeBookAdd: PlayClientboundRecipeBookAddPacket["data"]
  recipeBookRemove: PlayClientboundRecipeBookRemovePacket["data"]
  recipeBookSettings: PlayClientboundRecipeBookSettingsPacket["data"]
  time: { gameTime: bigint; clocks: { clockId: number; time: bigint; partialTick: number; rate: number }[] }
  spawnPosition: { dimension: string; location: Vec3; yaw: number; pitch: number }
  packet: RegisteredPacket | RawPacketInfo
  packetError: { state: State; id: number; error: Error; payload: Uint8Array }
  error: Error
  kick: { reason: ChatComponent; text: string }
  end: { reason?: string }
  transfer: { host: string; port: number }
  reconnect: { host: string; port: number; intent: number }
}

export interface ClientOptions {
  host: string
  port?: number
  /** Hostname sent in the Minecraft login handshake. Defaults to the host being connected to.
   * Override for hostname-based proxy routing when the TCP address differs. Does not change the TCP destination. */
  handshakeHost?: string
  username?: string
  auth?: Auth
  connectTimeout?: number
  plugins?: readonly Plugin[]
  locale?: string
  viewDistance?: number
  resourcePackHandler?: (pack: ResourcePackInfo, respond: (status: number) => void) => void

  chatSigning?: boolean | ChatSession
  chatSessionRefresh?: boolean

  autoTransferReconnect?: boolean

  // handshake next-state used when auto-reconnecting after a transfer
  // packet (3 = configuration, the vanilla transfer fast path; 2 = login)
  transferIntent?: number
}

export interface SignedChatMessage {
  timestamp: bigint
  salt: bigint
  signature: Uint8Array
  offset: number
  acknowledged: Uint8Array
  checksum: number
}

const DEFAULT_SETTINGS = {
  locale: "en_US",
  viewDistance: 8,
  chatFlags: 0,
  chatColors: true,
  skinParts: 0x7f,
  mainHand: 1,
  enableTextFiltering: false,
  allowsListing: true,
  particleStatus: 0,
}

const CHAT_KEY_RETRY_MS = 60_000

export class Client {
  readonly options: Required<Pick<ClientOptions, "host" | "port" | "locale" | "viewDistance">> &
    Pick<ClientOptions, "connectTimeout"> &
    ClientOptions
  readonly auth: Auth
  readonly encoder = new FrameEncoder()
  decoder: FrameDecoder
  readonly events = new Emitter<ClientEvents>()

  state: State = "handshaking"
  readonly connection = new Connection(this)
  chatSessionReady = false
  profile?: AuthProfile
  socket?: Socket
  entityId?: number
  position: Vec3 = { x: 0, y: 0, z: 0 }
  velocity: Vec3 = { x: 0, y: 0, z: 0 }
  yaw = 0
  pitch = 0
  onGround = false
  health = 20
  food = 20
  saturation = 5
  gameMode: string = "survival"
  abilities = { flags: 0, flyingSpeed: 0.05, walkingSpeed: 0.1 }
  viewDistance = 8
  worldName = "minecraft:overworld"
  dimension = { name: "minecraft:overworld", minY: -64, height: 384 }
  readonly registryData = new RegistryData()

  players = new Map<string, ClientPlayerInfo>()
  chatSession?: ChatSession
  readonly lastSeen = new LastSeenTracker()
  readonly social = new ChatSocialState({ lastSeen: this.lastSeen })

  get chatSignatures(): Uint8Array[] {
    return this.lastSeen.signatures()
  }
  readonly flows: ProtocolFlows
  private readonly cookies = new Map<string, Uint8Array>()
  bossBars = new Map<string, ClientEvents["bossBar"]>()
  spawnPosition?: { dimension: string; location: Vec3; yaw: number; pitch: number }
  readonly waypoints = new Map<string, PlayClientboundWaypointPacket["data"]>()
  readonly gameRules = new Map<number, string>()
  difficulty = 0
  difficultyLocked = false
  immediateRespawn = false
  tabList?: { header: ChatComponent; footer: ChatComponent }
  title?: ChatComponent
  subtitle?: ChatComponent
  titlesAnimation = { fadeIn: 10, stay: 70, fadeOut: 20 }
  worldBorder: {
    centerX: number
    centerZ: number
    size: number
    warningBlocks: number
    warningDelay: number
    lerpFromSize?: number
    lerpDurationTicks?: number
  } = { centerX: 0, centerZ: 0, size: 59999968, warningBlocks: 5, warningDelay: 15 }
  openContainer?: { containerId: number; menuType: number; title: ChatComponent }
  commands?: { nodes: PacketCommandNode[]; rootIndex: number }
  spawned = false

  connectResolve?: (profile: AuthProfile) => void

  connectReject?: (error: Error) => void

  connectPromise?: Promise<AuthProfile>

  connectTimer?: ReturnType<typeof setTimeout>
  private readonly loadedPlugins = new Map<Plugin<never>, (() => void) | undefined>()
  private loadingCleanups: Array<() => void> | null = null
  private readonly pendingTagQueries = new Map<
    number,
    { resolve: (nbt: NbtValue) => void; reject: (error: Error) => void; timer: ReturnType<typeof setTimeout> }
  >()
  private tagQueryCounter = 0
  private handlingListenerError = false
  private ended = false
  private resetOnConnect = false
  private chatSessionRefreshTimer?: ReturnType<typeof setTimeout>
  private chatSessionRefreshTask?: Promise<void>
  private chatSessionGeneration = 0
  private managesChatSigning: boolean
  private reconnecting = false
  private pendingTransfer: { host: string; port: number } | null = null
  private connectionGeneration = 0
  private connectAbortCleanup?: () => void

  constructor(options: ClientOptions) {
    this.events.setErrorHandler((error, event) => this.handleListenerError(error, event))
    this.options = {
      port: 25565,
      locale: "en_US",
      viewDistance: 8,
      ...options,
    }
    // managed signing is on by default: refreshChatSession no-ops without
    // an access token (offline auth), so this only takes effect for
    // account-backed auth where the server requires a signed session
    this.managesChatSigning = options.chatSigning !== false && !(options.chatSigning instanceof ChatSession)
    this.auth = options.auth ?? new OfflineAuth(options.username ?? "Player")
    if (options.chatSigning instanceof ChatSession) this.chatSession = options.chatSigning
    this.decoder = new FrameDecoder((packet) => this.handlePacket(packet))
    const getState = () => this.state
    this.flows = new ProtocolFlows({
      get state() {
        return getState()
      },
      send: (packet) => this.connection.send(packet),
      configStore: this.cookies,
      onResourcePack: (pack) => {
        this.events.emit("resourcePack", pack)
      },
      handleResourcePack: options.resourcePackHandler,
      onTransfer: (host, port) => {
        this.handleTransfer(host, port)
      },
      onDialog: (dialog) => {
        this.events.emit("dialog", dialog)
      },
    })
    if (options.plugins) this.use(options.plugins)
  }

  on<K extends keyof ClientEvents>(event: K, listener: (value: ClientEvents[K]) => void): this {
    const before = this.loadingCleanups && this.events.listenerCount(event)
    this.events.on(event, listener)
    // while a plugin setup is running, remember the registration so a
    // throwing setup can be rolled back instead of leaking listeners
    if (this.loadingCleanups && before !== this.events.listenerCount(event)) {
      this.loadingCleanups.push(() => this.off(event, listener))
    }
    return this
  }

  once<K extends keyof ClientEvents>(event: K, listener: (value: ClientEvents[K]) => void): this {
    // route through on() so plugin-setup rollback tracking covers once too
    const wrapper = (value: ClientEvents[K]) => {
      this.off(event, wrapper)
      listener(value)
    }
    this.on(event, wrapper)
    return this
  }

  off<K extends keyof ClientEvents>(event: K, listener: (value: ClientEvents[K]) => void): this {
    this.events.off(event, listener)
    return this
  }

  waitFor<K extends keyof ClientEvents>(
    event: K,
    options: { predicate?: (value: ClientEvents[K]) => boolean; timeout?: number; signal?: AbortSignal } = {},
  ): Promise<ClientEvents[K]> {
    return new Promise((resolve, reject) => {
      const cleanup = () => {
        clearTimeout(timer)
        this.off(event, listener)
        this.off("end", onEnd)
        options.signal?.removeEventListener("abort", onAbort)
      }
      const listener = (value: ClientEvents[K]) => {
        try {
          if (options.predicate && !options.predicate(value)) return
          cleanup()
          resolve(value)
        } catch (error) {
          cleanup()
          reject(error)
        }
      }
      const onEnd = () => {
        cleanup()
        reject(new Error("connection closed"))
      }
      const onAbort = () => {
        cleanup()
        reject(options.signal?.reason ?? new Error("aborted"))
      }
      this.loadingCleanups?.push(() => {
        cleanup()
        reject(new Error("plugin unloaded"))
      })
      const timer = setTimeout(() => {
        cleanup()
        reject(new Error(`timed out waiting for ${String(event)}`))
      }, options.timeout ?? 30_000)
      this.on(event, listener)
      this.on("end", onEnd)
      if (options.signal?.aborted) onAbort()
      else options.signal?.addEventListener("abort", onAbort, { once: true })
    })
  }

  onPacket<P extends Packet<unknown>>(
    packetClass: abstract new (...args: never[]) => P,
    handler: (packet: P) => void,
  ): this {
    const listener = Object.assign(
      (packet: RegisteredPacket | RawPacketInfo) => {
        if (packet instanceof packetClass) handler(packet)
      },
      { packetClass, packetHandler: handler },
    )
    return this.on("packet", listener)
  }

  offPacket<P extends Packet<unknown>>(
    packetClass: abstract new (...args: never[]) => P,
    handler: (packet: P) => void,
  ): this {
    let removed = false
    this.events.offMatching("packet", (listener) => {
      if (removed) return false
      const tracked = listener as typeof listener & { packetClass?: unknown; packetHandler?: unknown }
      removed = tracked.packetClass === packetClass && tracked.packetHandler === handler
      return removed
    })
    return this
  }

  get plugins(): readonly Plugin<never>[] {
    return [...this.loadedPlugins.keys()]
  }

  use<T extends Client>(this: T, plugin: Plugin<T> | readonly Plugin<T>[]): T {
    const list = typeof plugin === "function" ? [plugin] : plugin
    const loaded: Plugin<T>[] = []
    try {
      for (const entry of list) {
        this.registerPlugin(entry)
        loaded.push(entry)
      }
    } catch (error) {
      for (const entry of loaded.reverse()) this.unloadPlugin(entry)
      throw error
    }
    return this
  }

  private registerPlugin<T extends Client>(this: T, plugin: Plugin<T>): void {
    if (this.loadedPlugins.has(plugin)) throw new Error("plugin is already loaded")
    this.loadedPlugins.set(plugin, undefined)
    const previousLoadingCleanups = this.loadingCleanups
    const tracked: Array<() => void> = []
    this.loadingCleanups = tracked
    try {
      const cleanup = plugin(this)
      this.loadedPlugins.set(plugin, () => {
        for (const removeListener of tracked.reverse()) removeListener()
        if (typeof cleanup === "function") cleanup()
      })
    } catch (error) {
      this.loadedPlugins.delete(plugin)
      for (const removeListener of tracked.reverse()) removeListener()
      throw error
    } finally {
      this.loadingCleanups = previousLoadingCleanups
    }
  }

  unloadPlugin(plugin: Plugin<never>): boolean {
    const cleanup = this.loadedPlugins.get(plugin)
    if (!cleanup) return false
    this.loadedPlugins.delete(plugin)
    try {
      cleanup()
    } catch (error) {
      this.handleListenerError(error, "pluginCleanup")
    }
    return true
  }

  private handleListenerError(error: unknown, event: string): void {
    if (this.handlingListenerError) {
      console.error(`event listener for "${String(event)}" threw`, error)
      return
    }
    this.handlingListenerError = true
    try {
      this.events.emit("pluginError", { error, event: String(event) })
      // internal (non-plugin) handler failures must also reach "error"
      // subscribers, not just pluginError listeners
      if (event !== "pluginError") this.events.emit("error", error instanceof Error ? error : new Error(String(error)))
    } finally {
      this.handlingListenerError = false
    }
  }

  connect(signal?: AbortSignal): Promise<AuthProfile> {
    if (this.socket || this.connectPromise)
      return Promise.reject(new Error("client is already connecting or connected"))
    if (signal?.aborted) return Promise.reject(signal.reason ?? new Error("connection aborted"))

    if (this.ended) {
      this.resetOnConnect = true
      this.ended = false
    }
    const generation = ++this.connectionGeneration
    const promise = new Promise<AuthProfile>((resolve, reject) => {
      this.connectResolve = resolve
      this.connectReject = reject
    })
    this.connectPromise = promise
    if (signal) {
      const abort = () => {
        if (generation !== this.connectionGeneration) return
        const reason = signal.reason instanceof Error ? signal.reason : new Error("connection aborted")
        this.connectionGeneration++
        this.fail(reason)
        if (this.socket) this.socket.destroy()
        else this.cleanup({ reason: reason.message })
      }
      signal.addEventListener("abort", abort, { once: true })
      const cleanup = () => {
        signal.removeEventListener("abort", abort)
        if (this.connectAbortCleanup === cleanup) this.connectAbortCleanup = undefined
      }
      this.connectAbortCleanup = cleanup
      void promise.then(cleanup, cleanup)
    }
    this.startConnectTimer(this.options.host, this.options.port)

    const begin = async () => {
      try {
        const profile = await this.auth.getProfile()
        if (generation !== this.connectionGeneration) return
        this.profile = profile
        if (this.managesChatSigning) {
          try {
            await this.refreshManagedChatSessionIfDue()
          } catch (error) {
            if (generation !== this.connectionGeneration) return
            this.events.emit("error", error instanceof Error ? error : new Error(String(error)))
          }
        }
        if (generation !== this.connectionGeneration) return
        this._connect(this.options.host, this.options.port, 2)
      } catch (error) {
        if (generation === this.connectionGeneration)
          this.fail(error instanceof Error ? error : new Error(String(error)))
      }
    }
    void begin()
    return promise
  }

  private async refreshManagedChatSessionIfDue(): Promise<void> {
    if (!this.managesChatSigning || !this.profile?.accessToken) return
    if (this.chatSession && this.chatSession.refreshedAfter > BigInt(Date.now())) return
    await this.refreshChatSession()
  }

  async refreshChatSession(): Promise<void> {
    if (!this.managesChatSigning) throw new Error("managed chat signing is not enabled")
    if (this.chatSessionRefreshTask) return this.chatSessionRefreshTask
    const generation = this.chatSessionGeneration

    const refresh = async () => {
      let succeeded = false
      try {
        const profile = await this.auth.getProfile()
        if (!profile.accessToken) throw new Error("chat key refresh requires an account access token")
        const session = await fetchMojangChatSession(profile.accessToken)
        if (!this.managesChatSigning || generation !== this.chatSessionGeneration) return
        this.profile = profile
        this.chatSession = session
        if (this.spawned && this.socket && !this.socket.destroyed && this.state === "play") {
          this.sendChatSessionUpdate()
        }
        succeeded = true
      } finally {
        if (generation === this.chatSessionGeneration) {
          this.chatSessionRefreshTask = undefined
          this.scheduleChatSessionRefresh(!succeeded)
        }
      }
    }

    this.chatSessionRefreshTask = refresh()
    return this.chatSessionRefreshTask
  }

  private scheduleChatSessionRefresh(retry = false): void {
    if (this.chatSessionRefreshTimer) clearTimeout(this.chatSessionRefreshTimer)
    this.chatSessionRefreshTimer = undefined
    if (
      !this.managesChatSigning ||
      this.options.chatSessionRefresh === false ||
      this.ended ||
      !this.profile?.accessToken
    )
      return

    const dueAt = retry || !this.chatSession ? BigInt(Date.now() + CHAT_KEY_RETRY_MS) : this.chatSession.refreshedAfter
    const delay = Math.max(0, Number(dueAt - BigInt(Date.now())))
    this.chatSessionRefreshTimer = setTimeout(() => {
      this.chatSessionRefreshTimer = undefined
      void this.refreshChatSession().catch((error: unknown) => {
        this.events.emit("error", error instanceof Error ? error : new Error(String(error)))
      })
    }, delay)
    this.chatSessionRefreshTimer.unref?.()
  }

  private _connect(host: string, port: number, intent: number): Promise<AuthProfile> {
    if (this.socket) throw new Error("client is already connected")

    if (this.ended || this.resetOnConnect || this.spawned) {
      this.lastSeen.reset()
      this.social.resetPendingAcknowledgements()
      if (this.chatSession) this.chatSession = this.chatSession.newMessageChain()
    }
    this.state = "handshaking"
    this.chatSessionReady = false
    this.spawned = false
    if (this.ended || this.resetOnConnect) this.flows.reset()
    this.resetOnConnect = false
    this.ended = false
    this.scheduleChatSessionRefresh()
    this.registryData.clear()
    this.players.clear()
    this.bossBars.clear()
    this.tabList = undefined
    this.openContainer = undefined
    this.commands = undefined
    this.encoder.compressionThreshold = null
    this.encoder.encryption = null
    const decoder = new FrameDecoder((packet) => {
      if (this.decoder === decoder && this.socket) this.handlePacket(packet)
    })
    this.decoder = decoder

    let promise = this.connectPromise
    if (!promise) {
      promise = new Promise<AuthProfile>((resolve, reject) => {
        this.connectResolve = resolve
        this.connectReject = reject
      })
      this.connectPromise = promise
    }

    this.startConnectTimer(host, port)

    const socket = netConnect({ host, port })
    this.socket = socket
    socket.setNoDelay(true)
    socket.on("data", (chunk) => {
      if (this.socket !== socket) return
      try {
        decoder.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk)
      } catch (cause) {
        if (this.socket !== socket) return
        const error = new ProtocolError("failed to decode frame", { state: this.state }, { cause })
        this.fail(error)
        socket.destroy()
        this.events.emit("error", error)
      }
    })
    socket.on("error", (error) => {
      if (this.socket !== socket) return
      this.fail(error)
      socket.destroy()
      this.events.emit("error", error)
    })
    socket.on("close", () => {
      if (this.socket !== socket) return
      this.socket = undefined
      this.fail(new Error("connection closed"))
      this.cleanup({})
    })
    socket.once("connect", () => {
      if (this.socket !== socket) return
      this.events.emit("connect", undefined)
      if (this.socket !== socket) return
      try {
        this.connection.send(
          new HandshakingServerboundSetProtocolPacket({
            protocolVersion: PROTOCOL_VERSION,
            serverAddress: this.options.handshakeHost ?? host,
            serverPort: port,
            nextState: intent,
          }),
        )
        this.state = "login"
        this.connection.send(
          new LoginServerboundLoginStartPacket({
            username: this.profile!.username,
            uuid: this.profile!.uuid,
          }),
        )
      } catch (error) {
        this.fail(error as Error)
      }
    })
    return promise
  }

  private followUpTransfer(): boolean {
    const pending = this.pendingTransfer
    if (!pending) return false
    this.pendingTransfer = null
    this.handleTransfer(pending.host, pending.port)
    return true
  }

  private handleTransfer(host: string, port: number): void {
    const intent = this.options.transferIntent ?? 3
    const socket = this.socket
    const generation = this.connectionGeneration
    this.options.host = host
    this.options.port = port
    this.events.emit("transfer", { host, port })
    if (this.socket !== socket || this.connectionGeneration !== generation) return
    if (this.options.autoTransferReconnect !== true) return
    if (this.reconnecting) {
      // a reconnect is already in flight: queue this transfer instead of
      // dropping it, and follow up once the current attempt settles
      this.pendingTransfer = { host, port }
      return
    }
    this.reconnecting = true

    const old = this.socket
    this.socket = undefined
    if (old) {
      old.removeAllListeners()
      old.end()
    }

    this.events.emit("reconnect", { host, port, intent })
    if (this.connectionGeneration !== generation) {
      this.reconnecting = false
      return
    }
    this._connect(host, port, intent).then(
      () => {
        this.reconnecting = false
        this.followUpTransfer()
      },
      (error: Error) => {
        this.reconnecting = false
        if (this.followUpTransfer()) return
        if (this.connectionGeneration !== generation) return
        this.events.emit("error", error)
        this.cleanup({})
      },
    )
  }

  enableChatSigning(session = new ChatSession()): ChatSession {
    this.managesChatSigning = false
    this.chatSessionGeneration++
    this.chatSessionRefreshTask = undefined
    if (this.chatSessionRefreshTimer) clearTimeout(this.chatSessionRefreshTimer)
    this.chatSessionRefreshTimer = undefined
    this.chatSession = session
    return session
  }

  sendChatSessionUpdate(): void {
    if (!this.chatSession) return
    this.chatSessionReady = false
    const update = this.chatSession.sessionUpdate()
    this.connection.send(
      new PlayServerboundChatSessionUpdatePacket({
        sessionId: this.chatSession.sessionId,
        expiresAt: update.expiresAt,
        key: update.publicKey,
        keySignature: update.keySignature ?? new Uint8Array(),
      }),
    )
  }

  queryEntityTags(entityId: number): Promise<NbtValue> {
    const transactionId = ++this.tagQueryCounter
    return new Promise<NbtValue>((resolve, reject) => {
      const timer = setTimeout(() => {
        if (this.pendingTagQueries.delete(transactionId)) reject(new Error("tag query timed out"))
      }, 15_000)
      this.pendingTagQueries.set(transactionId, { resolve, reject, timer })
      try {
        this.connection.send(new PlayServerboundEntityTagQueryPacket({ transactionId, entityId }))
      } catch (error) {
        clearTimeout(timer)
        this.pendingTagQueries.delete(transactionId)
        throw error
      }
    })
  }

  queryBlockEntityTags(position: Vec3): Promise<NbtValue> {
    const transactionId = ++this.tagQueryCounter
    return new Promise<NbtValue>((resolve, reject) => {
      const timer = setTimeout(() => {
        if (this.pendingTagQueries.delete(transactionId)) reject(new Error("tag query timed out"))
      }, 15_000)
      this.pendingTagQueries.set(transactionId, { resolve, reject, timer })
      try {
        this.connection.send(new PlayServerboundBlockEntityTagQueryPacket({ transactionId, position }))
      } catch (error) {
        clearTimeout(timer)
        this.pendingTagQueries.delete(transactionId)
        throw error
      }
    })
  }

  resolveTagQuery(transactionId: number, nbt: NbtValue): void {
    const pending = this.pendingTagQueries.get(transactionId)
    if (!pending) return
    this.pendingTagQueries.delete(transactionId)
    clearTimeout(pending.timer)
    pending.resolve(nbt)
  }

  clickDialog(id: string, payload: NbtValue | null = null): void {
    if (this.state === "configuration")
      this.connection.send(new ConfigurationServerboundCustomClickActionPacket({ id, payload }))
    else if (this.state === "play") this.connection.send(new PlayServerboundCustomClickActionPacket({ id, payload }))
    else throw new Error(`cannot send dialog click actions in state ${this.state}`)
  }

  signChatMessage(message: string): SignedChatMessage | null {
    if (!this.chatSession || !this.profile) return null
    const timestamp = BigInt(Date.now())
    const salt = this.chatSession.randomSalt()
    const lastSeen = this.lastSeen.takeUpdate()
    const signature = this.chatSession.signChatMessage(message, {
      playerUuid: this.profile.uuid,
      timestamp: Number(timestamp),
      salt,
      lastSeen: lastSeen.signatures,
    })
    this.social.acknowledgedPacket()
    return {
      timestamp,
      salt,
      signature,
      offset: lastSeen.offset,
      acknowledged: lastSeen.acknowledged,
      checksum: lastSeen.checksum,
    }
  }

  sendChat(message: string): void {
    if (message.startsWith("/")) {
      this.sendChatCommand(message)
      return
    }

    // signing before the server has accepted the session breaks the chain
    // permanently (rejected signature, index already consumed): stay
    // unsigned — without touching the chain — until chatSessionReady
    const signed = this.chatSessionReady ? this.signChatMessage(message) : null
    if (signed) {
      this.connection.send(new PlayServerboundChatPacket({ message, ...signed }))
      return
    }

    const lastSeen = this.lastSeen.takeUpdate()
    this.social.acknowledgedPacket()

    this.connection.send(
      new PlayServerboundChatPacket({
        message,
        timestamp: BigInt(Date.now()),
        salt: randomBytes(8).readBigUInt64BE(0),
        signature: null,
        offset: lastSeen.offset,
        acknowledged: lastSeen.acknowledged,
        checksum: lastSeen.checksum,
      }),
    )
  }

  sendChatCommand(command: string): void {
    const text = command.startsWith("/") ? command.slice(1) : command
    const session = this.chatSession
    const profile = this.profile
    const tree = this.commands ? commandTreeFromPacket(this.commands) : null
    const parsed = tree ? new CommandDispatcher(tree).match(text) : null
    const signableArguments =
      parsed?.matchedArguments.filter(({ node }) => node.parser.name === "minecraft:message") ?? []

    if (session && profile && this.chatSessionReady && signableArguments.length > 0) {
      if (signableArguments.length > 8) throw new RangeError("at most 8 argument signatures")
      // validate before signing anything: a rejected packet must not
      // consume chain indexes for signatures that were never sent
      for (const { node } of signableArguments) {
        if (node.name.length === 0 || node.name.length > 16)
          throw new RangeError("argument names must contain 1 to 16 characters")
      }
      const timestamp = BigInt(Date.now())
      const salt = session.randomSalt()
      const lastSeen = this.lastSeen.takeUpdate()
      this.social.acknowledgedPacket()
      const signatures = signableArguments.map(({ node, start, end }) => ({
        name: node.name,
        signature: session.signChatMessage(text.slice(start, end), {
          playerUuid: profile.uuid,
          timestamp: Number(timestamp),
          salt,
          lastSeen: lastSeen.signatures,
        }),
      }))
      const fields = buildChatCommandSigned({ command: text, timestamp, salt, signatures, lastSeen })
      this.connection.send(new PlayServerboundChatCommandSignedPacket(fields))
      return
    }

    this.connection.send(new PlayServerboundChatCommandPacket({ command: text }))
  }

  private handlePacket(frame: Uint8Array): void {
    let id = -1
    try {
      const decoded = decodePacket(frame)
      id = decoded.id
      const PacketClass = packetClassFor(this.state, "toClient", id)
      const packet = PacketClass ? PacketClass.read(new Reader(decoded.payload)) : undefined
      // known packets emit as typed instances; unknown ones as raw info
      this.events.emit(
        "packet",
        packet ??
          ({
            name: packetClassFor(this.state, "toClient", id)?.name ?? "unknown",
            state: this.state,
            id,
            data: decoded.payload,
            payload: decoded.payload,
          } as RawPacketInfo),
      )
      if (packet) dispatchPacket(this, packet)
    } catch (error) {
      const cause = error as Error
      const label = id >= 0 ? (packetClassFor(this.state, "toClient", id)?.name ?? "unknown") : "unknown"
      const context = id >= 0 ? `${this.state} 0x${id.toString(16)} ${label}` : this.state
      const wrapped = new ProtocolError(
        `failed to handle ${context}: ${cause.message}`,
        { state: this.state, id, packet: label },
        { cause },
      )
      this.events.emit("packetError", { state: this.state, id, error: wrapped, payload: frame })
    }
  }

  [receiveFrame](frame: Uint8Array): void {
    this.handlePacket(frame)
  }

  sendConfigurationSettings(): void {
    const settings = {
      ...DEFAULT_SETTINGS,
      locale: this.options.locale,
      viewDistance: this.options.viewDistance,
    }
    this.connection.send(new ConfigurationServerboundSettingsPacket(settings))
  }

  resolveDimension(info: SpawnInfo): { name: string; minY: number; height: number } {
    const type = this.registryData.dimensionType(info.dimension)

    const fallback =
      info.name === "minecraft:the_nether" || info.name === "minecraft:the_end"
        ? { minY: 0, height: 256 }
        : { minY: -64, height: 384 }
    const hasData = !!type?.raw
    return {
      name: info.name,
      minY: hasData ? (type?.minY ?? fallback.minY) : fallback.minY,
      height: hasData ? (type?.height ?? fallback.height) : fallback.height,
    }
  }

  async [handleEncryption](request: {
    serverId: string
    publicKey: Uint8Array
    verifyToken: Uint8Array
    shouldAuthenticate: boolean
  }): Promise<void> {
    const socket = this.socket
    const decoder = this.decoder
    try {
      const secret = randomBytes(16)
      const key = createPublicKey({ key: Buffer.from(request.publicKey), format: "der", type: "spki" })
      const encrypt = (data: Uint8Array) => publicEncrypt({ key, padding: constants.RSA_PKCS1_PADDING }, data)

      if (request.shouldAuthenticate && this.auth.joinServer) {
        const hash = minecraftServerHash(request.serverId, secret, request.publicKey)
        await this.auth.joinServer(hash)
      }

      if (!socket || this.socket !== socket || this.decoder !== decoder) return
      this.connection.send(
        new LoginServerboundEncryptionBeginPacket({
          sharedSecret: encrypt(secret),
          verifyToken: encrypt(request.verifyToken),
        }),
      )
      this.encoder.encryption = new Encryption(secret)
      this.decoder.encryption = new Encryption(secret)
      // any plaintext bytes buffered past the EncryptionBegin frame can
      // never become valid ciphertext; drop them instead of misparsing
      this.decoder.clearBuffered()
      this.events.emit("encrypted", undefined)
    } catch (error) {
      if (!socket || this.socket !== socket || this.decoder !== decoder) return
      this.events.emit("error", error as Error)
      this.fail(error as Error)
      this.socket?.end()
    }
  }

  [fail](error: Error): void {
    this.fail(error)
  }

  private fail(error: Error): void {
    this.connectAbortCleanup?.()
    this.connectAbortCleanup = undefined
    this.connectPromise = undefined
    for (const pending of this.pendingTagQueries.values()) {
      clearTimeout(pending.timer)
      pending.reject(error)
    }
    this.pendingTagQueries.clear()
    if (this.connectReject) {
      if (this.connectTimer) clearTimeout(this.connectTimer)
      this.connectTimer = undefined
      const reject = this.connectReject
      this.connectReject = undefined
      this.connectResolve = undefined
      reject(error)
    }
  }

  private startConnectTimer(host: string, port: number): void {
    if (this.options.connectTimeout === undefined || this.options.connectTimeout <= 0) return
    // replace (never inherit) a previous attempt's timer: a transfer must
    // not let the old deadline destroy the new socket
    if (this.connectTimer) clearTimeout(this.connectTimer)
    this.connectTimer = setTimeout(() => {
      this.connectTimer = undefined
      this.connectionGeneration++
      this.fail(new Error(`timed out connecting to ${host}:${port}`))
      if (this.socket) this.socket.destroy()
      else this.cleanup({})
    }, this.options.connectTimeout)
  }

  private cleanup(end: ClientEvents["end"]): void {
    if (this.ended) return
    this.ended = true
    this.pendingTransfer = null
    this.chatSessionReady = false
    this.connectionGeneration++
    this.chatSessionGeneration++
    this.chatSessionRefreshTask = undefined
    if (this.connectTimer) clearTimeout(this.connectTimer)
    if (this.chatSessionRefreshTimer) clearTimeout(this.chatSessionRefreshTimer)
    this.chatSessionRefreshTimer = undefined
    this.flows.dispose()
    // snapshot before emitting end: plugins loaded by end handlers are
    // intentional replacements for the next connection and survive
    const plugins = [...this.loadedPlugins].reverse()
    this.events.emit("end", end)
    for (const [plugin, cleanup] of plugins) {
      if (cleanup && this.loadedPlugins.get(plugin) === cleanup) this.unloadPlugin(plugin)
    }
  }

  quit(reason = "quit"): void {
    this.connectionGeneration++
    const socket = this.socket
    this.socket = undefined
    this.fail(new Error(reason))
    socket?.end()
    this.cleanup({ reason })
  }
}
