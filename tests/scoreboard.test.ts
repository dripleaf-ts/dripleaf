import { describe, expect, test } from "bun:test"
import { DISPLAY_SLOTS, Scoreboard, Statistics, type TeamPacket } from "../packages/bot/src/scoreboard"

const parameters = (prefix: string): NonNullable<TeamPacket["parameters"]> => ({
  displayName: prefix,
  playerPrefix: prefix,
  playerSuffix: "",
  nametagVisibility: 0,
  collisionRule: 0,
  color: null,
  options: 0,
})

describe("scoreboard objectives", () => {
  test("creates, updates and removes objectives", () => {
    const board = new Scoreboard()
    board.setObjective({ objectiveName: "kills", method: 0, displayName: "Kills", renderType: 0, numberFormat: null })
    expect(board.objective("kills")?.displayName).toBe("Kills")

    board.setObjective({
      objectiveName: "kills",
      method: 2,
      displayName: "Total Kills",
      renderType: 1,
      numberFormat: null,
    })
    expect(board.objective("kills")?.displayName).toBe("Total Kills")
    expect(board.objective("kills")?.renderType).toBe(1)

    board.setObjective({ objectiveName: "kills", method: 1, displayName: null, renderType: 0, numberFormat: null })
    expect(board.objective("kills")).toBeUndefined()
  })
})

describe("scoreboard scores", () => {
  test("tracks score changes and resets", () => {
    const board = new Scoreboard()
    board.setScore({ owner: "alice", objectiveName: "kills", score: 1, display: null, numberFormat: null })
    expect(board.score("alice", "kills")).toBe(1)
    expect(board.score("alice")).toBe(1)

    board.setScore({ owner: "alice", objectiveName: "kills", score: 3, display: null, numberFormat: null })
    expect(board.score("alice", "kills")).toBe(3)

    board.resetScore({ owner: "alice", objectiveName: "kills" })
    expect(board.score("alice", "kills")).toBeUndefined()
  })

  test("reset with no objective clears every score for the owner", () => {
    const board = new Scoreboard()
    board.setScore({ owner: "alice", objectiveName: "kills", score: 1, display: null, numberFormat: null })
    board.setScore({ owner: "alice", objectiveName: "deaths", score: 2, display: null, numberFormat: null })
    board.setScore({ owner: "bob", objectiveName: "kills", score: 4, display: null, numberFormat: null })

    board.resetScore({ owner: "alice", objectiveName: null })
    expect(board.score("alice", "kills")).toBeUndefined()
    expect(board.score("alice", "deaths")).toBeUndefined()
    expect(board.score("bob", "kills")).toBe(4)
  })
})

describe("scoreboard display slots", () => {
  test("maps a slot to its objective and clears removed objectives", () => {
    const board = new Scoreboard()
    board.setObjective({ objectiveName: "kills", method: 0, displayName: "Kills", renderType: 0, numberFormat: null })
    board.setDisplayObjective({ slot: DISPLAY_SLOTS.sidebar, objectiveName: "kills" })
    expect(board.display(DISPLAY_SLOTS.sidebar)?.name).toBe("kills")
    expect(board.display(DISPLAY_SLOTS.list)).toBeUndefined()

    board.setObjective({ objectiveName: "kills", method: 1, displayName: null, renderType: 0, numberFormat: null })
    expect(board.display(DISPLAY_SLOTS.sidebar)).toBeUndefined()
  })
})

describe("scoreboard teams", () => {
  test("creates, updates, and manages members", () => {
    const board = new Scoreboard()
    board.setPlayerTeam({ name: "red", method: 0, parameters: parameters("[R]"), players: ["alice"] })
    expect(board.team("red")?.players.has("alice")).toBe(true)
    expect(board.teamsOf("alice")[0]?.name).toBe("red")

    board.setPlayerTeam({ name: "red", method: 3, parameters: null, players: ["bob"] })
    expect([...(board.team("red")?.players ?? [])]).toEqual(["alice", "bob"])

    board.setPlayerTeam({ name: "red", method: 4, parameters: null, players: ["alice"] })
    expect(board.teamsOf("alice")).toHaveLength(0)
    expect(board.teamsOf("bob")[0]?.name).toBe("red")

    board.setPlayerTeam({ name: "red", method: 2, parameters: parameters("[RED]"), players: [] })
    expect(board.team("red")?.parameters.displayName).toBe("[RED]")

    board.setPlayerTeam({ name: "red", method: 1, parameters: null, players: [] })
    expect(board.team("red")).toBeUndefined()
    expect(board.teamsOf("bob")).toHaveLength(0)
  })
})

describe("statistics", () => {
  test("accumulates counters and resets", () => {
    const stats = new Statistics()
    stats.handleAward({ stats: [{ kind: 0, value: 5, count: 2 }] })
    stats.handleAward({
      stats: [
        { kind: 0, value: 5, count: 1 },
        { kind: 1, value: 9, count: 1 },
      ],
    })
    expect(stats.stat(0, 5)).toBe(3)
    expect(stats.stat(1, 9)).toBe(1)
    stats.reset()
    expect(stats.stat(0, 5)).toBe(0)
  })
})
