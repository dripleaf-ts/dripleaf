import type { Client } from "./client"

export type Plugin<Host extends Client = Client> = (host: Host) => void | Client | (() => void)
