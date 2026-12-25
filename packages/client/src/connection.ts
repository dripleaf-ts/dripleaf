import { Writer, type SendablePacket, type State } from "@dripleaf/protocol"
import type { Socket } from "node:net"
import type { Client } from "./client"
import { receiveFrame } from "./internal"

export class Connection {
  constructor(private readonly client: Client) {}

  get state(): State {
    return this.client.state
  }

  get socket(): Socket | undefined {
    return this.client.socket
  }

  get connected(): boolean {
    return !!this.client.socket && !this.client.socket.destroyed
  }

  send(packet: SendablePacket<"toServer">): void {
    if (packet.direction !== "toServer") throw new Error(`cannot send a ${packet.direction} packet`)
    if (!this.client.socket || this.client.socket.destroyed) throw new Error("not connected")
    const writer = new Writer()
    packet.write(writer)
    this.client.socket.write(this.client.encoder.encode(packet.id, writer.finish()))
  }

  sendRaw(packetId: number, payload: Uint8Array = new Uint8Array()): void {
    if (!this.client.socket || this.client.socket.destroyed) throw new Error("not connected")
    this.client.socket.write(this.client.encoder.encode(packetId, payload))
  }

  close(reason = "quit"): void {
    this.client.quit(reason)
  }

  receiveFrame(frame: Uint8Array): void {
    this.client[receiveFrame](frame)
  }
}
