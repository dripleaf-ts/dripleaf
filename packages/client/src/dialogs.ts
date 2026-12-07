import {
  chatToPlain,
  getCompound,
  getNumber,
  getString,
  nbtToPlain,
  toChatComponent,
  type ChatComponent,
  type NbtValue,
} from "@dripleaf/protocol"

export type DialogAction = "close" | "none" | "wait_for_response"

export interface DialogButton {
  label: ChatComponent | null
  labelText: string
  tooltip: ChatComponent | null
  width: number | null
  action: NbtValue | null
  raw: NbtValue
}

export interface Dialog {
  id: number
  inline: boolean
  type: string | null
  title: ChatComponent | null
  titleText: string
  externalTitle: ChatComponent | null
  externalTitleText: string
  canCloseWithEscape: boolean
  pause: boolean
  afterAction: DialogAction | null
  body: NbtValue[]
  inputs: NbtValue[]
  buttons: DialogButton[]
  raw: NbtValue | null
}

const asComponent = (tag: NbtValue | undefined): ChatComponent | null =>
  tag === undefined ? null : toChatComponent(nbtToPlain(tag))

const asArray = (tag: NbtValue | undefined): NbtValue[] => (tag?.type === "list" ? tag.value : [])

const asAction = (value: string | undefined): DialogAction | null =>
  value === "close" || value === "none" || value === "wait_for_response" ? value : null

function parseButton(tag: NbtValue | undefined): DialogButton | null {
  if (!tag || tag.type !== "compound") return null
  const button = getCompound(tag, "button") ?? tag
  const label = asComponent(getCompound(button, "label"))
  return {
    label,
    labelText: chatToPlain(label),
    tooltip: asComponent(getCompound(button, "tooltip")),
    width: getNumber(button, "width") ?? null,
    action: getCompound(tag, "action") ?? null,
    raw: tag,
  }
}

function readStringList(tag: NbtValue | undefined): string[] {
  return asArray(tag).flatMap((entry) => (entry.type === "string" ? [entry.value] : []))
}

export function parseDialog(id: number, tag: NbtValue | null): Dialog {
  const type = getString(tag, "type") ?? null
  const title = asComponent(getCompound(tag, "title"))
  const externalTitle = asComponent(getCompound(tag, "external_title"))
  const buttons = [
    ...asArray(getCompound(tag, "main_actions")),
    ...asArray(getCompound(tag, "actions")),
    getCompound(tag, "action"),
    getCompound(tag, "yes"),
    getCompound(tag, "no"),
    getCompound(tag, "exit_action"),
  ].flatMap((button) => {
    const parsed = parseButton(button)
    return parsed ? [parsed] : []
  })

  return {
    id,
    inline: id === 0,
    type,
    title,
    titleText: chatToPlain(title),
    externalTitle,
    externalTitleText: chatToPlain(externalTitle),
    canCloseWithEscape: (getNumber(tag, "can_close_with_escape") ?? 1) !== 0,
    pause: (getNumber(tag, "pause") ?? 0) !== 0,
    afterAction: asAction(getString(tag, "after_action")),
    body: asArray(getCompound(tag, "body")),
    inputs: asArray(getCompound(tag, "inputs")),
    buttons,
    raw: tag,
  }
}

export class DialogState {
  current: Dialog | null = null

  private registry: (NbtValue | null)[] = []

  get open(): boolean {
    return this.current !== null
  }

  setRegistry(entries: readonly (NbtValue | null)[]): void {
    this.registry = [...entries]
  }

  show(id: number, tag: NbtValue | null): Dialog {
    const definition = id === 0 ? tag : (this.registry[id - 1] ?? null)
    // unknown/absent registry ids must not present a blank dialog
    if (id !== 0 && definition === null) return this.current ?? parseDialog(id, null)
    const dialog = parseDialog(id, definition)
    this.current = dialog
    return dialog
  }

  clear(): void {
    this.current = null
  }

  static listLabels(tag: NbtValue | null): string[] {
    return readStringList(getCompound(tag, "dialogs"))
  }
}
