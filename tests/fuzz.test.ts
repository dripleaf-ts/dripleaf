import { describe, expect, test } from "bun:test"
import { PACKET_CLASSES } from "dripleaf/packets"
import { Reader } from "dripleaf/codec"

const random = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0
  return seed / 0x100000000
}

describe("decoder fuzzing", () => {
  test("arbitrary bytes never hang or escape as non-Error", () => {
    const next = random(1)
    for (const PacketClass of PACKET_CLASSES) {
      for (let sample = 0; sample < 5; sample++) {
        const length = Math.floor(next() * 256)
        const bytes = Uint8Array.from({ length }, () => Math.floor(next() * 256))
        const started = performance.now()
        try {
          PacketClass.read(new Reader(bytes))
        } catch (error) {
          expect(error).toBeInstanceOf(Error)
        }
        expect(performance.now() - started).toBeLessThan(500)
      }
    }
  }, 20_000)
})
