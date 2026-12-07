import { Reader, Writer, readArray, writeArray } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { subscriptions: number[] }

export class PlayServerboundDebugSubscriptionRequestPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 23
  static readonly state = "play" as const
  static readonly direction = "toServer" as const
  static readonly name = "debug_subscription_request"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayServerboundDebugSubscriptionRequestPacket {
    return new PlayServerboundDebugSubscriptionRequestPacket({
      subscriptions: readArray(reader, (rr) => rr.readVarInt()),
    })
  }

  write(writer: Writer): void {
    writeArray(writer, this.data.subscriptions, (ww, subscription) => ww.writeVarInt(subscription))
  }
}
