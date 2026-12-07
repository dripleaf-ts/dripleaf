export * from "./configuration"
export * from "./handshaking"
export * from "./login"
export * from "./play"
export * from "./status"

import * as configuration from "./configuration"
import * as handshaking from "./handshaking"
import * as login from "./login"
import * as play from "./play"
import * as status from "./status"

export const PACKET_CLASSES = [
  ...Object.values(handshaking),
  ...Object.values(status),
  ...Object.values(login),
  ...Object.values(configuration),
  ...Object.values(play),
] as const

type PacketClass = (typeof PACKET_CLASSES)[number]
const packetClassKeys = new Map<string, PacketClass>(
  PACKET_CLASSES.map((packet) => [`${packet.state}:${packet.direction}:${packet.id}`, packet]),
)

export function packetClassFor(state: string, direction: "toClient" | "toServer", id: number): PacketClass | undefined {
  return packetClassKeys.get(`${state}:${direction}:${id}`)
}
