export type Listener<T> = (value: T) => void

export class Emitter<Events extends object> {
  private listeners = new Map<keyof Events, Set<Listener<never>>>()
  private onError?: (error: unknown, event: keyof Events) => void

  setErrorHandler(handler: (error: unknown, event: keyof Events) => void): void {
    this.onError = handler
  }

  on<K extends keyof Events>(event: K, listener: Listener<Events[K]>): this {
    let set = this.listeners.get(event)
    if (!set) {
      set = new Set()
      this.listeners.set(event, set)
    }
    set.add(listener as Listener<never>)
    return this
  }

  once<K extends keyof Events>(event: K, listener: Listener<Events[K]>): this {
    const wrapper: Listener<Events[K]> = (value) => {
      this.off(event, wrapper)
      listener(value)
    }
    return this.on(event, wrapper)
  }

  off<K extends keyof Events>(event: K, listener: Listener<Events[K]>): this {
    this.listeners.get(event)?.delete(listener as Listener<never>)
    return this
  }

  offMatching<K extends keyof Events>(event: K, matches: (listener: Listener<Events[K]>) => boolean): this {
    const set = this.listeners.get(event)
    if (set) for (const listener of set) if (matches(listener as Listener<Events[K]>)) set.delete(listener)
    return this
  }

  emit<K extends keyof Events>(event: K, value: Events[K]): void {
    const set = this.listeners.get(event)
    if (!set) return
    for (const listener of [...set]) {
      try {
        ;(listener as Listener<Events[K]>)(value)
      } catch (error) {
        if (this.onError) this.onError(error, event)
        else console.error(`event listener for "${String(event)}" threw`, error)
      }
    }
  }

  removeAllListeners(event?: keyof Events): void {
    if (event) this.listeners.delete(event)
    else this.listeners.clear()
  }

  listenerCount(event: keyof Events): number {
    return this.listeners.get(event)?.size ?? 0
  }
}
