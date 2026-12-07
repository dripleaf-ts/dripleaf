import type { ChatComponent } from "@dripleaf/protocol"
import { MessageSignatureCache, type LastSeenTracker } from "@dripleaf/auth"

export const CHAT_ACK_THRESHOLD = 64

export interface ChatSocialOptions {
  acknowledgeThreshold?: number

  lastSeen?: LastSeenTracker
}

export interface ChatPlayerInfo {
  uuid: string
  chatSession?: { sessionId: string; expiresAt: bigint; publicKey: Uint8Array; signature: Uint8Array } | null
  name?: string
  displayName?: ChatComponent | null
  latency?: number
  gamemode?: number
  listed?: boolean
}

export interface ChatReportMetadata {
  globalIndex: number
  senderUuid: string
  senderName: string

  index: number
  signature: Uint8Array | null

  timestamp: bigint
  salt: bigint
  message: string
  previousSignatures: Uint8Array[]
}

export interface ChatReportInput {
  globalIndex: number
  senderUuid: string
  senderName: string
  index: number
  signature: Uint8Array | null
  timestamp: bigint
  salt: bigint
  message: string
  previousSignatures?: ReadonlyArray<Uint8Array>
}

const EMPTY_INDICES: ReadonlySet<number> = new Set()

const MAX_CHAT_LOG = 512

function pruneOldest<K>(
  map: { size: number; keys(): IterableIterator<K>; delete(key: K): boolean },
  cap: number,
): void {
  while (map.size > cap) {
    const oldest = map.keys().next().value
    if (oldest === undefined) return
    map.delete(oldest)
  }
}

function normalizeUuid(uuid: string): string {
  return uuid.toLowerCase()
}

function signatureKey(signature: Uint8Array): string {
  return Buffer.from(signature).toString("hex")
}

function copySignature(signature: Uint8Array): Uint8Array {
  if (signature.length !== 256) throw new RangeError("chat signatures must be 256 bytes")
  return new Uint8Array(signature)
}

export function buildChatAck(messages: number): { messages: number } {
  if (!Number.isInteger(messages) || messages < 0) throw new RangeError(`invalid ack count: ${messages}`)
  return { messages }
}

export class ChatSocialState {
  readonly acknowledgeThreshold: number
  readonly signatureCache = new MessageSignatureCache()
  private readonly lastSeen?: LastSeenTracker

  private readonly hiddenBySender = new Map<string, Set<number>>()
  private readonly deletedIds = new Set<number>()
  private readonly deletedSignatureMap = new Map<string, Uint8Array>()
  private readonly chatLog = new Map<number, ChatReportMetadata>()
  private readonly chatLogBySignature = new Map<string, ChatReportMetadata>()

  private completionEntries: string[] = []
  private readonly playerMap = new Map<string, ChatPlayerInfo>()
  private pendingAcks = 0

  constructor(options: ChatSocialOptions = {}) {
    const threshold = options.acknowledgeThreshold ?? CHAT_ACK_THRESHOLD
    if (!Number.isInteger(threshold) || threshold < 1) {
      throw new RangeError(`acknowledgeThreshold must be a positive integer: ${threshold}`)
    }
    this.acknowledgeThreshold = threshold
    this.lastSeen = options.lastSeen
  }

  hide(senderUuid: string, index: number): void {
    const uuid = normalizeUuid(senderUuid)
    let indices = this.hiddenBySender.get(uuid)
    if (!indices) this.hiddenBySender.set(uuid, (indices = new Set()))
    indices.add(index)
    pruneOldest(this.hiddenBySender, 256)
  }

  unhide(senderUuid: string, index: number): void {
    const uuid = normalizeUuid(senderUuid)
    const indices = this.hiddenBySender.get(uuid)
    if (!indices) return
    indices.delete(index)
    if (indices.size === 0) this.hiddenBySender.delete(uuid)
  }

  isHidden(senderUuid: string, index: number): boolean {
    return this.hiddenBySender.get(normalizeUuid(senderUuid))?.has(index) ?? false
  }

  hiddenIndices(senderUuid: string): ReadonlySet<number> {
    return this.hiddenBySender.get(normalizeUuid(senderUuid)) ?? EMPTY_INDICES
  }

  noteDeleted(target: number | Uint8Array): boolean {
    const meta =
      typeof target === "number" ? this.chatLog.get(target) : this.chatLogBySignature.get(signatureKey(target))
    let known = meta !== undefined

    if (typeof target === "number") {
      this.deletedIds.add(target)
    } else {
      this.deletedSignatureMap.set(signatureKey(target), copySignature(target))
    }

    if (meta) {
      this.deletedIds.add(meta.globalIndex)
      if (meta.signature) this.deletedSignatureMap.set(signatureKey(meta.signature), meta.signature)
    }
    if (this.lastSeen?.remove(target)) known = true
    pruneOldest(this.deletedIds, MAX_CHAT_LOG)
    pruneOldest(this.deletedSignatureMap, MAX_CHAT_LOG)
    return known
  }

  isDeleted(target: number | Uint8Array): boolean {
    if (typeof target === "number") return this.deletedIds.has(target)
    return this.deletedSignatureMap.has(signatureKey(target))
  }

  get deletedIndices(): readonly number[] {
    return [...this.deletedIds]
  }

  get deletedSignatures(): readonly Uint8Array[] {
    return [...this.deletedSignatureMap.values()]
  }

  rememberChat(input: ChatReportInput): ChatReportMetadata {
    const signature = input.signature ? copySignature(input.signature) : null
    const meta: ChatReportMetadata = {
      globalIndex: input.globalIndex,
      senderUuid: normalizeUuid(input.senderUuid),
      senderName: input.senderName,
      index: input.index,
      signature,
      timestamp: input.timestamp,
      salt: input.salt,
      message: input.message,
      previousSignatures: (input.previousSignatures ?? []).map(copySignature),
    }

    const existed = this.chatLog.has(meta.globalIndex)
    this.chatLog.set(meta.globalIndex, meta)
    if (signature) this.chatLogBySignature.set(signatureKey(signature), meta)
    pruneOldest(this.chatLog, MAX_CHAT_LOG)
    pruneOldest(this.chatLogBySignature, MAX_CHAT_LOG)
    if (!existed && signature) this.pendingAcks += 1
    return meta
  }

  chatMessage(target: number | Uint8Array): ChatReportMetadata | undefined {
    return typeof target === "number" ? this.chatLog.get(target) : this.chatLogBySignature.get(signatureKey(target))
  }

  get chatLogEntries(): readonly ChatReportMetadata[] {
    return [...this.chatLog.values()]
  }

  get pendingAcknowledgements(): number {
    // the tracker offset is the single source of truth when a tracker is
    // attached (it is what the server expects in chat_ack); the local
    // counter only matters for tracker-less use
    return this.lastSeen ? this.lastSeen.pendingOffset : this.pendingAcks
  }

  noteSignedMessage(): void {
    this.pendingAcks += 1
  }

  shouldAcknowledge(pending: number = this.pendingAcknowledgements): boolean {
    return pending >= this.acknowledgeThreshold
  }

  acknowledgedPacket(): { messages: number } {
    const messages = this.lastSeen ? this.lastSeen.takeOffset() : this.pendingAcks
    this.pendingAcks = 0
    return buildChatAck(messages)
  }

  resetPendingAcknowledgements(): void {
    this.pendingAcks = 0
    this.signatureCache.clear()
    this.chatLog.clear()
    this.chatLogBySignature.clear()
    this.deletedIds.clear()
    this.deletedSignatureMap.clear()
    this.hiddenBySender.clear()
    this.playerMap.clear()
    this.completionEntries = []
  }

  applyCompletions(action: number, entries: readonly string[]): void {
    if (action === 2) {
      this.completionEntries = [...new Set(entries)]
      return
    }
    if (action === 1) {
      const removed = new Set(entries)
      this.completionEntries = this.completionEntries.filter((entry) => !removed.has(entry))
      return
    }
    if (action === 0) {
      for (const entry of entries) {
        if (!this.completionEntries.includes(entry)) this.completionEntries.push(entry)
      }
      if (this.completionEntries.length > MAX_CHAT_LOG)
        this.completionEntries.splice(0, this.completionEntries.length - MAX_CHAT_LOG)
    }
  }

  get completions(): readonly string[] {
    return this.completionEntries
  }

  applyPlayerInfo(action: number, players: readonly ChatPlayerInfo[]): void {
    for (const player of players) {
      const uuid = normalizeUuid(player.uuid)
      const existing = this.playerMap.get(uuid) ?? { uuid }
      if (action & 0x01) {
        if (player.name !== undefined) existing.name = player.name
        if (player.displayName !== undefined) existing.displayName = player.displayName
      }
      if (action & 0x02) existing.chatSession = player.chatSession ?? null
      if (action & 0x04 && player.gamemode !== undefined) existing.gamemode = player.gamemode
      if (action & 0x08 && player.listed !== undefined) existing.listed = player.listed
      if (action & 0x10 && player.latency !== undefined) existing.latency = player.latency
      if (action & 0x20) existing.displayName = player.displayName ?? null
      this.playerMap.set(uuid, existing)
    }
  }

  applyPlayerRemove(uuids: readonly string[]): void {
    for (const uuid of uuids) this.playerMap.delete(normalizeUuid(uuid))
  }

  player(uuid: string): ChatPlayerInfo | undefined {
    return this.playerMap.get(normalizeUuid(uuid))
  }

  playerName(uuid: string): string | undefined {
    return this.playerMap.get(normalizeUuid(uuid))?.name
  }

  get players(): readonly ChatPlayerInfo[] {
    return [...this.playerMap.values()]
  }
}
