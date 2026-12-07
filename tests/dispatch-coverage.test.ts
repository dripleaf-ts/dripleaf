import { describe, expect, test } from "bun:test"
import { PACKET_CLASSES } from "@dripleaf/protocol"
import { dispatchHandlers, flowHandledPackets, intentionallyUnhandledPackets } from "../packages/client/src/dispatch"

describe("clientbound packet dispatch coverage", () => {
  test("every registered clientbound packet is handled or explicitly unhandled", () => {
    const clientbound = new Set<string>(
      PACKET_CLASSES.filter((packet) => packet.direction === "toClient" && packet.state !== "status").map(
        (packet) => packet.name,
      ),
    )
    const handled = new Set([...Object.keys(dispatchHandlers), ...flowHandledPackets])
    const intentionallyUnhandled = new Set<string>(intentionallyUnhandledPackets)

    expect(intentionallyUnhandled.size).toBe(intentionallyUnhandledPackets.length)
    expect([...handled].filter((name) => intentionallyUnhandled.has(name))).toEqual([])
    expect([...handled, ...intentionallyUnhandled].filter((name) => !clientbound.has(name))).toEqual([])
    expect([...clientbound].filter((name) => !handled.has(name) && !intentionallyUnhandled.has(name))).toEqual([])
  })
})
