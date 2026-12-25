import type { MetadataEntry } from "@dripleaf/protocol"
import { MetadataLayouts, type MetadataLayout } from "@dripleaf/registry"

interface FieldRef {
  index: number
  bit?: number
}

const fieldCache = new WeakMap<MetadataLayout, Map<string, FieldRef>>()

function fieldsOf(layout: MetadataLayout): Map<string, FieldRef> {
  let fields = fieldCache.get(layout)
  if (!fields) {
    fields = new Map()
    for (const [index, definitions] of Object.entries(layout)) {
      for (const [name, bit] of definitions) fields.set(name, { index: Number(index), bit })
    }
    fieldCache.set(layout, fields)
  }
  return fields
}

const normalize = (name: string): string => name.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`)

export class EntityMetadata {
  readonly entityType: number | string
  readonly layout: MetadataLayout
  private readonly fields: Map<string, FieldRef>
  private readonly values = new Map<number, unknown>()

  constructor(entityType: number | string, entries: readonly MetadataEntry[] = []) {
    this.entityType = entityType
    this.layout =
      (typeof entityType === "string" ? MetadataLayouts.byName[entityType] : MetadataLayouts.byId[entityType]) ??
      MetadataLayouts.base
    this.fields = fieldsOf(this.layout)
    this.apply(entries)
  }

  apply(entries: readonly MetadataEntry[]): void {
    for (const entry of entries) this.values.set(entry.index, entry.value)
  }

  raw(index: number): unknown {
    return this.values.get(index)
  }

  all(): ReadonlyMap<number, unknown> {
    return this.values
  }

  get(name: string): unknown {
    const key = normalize(name)
    if (key === "flags") return this.flags
    const field = this.fields.get(key)
    if (!field) return undefined
    const value = this.values.get(field.index)
    if (field.bit === undefined) return value
    return typeof value === "number" ? (value & field.bit) !== 0 : undefined
  }

  get flags(): Readonly<Record<string, boolean>> | undefined {
    const value = this.values.get(0)
    if (typeof value !== "number") return undefined
    const flags: Record<string, boolean> = {}
    for (const [name, bit] of this.layout[0] ?? []) {
      if (bit !== undefined) flags[name] = (value & bit) !== 0
    }
    return flags
  }

  get health(): number | undefined {
    const value = this.get("health")
    return typeof value === "number" ? value : undefined
  }

  get customName(): unknown {
    return this.get("custom_name")
  }

  get pose(): number | undefined {
    const value = this.get("pose")
    return typeof value === "number" ? value : undefined
  }

  get airSupply(): number | undefined {
    const value = this.get("air_supply")
    return typeof value === "number" ? value : undefined
  }
}
