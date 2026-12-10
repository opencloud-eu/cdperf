import { Counter } from 'k6/metrics'
import { describe, expect, test, vi } from 'vitest'

import { countIterationErrors } from './errors'

vi.mock('k6/metrics', () => {
  const add = vi.fn()
  return {
    // eslint-disable-next-line prefer-arrow-callback -- errors.ts calls it with new, arrow functions are no constructors
    Counter: vi.fn(function mockCounter() {
      return { add }
    })
  }
})

describe('countIterationErrors', () => {
  const { add } = vi.mocked(Counter).mock.results[0].value

  test('passes the arguments to the iteration', async () => {
    const iteration = vi.fn<(p: { folder: string }) => Promise<void>>(async () => {})

    await countIterationErrors<[{ folder: string }]>(iteration)({ folder: 'any-folder' })

    expect(iteration).toHaveBeenCalledWith({ folder: 'any-folder' })
    expect(add).not.toHaveBeenCalled()
  })

  test('counts and rethrows the error of a failed iteration', async () => {
    const error = new TypeError('any-error')

    await expect(countIterationErrors(async () => {
      throw error
    })()).rejects.toBe(error)

    expect(add).toHaveBeenCalledWith(1)
  })
})
