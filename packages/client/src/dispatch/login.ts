import {
  chatToPlain,
  LoginServerboundLoginAcknowledgedPacket,
  LoginServerboundLoginPluginResponsePacket,
} from "@dripleaf/protocol"
import { Reader } from "@dripleaf/codec"
import type { DispatchHandlers } from "./types"

export const loginHandlers = {
  compress: (client, data) => {
    const threshold = data.threshold
    client.encoder.compressionThreshold = threshold >= 0 ? threshold : null
    client.decoder.compressionThreshold = threshold >= 0 ? threshold : null
    client.events.emit("compression", { threshold })
  },
  encryption_begin: (client, data) => {
    void client.handleEncryption(data)
  },
  success: (client, success) => {
    client.profile = {
      username: success.username,
      uuid: success.uuid,
      ...(client.profile?.accessToken ? { accessToken: client.profile.accessToken } : {}),
    }
    client.events.emit("login", client.profile)
    client.connection.send(new LoginServerboundLoginAcknowledgedPacket(undefined))
    client.setState("configuration")
    client.sendConfigurationSettings()
  },
  login_plugin_request: async (client, request) => {
    let successful = false
    if (request.channel === "oam:join" && client.auth.joinServer && client.profile?.accessToken) {
      try {
        const reader = new Reader(request.data)
        await client.auth.joinServer(reader.readString())
        successful = true
      } catch (error) {
        client.events.emit("error", error instanceof Error ? error : new Error(String(error)))
      }
    }
    client.connection.send(new LoginServerboundLoginPluginResponsePacket({
      messageId: request.messageId,
      successful,
      data: successful ? Uint8Array.of(1) : new Uint8Array(),
    }))
  },
  disconnect: (client, { reason }) => {
    const text = chatToPlain(reason)
    client.events.emit("kick", { reason, text })
    client.fail(new Error(`disconnected: ${text}`))
    client.socket?.end()
  },
} satisfies DispatchHandlers
