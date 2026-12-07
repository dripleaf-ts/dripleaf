import type { Client } from "./client"

export type Cleanup = () => void

export function combineCleanups(...cleanups: Cleanup[]): Cleanup {
  let disposed = false
  return () => {
    if (disposed) return
    disposed = true
    const errors: unknown[] = []
    for (const cleanup of cleanups.reverse()) {
      try {
        cleanup()
      } catch (error) {
        errors.push(error)
      }
    }
    if (errors.length === 1) throw errors[0]
    if (errors.length > 1) throw new AggregateError(errors, "plugin cleanup failed")
  }
}

export interface PluginMetadata {
  id: string
  name?: string
  version?: string
  description?: string
}

export type PluginSetup<TClient extends Client = Client> = (client: TClient) => void | Cleanup

export type Plugin<TClient extends Client = Client> =
  | PluginSetup<TClient>
  | (PluginMetadata & {
      setup: PluginSetup<TClient>
      dispose?: () => void
    })

export interface LoadedPlugin extends PluginMetadata {
  name: string
  cleanup?: Cleanup
}

export interface PluginLoadErrorOptions {
  pluginId: string
  cause: unknown
}

export class PluginLoadError extends Error {
  readonly pluginId: string

  constructor(options: PluginLoadErrorOptions) {
    super(`failed to load plugin "${options.pluginId}": ${String(options.cause)}`)
    this.name = "PluginLoadError"
    this.pluginId = options.pluginId
    this.cause = options.cause
  }
}

export function definePlugin<TClient extends Client = Client>(
  name: string,
  setup: PluginSetup<TClient>,
): Plugin<TClient>
export function definePlugin<TClient extends Client = Client>(
  metadata: PluginMetadata,
  setup: PluginSetup<TClient>,
): Plugin<TClient>
export function definePlugin<TClient extends Client = Client>(
  metadata: string | PluginMetadata,
  setup: PluginSetup<TClient>,
): Plugin<TClient> {
  const meta = typeof metadata === "string" ? { id: metadata, name: metadata } : metadata
  return { ...meta, setup }
}
