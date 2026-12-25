import { expect, test } from "bun:test"
import { generateKeyPairSync } from "node:crypto"
import { createServer, type Socket } from "node:net"
import { Client } from "@dripleaf/client"
import { handleEncryption } from "../packages/client/src/internal"

const profile = { username: "Test", uuid: "00000000-0000-0000-0000-000000000001" }

test("settling a cancelled connection preserves the next connection's abort listener", async () => {
  const client = new Client({ host: "localhost", auth: { getProfile: () => new Promise(() => {}) } })
  const first = client.connect(new AbortController().signal)
  client.quit("first cancelled")
  const controller = new AbortController()
  const second = client.connect(controller.signal)
  await expect(first).rejects.toThrow("first cancelled")
  controller.abort(new Error("second cancelled"))
  await expect(second).rejects.toThrow("second cancelled")
})

test("quitting while authentication is pending cancels the connection attempt", async () => {
  let resolveProfile!: (value: typeof profile) => void
  const pendingProfile = new Promise<typeof profile>((resolve) => {
    resolveProfile = resolve
  })
  let connections = 0
  const server = createServer((socket) => {
    connections++
    socket.destroy()
  })
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
  const address = server.address()
  if (!address || typeof address === "string") throw new Error("expected TCP address")
  const client = new Client({ host: "127.0.0.1", port: address.port, auth: { getProfile: () => pendingProfile } })
  try {
    const connecting = client.connect()
    await expect(client.connect()).rejects.toThrow("already connecting")
    client.quit("cancelled")
    await expect(connecting).rejects.toThrow("cancelled")
    resolveProfile(profile)
    await new Promise<void>((resolve) => setImmediate(resolve))
    expect(client.socket).toBeUndefined()
    expect(connections).toBe(0)
  } finally {
    client.quit()
    await new Promise<void>((resolve) => server.close(() => resolve()))
  }
})

test("connect aborts before authentication and does not poison the next attempt", async () => {
  const client = new Client({ host: "localhost", auth: { getProfile: async () => profile } })
  const controller = new AbortController()
  controller.abort()
  await expect(client.connect(controller.signal)).rejects.toThrow()
  const pending = client.connect()
  client.quit("stop")
  await expect(pending).rejects.toThrow("stop")
})

test("connect aborts pending authentication and cleans up its signal listener", async () => {
  let finishAuth!: (value: typeof profile) => void
  const client = new Client({
    host: "localhost",
    auth: { getProfile: () => new Promise((resolve) => (finishAuth = resolve)) },
  })
  const controller = new AbortController()
  const connecting = client.connect(controller.signal)
  controller.abort(new Error("cancelled"))
  await expect(connecting).rejects.toThrow("cancelled")
  finishAuth(profile)
  await new Promise<void>((resolve) => setImmediate(resolve))
  expect(client.socket).toBeUndefined()
  const next = client.connect()
  client.quit()
  await expect(next).rejects.toThrow("quit")
})

test("connect abort destroys an in-flight socket", async () => {
  const server = createServer()
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
  const address = server.address()
  if (!address || typeof address === "string") throw new Error("expected TCP address")
  const client = new Client({ host: "127.0.0.1", port: address.port, auth: { getProfile: async () => profile } })
  const controller = new AbortController()
  try {
    const connecting = client.connect(controller.signal)
    await new Promise<void>((resolve) => server.once("connection", () => resolve()))
    controller.abort(new Error("cancelled"))
    await expect(connecting).rejects.toThrow("cancelled")
    await new Promise<void>((resolve) => setImmediate(resolve))
    expect(client.socket).toBeUndefined()
  } finally {
    client.quit()
    await new Promise<void>((resolve) => server.close(() => resolve()))
  }
})

test("plugins receive end before cleanup", () => {
  const calls: string[] = []
  const client = new Client({ host: "localhost" })
  client.use((host) => {
    host.on("end", () => calls.push("end"))
    return () => calls.push("cleanup")
  })
  client.quit()
  client.quit()
  expect(calls).toEqual(["end", "cleanup"])
})

test("cancelling a new authentication attempt emits its own end event", async () => {
  const client = new Client({ host: "localhost", auth: { getProfile: () => new Promise(() => {}) } })
  const reasons: (string | undefined)[] = []
  client.on("end", ({ reason }) => reasons.push(reason))
  client.quit("first")
  const connecting = client.connect()
  client.quit("second")
  await expect(connecting).rejects.toThrow("second")
  expect(reasons).toEqual(["first", "second"])
})

test("an end listener can replace a plugin while starting a new connection", async () => {
  const client = new Client({ host: "localhost", auth: { getProfile: () => new Promise(() => {}) } })
  const cleaned: string[] = []
  const oldPlugin = () => () => cleaned.push("old")
  const newPlugin = () => () => cleaned.push("new")
  client.use(oldPlugin)
  let connecting: Promise<unknown> | undefined
  client.once("end", () => {
    client.unloadPlugin(oldPlugin)
    client.use(newPlugin)
    connecting = client.connect()
  })
  client.quit("first")
  expect(cleaned).toEqual(["old"])
  expect(client.plugins).toEqual([newPlugin])
  client.quit("second")
  await expect(connecting!).rejects.toThrow("second")
  expect(cleaned).toEqual(["old", "new"])
})

test("an explicit connection timeout includes authentication", async () => {
  let finishAuth!: (value: typeof profile) => void
  const authentication = new Promise<typeof profile>((resolve) => {
    finishAuth = resolve
  })
  const client = new Client({ host: "localhost", connectTimeout: 5, auth: { getProfile: () => authentication } })
  const connecting = client.connect()
  await expect(connecting).rejects.toThrow("timed out connecting")
  finishAuth(profile)
  await new Promise<void>((resolve) => setImmediate(resolve))
  expect(client.socket).toBeUndefined()
  client.quit()
})

test("quitting from a transfer listener cancels automatic reconnect", () => {
  const client = new Client({ host: "localhost", autoTransferReconnect: true })
  client.socket = { destroyed: false, end() {} } as Socket
  client.on("transfer", () => client.quit())
  client.flows.handle("transfer", { host: "localhost", port: 12345 })
  expect(client.socket).toBeUndefined()
})

test("quitting from a reconnect listener cancels automatic transfer", () => {
  const client = new Client({ host: "localhost", autoTransferReconnect: true })
  client.socket = { destroyed: false, removeAllListeners() {}, end() {} } as unknown as Socket
  client.on("reconnect", () => client.quit())
  client.flows.handle("transfer", { host: "localhost", port: 12345 })
  expect(client.socket).toBeUndefined()
})

test("quit rejects a pending connect even after spawn has begun", async () => {
  const client = new Client({ host: "localhost", auth: { getProfile: () => new Promise(() => {}) } })
  const connecting = client.connect()
  client.spawned = true
  client.quit("cancelled at spawn")
  await expect(connecting).rejects.toThrow("cancelled at spawn")
})

test("stale encryption completion does not affect a new connection", async () => {
  let finishJoin!: () => void
  const joining = new Promise<void>((resolve) => {
    finishJoin = resolve
  })
  const pair = generateKeyPairSync("rsa", { modulusLength: 1024 })
  const client = new Client({ host: "localhost", auth: { getProfile: async () => profile, joinServer: () => joining } })
  const oldSocket = { destroyed: false } as Socket
  const newSocket = { destroyed: false } as Socket
  client.socket = oldSocket
  let sent = 0
  client.connection.send = () => {
    sent++
  }
  const pending = client[handleEncryption]({
    serverId: "",
    publicKey: new Uint8Array(pair.publicKey.export({ type: "spki", format: "der" })),
    verifyToken: new Uint8Array([1]),
    shouldAuthenticate: true,
  })
  client.socket = newSocket
  finishJoin()
  await pending
  expect(sent).toBe(0)
  expect(client.encoder.encryption).toBeNull()
  client.socket = undefined
  client.quit()
})
