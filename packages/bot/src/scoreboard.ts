import type { ChatComponent, NbtValue } from "@dripleaf/protocol"
import type {
  PlayClientboundAwardStatsPacket,
  PlayClientboundResetScorePacket,
  PlayClientboundSetDisplayObjectivePacket,
  PlayClientboundSetObjectivePacket,
  PlayClientboundSetPlayerTeamPacket,
  PlayClientboundSetScorePacket,
} from "@dripleaf/protocol"

export type ObjectivePacket = PlayClientboundSetObjectivePacket["data"]
export type ScorePacket = PlayClientboundSetScorePacket["data"]
export type DisplayPacket = PlayClientboundSetDisplayObjectivePacket["data"]
export type ResetScorePacket = PlayClientboundResetScorePacket["data"]
export type TeamPacket = PlayClientboundSetPlayerTeamPacket["data"]

export type NumberFormat = {
  kind: number
  style: NbtValue | null
  value: ChatComponent | null
}

export type TeamParameters = NonNullable<TeamPacket["parameters"]>

export interface Objective {
  name: string
  displayName: ChatComponent
  renderType: number
  numberFormat: NumberFormat | null
}

export interface Score {
  owner: string
  objectiveName: string
  value: number
  display: ChatComponent | null
  numberFormat: NumberFormat | null
}

export interface Team {
  name: string
  parameters: TeamParameters
  players: Set<string>
}

export const DISPLAY_SLOTS = {
  list: 0,
  sidebar: 1,
  belowName: 2,
  teamBlack: 3,
  teamDarkBlue: 4,
  teamDarkGreen: 5,
  teamDarkAqua: 6,
  teamDarkRed: 7,
  teamDarkPurple: 8,
  teamGold: 9,
  teamGray: 10,
  teamDarkGray: 11,
  teamBlue: 12,
  teamGreen: 13,
  teamAqua: 14,
  teamRed: 15,
  teamLightPurple: 16,
  teamYellow: 17,
  teamWhite: 18,
} as const

export type DisplaySlot = number

export class Scoreboard {
  readonly objectives = new Map<string, Objective>()
  readonly scores = new Map<string, Map<string, Score>>()
  readonly teams = new Map<string, Team>()
  private readonly displays = new Map<number, string>()

  setObjective(p: ObjectivePacket): void {
    if (p.method === 1) {
      this.objectives.delete(p.objectiveName)
      this.scores.delete(p.objectiveName)
      for (const [slot, name] of this.displays) if (name === p.objectiveName) this.displays.delete(slot)
      return
    }
    const current = this.objectives.get(p.objectiveName)
    this.objectives.set(p.objectiveName, {
      name: p.objectiveName,
      displayName: p.displayName ?? current?.displayName ?? "",
      renderType: p.renderType,
      numberFormat: p.numberFormat,
    })
  }

  setScore(p: ScorePacket): void {
    let byOwner = this.scores.get(p.objectiveName)
    if (!byOwner) {
      byOwner = new Map()
      this.scores.set(p.objectiveName, byOwner)
    }
    byOwner.set(p.owner, {
      owner: p.owner,
      objectiveName: p.objectiveName,
      value: p.score,
      display: p.display,
      numberFormat: p.numberFormat,
    })
  }

  setDisplayObjective(p: DisplayPacket): void {
    if (p.objectiveName) this.displays.set(p.slot, p.objectiveName)
    else this.displays.delete(p.slot)
  }

  resetScore(p: ResetScorePacket): void {
    if (p.objectiveName === null) {
      for (const byOwner of this.scores.values()) byOwner.delete(p.owner)
      return
    }
    this.scores.get(p.objectiveName)?.delete(p.owner)
  }

  setPlayerTeam(p: TeamPacket): void {
    if (p.method === 1) {
      this.teams.delete(p.name)
      return
    }
    if (p.method === 3 || p.method === 4) {
      const team = this.teams.get(p.name)
      if (!team) return
      for (const player of p.players) {
        if (p.method === 3) team.players.add(player)
        else team.players.delete(player)
      }
      return
    }
    const current = this.teams.get(p.name)
    if (p.method === 2 && (!current || !p.parameters)) return
    this.teams.set(p.name, {
      name: p.name,
      parameters: p.parameters ?? current!.parameters,
      players: new Set(p.method === 0 ? p.players : current?.players),
    })
  }

  objective(name: string): Objective | undefined {
    return this.objectives.get(name)
  }

  score(owner: string, objectiveName?: string): number | undefined {
    if (objectiveName !== undefined) return this.scores.get(objectiveName)?.get(owner)?.value
    for (const byOwner of this.scores.values()) {
      const entry = byOwner.get(owner)
      if (entry) return entry.value
    }
    return undefined
  }

  display(slot: number): Objective | undefined {
    const name = this.displays.get(slot)
    return name === undefined ? undefined : this.objectives.get(name)
  }

  get displayObjectives(): ReadonlyMap<number, string> {
    return new Map(this.displays)
  }

  entries(objectiveName: string): Score[] {
    return [...(this.scores.get(objectiveName)?.values() ?? [])].sort((a, b) => b.value - a.value)
  }

  team(name: string): Team | undefined {
    return this.teams.get(name)
  }

  teamsOf(player: string): Team[] {
    return [...this.teams.values()].filter((team) => team.players.has(player))
  }

  reset(): void {
    this.objectives.clear()
    this.scores.clear()
    this.teams.clear()
    this.displays.clear()
  }
}

export type StatsPacket = PlayClientboundAwardStatsPacket["data"]

export class Statistics {
  private readonly counters = new Map<string, number>()

  handleAward(p: StatsPacket): void {
    for (const stat of p.stats) {
      const key = `${stat.kind}:${stat.value}`
      this.counters.set(key, (this.counters.get(key) ?? 0) + stat.count)
    }
  }

  stat(kind: number, value: number): number {
    return this.counters.get(`${kind}:${value}`) ?? 0
  }

  all(): ReadonlyMap<string, number> {
    return this.counters
  }

  reset(): void {
    this.counters.clear()
  }
}
