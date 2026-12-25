import {
  ConfigurationServerboundAcceptCodeOfConductPacket,
  ConfigurationServerboundCookieResponsePacket,
  ConfigurationServerboundResourcePackPacket,
  LoginServerboundCookieResponsePacket,
  PlayServerboundCookieResponsePacket,
  PlayServerboundResourcePackPacket,
  type ChatComponent,
  type NbtValue,
  type SendablePacket,
  type State,
} from "@dripleaf/protocol"
import { DialogState, type Dialog } from "./dialogs"

export interface ProtocolHost {
  send(packet: SendablePacket<"toServer">): void
  state: State

  configStore?: Map<string, Uint8Array>
  onTransfer?: (host: string, port: number) => void

  onResourcePack?: (pack: ResourcePackInfo) => void
  handleResourcePack?: (pack: ResourcePackInfo, respond: (status: number) => void) => void
  onDialog?: (dialog: Dialog | null) => void
}

export interface ResourcePackInfo {
  id: string
  url: string
  hash: string
  required: boolean
  prompt: ChatComponent | null
}

// vanilla ServerboundResourcePackPacket.Action ordinals (26.3)
export const ResourcePackStatus = {
  successfullyLoaded: 0,
  declined: 1,
  failedDownload: 2,
  accepted: 3,
  downloaded: 4,
  invalidUrl: 5,
  failedReload: 6,
  discarded: 7,
} as const

export interface ServerLinkInfo {
  kind: number
  text: ChatComponent | null
  known: number
  link: string
}

export interface ReportDetail {
  key: string
  value: string
}

export interface TransferTarget {
  host: string
  port: number
}

export class ProtocolFlows {
  readonly cookies: Map<string, Uint8Array>
  readonly resourcePacks = new Map<string, ResourcePackInfo>()
  readonly dialogs = new DialogState()
  serverLinks: ServerLinkInfo[] = []
  reportDetails: ReportDetail[] = []
  codeOfConduct: string | null = null
  transfer: TransferTarget | null = null
  private disposed = false

  constructor(private readonly host: ProtocolHost) {
    this.cookies = host.configStore ?? new Map()
  }

  handle(name: string, data: unknown): boolean {
    if (this.disposed) return false
    switch (name) {
      case "cookie_request": {
        const { key } = data as { key: string }
        this.sendCookie(key, this.cookies.get(key) ?? null)
        return true
      }
      case "store_cookie": {
        const { key, payload } = data as { key: string; payload: Uint8Array }
        this.cookies.set(key, payload)
        while (this.cookies.size > 64) {
          const oldest = this.cookies.keys().next().value
          if (oldest === undefined) break
          this.cookies.delete(oldest)
        }
        return true
      }
      case "resource_pack_push": {
        const pack = data as ResourcePackInfo
        this.resourcePacks.set(pack.id, pack)

        this.host.onResourcePack?.(pack)
        if (this.host.handleResourcePack)
          this.host.handleResourcePack(pack, (status) => this.respondResourcePack(pack.id, status))
        else {
          this.respondResourcePack(pack.id, ResourcePackStatus.accepted)
          this.respondResourcePack(pack.id, ResourcePackStatus.downloaded)
          this.respondResourcePack(pack.id, ResourcePackStatus.successfullyLoaded)
        }
        return true
      }
      case "resource_pack_pop": {
        const { id } = data as { id: string | null }
        if (id === null) this.resourcePacks.clear()
        else this.resourcePacks.delete(id)
        return true
      }
      case "transfer": {
        const target = data as TransferTarget
        this.transfer = target
        this.host.onTransfer?.(target.host, target.port)
        return true
      }
      case "server_links": {
        this.serverLinks = (data as { links: ServerLinkInfo[] }).links
        return true
      }
      case "custom_report_details": {
        this.reportDetails = (data as { details: ReportDetail[] }).details
        return true
      }
      case "code_of_conduct": {
        this.codeOfConduct = (data as { codeOfConduct: string }).codeOfConduct
        return true
      }
      case "show_dialog": {
        const { id, tag } = data as { id: number; tag: NbtValue | null }
        const wasOpen = this.dialogs.current
        const dialog = this.dialogs.show(id, tag)
        if (this.dialogs.current !== wasOpen) this.host.onDialog?.(dialog)
        return true
      }
      case "clear_dialog": {
        this.dialogs.clear()
        this.host.onDialog?.(null)
        return true
      }
      default:
        return false
    }
  }

  respondResourcePack(id: string, status: number): void {
    try {
      if (this.host.state === "play") this.host.send(new PlayServerboundResourcePackPacket({ id, action: status }))
      else if (this.host.state === "configuration")
        this.host.send(new ConfigurationServerboundResourcePackPacket({ id, action: status }))
    } catch {
      return
    }
  }

  setDialogRegistry(entries: readonly (NbtValue | null)[]): void {
    this.dialogs.setRegistry(entries)
  }

  acceptCodeOfConduct(): void {
    if (this.host.state === "configuration")
      this.host.send(new ConfigurationServerboundAcceptCodeOfConductPacket(undefined))
  }

  dispose(): void {
    this.disposed = true
    this.resourcePacks.clear()
    this.serverLinks = []
    this.reportDetails = []
    this.codeOfConduct = null
    this.transfer = null
    this.dialogs.clear()
    this.dialogs.setRegistry([])
  }

  reset(): void {
    this.disposed = false
    this.resourcePacks.clear()
    this.serverLinks = []
    this.reportDetails = []
    this.codeOfConduct = null
    this.transfer = null
    this.dialogs.clear()
    this.dialogs.setRegistry([])
  }

  private sendCookie(key: string, payload: Uint8Array | null): void {
    const value = { key, payload }
    if (this.host.state === "login") this.host.send(new LoginServerboundCookieResponsePacket(value))
    else if (this.host.state === "play") this.host.send(new PlayServerboundCookieResponsePacket(value))
    else if (this.host.state === "configuration")
      this.host.send(new ConfigurationServerboundCookieResponsePacket(value))
  }
}
