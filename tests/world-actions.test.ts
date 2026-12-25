import { describe, expect, test } from "bun:test"
import { Blocks, type SendablePacket } from "@dripleaf/protocol"
import { EquipmentSlot } from "@dripleaf/components"
import {
  Block,
  BlockFace,
  AnvilBlock,
  BeaconBlock,
  ChestBlock,
  ContainerBlock,
  HangingSignBlock,
  SignBlock,
  WorkstationBlock,
  World,
} from "../packages/bot/src/world"
import type { Chunk } from "../packages/bot/src/chunk"

describe("typed world actions", () => {
  test("attached blocks query NBT through the configured client path", async () => {
    const world = new World()
    const expected = { type: "string", value: "chest" } as const
    let queried: unknown
    world.setConnection(
      () => {},
      () => 0,
      async (position) => {
        queried = position
        return expected
      },
    )
    world.chunks.set("0,0", { getBlockState: () => Blocks.byName.chest!.min } as unknown as Chunk)
    const block = world.blockAt(2, 64, 3)!
    expect(await block.queryNbt()).toBe(expected)
    expect(queried).toEqual({ x: 2, y: 64, z: 3 })
  })

  test("detached blocks reject NBT queries clearly", () => {
    const block = new Block(0, 64, 0, Blocks.byName.air!.min, "air", false)
    expect(() => block.queryNbt()).toThrow("block interaction transport is not configured")
  })

  test("exports typed protocol action values without changing their wire values", () => {
    expect(BlockFace.North).toBe(2)
    expect(EquipmentSlot.Head).toBe("head")
  })

  test("only screen-opening blocks expose open and send immediately", () => {
    const world = new World()
    world.chunks.set("0,0", { getBlockState: () => Blocks.byName["chest"]!.min } as unknown as Chunk)
    const sent: SendablePacket[] = []
    world.setConnection(
      (packet) => sent.push(packet),
      () => 42,
    )

    const block = world.blockAt(0, 64, 0)

    expect(block).toBeInstanceOf(ContainerBlock)
    if (!(block instanceof ContainerBlock)) throw new Error("chest was not specialized")
    block.open()
    expect(sent).toHaveLength(1)
    expect(sent[0]?.name).toBe("use_item_on")
    expect(sent[0]?.data).toMatchObject({ location: { x: 0, y: 64, z: 0 }, sequence: 42 })
  })

  test("ordinary blocks do not expose open", () => {
    const world = new World()
    world.chunks.set("0,0", { getBlockState: () => Blocks.byName["stone"]!.min } as unknown as Chunk)

    expect("open" in world.blockAt(0, 64, 0)!).toBe(false)
  })

  test("specializes every dyed shulker box, chests, and workstations", () => {
    const world = new World()
    let targetBlock = "chest"
    world.chunks.set("0,0", { getBlockState: () => Blocks.byName[targetBlock]!.min } as unknown as Chunk)
    expect(world.blockAt(0, 64, 0)).toBeInstanceOf(ChestBlock)
    expect(world.blockAt({ x: 0, y: 64, z: 0 })).toBeInstanceOf(ChestBlock)
    targetBlock = "crafting_table"
    expect(world.blockAt(0, 64, 0)).toBeInstanceOf(WorkstationBlock)
    for (const color of [
      "white",
      "orange",
      "magenta",
      "light_blue",
      "yellow",
      "lime",
      "pink",
      "gray",
      "light_gray",
      "cyan",
      "purple",
      "blue",
      "brown",
      "green",
      "red",
      "black",
    ]) {
      targetBlock = `${color}_shulker_box`
      expect(world.blockAt(0, 64, 0)).toBeInstanceOf(ContainerBlock)
    }
    expect(world.blockAt(0, 64, 0)?.attached).toBe(false)
  })

  test("forwards exact interaction options", () => {
    const world = new World()
    world.chunks.set("0,0", { getBlockState: () => Blocks.byName["stone"]!.min } as unknown as Chunk)
    const sent: SendablePacket[] = []
    world.setConnection(
      (packet) => sent.push(packet),
      () => 42,
    )
    const block = world.blockAt(2, 64, 3)!
    block.place({
      face: 5,
      hand: 1,
      cursor: { x: 0.1, y: 0.9, z: 0.4 },
      insideBlock: true,
      worldBorderHit: true,
      sequence: 13,
    })
    expect(block.attached).toBe(true)
    expect(sent[0]?.data).toEqual({
      location: { x: 2, y: 64, z: 3 },
      direction: 5,
      hand: 1,
      cursorX: 0.1,
      cursorY: 0.9,
      cursorZ: 0.4,
      insideBlock: true,
      worldBorderHit: true,
      sequence: 13,
    })
  })

  test("block actions send each requested action and share the world sequence", () => {
    const world = new World()
    world.chunks.set("0,0", { getBlockState: () => Blocks.byName["stone"]!.min } as unknown as Chunk)
    const sent: SendablePacket[] = []
    let sequence = 0
    world.setConnection(
      (packet) => sent.push(packet),
      () => ++sequence,
    )
    const block = world.blockAt(2, 64, 3)!

    block.startDigging(2)
    block.finishDigging(2)
    block.abortDigging(2)
    block.place(5, 1)

    expect(sent.map((packet) => packet.name)).toEqual([
      "player_action",
      "player_action",
      "player_action",
      "use_item_on",
    ])
    expect(sent.map((packet) => packet.data)).toEqual([
      { status: 0, location: { x: 2, y: 64, z: 3 }, face: 2, sequence: 1 },
      { status: 3, location: { x: 2, y: 64, z: 3 }, face: 2, sequence: 2 },
      { status: 1, location: { x: 2, y: 64, z: 3 }, face: 2, sequence: 3 },
      {
        hand: 1,
        location: { x: 2, y: 64, z: 3 },
        direction: 5,
        cursorX: 0.5,
        cursorY: 0.5,
        cursorZ: 0.5,
        insideBlock: false,
        worldBorderHit: false,
        sequence: 4,
      },
    ])
  })

  test("specializes signs, anvils, and beacons with their block actions", () => {
    const world = new World()
    let name = "oak_wall_sign"
    world.chunks.set("0,0", { getBlockState: () => Blocks.byName[name]!.min } as unknown as Chunk)
    const sent: SendablePacket[] = []
    world.setConnection(
      (packet) => sent.push(packet),
      () => 1,
    )

    const sign = world.blockAt(1, 64, 2)
    expect(sign).toBeInstanceOf(SignBlock)
    if (!(sign instanceof SignBlock)) throw new Error("sign was not specialized")
    sign.updateText(["front"], 0)
    sign.updateText(["back"], 1)
    expect(sent.slice(0, 2).map((packet) => packet.data)).toEqual([
      { position: { x: 1, y: 64, z: 2 }, lines: ["front", "", "", ""], slot: 1 },
      { position: { x: 1, y: 64, z: 2 }, lines: ["back", "", "", ""], slot: 0 },
    ])

    name = "oak_hanging_sign"
    expect(world.blockAt(1, 64, 2)).toBeInstanceOf(HangingSignBlock)
    name = "chipped_anvil"
    const anvil = world.blockAt(1, 64, 2)
    expect(anvil).toBeInstanceOf(AnvilBlock)
    if (!(anvil instanceof AnvilBlock)) throw new Error("anvil was not specialized")
    anvil.rename("tool")
    name = "beacon"
    const beacon = world.blockAt(1, 64, 2)
    expect(beacon).toBeInstanceOf(BeaconBlock)
    if (!(beacon instanceof BeaconBlock)) throw new Error("beacon was not specialized")
    beacon.setEffect(0)
    expect(sent.slice(2).map((packet) => packet.name)).toEqual(["rename_item", "set_beacon"])
  })
})
