import { Counter } from 'k6/metrics'
import { describe, expect, test, vi } from 'vitest'

import { countIterationErrors } from './errors'

vi.mock('k6/metrics', () => {
  const add = vi.fn()
  return {
    Counter: vi.fn(() => {
      return { add }
    })
  }
})

describe('countIterationErrors', () => {
  const { add } = vi.mocked(Counter).mock.results[0].value

  test('passes the arguments to the iteration', async () => {
    const iteration = vi.fn<[{ folder: string }], Promise<void>>(async () => {})

    await countIterationErrors(iteration)({ folder: 'any-folder' })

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
