export class Semaphore {
  #available: number
  readonly #waiting: (() => void)[] = []

  constructor(size: number) {
    this.#available = size
  }

  async run<T>(task: () => Promise<T>): Promise<T> {
    if (this.#available === 0) await new Promise<void>((resolve) => this.#waiting.push(resolve))
    else this.#available--
    try {
      return await task()
    } finally {
      const next = this.#waiting.shift()
      if (next) next()
      else this.#available++
    }
  }
}
