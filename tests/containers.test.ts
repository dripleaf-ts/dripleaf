import { describe, expect, test } from "bun:test"
import { Reader, Writer } from "@dripleaf/codec"
import { crc32c, hashedStack } from "@dripleaf/components"
import { type DataComponentPatch, type ItemStack } from "@dripleaf/components"
import { componentTypeId } from "@dripleaf/registry"
import { type SendablePacket } from "../packages/protocol/src/packets"
import { itemId } from "@dripleaf/registry"
import {
  ClickMode,
  ClickType,
  MENU_CONTAINER_SLOTS,
  MENU_LAYOUTS,
  OUTSIDE_SLOT,
  PLAYER_MENU,
  PLAYER_MENU_LAYOUT,
  PLAYER_WINDOW_SLOTS,
  clickValue,
  clickWindow,
  close,
  containerSlotsForMenu,
  currentStateId,
  drag,
  hotbarMenuSlot,
  isHotbarMenuSlot,
  mainInventoryMenuSlot,
  menuLayout,
  selectHotbar,
  setCreativeSlot,
  stackMaxCount,
  stacksEqual,
  windowHotbarSlot,
  windowItem,
  windowMainSlot,
  windowSlotToPlayerIndex,
  type ContainerHost,
  type ContainerInventory,
} from "../packages/bot/src/containers"
import { MerchantState, offerCosts } from "../packages/bot/src/trading"
import { PlayServerboundContainerClickPacket } from "dripleaf"

interface Sent {
  name: string
  value: unknown
}

class FakeHost implements ContainerHost {
  readonly inventory: ContainerInventory
  readonly sent: Sent[] = []
  openContainer?: { containerId: number }
  gameMode = "survival"

  constructor(inventory?: Partial<ContainerInventory>) {
    this.inventory = {
      slots: Array(PLAYER_WINDOW_SLOTS).fill(null),
      cursor: null,
      windows: new Map(),
      stateIds: new Map(),
      data: new Map(),
      ...inventory,
    }
  }

  readonly connection = {
    send: (packet: SendablePacket): void => {
      this.sent.push({ name: packet.name, value: packet.data })
    },
  }
}

const item = (
  id: number,
  count = 1,
  patch: DataComponentPatch = { added: new Map(), removed: new Set() },
): ItemStack => ({
  id,
  count,
  patch,
})

const emptyPatch = (): DataComponentPatch => ({ added: new Map(), removed: new Set() })

const componentId = (name: string): number => {
  const id = componentTypeId(name)
  if (id === undefined) throw new Error(`no component ${name}`)
  return id
}

function damage7(): ItemStack {
  return item(1, 1, { added: new Map([[componentId("damage"), 7]]), removed: new Set() })
}

describe("crc32c", () => {
  test("matches the standard check value", () => {
    expect(crc32c(new TextEncoder().encode("123456789"))).toBe(0xe3069283)
    expect(crc32c(new Uint8Array())).toBe(0)
  })

  test("seeds chain like concatenation", () => {
    const first = new TextEncoder().encode("1234")
    const second = new TextEncoder().encode("56789")
    const whole = new TextEncoder().encode("123456789")
    expect(crc32c(second, crc32c(first))).toBe(crc32c(whole))
  })
})

describe("hashed stacks", () => {
  test("empty stacks hash to null", () => {
    expect(hashedStack(null)).toBeNull()
    expect(hashedStack(item(1, 0))).toBeNull()
  })

  test("plain items carry kind and count", () => {
    expect(hashedStack(item(42, 3))).toEqual({ kind: 42, count: 3, added: [], removed: [] })
  })

  test("a component-bearing item hashes its canonical encoding", () => {
    const stack = hashedStack(damage7())
    expect(stack).not.toBeNull()
    expect(stack!.kind).toBe(1)
    expect(stack!.count).toBe(1)

    expect(stack!.added).toEqual([{ kind: componentId("damage"), checksum: crc32c(new Uint8Array([8, 7, 0, 0, 0])) }])
    expect(stack!.added[0]!.checksum).toBe(0x9915c56e)
  })

  test("removed components are listed by kind", () => {
    const stack = hashedStack(item(1, 1, { added: new Map(), removed: new Set([componentId("unbreakable")]) }))
    expect(stack!.removed).toEqual([componentId("unbreakable")])
    expect(stack!.added).toEqual([])
  })

  test("a large int still hashes as a fixed-width little-endian value", () => {
    const stack = hashedStack(item(1, 1, { added: new Map([[componentId("damage"), 300]]), removed: new Set() }))
    expect(stack!.added[0]!.checksum).toBe(crc32c(new Uint8Array([8, 44, 1, 0, 0])))
  })

  test("unit structs hash as an empty map, not an empty option", () => {
    const stack = hashedStack(item(1, 1, { added: new Map([[componentId("unbreakable"), true]]), removed: new Set() }))

    expect(stack!.added[0]!.checksum).toBe(crc32c(new Uint8Array([2, 3])))
  })

  test("a plain text component hashes as its UTF-16 string", () => {
    const stack = hashedStack(
      item(1, 1, {
        added: new Map([[componentId("item_name"), { type: "string", value: "foo" }]]),
        removed: new Set(),
      }),
    )

    const bytes = new Uint8Array([12, 3, 0, 0, 0, 0x66, 0, 0x6f, 0, 0x6f, 0])
    expect(stack!.added[0]!.checksum).toBe(crc32c(bytes))
  })
})

describe("click values", () => {
  test("left and right are pickups with different buttons", () => {
    const host = new FakeHost()
    host.inventory.stateIds.set(0, 9)
    host.inventory.cursor = item(5, 2)
    host.inventory.slots[10] = item(9, 1)

    const left = clickValue(host, 10, ClickMode.Left)
    expect(left).toMatchObject({ containerId: 0, stateId: 9, slot: 10, button: 0, mode: ClickType.Pickup })

    expect(left.carried).toMatchObject({ id: 9, count: 1 })
    expect(left.changedSlots).toEqual([{ slot: 10, item: expect.objectContaining({ id: 5, count: 2 }) }])
    expect(clickValue(host, 10, ClickMode.Right).button).toBe(1)
  })

  test("left click on an empty slot places the cursor stack", () => {
    const host = new FakeHost()
    host.inventory.cursor = item(5, 2)
    const value = clickValue(host, 10, ClickMode.Left)
    expect(value.carried).toBeNull()
    expect(value.changedSlots).toEqual([{ slot: 10, item: expect.objectContaining({ id: 5, count: 2 }) }])
  })

  test("right click with an empty cursor takes half the stack", () => {
    const host = new FakeHost()
    host.inventory.slots[10] = item(4, 5)
    const value = clickValue(host, 10, ClickMode.Right)
    expect(value.carried).toMatchObject({ id: 4, count: 3 })
    expect(value.changedSlots).toEqual([{ slot: 10, item: expect.objectContaining({ id: 4, count: 2 }) }])
  })

  test("shift, number key, drop and double click map to their click types", () => {
    const host = new FakeHost()
    expect(clickValue(host, 4, ClickMode.Shift)).toMatchObject({ button: 0, mode: ClickType.QuickMove })
    expect(clickValue(host, 4, ClickMode.NumberKey, { key: 7 })).toMatchObject({ button: 7, mode: ClickType.Swap })
    expect(clickValue(host, 4, ClickMode.Drop)).toMatchObject({ button: 0, mode: ClickType.Throw })
    expect(clickValue(host, 4, ClickMode.Drop, { all: true })).toMatchObject({ button: 1, mode: ClickType.Throw })
    expect(clickValue(host, 4, ClickMode.DoubleClick)).toMatchObject({ button: 0, mode: ClickType.PickupAll })
  })

  test("drop removes one item, or the whole stack when all is set", () => {
    const host = new FakeHost()
    host.inventory.slots[10] = item(4, 5)
    expect(clickValue(host, 10, ClickMode.Drop).changedSlots).toEqual([
      { slot: 10, item: expect.objectContaining({ id: 4, count: 4 }) },
    ])
    expect(clickValue(host, 10, ClickMode.Drop, { all: true }).changedSlots).toEqual([{ slot: 10, item: null }])
  })

  test("number key swaps with the matching hotbar slot", () => {
    const host = new FakeHost()
    host.inventory.slots[10] = item(4, 1)
    host.inventory.slots[36] = item(7, 1)
    const value = clickValue(host, 10, ClickMode.NumberKey, { key: 0 })
    expect(value.changedSlots).toEqual([
      { slot: 10, item: expect.objectContaining({ id: 7 }) },
      { slot: 36, item: expect.objectContaining({ id: 4 }) },
    ])
  })

  test("clickWindow sends container_click with the open container", () => {
    const host = new FakeHost()
    host.openContainer = { containerId: 7 }
    host.inventory.stateIds.set(7, 12)
    const value = clickWindow(host, 3, ClickMode.Left)

    expect(host.sent).toEqual([{ name: "container_click", value }])
    expect(value).toMatchObject({ containerId: 7, stateId: 12, slot: 3, mode: ClickType.Pickup })
    expect(value.changedSlots).toEqual([])
  })

  test("successive clicks use predicted cursor and slot state", () => {
    const host = new FakeHost()
    host.inventory.slots[36] = item(4, 3)

    clickWindow(host, 36, ClickMode.Left)
    const second = clickWindow(host, 37, ClickMode.Left)

    expect(second.changedSlots).toEqual([{ slot: 37, item: expect.objectContaining({ id: 4, count: 3 }) }])
    expect(host.inventory.slots[36]).toBeNull()
    expect(host.inventory.slots[37]).toMatchObject({ id: 4, count: 3 })
    expect(host.inventory.cursor).toBeNull()
  })

  test("an empty cursor is sent as null", () => {
    const host = new FakeHost()
    expect(clickWindow(host, 0, ClickMode.Left).carried).toBeNull()
  })

  test("the payload round-trips changed slots and the carried stack", () => {
    const host = new FakeHost()
    host.inventory.stateIds.set(0, 3)
    host.inventory.cursor = item(5, 2)
    host.inventory.slots[10] = item(4, 1)
    const value = clickValue(host, 10, ClickMode.Left)

    const writer = new Writer()
    new PlayServerboundContainerClickPacket(value).write(writer)
    const read = PlayServerboundContainerClickPacket.read(new Reader(writer.finish())).data

    expect(read.containerId).toBe(0)
    expect(read.stateId).toBe(3)
    expect(read.slot).toBe(10)
    expect(read.changedSlots).toHaveLength(1)
    expect(read.changedSlots![0]!.slot).toBe(10)
    expect(read.changedSlots![0]!.item).toMatchObject({ id: 5, count: 2 })
    expect(read.carried).toMatchObject({ id: 4, count: 1 })
  })

  test("component patches survive the packet write", () => {
    const host = new FakeHost()
    host.inventory.cursor = damage7()
    const value = clickValue(host, 10, ClickMode.Left)

    const writer = new Writer()
    new PlayServerboundContainerClickPacket(value).write(writer)
    const read = PlayServerboundContainerClickPacket.read(new Reader(writer.finish())).data
    expect(read.changedSlots![0]!.item).toMatchObject({ id: 1, count: 1 })
    expect(read.changedSlots![0]!.item!.patch.removed.size).toBe(0)
    expect(read.changedSlots?.[0]?.item?.componentChecksums).toEqual(hashedStack(damage7())?.added)
  })

  test("preserves received slot and carried checksums when re-encoding", () => {
    const damage = componentId("damage")
    const writer = new Writer()
    writer.writeVarInt(0).writeVarInt(3).writeI16(10).writeU8(0).writeVarInt(0)
    writer.writeVarInt(1).writeU16(10)
    writer.writeBool(true).writeVarInt(4).writeVarInt(1)
    writer.writeVarInt(1).writeVarInt(3).writeU32(0xffffffff).writeVarInt(1).writeVarInt(9)
    writer.writeBool(true).writeVarInt(5).writeVarInt(2)
    writer.writeVarInt(1).writeVarInt(damage).writeU32(0x12345678).writeVarInt(0)
    const bytes = writer.finish()
    const { data } = PlayServerboundContainerClickPacket.fromBuffer(bytes)

    expect(data.changedSlots?.[0]?.item?.componentChecksums).toEqual([{ kind: 3, checksum: 0xffffffff }])
    expect(data.carried?.componentChecksums).toEqual([{ kind: damage, checksum: 0x12345678 }])
    const packet = new PlayServerboundContainerClickPacket(data)
    expect(packet.toBuffer()).toEqual(bytes)

    data.changedSlots?.[0]?.item?.patch.removed.add(3)
    const written = PlayServerboundContainerClickPacket.fromBuffer(packet.toBuffer()).data
    expect(written.changedSlots?.[0]?.item?.componentChecksums).toBeUndefined()
    expect(written.changedSlots?.[0]?.item?.patch.removed).toEqual(new Set([9, 3]))

    const replacement = damage7()
    const updated = new PlayServerboundContainerClickPacket({
      ...data,
      carried: { ...replacement, componentChecksums: data.carried?.componentChecksums },
    })
    const updatedCarried = PlayServerboundContainerClickPacket.fromBuffer(updated.toBuffer()).data.carried
    expect(updatedCarried?.componentChecksums).toEqual(hashedStack(replacement)?.added)
  })
})

describe("drag", () => {
  test("sends start, one add per slot, then end", () => {
    const host = new FakeHost()
    host.inventory.stateIds.set(1, 4)
    host.inventory.cursor = item(1, 8)
    const values = drag(host, [10, 11], "Right", 1)

    expect(values.map((value) => [value.slot, value.button])).toEqual([
      [OUTSIDE_SLOT, 4],
      [10, 5],
      [11, 5],
      [OUTSIDE_SLOT, 6],
    ])
    expect(values.every((value) => value.mode === ClickType.QuickCraft && value.stateId === 4)).toBe(true)
    expect(host.sent).toHaveLength(4)
    expect(host.sent[0]!.name).toBe("container_click")
  })

  test("left drag distributes evenly only on the end packet", () => {
    const host = new FakeHost()
    host.inventory.cursor = item(1, 9)
    const values = drag(host, [10, 11], "Left", 0)

    expect(values.map((value) => value.carried?.count ?? 0)).toEqual([9, 9, 9, 1])
    expect(values.slice(0, 3).every((value) => value.changedSlots.length === 0)).toBe(true)
    expect(values[3]!.changedSlots).toEqual([
      { slot: 10, item: expect.objectContaining({ id: 1, count: 4 }) },
      { slot: 11, item: expect.objectContaining({ id: 1, count: 4 }) },
    ])
    expect(host.inventory.slots[10]?.count).toBe(4)
    expect(host.inventory.cursor?.count).toBe(1)
  })

  test("middle drag clones full stacks in creative mode", () => {
    const host = new FakeHost()
    host.gameMode = "creative"
    host.inventory.cursor = item(1, 10)
    const values = drag(host, [10, 11, 12], "Middle", 0)

    expect(values.map((value) => value.carried?.count ?? 0)).toEqual([10, 10, 10, 10, 10])
    expect(values.slice(0, 4).every((value) => value.changedSlots.length === 0)).toBe(true)
    expect(values[4]!.changedSlots.map(({ item }) => item?.count)).toEqual([64, 64, 64])
    expect(values[0]!.button).toBe(8)
    expect(values[1]!.button).toBe(9)
    expect(values.at(-1)!.button).toBe(10)
  })

  test("right drag places one in each distinct eligible slot", () => {
    const host = new FakeHost()
    host.inventory.cursor = item(1, 8)
    host.inventory.slots[11] = item(1, 63)
    host.inventory.slots[12] = item(2, 5)
    const values = drag(host, [10, 10, 11, 12], "Right", 0)
    expect(values.at(-1)!.changedSlots.map(({ item }) => item?.count)).toEqual([1, 64])
    expect(host.inventory.cursor?.count).toBe(6)
    expect(host.inventory.slots[12]?.count).toBe(5)
  })

  test("middle drag does not predict creative-only actions in survival", () => {
    const host = new FakeHost()
    host.inventory.cursor = item(1, 8)
    const values = drag(host, [10, 11], "Middle", 0)
    expect(values.at(-1)!.changedSlots).toEqual([])
    expect(host.inventory.cursor?.count).toBe(8)
  })

  test("a single selected slot uses the normal pickup behavior", () => {
    const host = new FakeHost()
    host.inventory.cursor = item(1, 8)
    drag(host, [10], "Left", 0)
    expect(host.inventory.slots[10]?.count).toBe(8)
    expect(host.inventory.cursor).toBeNull()
  })
})

describe("window helpers", () => {
  test("player menu layout matches the protocol", () => {
    expect(PLAYER_MENU.hotbarStart).toBe(36)
    expect(isHotbarMenuSlot(36)).toBe(true)
    expect(isHotbarMenuSlot(35)).toBe(false)
    expect(hotbarMenuSlot(4)).toBe(40)
    expect(mainInventoryMenuSlot(0)).toBe(9)
  })

  test("menu types map to container slot counts", () => {
    expect(containerSlotsForMenu(5)).toBe(MENU_CONTAINER_SLOTS[5])
    expect(containerSlotsForMenu(20)).toBe(27)
    expect(containerSlotsForMenu(99)).toBeUndefined()
  })

  test("external windows put the player part after the container", () => {
    expect(windowMainSlot(27, 3)).toBe(30)
    expect(windowHotbarSlot(27, 0)).toBe(54)
    expect(windowSlotToPlayerIndex(27, 27)).toBe(9)
    expect(windowSlotToPlayerIndex(54, 27)).toBe(0)
    expect(windowSlotToPlayerIndex(26, 27)).toBeNull()
    expect(windowSlotToPlayerIndex(63, 27)).toBeNull()
  })

  test("reads current items and state, falling back to the player window", () => {
    const host = new FakeHost()
    host.inventory.slots[10] = item(3, 1)
    host.inventory.stateIds.set(0, 5)
    expect(currentStateId(host)).toBe(5)
    expect(windowItem(host, 10)?.id).toBe(3)
  })
})

describe("container actions", () => {
  test("close sends container_close for the open window", () => {
    const host = new FakeHost()
    host.openContainer = { containerId: 3 }
    close(host)
    expect(host.sent).toEqual([{ name: "container_close", value: { containerId: 3 } }])
    expect(host.openContainer).toBeUndefined()
  })

  test("hotbar and creative sends use their packets", () => {
    const host = new FakeHost()
    selectHotbar(host, 2)
    setCreativeSlot(host, 44, item(64, 1))
    expect(host.sent.map((entry) => entry.name)).toEqual(["set_carried_item", "set_creative_mode_slot"])
    expect(host.sent[0]!.value).toEqual({ slot: 2 })
    expect((host.sent[1]!.value as { slot: number }).slot).toBe(44)
  })
})

describe("menu layouts", () => {
  test("every registry menu has a layout with player regions", () => {
    expect(MENU_LAYOUTS).toHaveLength(25)
    for (const layout of MENU_LAYOUTS) {
      expect(layout.main.end - layout.main.start).toBe(26)
      expect(layout.hotbar.end - layout.hotbar.start).toBe(8)
      expect(layout.playerStart).toBe(layout.containerSlots)
      expect(layout.containerSlots + 36).toBe(layout.hotbar.end + 1)
    }
  })

  test("furnace and crafting expose their result and input regions", () => {
    const furnace = menuLayout(14)!
    expect(furnace.name).toBe("furnace")
    expect(furnace.result).toEqual({ start: 2, end: 2 })
    expect(furnace.inputs).toEqual([{ start: 0, end: 1 }])

    const crafting = menuLayout(12)!
    expect(crafting.result).toEqual({ start: 0, end: 0 })
    expect(crafting.crafting).toEqual({ start: 1, end: 9 })
    expect(crafting.inputs).toEqual([{ start: 1, end: 9 }])
  })

  test("the player menu is addressable as -1 and has all regions", () => {
    const player = menuLayout(-1)!
    expect(player).toBe(PLAYER_MENU_LAYOUT)
    expect(player.result).toEqual({ start: 0, end: 0 })
    expect(player.crafting).toEqual({ start: 1, end: 4 })
    expect(player.armor).toEqual({ start: 5, end: 8 })
    expect(player.offhand).toBe(45)
    expect(player.main).toEqual({ start: 9, end: 35 })
    expect(player.hotbar).toEqual({ start: 36, end: 44 })
  })

  test("crafter grid slots only hold one item", () => {
    expect(menuLayout(7)!.slotMaxStack?.(0)).toBe(1)
    expect(menuLayout(2)!.slotMaxStack).toBeUndefined()
  })

  test("menu item helpers understand components and stack sizes", () => {
    const plain = item(4, 2)
    expect(stackMaxCount(plain)).toBe(64)
    expect(stacksEqual(plain, item(4, 9))).toBe(true)
    expect(stacksEqual(plain, damage7())).toBe(false)
    expect(stacksEqual(plain, null)).toBe(false)
    const small = item(4, 1, { added: new Map([[componentId("max_stack_size"), 16]]), removed: new Set() })
    expect(stackMaxCount(small)).toBe(16)
  })
})

describe("shift click quick move", () => {
  const windowOf = (host: FakeHost, containerId: number, size: number) => {
    host.inventory.windows.set(containerId, Array(size).fill(null))
    return host.inventory.windows.get(containerId)!
  }

  test("container slot moves to main inventory, then hotbar", () => {
    const host = new FakeHost()
    const window = windowOf(host, 5, 27 + 36)
    window[0] = item(5, 10)
    const value = clickValue(host, 0, ClickMode.Shift, { menuType: 2 }, 5)
    expect(value.changedSlots).toEqual([
      { slot: 0, item: null },
      { slot: 27, item: expect.objectContaining({ id: 5, count: 10 }) },
    ])
  })

  test("player main stacks onto a matching container slot before using empties", () => {
    const host = new FakeHost()
    const window = windowOf(host, 5, 27 + 36)
    window[0] = item(5, 4)
    window[27] = item(5, 10)
    const value = clickValue(host, 27, ClickMode.Shift, { menuType: 2 }, 5)
    expect(value.changedSlots).toEqual([
      { slot: 0, item: expect.objectContaining({ id: 5, count: 14 }) },
      { slot: 27, item: null },
    ])
  })

  test("different component patches do not stack", () => {
    const host = new FakeHost()
    const window = windowOf(host, 5, 27 + 36)
    window[0] = damage7()
    window[27] = item(1, 1)
    const value = clickValue(host, 27, ClickMode.Shift, { menuType: 2 }, 5)
    expect(value.changedSlots).toEqual([
      { slot: 1, item: expect.objectContaining({ id: 1, count: 1, patch: emptyPatch() }) },
      { slot: 27, item: null },
    ])
  })

  test("a full container falls back to the hotbar", () => {
    const host = new FakeHost()
    const window = windowOf(host, 5, 27 + 36)

    for (let slot = 0; slot < 27; slot++) window[slot] = item(99, 64)
    window[27] = item(5, 2)
    const value = clickValue(host, 27, ClickMode.Shift, { menuType: 2 }, 5)
    expect(value.changedSlots).toEqual([
      { slot: 27, item: null },
      { slot: 54, item: expect.objectContaining({ id: 5, count: 2 }) },
    ])
  })

  test("player menu main and hotbar swap, result goes to main", () => {
    const first = new FakeHost()
    first.inventory.slots[9] = item(5, 3)
    expect(clickValue(first, 9, ClickMode.Shift).changedSlots).toEqual([
      { slot: 9, item: null },
      { slot: 36, item: expect.objectContaining({ id: 5, count: 3 }) },
    ])

    const second = new FakeHost()
    second.inventory.slots[36] = item(6, 1)
    expect(clickValue(second, 36, ClickMode.Shift).changedSlots).toEqual([
      { slot: 9, item: expect.objectContaining({ id: 6, count: 1 }) },
      { slot: 36, item: null },
    ])

    const third = new FakeHost()
    third.inventory.slots[0] = item(7, 1)
    const result = clickValue(third, 0, ClickMode.Shift)
    expect(result.carried).toBeNull()
    expect(result.changedSlots).toEqual([
      { slot: 0, item: null },
      { slot: 9, item: expect.objectContaining({ id: 7, count: 1 }) },
    ])
  })

  test("crafting result moves into the player inventory", () => {
    const host = new FakeHost()
    const window = windowOf(host, 8, 10 + 36)
    window[0] = item(9, 4)
    const value = clickValue(host, 0, ClickMode.Shift, { menuType: 12 }, 8)
    expect(value.changedSlots).toEqual([
      { slot: 0, item: null },
      { slot: 10, item: expect.objectContaining({ id: 9, count: 4 }) },
    ])
  })

  test("furnace routes player items to ingredient and fuel, result to player", () => {
    const host = new FakeHost()
    const window = windowOf(host, 3, 3 + 36)
    window[3] = item(5, 2)
    const toFurnace = clickValue(host, 3, ClickMode.Shift, { menuType: 14 }, 3)
    expect(toFurnace.changedSlots).toEqual([
      { slot: 0, item: expect.objectContaining({ id: 5, count: 2 }) },
      { slot: 3, item: null },
    ])

    window[2] = item(9, 1)
    window[3] = null
    const result = clickValue(host, 2, ClickMode.Shift, { menuType: 14 }, 3)
    expect(result.changedSlots).toContainEqual({ slot: 3, item: expect.objectContaining({ id: 9, count: 1 }) })
    expect(result.changedSlots).toContainEqual({ slot: 2, item: null })
  })

  test("a recipe book rejects items the station cannot smelt", () => {
    const beef = itemId("beef")!
    const ironOre = itemId("iron_ore")!
    const book = { canSmelt: (_menuType: number, id: number) => id === beef }
    const host = new FakeHost()
    const window = windowOf(host, 4, 3 + 36)

    window[30] = item(beef, 3)
    const valid = clickValue(host, 30, ClickMode.Shift, { menuType: 22, recipeBook: book }, 4)
    expect(valid.changedSlots).toEqual([
      { slot: 0, item: expect.objectContaining({ id: beef, count: 3 }) },
      { slot: 30, item: null },
    ])

    window[30] = item(ironOre, 2)
    const rejected = clickValue(host, 30, ClickMode.Shift, { menuType: 22, recipeBook: book }, 4)
    expect(rejected.changedSlots).toEqual([
      { slot: 3, item: expect.objectContaining({ id: ironOre, count: 2 }) },
      { slot: 30, item: null },
    ])
  })

  test("crafter grid respects its one-item slot cap", () => {
    const host = new FakeHost()
    const window = windowOf(host, 8, 9 + 36)
    window[9] = item(5, 10)
    const value = clickValue(host, 9, ClickMode.Shift, { menuType: 7 }, 8)

    const grid = value.changedSlots.filter((change) => change.slot < 9)
    expect(grid).toHaveLength(9)
    expect(grid.every((change) => change.item?.count === 1)).toBe(true)
    expect(value.changedSlots).toContainEqual({ slot: 9, item: null })
    expect(value.changedSlots).toContainEqual({ slot: 36, item: expect.objectContaining({ id: 5, count: 1 }) })
  })

  test("the crafter slot cap also applies to ordinary placement", () => {
    const host = new FakeHost()
    windowOf(host, 8, 9 + 36)
    host.inventory.cursor = item(5, 10)
    const value = clickValue(host, 0, ClickMode.Left, { menuType: 7 }, 8)
    expect(value.changedSlots).toEqual([{ slot: 0, item: expect.objectContaining({ id: 5, count: 1 }) }])
    expect(value.carried).toMatchObject({ id: 5, count: 9 })
  })

  test("a result slot cannot be filled", () => {
    const host = new FakeHost()
    host.inventory.cursor = item(5, 2)
    host.inventory.slots[0] = item(9, 1)
    const value = clickValue(host, 0, ClickMode.Left)
    expect(value.changedSlots).toEqual([])
    expect(value.carried).toMatchObject({ id: 5, count: 2 })
  })

  test("merchant payments and result use the merchant layout", () => {
    const host = new FakeHost()
    const window = windowOf(host, 9, 3 + 36)
    window[3] = item(5, 4)
    const payment = clickValue(host, 3, ClickMode.Shift, { menuType: 19 }, 9)
    expect(payment.changedSlots[0]).toEqual({ slot: 0, item: expect.objectContaining({ id: 5, count: 4 }) })

    window[2] = item(10, 1)
    window[3] = null
    const result = clickValue(host, 2, ClickMode.Shift, { menuType: 19 }, 9)
    expect(result.changedSlots).toContainEqual({ slot: 3, item: expect.objectContaining({ id: 10, count: 1 }) })
  })
})

describe("double click and creative clone", () => {
  test("pickup-all collects matching stacks into the cursor", () => {
    const host = new FakeHost()
    host.inventory.cursor = item(5, 2)
    host.inventory.slots[10] = item(5, 10)
    host.inventory.slots[20] = item(5, 3)
    host.inventory.slots[21] = item(6, 4)
    const value = clickValue(host, 10, ClickMode.DoubleClick)
    expect(value.carried).toMatchObject({ id: 5, count: 15 })
    expect(value.changedSlots).toEqual([
      { slot: 10, item: null },
      { slot: 20, item: null },
    ])
  })

  test("pickup-all stops at the max stack size", () => {
    const host = new FakeHost()
    host.inventory.cursor = item(5, 60)
    host.inventory.slots[10] = item(5, 10)
    const value = clickValue(host, 10, ClickMode.DoubleClick)
    expect(value.carried).toMatchObject({ id: 5, count: 64 })
    expect(value.changedSlots).toEqual([{ slot: 10, item: expect.objectContaining({ id: 5, count: 6 }) }])
  })

  test("pickup-all ignores result slots and does nothing with an empty cursor", () => {
    const host = new FakeHost()
    host.inventory.cursor = item(5, 1)
    host.inventory.slots[0] = item(5, 5)
    expect(clickValue(host, 10, ClickMode.DoubleClick).changedSlots).toEqual([])

    host.inventory.cursor = null
    expect(clickValue(host, 10, ClickMode.DoubleClick).changedSlots).toEqual([])
  })

  test("clone copies a full stack to the cursor without changing the slot", () => {
    const host = new FakeHost()
    host.gameMode = "creative"
    host.inventory.slots[10] = item(5, 3)
    const value = clickValue(host, 10, ClickMode.Clone)
    expect(value).toMatchObject({ button: 2, mode: ClickType.Clone })
    expect(value.carried).toMatchObject({ id: 5, count: 64 })
    expect(value.changedSlots).toEqual([])
  })
})

describe("trading", () => {
  const offers = (containerId: number) => ({
    containerId,
    offers: [
      {
        baseCostA: { item: 1, count: 3, patch: emptyPatch() },
        result: item(10, 1),
        costB: null,
        outOfStock: false,
        uses: 0,
        maxUses: 12,
        xp: 1,
        specialPriceDiff: 0,
        priceMultiplier: 1,
        demand: 0,
      },
      {
        baseCostA: { item: 2, count: 1, patch: emptyPatch() },
        result: item(10, 2),
        costB: { item: 3, count: 1, patch: emptyPatch() },
        outOfStock: false,
        uses: 0,
        maxUses: 12,
        xp: 1,
        specialPriceDiff: 0,
        priceMultiplier: 1,
        demand: 0,
      },
    ],
    villagerLevel: 1,
    villagerXp: 0,
    showProgress: true,
    canRestock: true,
  })

  test("tracks offers and selects trades", () => {
    const host = new FakeHost()
    const merchant = new MerchantState(host)
    merchant.handleOffers(offers(9))
    expect(merchant.forContainer(9)).toHaveLength(2)
    expect(merchant.findByResult(9, 10)).toBe(0)
    expect(merchant.findCheapest(9, 10)).toBe(1)

    merchant.select(9, 1)
    expect(merchant.selectedIndex(9)).toBe(1)
    expect(host.sent[0]).toEqual({ name: "select_trade", value: { item: 1 } })
    expect(() => merchant.select(9, 5)).toThrow(RangeError)
  })

  test("trade selects then clicks the result slot", () => {
    const host = new FakeHost()
    host.inventory.stateIds.set(9, 2)
    const merchant = new MerchantState(host)
    merchant.handleOffers(offers(9))
    merchant.trade(9, 0)
    expect(host.sent.map((entry) => entry.name)).toEqual(["select_trade", "container_click"])
    expect(host.sent[1]!.value).toMatchObject({ containerId: 9, slot: 2, mode: ClickType.Pickup })
  })

  test("offer costs fold in the special price and keep both payments", () => {
    const merchant = new MerchantState(new FakeHost())
    merchant.handleOffers(offers(9))
    expect(offerCosts(merchant.forContainer(9)[0]!)).toEqual([{ item: 1, count: 3, patch: emptyPatch() }])
    expect(offerCosts(merchant.forContainer(9)[1]!)).toEqual([
      { item: 2, count: 1, patch: emptyPatch() },
      { item: 3, count: 1, patch: emptyPatch() },
    ])

    const cheap = { ...merchant.forContainer(9)[0]!, specialPriceDiff: -2 }
    expect(offerCosts(cheap)[0]!.count).toBe(1)
  })

  test("checks affordability against the payment slots", () => {
    const host = new FakeHost()
    host.inventory.windows.set(9, Array(3 + 36).fill(null))
    const window = host.inventory.windows.get(9)!
    const merchant = new MerchantState(host)
    merchant.handleOffers(offers(9))

    expect(merchant.validate(9, 0)).toMatchObject({ ok: false, missing: [{ item: 1, count: 3 }] })

    window[0] = item(1, 2)
    expect(merchant.canAfford(9, 0)).toBe(false)
    window[0] = item(1, 3)
    expect(merchant.canAfford(9, 0)).toBe(true)

    window[0] = item(2, 1)
    expect(merchant.validate(9, 1)).toMatchObject({ ok: false, missing: [{ item: 3, count: 1 }] })
    window[1] = item(3, 1)
    expect(merchant.canAfford(9, 1)).toBe(true)
  })

  test("component-bearing prices need an exact match", () => {
    const host = new FakeHost()
    host.inventory.windows.set(9, Array(39).fill(null))
    const merchant = new MerchantState(host)
    merchant.handleOffers(offers(9))
    host.inventory.windows.get(9)![0] = item(1, 3)
    expect(merchant.canAfford(9, 0)).toBe(true)
    host.inventory.windows.get(9)![0] = damage7()
    expect(merchant.canAfford(9, 1)).toBe(false)
  })

  test("tradeChecked skips the click when payment is short", () => {
    const host = new FakeHost()
    host.inventory.windows.set(9, Array(39).fill(null))
    const merchant = new MerchantState(host)
    merchant.handleOffers(offers(9))

    const check = merchant.tradeChecked(9, 0)
    expect(check.ok).toBe(false)
    expect(host.sent).toEqual([])

    host.inventory.windows.get(9)![0] = item(1, 3)
    expect(merchant.tradeChecked(9, 0).ok).toBe(true)
    expect(host.sent.map((entry) => entry.name)).toEqual(["select_trade", "container_click"])
  })

  test("reads the result slot and quick-moves it when asked", () => {
    const host = new FakeHost()
    host.inventory.windows.set(9, Array(39).fill(null))
    const window = host.inventory.windows.get(9)!
    window[2] = item(10, 1)
    const merchant = new MerchantState(host)
    merchant.handleOffers(offers(9))

    expect(merchant.resultItem(9)).toMatchObject({ id: 10, count: 1 })

    merchant.trade(9, 0, true)
    expect(host.sent[1]!.value).toMatchObject({ slot: 2, mode: ClickType.QuickMove })
    expect((host.sent[1]!.value as { changedSlots: unknown[] }).changedSlots).toContainEqual({ slot: 2, item: null })
  })

  test("local offer uses increment and go out of stock", () => {
    const host = new FakeHost()
    const merchant = new MerchantState(host)
    merchant.handleOffers(offers(9))
    const offer = merchant.forContainer(9)[0]!
    offer.maxUses = 1
    host.inventory.windows.set(9, Array(39).fill(null))
    host.inventory.windows.get(9)![0] = item(1, 3)
    merchant.trade(9, 0)
    expect(offer.uses).toBe(1)
    expect(offer.outOfStock).toBe(true)
    expect(merchant.findCheapest(9, 10)).toBe(1)
  })
})
