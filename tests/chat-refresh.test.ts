import { expect, spyOn, test } from "bun:test"
import { generateKeyPairSync } from "node:crypto"
import { Client } from "../packages/client/src/client"

test("managed chat keys can be refreshed without scheduling automatic renewal", async () => {
  const pair = generateKeyPairSync("rsa", { modulusLength: 2048 })
  const response = {
    keyPair: {
      privateKey: pair.privateKey.export({ type: "pkcs8", format: "pem" }).toString(),
      publicKey: pair.publicKey.export({ type: "spki", format: "pem" }).toString(),
    },
    publicKeySignatureV2: Buffer.alloc(256, 1).toString("base64"),
    expiresAt: new Date(Date.now() + 60_000).toISOString(),
    refreshedAfter: new Date(Date.now() + 30_000).toISOString(),
  }
  const fetchMock = spyOn(globalThis, "fetch").mockResolvedValue(Response.json(response))
  const timer = spyOn(globalThis, "setTimeout")
  const client = new Client({
    host: "localhost",
    chatSigning: true,
    chatSessionRefresh: false,
    auth: {
      getProfile: async () => ({
        username: "Test",
        uuid: "00000000-0000-0000-0000-000000000001",
        accessToken: "token",
      }),
    },
  })

  try {
    await client.refreshChatSession()
    expect(client.chatSession?.hasMojangSignature).toBe(true)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(timer).not.toHaveBeenCalled()
  } finally {
    client.quit()
    timer.mockRestore()
    fetchMock.mockRestore()
  }
})

test("manual managed chat refresh reports errors to the caller", async () => {
  const client = new Client({ host: "localhost", chatSigning: false })
  await expect(client.refreshChatSession()).rejects.toThrow("managed chat signing is not enabled")

  const managed = new Client({ host: "localhost" })
  await expect(managed.refreshChatSession()).rejects.toThrow("chat key refresh requires an account access token")
})
