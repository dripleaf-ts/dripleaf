import { describe, expect, test } from "bun:test"
import { Client } from "@dripleaf/client"
import { OfflineAuth } from "@dripleaf/auth"
import { startFakeOnlineServer } from "../scripts/fake-online-server"

describe("online-mode encryption", () => {
  test("completes the RSA exchange and decodes encrypted login frames", async () => {
    const server = await startFakeOnlineServer({ compressionThreshold: null })
    const client = new Client({
      host: "127.0.0.1",
      port: server.port,
      auth: new OfflineAuth("TestUser"),
      connectTimeout: 2000,
    })
    const events: string[] = []
    client.on("encrypted", () => events.push("encrypted"))
    client.on("login", () => events.push("login"))
    client.on("configurationEnd", () => events.push("configurationEnd"))
    client.on("spawn", () => events.push("spawn"))

    try {
      const profile = await client.connect()
      const outcome = await server.outcome

      expect(profile.username).toBe("TestUser")
      expect(profile.uuid).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/)
      expect(client.state).toBe("play")
      expect(client.spawned).toBe(true)

      expect(outcome.sharedSecret.byteLength).toBe(16)
      expect(outcome.verifyToken.byteLength).toBe(4)
      expect(outcome.sawSettings).toBe(true)
      expect(outcome.sawKnownPacksAck).toBe(true)
      expect(outcome.sawFinishAck).toBe(true)
      expect(outcome.sawPlayerLoaded).toBe(true)
      expect(outcome.compression).toBeNull()
      expect(events).toEqual(["encrypted", "login", "configurationEnd", "spawn"])
    } finally {
      client.quit()
      await server.close()
    }
  })

  test("decodes encrypted frames with compression enabled", async () => {
    const server = await startFakeOnlineServer({ compressionThreshold: 16 })
    const client = new Client({
      host: "127.0.0.1",
      port: server.port,
      auth: new OfflineAuth("TestUser"),
      connectTimeout: 2000,
    })
    let threshold = -1
    client.on("compression", (value) => {
      threshold = value.threshold
    })

    try {
      await client.connect()
      const outcome = await server.outcome

      expect(threshold).toBe(16)
      expect(client.encoder.compressionThreshold).toBe(16)
      expect(client.decoder.compressionThreshold).toBe(16)
      expect(outcome.compression).toBe(16)
      expect(outcome.compressedFramesSent).toBeGreaterThan(0)
      expect(outcome.sawSettings).toBe(true)
      expect(outcome.sawFinishAck).toBe(true)
      expect(outcome.sawPlayerLoaded).toBe(true)
      expect(client.state).toBe("play")
    } finally {
      client.quit()
      await server.close()
    }
  }, 5000)
})
