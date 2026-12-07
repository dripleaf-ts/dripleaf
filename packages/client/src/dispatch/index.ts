import type { Client } from "../client"
import { chatHandlers } from "./chat"
import { configurationHandlers } from "./configuration"
import { entityHandlers } from "./entities"
import { loginHandlers } from "./login"
import { playHandlers } from "./play"
import { uiHandlers } from "./ui"
import { worldHandlers } from "./world"
import type { ClientboundPacketName, RegisteredPacket } from "./types"
export type { RegisteredPacket }

export const dispatchHandlers = {
  ...loginHandlers,
  ...configurationHandlers,
  ...worldHandlers,
  ...entityHandlers,
  ...playHandlers,
  ...chatHandlers,
  ...uiHandlers,
} satisfies Record<string, unknown>

// packets consumed by ProtocolFlows.handle before dispatch (not dead letters)
export const flowHandledPackets = [
  "cookie_request",
  "store_cookie",
  "resource_pack_push",
  "resource_pack_pop",
  "transfer",
  "server_links",
  "custom_report_details",
  "code_of_conduct",
  "show_dialog",
  "clear_dialog",
] as const satisfies readonly ClientboundPacketName[]

export const intentionallyUnhandledPackets = [
  "post_effects",
  "update_enabled_features",
  "add_transient_block",
  "bundle_delimiter",
  "chunk_batch_start",
  "debug/block_value",
  "debug/chunk_value",
  "debug/entity_value",
  "debug/event",
  "debug_sample",
  "game_test_highlight_pos",
  "place_ghost_recipe",
  "player_combat_end",
  "player_combat_enter",
  "swing_animation",
  "test_instance_block_status",
] as const satisfies readonly ClientboundPacketName[]

const handlers = new Map(Object.entries(dispatchHandlers))

export function dispatchPacket(client: Client, packet: RegisteredPacket): void {
  if (packet.direction !== "toClient" || packet.state === "status") return
  if (client.flows.handle(packet.name, packet.data)) return

  const handler = handlers.get(packet.name) as ((client: Client, data: RegisteredPacket["data"]) => void) | undefined
  handler?.(client, packet.data)
}
