import type {
  PlayClientboundSelectAdvancementsTabPacket,
  PlayClientboundUpdateAdvancementsPacket,
} from "@dripleaf/protocol"

export type AdvancementsPacket = PlayClientboundUpdateAdvancementsPacket["data"]
export type TabPacket = PlayClientboundSelectAdvancementsTabPacket["data"]
export type AdvancementInfo = AdvancementsPacket["added"][number]

export interface AdvancementProgress {
  id: string

  criteria: Map<string, bigint | null>
}

export class Advancements {
  readonly advancements = new Map<string, AdvancementInfo>()
  readonly progress = new Map<string, AdvancementProgress>()
  showAdvancements = false
  currentTab: string | null = null

  handleUpdate(p: AdvancementsPacket): void {
    if (p.reset) {
      this.advancements.clear()
      this.progress.clear()
    }
    for (const advancement of p.added) this.advancements.set(advancement.id, advancement)
    for (const entry of p.progress) {
      let tracked = this.progress.get(entry.id)
      if (!tracked) {
        tracked = { id: entry.id, criteria: new Map() }
        this.progress.set(entry.id, tracked)
      }
      for (const criterion of entry.criteria) tracked.criteria.set(criterion.name, criterion.date)
    }
    // removals last: an id in both lists must end up removed, not revived
    // by progress processed after the delete
    for (const id of p.removed) {
      this.advancements.delete(id)
      this.progress.delete(id)
    }
    this.showAdvancements = p.showAdvancements
  }

  handleTab(p: TabPacket): void {
    this.currentTab = p.tab
  }

  advancement(id: string): AdvancementInfo | undefined {
    return this.advancements.get(id)
  }

  progressOf(id: string): AdvancementProgress | undefined {
    return this.progress.get(id)
  }

  completed(id: string): boolean {
    const tracked = this.progress.get(id)
    if (!tracked) return false
    const info = this.advancements.get(id)
    if (!info) return tracked.criteria.size > 0 && [...tracked.criteria.values()].every((date) => date !== null)

    return info.requirements.every((group) => group.some((name) => tracked.criteria.get(name) != null))
  }

  get tabs(): string[] {
    const roots: string[] = []
    for (const advancement of this.advancements.values()) {
      if (advancement.parentId === null && advancement.display !== null) roots.push(advancement.id)
    }
    return roots
  }

  reset(): void {
    this.advancements.clear()
    this.progress.clear()
    this.showAdvancements = false
    this.currentTab = null
  }
}
