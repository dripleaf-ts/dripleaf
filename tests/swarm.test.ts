import { describe, expect, test } from "bun:test"
import type { ClientEvents } from "@dripleaf/client"
import type { ControlName } from "dripleaf"
import { Bot } from "../packages/bot/src/bot"
import { createSwarm, Swarm, type SwarmBot, type SwarmEventName } from "../packages/bot/src/swarm"

class FakeBot implements SwarmBot {
  readonly username: string
  readonly chats: string[] = []
  readonly controls: [ControlName, boolean][] = []
  readonly looks: [number, number][] = []
  readonly quits: (string | undefined)[] = []
  private readonly listeners = new Map<SwarmEventName, Set<(value: never) => void>>()

  constructor(username: string) {
    this.username = username
  }

  chat(message: string): void {
    this.chats.push(message)
  }

  movement = {
    setControls: (controls: Partial<Record<ControlName, boolean>>) => {
      this.controls.push(...(Object.entries(controls) as [ControlName, boolean][]))
    },
  }

  look(yaw: number, pitch: number): void {
    this.looks.push([yaw, pitch])
  }

  quit(reason?: string): void {
    this.quits.push(reason)
  }

  on<K extends SwarmEventName>(event: K, listener: (value: ClientEvents[K]) => void): this {
    let set = this.listeners.get(event)
    if (!set) {
      set = new Set()
      this.listeners.set(event, set)
    }
    set.add(listener)
    return this
  }

  off<K extends SwarmEventName>(event: K, listener: (value: ClientEvents[K]) => void): this {
    this.listeners.get(event)?.delete(listener)
    return this
  }

  emit(event: SwarmEventName, value: unknown): void {
    for (const listener of this.listeners.get(event) ?? []) {
      ;(listener as (value: unknown) => void)(value)
    }
  }

  listenerCount(event: SwarmEventName): number {
    return this.listeners.get(event)?.size ?? 0
  }
}

const message = (text: string): ClientEvents["message"] => ({
  text,
  component: { type: "text", text },
  kind: "chat",
})

test("manages joins with a concurrency limit and retries disconnected bots", async () => {
  const joins: string[] = []
  const releases: (() => void)[] = []
  const makeBot = (name: string) =>
    Object.assign(new FakeBot(name), {
      connect: (signal?: AbortSignal) =>
        new Promise<void>((resolve, reject) => {
          joins.push(name)
          const abort = () => reject(signal?.reason)
          signal?.addEventListener("abort", abort, { once: true })
          releases.push(() => {
            signal?.removeEventListener("abort", abort)
            resolve()
          })
        }),
    })
  const first = makeBot("first")
  const second = makeBot("second")
  const swarm = createSwarm({ bots: [first, second] })
  const stop = swarm.manageConnections({ concurrency: 1, reconnectDelay: 0 })
  try {
    expect(joins).toEqual(["first"])
    releases.shift()!()
    await Promise.resolve()
    expect(joins).toEqual(["first", "second"])
    releases.shift()!()
    await Promise.resolve()
    first.emit("end", {})
    await Bun.sleep(5)
    expect(joins).toEqual(["first", "second", "first"])
  } finally {
    stop()
    swarm.dispose()
  }
})

test("watches already connected members and retries an end before connect resumes", async () => {
  const connection = { connected: true }
  let joins = 0
  const bot = Object.assign(new FakeBot("online"), {
    connection,
    connect: () => {
      if (++joins === 1) bot.emit("end", {})
      return Promise.resolve()
    },
  })
  const swarm = createSwarm({ bots: [bot] })
  const stop = swarm.manageConnections({ reconnectDelay: 0 })
  try {
    expect(joins).toBe(0)
    connection.connected = false
    bot.emit("end", {})
    await Bun.sleep(20)
    expect(joins).toBe(2)
  } finally {
    stop()
    swarm.dispose()
  }
})

test("stopping from spawn preserves the joined bot and cancels queued joins", async () => {
  let joinedSignal: AbortSignal | undefined
  let queuedJoins = 0
  const queued = Object.assign(new FakeBot("queued"), {
    connect: async () => {
      queuedJoins++
    },
  })
  const bot = Object.assign(new FakeBot("joining"), {
    spawned: false,
    connection: { connected: false },
    connect: async (signal?: AbortSignal) => {
      joinedSignal = signal
      await Promise.resolve()
      bot.spawned = true
      bot.connection.connected = true
      bot.emit("spawn", {})
    },
  })
  const swarm = createSwarm({ bots: [bot, queued] })
  const stop = swarm.manageConnections()
  swarm.on("spawn", stop)
  try {
    await Bun.sleep(0)
    expect(joinedSignal?.aborted).toBe(false)
    expect(queuedJoins).toBe(0)
    expect(bot.listenerCount("end")).toBe(1)
  } finally {
    swarm.dispose()
  }
})

test("removal cancels pending attempts and forgets queued members even when re-added", async () => {
  let signal: AbortSignal | undefined
  const joining = Object.assign(new FakeBot("joining"), {
    connect: (attempt?: AbortSignal) => {
      signal = attempt
      return new Promise<void>((_, reject) => {
        attempt?.addEventListener("abort", () => reject(attempt.reason), { once: true })
      })
    },
  })
  let queuedJoins = 0
  const queued = Object.assign(new FakeBot("queued"), {
    connect: async () => {
      queuedJoins++
    },
  })
  const swarm = createSwarm({ bots: [joining, queued] })
  swarm.manageConnections({ reconnectDelay: 0 })
  try {
    swarm.remove(queued)
    swarm.add(queued)
    swarm.remove(joining)
    await Bun.sleep(5)
    expect(signal?.aborted).toBe(true)
    expect(queuedJoins).toBe(1)
    expect(joining.listenerCount("end")).toBe(0)
  } finally {
    swarm.dispose()
  }
})

test("manages bots added after connection management starts", async () => {
  let joins = 0
  const bot = Object.assign(new FakeBot("late"), {
    connect: async () => {
      joins++
    },
  })
  const swarm = createSwarm<typeof bot>({ bots: [] })
  const stop = swarm.manageConnections()
  try {
    swarm.add(bot)
    await Bun.sleep(0)
    expect(joins).toBe(1)
  } finally {
    stop()
    swarm.dispose()
  }
})

describe("swarm registration", () => {
  test("options create default Bots, while factories preserve custom bot types", () => {
    const defaultSwarm = createSwarm({ options: { host: "localhost", username: "default-bot" } })
    const bot: Bot | undefined = defaultSwarm.get("default-bot")
    expect(bot).toBeInstanceOf(Bot)
    defaultSwarm.dispose()

    const customSwarm = createSwarm({ create: () => new FakeBot("custom-bot") })
    const customBot: FakeBot | undefined = customSwarm.get("custom-bot")
    expect(customBot?.username).toBe("custom-bot")
    customSwarm.dispose()

    // @ts-expect-error options cannot infer custom bots
    new Swarm<FakeBot>({ options: { host: "localhost", username: "not-a-fake-bot" } })
  })

  test("tracks bots by username and removes them", () => {
    const alice = new FakeBot("alice")
    const bob = new FakeBot("bob")
    const swarm = createSwarm({ bots: [alice, bob] })

    expect(swarm.size).toBe(2)
    expect(swarm.get("alice")).toBe(alice)
    expect(swarm.get("bob")).toBe(bob)

    const seen: string[] = []
    swarm.each((bot) => seen.push(bot.username))
    expect(seen).toEqual(["alice", "bob"])

    expect(swarm.remove("bob")).toBe(true)
    expect(swarm.size).toBe(1)
    expect(swarm.get("bob")).toBeUndefined()
    expect(swarm.remove("bob")).toBe(false)
  })

  test("add attaches a bot and rejects duplicate names", () => {
    const swarm = new Swarm<FakeBot>({ bots: [] })
    const carol = new FakeBot("carol")
    expect(swarm.add(carol)).toBe(carol)
    expect(swarm.get("carol")).toBe(carol)
    expect(() => swarm.add(new FakeBot("carol"))).toThrow('swarm already has a bot named "carol"')
  })

  test("uses the factory a requested number of times", () => {
    let n = 0
    const swarm = createSwarm({ create: () => new FakeBot(`bot${n++}`), count: 3 })
    expect(swarm.size).toBe(3)
    expect(swarm.get("bot2")?.username).toBe("bot2")
  })
})

describe("swarm broadcasts", () => {
  test("sends chat, controls and look to every bot", () => {
    const alice = new FakeBot("alice")
    const bob = new FakeBot("bob")
    const swarm = createSwarm({ bots: [alice, bob] })

    swarm.broadcastChat("hello swarm")
    swarm.broadcastControl("jump", true)
    swarm.broadcastLook(90, -15)

    for (const bot of [alice, bob]) {
      expect(bot.chats).toEqual(["hello swarm"])
      expect(bot.controls).toEqual([["jump", true]])
      expect(bot.looks).toEqual([[90, -15]])
    }
  })

  test("stops broadcasting to removed bots", () => {
    const alice = new FakeBot("alice")
    const bob = new FakeBot("bob")
    const swarm = createSwarm({ bots: [alice, bob] })

    swarm.remove(alice)
    swarm.broadcastChat("only bob")

    expect(alice.chats).toEqual([])
    expect(bob.chats).toEqual(["only bob"])
  })
})

describe("swarm events", () => {
  test("fans out events with the bot attached", () => {
    const alice = new FakeBot("alice")
    const bob = new FakeBot("bob")
    const swarm = createSwarm({ bots: [alice, bob] })

    const messages: { name: string; text: string }[] = []
    swarm.on("message", ({ bot, event }) => messages.push({ name: bot.username, text: event.text }))

    alice.emit("message", message("from alice"))
    bob.emit("message", message("from bob"))

    expect(messages).toEqual([
      { name: "alice", text: "from alice" },
      { name: "bob", text: "from bob" },
    ])
  })

  test("fans out kick, end and error", () => {
    const alice = new FakeBot("alice")
    const swarm = createSwarm({ bots: [alice] })
    const seen: string[] = []

    swarm.on("kick", ({ bot, event }) => seen.push(`kick:${bot.username}:${event.text}`))
    swarm.on("end", ({ bot, event }) => seen.push(`end:${bot.username}:${event.reason}`))
    swarm.on("error", ({ bot, event }) => seen.push(`error:${bot.username}:${event.message}`))

    alice.emit("kick", { reason: { type: "text", text: "bye" }, text: "bye" })
    alice.emit("end", { reason: "done" })
    alice.emit("error", new Error("boom"))

    expect(seen).toEqual(["kick:alice:bye", "end:alice:done", "error:alice:boom"])
  })

  test("off stops delivery and remove detaches the bot's listeners", () => {
    const alice = new FakeBot("alice")
    const swarm = createSwarm({ bots: [alice] })
    let count = 0
    const listener = () => count++
    swarm.on("message", listener)

    alice.emit("message", message("one"))
    swarm.off("message", listener)
    alice.emit("message", message("two"))
    expect(count).toBe(1)

    swarm.on("message", listener)
    expect(alice.listenerCount("message")).toBe(1)
    swarm.remove("alice")
    expect(alice.listenerCount("message")).toBe(0)
    alice.emit("message", message("three"))
    expect(count).toBe(1)
  })
})

describe("swarm cleanup", () => {
  test("dispose quits every bot and clears listeners", () => {
    const alice = new FakeBot("alice")
    const bob = new FakeBot("bob")
    const swarm = createSwarm({ bots: [alice, bob] })
    let count = 0
    swarm.on("message", () => count++)

    swarm.dispose()

    expect(swarm.size).toBe(0)
    expect(alice.quits).toEqual([undefined])
    expect(bob.quits).toEqual([undefined])
    expect(alice.listenerCount("message")).toBe(0)
    expect(bob.listenerCount("message")).toBe(0)

    alice.emit("message", message("ignored"))
    expect(count).toBe(0)
  })
})
