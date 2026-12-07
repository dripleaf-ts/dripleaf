import { describe, expect, test } from "bun:test"
import { Reader } from "dripleaf/codec"
import { PlayServerboundChatCommandPacket } from "dripleaf/packets"
import { PlayServerboundChatCommandPacket as ProtocolPacket } from "@dripleaf/protocol/packets"

describe("package subpaths", () => {
  test("dripleaf/codec and dripleaf/packets resolve", () => {
    const packet = new PlayServerboundChatCommandPacket({ command: "hi" })
    expect(new Reader(packet.toBuffer()).readString()).toBe("hi")
  })

  test("protocol packets subpath exposes the same class", () => {
    expect(ProtocolPacket).toBe(PlayServerboundChatCommandPacket)
  })
})
