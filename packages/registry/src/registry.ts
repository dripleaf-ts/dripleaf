export interface NamedEntry {
  readonly id: number
  readonly name: string
}

export interface NamedRegistry {
  readonly all: readonly NamedEntry[]
  readonly length: number
  readonly byId: readonly (NamedEntry | undefined)[]
  readonly byName: Readonly<Partial<Record<string, NamedEntry>>>
  [Symbol.iterator](): Iterator<NamedEntry>
}

export function namedRegistry(names: readonly string[]): NamedRegistry {
  const all: NamedEntry[] = names.map((name, id) => ({ id, name }))
  const byName: Record<string, NamedEntry> = Object.create(null)
  for (const entry of all) {
    byName[entry.name] ??= entry
    byName[`minecraft:${entry.name}`] ??= entry
  }
  return {
    all,
    length: all.length,
    byId: all,
    byName,
    [Symbol.iterator]: () => all[Symbol.iterator](),
  }
}
