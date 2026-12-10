import { Counter } from 'k6/metrics'
import { Options } from 'k6/options'

const iterationErrors = new Counter('iteration_errors')

export const thresholds: Options['thresholds'] = {
  iteration_errors: ['count==0'],
  checks: ['rate>=0.99']
}

// k6 only logs errors thrown by async iterations, count them so that the thresholds fail the run
export const countIterationErrors = <A extends unknown[]>(
  iteration: (...args: A) => Promise<void>
): (...args: A) => Promise<void> => {
  return async (...args: A): Promise<void> => {
    try {
      await iteration(...args)
    } catch (error) {
      iterationErrors.add(1)
      throw error
    }
  }
}
