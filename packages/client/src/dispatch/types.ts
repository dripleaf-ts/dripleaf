import type { PACKET_CLASSES, PacketDataOf } from "@dripleaf/protocol"
import type { Client } from "../client"

type RegisteredClass = (typeof PACKET_CLASSES)[number]
type ClientboundClass = Extract<RegisteredClass, { direction: "toClient"; state: "login" | "configuration" | "play" }>
export type ClientboundPacketName = ClientboundClass["name"]

export type RegisteredPacket = ReturnType<RegisteredClass["read"]>

export type DispatchHandlers = {
  readonly [Name in ClientboundPacketName]?: (
    client: Client,
    data: PacketDataOf<Extract<ClientboundClass, { name: Name }>>,
  ) => void
}
