/**
 * `retryable`한 실패에 한 번만 다시 묻는다. 마감(`signal`)은 재시도까지 합친 것이라, 기다리는
 * 도중에 마감이 오면 다시 묻지 않고 그때 끝낸다.
 */
export async function withRetry<T>(
  signal: AbortSignal,
  retryable: (failure: unknown) => boolean,
  call: () => Promise<T>,
  waitMs = 1000 + Math.random() * 1000,
): Promise<T> {
  try {
    return await call()
  } catch (failure) {
    if (!retryable(failure)) throw failure
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(resolve, waitMs)
      const abort = () => {
        clearTimeout(timer)
        reject(signal.reason)
      }
      if (signal.aborted) abort()
      else signal.addEventListener('abort', abort, { once: true })
    })
    return call()
  }
}
