import {
  CommandDispatcher,
  type ArgumentCommandNode,
  type ArgumentValue,
  type CommandNode,
  type CommandTree,
} from "@dripleaf/protocol"

export interface ParsedCommand {
  node: CommandNode
  args: Record<string, ArgumentValue>
  remaining: string
}

export type CommandValidation =
  | { ok: true; command: ParsedCommand }
  | { ok: false; reason: string; command: ParsedCommand | null }

export class CommandRegistry {
  private readonly dispatcher: CommandDispatcher

  constructor(readonly tree: CommandTree) {
    this.dispatcher = new CommandDispatcher(tree)
  }

  parse(input: string): ParsedCommand | null {
    return this.dispatcher.match(input)
  }

  isComplete(command: ParsedCommand | null): boolean {
    return !!command && command.remaining.trim() === "" && command.node.executable
  }

  validate(input: string): CommandValidation {
    const command = this.parse(input)
    if (!command) return { ok: false, reason: "unknown command", command: null }

    const leftover = command.remaining.trim()
    if (leftover !== "") {
      return { ok: false, reason: `unexpected input: ${leftover}`, command }
    }

    if (!command.node.executable) {
      const missing = this.missingArguments(command.node)
      return {
        ok: false,
        reason:
          missing.length > 0
            ? `missing argument${missing.length === 1 ? "" : "s"}: ${missing.join(", ")}`
            : "incomplete command",
        command,
      }
    }

    return { ok: true, command }
  }

  suggest(input: string, limit = 20): string[] {
    return limit <= 0 ? [] : this.dispatcher.suggest(input).slice(0, limit)
  }

  complete(input: string, limit = 20): string[] {
    return this.suggest(input, limit)
  }

  private missingArguments(node: CommandNode): string[] {
    let current = node
    const seen = new Set<number>()
    while (current.redirect !== null && !seen.has(current.redirect)) {
      seen.add(current.redirect)
      const target = this.tree.nodes[current.redirect]
      if (!target) break
      current = target
    }
    return current.children
      .map((index) => this.tree.nodes[index])
      .filter((child): child is ArgumentCommandNode => child?.kind === "argument")
      .map((child) => `<${child.name}>`)
  }
}
