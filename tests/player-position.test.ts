import { expect, test } from "bun:test"
import { createBot } from "dripleaf"
import { PlayClientboundPlayerPositionPacket } from "dripleaf/packets"
import { Writer } from "dripleaf/codec"
import { PositionUpdate } from "dripleaf/protocol"

test("resolves relative position and velocity before confirming and notifying the bot", () => {
  const bot = createBot({ host: "localhost", physics: false })
  bot.state = "play"
  bot.position = { x: 10, y: 60, z: -4 }
  bot.velocity = { x: 1, y: 2, z: 3 }
  bot.yaw = 30
  bot.pitch = 40
  const sent: unknown[] = []
  bot.connection.send = (packet) => sent.push(packet.data)
  const update = new PlayClientboundPlayerPositionPacket(
    new PositionUpdate(4, 2, 70, -3, 0.5, 4, -1, 15, 70, 1 | 4 | 8 | 16 | 32 | 128),
  )
  bot.receive(new Writer().writeVarInt(update.id).writeBytes(update.toBuffer()).finish())

  expect(bot.position).toEqual({ x: 12, y: 70, z: -7 })
  expect(bot.physics.position).toEqual(bot.position)
  expect(bot.physics.velocity).toEqual({ x: 1.5, y: 4, z: 2 })
  expect(bot.yaw).toBe(45)
  expect(bot.pitch).toBe(90)
  expect(sent).toEqual([{ teleportId: 4, x: 12, y: 70, z: -7, yaw: 45, pitch: 90 }])
  bot.quit()
})

test("rotates previous velocity when the teleport requests it", () => {
  const bot = createBot({ host: "localhost", physics: false })
  bot.state = "play"
  bot.velocity = { x: 1, y: 0, z: 0 }
  bot.connection.send = () => {}
  const update = new PlayClientboundPlayerPositionPacket(
    new PositionUpdate(5, 0, 0, 0, 0, 0, 0, 90, 0, 256 | 32 | 64 | 128),
  )
  bot.receive(new Writer().writeVarInt(update.id).writeBytes(update.toBuffer()).finish())

  expect(bot.physics.velocity.x).toBeCloseTo(0)
  expect(bot.physics.velocity.z).toBeCloseTo(1)
  bot.quit()
})
