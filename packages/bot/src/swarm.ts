import { Emitter, type ClientEvents } from "@dripleaf/client"
import { Bot, type BotOptions, type ControlName } from "./bot"

export type SwarmEventName = "spawn" | "message" | "kick" | "end" | "error"

export interface SwarmBot {
  readonly username?: string
  readonly profile?: { username: string }
  readonly options?: { username?: string }
  readonly id?: string | number
  readonly connection?: { readonly connected: boolean }
  readonly spawned?: boolean
  chat(message: string): void
  movement: { setControls(controls: Partial<Record<ControlName, boolean>>): void }
  look(yaw: number, pitch: number): void
  quit(reason?: string): void
  on<K extends SwarmEventName>(event: K, listener: (value: ClientEvents[K]) => void): unknown
  off<K extends SwarmEventName>(event: K, listener: (value: ClientEvents[K]) => void): unknown
}

export interface SwarmEvent<B extends SwarmBot, T> {
  bot: B
  event: T
}

export type SwarmEvents<B extends SwarmBot> = {
  spawn: SwarmEvent<B, ClientEvents["spawn"]>
  message: SwarmEvent<B, ClientEvents["message"]>
  kick: SwarmEvent<B, ClientEvents["kick"]>
  end: SwarmEvent<B, ClientEvents["end"]>
  error: SwarmEvent<B, ClientEvents["error"]>
}

export type SwarmInit<B extends SwarmBot> =
  | { bots: Iterable<B> }
  | { create: () => B; count?: number }
  | (B extends Bot ? { options: BotOptions | BotOptions[] } : never)

export interface SwarmConnectionOptions {
  concurrency?: number
  joinDelay?: number
  reconnectDelay?: number
}

export class Swarm<B extends SwarmBot = Bot> {
  private readonly bots = new Map<string, B>()
  private readonly keys = new Map<B, string>()
  private readonly bound = new Map<B, (() => void)[]>()
  private readonly emitter = new Emitter<SwarmEvents<B>>()
  private nextId = 0
  private stopConnections?: () => void
  private detachManagedBot?: (bot: B) => void
  private attachManagedBot?: (bot: B) => void

  constructor(init: SwarmInit<B>) {
    try {
      if ("bots" in init) {
        for (const bot of init.bots) this.add(bot)
        return
      }
      if ("create" in init) {
        const count = init.count ?? 1
        if (!Number.isInteger(count) || count < 0)
          throw new RangeError(`swarm count must be a non-negative integer, got ${count}`)
        for (let i = 0; i < count; i++) this.add(init.create())
        return
      }
      const options = Array.isArray(init.options) ? init.options : [init.options]
      for (const option of options) this.add(new Bot(option) as unknown as B)
    } catch (error) {
      // don't leak half-bound bots from a failed construction
      try {
        this.dispose()
      } catch {}
      throw error
    }
  }

  get size(): number {
    return this.bots.size
  }

  add(bot: B): B {
    const key = this.keyFor(bot)
    if (this.bots.has(key)) throw new Error(`swarm already has a bot named "${key}"`)
    this.bots.set(key, bot)
    this.keys.set(bot, key)
    this.bind(bot)
    this.attachManagedBot?.(bot)
    return bot
  }

  remove(target: B | string | number): boolean {
    const key = typeof target === "string" || typeof target === "number" ? String(target) : this.keys.get(target)
    if (key === undefined) return false
    const bot = this.bots.get(key)
    if (!bot) return false
    this.bots.delete(key)
    this.keys.delete(bot)
    this.detachManagedBot?.(bot)
    this.unbind(bot)
    return true
  }

  get(key: string | number): B | undefined {
    return this.bots.get(String(key))
  }

  each(fn: (bot: B) => void): this {
    const errors: unknown[] = []
    for (const bot of this.bots.values()) {
      try {
        fn(bot)
      } catch (error) {
        errors.push(error)
      }
    }
    if (errors.length === 1) throw errors[0]
    if (errors.length > 1) throw new AggregateError(errors, "swarm broadcast failed for multiple bots")
    return this
  }

  broadcastChat(message: string): void {
    this.each((bot) => bot.chat(message))
  }

  broadcastControl(name: ControlName, state: boolean): void {
    this.each((bot) => bot.movement.setControls({ [name]: state }))
  }

  broadcastLook(yaw: number, pitch: number): void {
    this.each((bot) => bot.look(yaw, pitch))
  }

  on<K extends SwarmEventName>(name: K, listener: (value: SwarmEvents<B>[K]) => void): this {
    this.emitter.on(name, listener)
    return this
  }

  off<K extends SwarmEventName>(name: K, listener: (value: SwarmEvents<B>[K]) => void): this {
    this.emitter.off(name, listener)
    return this
  }

  /** Manage current and newly added members. Omit reconnectDelay to attempt each connection only once. */
  manageConnections<T extends B & { connect(signal?: AbortSignal): Promise<unknown> }>(
    this: Swarm<T>,
    { concurrency = 1, joinDelay = 0, reconnectDelay }: SwarmConnectionOptions = {},
  ): () => void {
    if (this.stopConnections) throw new Error("swarm connections are already managed")
    if (!Number.isInteger(concurrency) || concurrency < 1)
      throw new RangeError("concurrency must be a positive integer")
    for (const delay of [joinDelay, reconnectDelay]) {
      if (delay !== undefined && (!Number.isFinite(delay) || delay < 0))
        throw new RangeError("invalid connection delay")
    }

    const controller = new AbortController()
    const queue: T[] = []
    const attempts = new Map<T, AbortController>()
    const listeners = new Map<T, () => void>()
    const retries = new Map<T, ReturnType<typeof setTimeout>>()
    let active = 0
    let nextJoin = 0
    let timer: ReturnType<typeof setTimeout> | undefined

    const retry = (bot: T) => {
      if (reconnectDelay === undefined || controller.signal.aborted || !this.keys.has(bot) || retries.has(bot)) return
      retries.set(
        bot,
        setTimeout(() => {
          retries.delete(bot)
          queue.push(bot)
          pump()
        }, reconnectDelay),
      )
    }
    const unwatch = (bot: T) => {
      const listener = listeners.get(bot)
      if (!listener) return
      listeners.delete(bot)
      bot.off("end", listener)
    }
    const watch = (bot: T) => {
      const onEnd = () => {
        if (listeners.get(bot) !== onEnd) return
        unwatch(bot)
        if (!attempts.has(bot)) retry(bot)
      }
      listeners.set(bot, onEnd)
      bot.on("end", onEnd)
    }
    const cancelAttempt = (bot: T, attempt: AbortController) => {
      // Bot.connect resolves before emitting spawn, before its abort handler is removed.
      if (!(bot.spawned && bot.connection?.connected)) attempt.abort()
    }
    const pump = () => {
      if (controller.signal.aborted || timer !== undefined) return
      while (active < concurrency && queue.length) {
        const bot = queue[0]!
        if (bot.connection?.connected) {
          queue.shift()
          watch(bot)
          continue
        }
        const delay = nextJoin - performance.now()
        if (delay > 0) {
          timer = setTimeout(() => {
            timer = undefined
            pump()
          }, Math.ceil(delay))
          return
        }
        queue.shift()
        nextJoin = performance.now() + joinDelay
        active++
        const attempt = new AbortController()
        attempts.set(bot, attempt)
        watch(bot)
        void (async () => {
          try {
            await bot.connect(attempt.signal)
          } catch (error) {
            if (!controller.signal.aborted && attempts.get(bot) === attempt) {
              unwatch(bot)
              this.emitter.emit("error", { bot, event: error instanceof Error ? error : new Error(String(error)) })
            }
          } finally {
            if (attempts.get(bot) === attempt) {
              attempts.delete(bot)
              if (!listeners.has(bot)) retry(bot)
            }
            active--
            pump()
          }
        })()
      }
    }
    const stop = () => {
      if (controller.signal.aborted) return
      this.stopConnections = undefined
      this.detachManagedBot = undefined
      this.attachManagedBot = undefined
      controller.abort()
      for (const [bot, attempt] of attempts) cancelAttempt(bot, attempt)
      clearTimeout(timer)
      for (const timeout of retries.values()) clearTimeout(timeout)
      for (const [bot, listener] of listeners) bot.off("end", listener)
      retries.clear()
      listeners.clear()
      queue.length = 0
    }
    this.detachManagedBot = (bot) => {
      const queued = queue.indexOf(bot)
      if (queued !== -1) queue.splice(queued, 1)
      unwatch(bot)
      clearTimeout(retries.get(bot))
      retries.delete(bot)
      const attempt = attempts.get(bot)
      if (attempt) {
        attempts.delete(bot)
        cancelAttempt(bot, attempt)
      }
    }
    this.attachManagedBot = (bot) => {
      if (bot.connection?.connected) watch(bot)
      else {
        queue.push(bot)
        pump()
      }
    }
    this.stopConnections = stop
    for (const bot of this.bots.values()) {
      if (bot.connection?.connected) watch(bot)
      else queue.push(bot)
    }
    pump()
    return stop
  }

  dispose(): void {
    this.stopConnections?.()
    try {
      for (const bot of [...this.bots.values()]) {
        try {
          this.unbind(bot)
        } catch {}
        try {
          bot.quit()
        } catch {}
      }
    } finally {
      this.bots.clear()
      this.keys.clear()
      this.emitter.removeAllListeners()
    }
  }

  private keyFor(bot: B): string {
    const name = bot.username ?? bot.profile?.username ?? bot.options?.username
    if (name) return name
    if (bot.id !== undefined) return String(bot.id)
    return `bot-${this.nextId++}`
  }

  private rekey(bot: B): void {
    const current = this.keys.get(bot)
    if (!current?.startsWith("bot-")) return
    const next = this.keyFor(bot)
    if (next === current) return
    if (this.bots.has(next)) {
      this.emitter.emit("error", { bot, event: new Error(`swarm bot username "${next}" is already taken`) })
      return
    }
    this.bots.delete(current)
    this.bots.set(next, bot)
    this.keys.set(bot, next)
  }

  private bind(bot: B): void {
    const spawn = (event: ClientEvents["spawn"]) => {
      this.rekey(bot)
      this.emitter.emit("spawn", { bot, event })
    }
    const message = (event: ClientEvents["message"]) => this.emitter.emit("message", { bot, event })
    const kick = (event: ClientEvents["kick"]) => this.emitter.emit("kick", { bot, event })
    const end = (event: ClientEvents["end"]) => this.emitter.emit("end", { bot, event })
    const error = (event: ClientEvents["error"]) => this.emitter.emit("error", { bot, event })
    bot.on("spawn", spawn)
    bot.on("message", message)
    bot.on("kick", kick)
    bot.on("end", end)
    bot.on("error", error)
    this.bound.set(bot, [
      () => bot.off("spawn", spawn),
      () => bot.off("message", message),
      () => bot.off("kick", kick),
      () => bot.off("end", end),
      () => bot.off("error", error),
    ])
  }

  private unbind(bot: B): void {
    for (const detach of this.bound.get(bot) ?? []) detach()
    this.bound.delete(bot)
  }
}

export function createSwarm<B extends SwarmBot>(
  init: { bots: Iterable<B> } | { create: () => B; count?: number },
): Swarm<B>
export function createSwarm(init: { options: BotOptions | BotOptions[] }): Swarm<Bot>
export function createSwarm<B extends SwarmBot>(init: SwarmInit<B>): Swarm<B> {
  return new Swarm(init)
}
