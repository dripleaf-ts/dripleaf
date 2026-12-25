import { describe, expect, test } from "bun:test"
import { Reader } from "dripleaf/codec"
import { PlayServerboundChatCommandPacket } from "dripleaf/packets"
import { PlayServerboundChatCommandPacket as ProtocolPacket } from "@dripleaf/protocol/packets"
import * as dripleaf from "dripleaf"
import * as packets from "dripleaf/packets"
import * as codec from "dripleaf/codec"
import * as protocol from "dripleaf/protocol"
import { Client } from "@dripleaf/client"

describe("package subpaths", () => {
  test("dripleaf/codec and dripleaf/packets resolve", () => {
    const packet = new PlayServerboundChatCommandPacket({ command: "hi" })
    expect(new Reader(packet.toBuffer()).readString()).toBe("hi")
  })

  test("protocol packets subpath exposes the same class", () => {
    expect(ProtocolPacket).toBe(PlayServerboundChatCommandPacket)
  })

  test("keeps bot APIs at the root and low-level APIs on subpaths", () => {
    expect(dripleaf.createBot).toBeFunction()
    expect(dripleaf.OfflineAuth).toBeFunction()
    expect(dripleaf.Items).toBeDefined()
    expect(Reflect.get(dripleaf, "PlayClientboundKeepAlivePacket")).toBeUndefined()
    expect(Reflect.get(dripleaf, "Reader")).toBeUndefined()
    expect(packets.PlayClientboundKeepAlivePacket).toBeFunction()
    expect(codec.Reader).toBeFunction()
    expect(protocol.FrameDecoder).toBeFunction()
    expect(Client).toBeFunction()
  })
})
