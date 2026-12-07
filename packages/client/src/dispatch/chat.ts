import { verifyChatMessageSignature } from "@dripleaf/auth"
import { PlayServerboundChatAckPacket, chatToPlain } from "@dripleaf/protocol"
import { formatPlayerChat } from "../chat-format"
import type { DispatchHandlers } from "./types"

export const chatHandlers = {
  system_chat: (client, chat) => {
    client.events.emit("message", {
      text: chatToPlain(chat.content),
      component: chat.content,
      kind: chat.actionBar ? "actionbar" : "system",
    })
  },
  set_action_bar_text: (client, chat) => {
    client.events.emit("message", { text: chatToPlain(chat.content), component: chat.content, kind: "actionbar" })
  },
  player_chat: (client, chat) => {
    const previousSignatures = (chat.previous ?? []).flatMap((entry) => {
      const resolved = entry.signature ?? (entry.id > 0 ? client.social.signatureCache.unpack(entry.id - 1) : undefined)
      return resolved ? [resolved] : []
    })
    // verify against the sender's advertised session key when we have one;
    // a forged signature must not enter the tracker (it would corrupt the
    // lastSeen checksum of our next signed message)
    let trustedSignature = chat.signature
    if (chat.signature) {
      const senderSession = client.social.player(chat.senderUuid)?.chatSession
      if (senderSession?.publicKey && senderSession.sessionId) {
        const verified = verifyChatMessageSignature(senderSession.publicKey, chat.signature, {
          playerUuid: chat.senderUuid,
          sessionUuid: senderSession.sessionId,
          index: chat.index,
          timestamp: Number(chat.timestamp),
          salt: chat.salt,
          message: chat.plainMessage,
          lastSeen: previousSignatures,
        })
        if (!verified) trustedSignature = null
      }
    }
    if (trustedSignature) client.social.signatureCache.push(trustedSignature)
    if (client.lastSeen.track(chat.globalIndex, trustedSignature)) client.social.noteSignedMessage()
    client.social.rememberChat({
      globalIndex: chat.globalIndex,
      senderUuid: chat.senderUuid,
      senderName: chatToPlain(chat.networkName),
      index: chat.index,
      signature: trustedSignature,
      timestamp: chat.timestamp,
      salt: chat.salt,
      message: chat.plainMessage,
      previousSignatures,
    })
    if (client.social.shouldAcknowledge()) {
      const acknowledgement = client.social.acknowledgedPacket()
      client.connection.send(new PlayServerboundChatAckPacket(acknowledgement))
    }
    if (chat.filterType === 1) return
    let message = chat.plainMessage
    if (chat.filterType === 2 && chat.filterMask) {
      // the mask applies to the decorated content (unsigned when present)
      const decorated = chat.unsignedContent ? chatToPlain(chat.unsignedContent) : message
      const chars = decorated.split("")
      for (let i = 0; i < chars.length; i++) {
        if ((chat.filterMask[i >> 3] ?? 0) & (1 << (i & 7))) chars[i] = "#"
      }
      message = chars.join("")
    }
    const component = formatPlayerChat({
      chatType: chat.chatType,
      registry: client.registryData,
      sender: chat.networkName,
      content: chat.filterType === 2 ? message : (chat.unsignedContent ?? message),
      target: chat.targetName ?? undefined,
      networkName: chat.networkName,
      plainMessage: message,
    })
    const senderName = chatToPlain(chat.networkName)
    client.events.emit("message", {
      text: chatToPlain(component),
      component,
      kind: "chat",
      senderUuid: chat.senderUuid,
      senderName,
    })
    client.events.emit("chat", { username: senderName, message })
  },
  disguised_chat: (client, chat) => {
    const component = formatPlayerChat({
      chatType: {
        id: chat.chatType,
        inline: chat.chat && chat.narration ? { chat: chat.chat, narration: chat.narration } : null,
      },
      registry: client.registryData,
      sender: chat.senderName,
      content: chat.message,
      target: chat.targetName ?? undefined,
      networkName: chat.senderName,
      plainMessage: chatToPlain(chat.message),
    })
    client.events.emit("message", {
      text: chatToPlain(component),
      component,
      kind: "chat",
      senderName: chatToPlain(chat.senderName),
    })
    client.events.emit("chat", { username: chatToPlain(chat.senderName), message: chatToPlain(chat.message) })
  },
  delete_chat: (client, chat) => {
    // non-zero packed ids are signature-cache indexes, not global indexes
    const signature = chat.signature ?? client.social.signatureCache.unpack(chat.id)
    client.social.noteDeleted(signature ?? chat.id)
  },
  custom_chat_completions: (client, completions) => {
    client.social.applyCompletions(completions.action, completions.entries)
  },
  command_suggestions: (client, data) => {
    client.events.emit("commandSuggestions", data)
  },
} satisfies DispatchHandlers
