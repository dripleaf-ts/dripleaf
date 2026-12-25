export interface NamedEntry {
  readonly id: number
  readonly name: string
}

export interface NamedRegistry {
  readonly all: readonly NamedEntry[]
  readonly length: number
  byId(id: number): NamedEntry | undefined
  byName(name: string): NamedEntry | undefined
  [Symbol.iterator](): Iterator<NamedEntry>
}

export function namedRegistry(names: readonly string[]): NamedRegistry {
  const all: NamedEntry[] = names.map((name, id) => ({ id, name }))
  const byNameMap = new Map(all.map((entry) => [entry.name, entry]))
  return {
    all,
    get length() {
      return all.length
    },
    byId: (id) => all[id],
    byName: (name) => byNameMap.get(name.startsWith("minecraft:") ? name.slice(10) : name),
    [Symbol.iterator]: () => all[Symbol.iterator](),
  }
}
