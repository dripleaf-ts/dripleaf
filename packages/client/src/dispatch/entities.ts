import { PlayClientboundSetEntityDataPacket, Reader, readEntityMetadata, type MetadataEntry } from "@dripleaf/protocol"
import type { Client, ClientEvents } from "../client"
import type { DispatchHandlers } from "./types"

export const entityHandlers = {
  add_entity: (client, data) => {
    client.events.emit("spawnEntity", data)
  },
  remove_entities: (client, data) => {
    client.events.emit("entityDestroy", data)
  },
  move_entity_pos: (client, data) => moveEntity(client, data),
  move_entity_pos_rot: (client, data) => moveEntity(client, data),
  move_entity_rot: (client, data) => moveEntity(client, { ...data, dx: 0, dy: 0, dz: 0 }),
  teleport_entity: (client, data) => {
    client.events.emit("entityTeleport", data)
  },
  set_entity_motion: (client, data) => {
    client.events.emit("entityVelocity", data)
  },
  set_entity_data: (client, metadata) => {
    let entries: MetadataEntry[] | null = null
    try {
      entries = readEntityMetadata(new Reader(metadata.raw))
    } catch (error) {
      client.events.emit("packetError", {
        state: client.state,
        id: PlayClientboundSetEntityDataPacket.id,
        error: error as Error,
        payload: metadata.raw,
      })
    }
    client.events.emit("entityMetadata", { ...metadata, entries })
  },
  entity_position_sync: (client, data) => {
    client.events.emit("entityPositionSync", data)
  },
  set_passengers: (client, data) => {
    client.events.emit("passengers", data)
  },
  set_entity_link: (client, data) => {
    client.events.emit("entityLink", data)
  },
  animate: (client, data) => {
    client.events.emit("animate", data)
  },
  entity_event: (client, data) => {
    client.events.emit("entityEvent", data)
  },
  take_item_entity: (client, data) => {
    client.events.emit("itemPickup", data)
  },
  rotate_head: (client, data) => {
    client.events.emit("rotateHead", data)
  },
  player_look_at: (client, data) => {
    client.events.emit("playerLookAt", data)
  },
  mount_screen_open: (client, data) => {
    client.events.emit("mountScreenOpen", data)
  },
  set_camera: (client, data) => {
    client.events.emit("setCamera", data)
  },
  move_vehicle: (client, data) => {
    client.events.emit("vehicleMove", data)
  },
  move_minecart_along_track: (client, data) => {
    client.events.emit("minecartMove", data)
  },
  open_book: (client, data) => {
    client.events.emit("openBook", data)
  },
  hurt_animation: (client, data) => {
    client.events.emit("hurtAnimation", data)
  },
  damage_event: (client, data) => {
    client.events.emit("damageEvent", data)
  },
  sound: (client, data) => {
    client.events.emit("sound", data)
  },
  sound_entity: (client, data) => {
    client.events.emit("soundEntity", data)
  },
  stop_sound: (client, data) => {
    client.events.emit("stopSound", data)
  },
  level_particles: (client, data) => {
    client.events.emit("particles", data)
  },
  explode: (client, data) => {
    client.events.emit("explosion", data)
  },
  update_attributes: (client, data) => {
    client.events.emit("attributes", data)
  },
  update_mob_effect: (client, data) => {
    client.events.emit("mobEffect", data)
  },
  remove_mob_effect: (client, data) => {
    client.events.emit("removeMobEffect", data)
  },
  set_equipment: (client, data) => {
    client.events.emit("equipment", data)
  },
} satisfies DispatchHandlers

function moveEntity(client: Client, data: ClientEvents["entityMove"]): void {
  client.events.emit("entityMove", data)
}
