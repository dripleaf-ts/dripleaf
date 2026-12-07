import { Reader, Writer, readArray, writeArray } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { details: { key: string; value: string }[] }

export class ConfigurationClientboundCustomReportDetailsPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 16
  static readonly state = "configuration" as const
  static readonly direction = "toClient" as const
  static readonly name = "custom_report_details"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): ConfigurationClientboundCustomReportDetailsPacket {
    return new ConfigurationClientboundCustomReportDetailsPacket({
      details: readArray(reader, (rr) => ({ key: rr.readString(), value: rr.readString() })),
    })
  }

  write(writer: Writer): void {
    writeArray(writer, this.data.details, (ww, detail) => ww.writeString(detail.key).writeString(detail.value))
  }
}
