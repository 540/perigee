import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { Semaphore } from './semaphore.ts'

const deferred = () => {
  let resolve: () => void = () => {}
  let reject: (error: Error) => void = () => {}
  const promise = new Promise<void>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

const tick = () => new Promise((resolve) => setImmediate(resolve))

describe('Semaphore', () => {
  test('runs at most size tasks at once and starts the waiting ones in arrival order', async () => {
    const semaphore = new Semaphore(2)
    const gates = [deferred(), deferred(), deferred(), deferred()]
    const started: number[] = []
    const runs = gates.map((gate, index) =>
      semaphore.run(async () => {
        started.push(index)
        await gate.promise
        return index
      }),
    )
    await tick()
    assert.deepEqual(started, [0, 1])
    gates[1].resolve()
    await tick()
    assert.deepEqual(started, [0, 1, 2])
    gates[0].resolve()
    await tick()
    assert.deepEqual(started, [0, 1, 2, 3])
    gates[2].resolve()
    gates[3].resolve()
    assert.deepEqual(await Promise.all(runs), [0, 1, 2, 3])
  })

  test('releases the slot of a task that rejects and passes its error on', async () => {
    const semaphore = new Semaphore(1)
    const failing = semaphore.run(() => Promise.reject(new Error('boom')))
    const next = semaphore.run(async () => 'next')
    await assert.rejects(failing, /boom/)
    assert.equal(await next, 'next')
    assert.equal(await semaphore.run(async () => 'again'), 'again')
  })
})
