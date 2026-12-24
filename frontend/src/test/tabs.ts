/**
 * Giả lập nhiều tab trong một cửa sổ jsdom, dùng cho test phiên đăng nhập.
 * Trình duyệt thật chỉ báo sự kiện storage cho tab khác; ở đây mọi phiên trong test đều nghe được.
 */
export function relayStorage(): void {
  // eslint-disable-next-line @typescript-eslint/unbound-method -- luôn gọi lại bằng .call(this)
  const setItem = Storage.prototype.setItem
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
    const oldValue = this.getItem(key)
    setItem.call(this, key, value)
    // Trình duyệt không báo khi giá trị không đổi.
    if (oldValue === value) return
    setTimeout(() => {
      window.dispatchEvent(new StorageEvent('storage', { key, oldValue, newValue: value }))
    }, 0)
  })
}

/** navigator.locks tối giản: lần lượt như giữa các tab, bỏ lượt khi signal báo hủy lúc còn chờ. */
export function stubLocks(): void {
  let tail: Promise<unknown> = Promise.resolve()
  type Fn = () => Promise<unknown>
  const request = (_name: string, a: Fn | { signal?: AbortSignal }, b?: Fn) => {
    const fn = typeof a === 'function' ? a : (b as Fn)
    const signal = typeof a === 'function' ? undefined : a.signal
    return new Promise((resolve, reject) => {
      const abort = () => {
        reject(signal?.reason as Error)
      }
      signal?.addEventListener('abort', abort)
      tail = tail.then(() => {
        if (signal?.aborted) return
        signal?.removeEventListener('abort', abort)
        return fn().then(resolve, reject)
      })
    })
  }
  Object.defineProperty(navigator, 'locks', { value: { request }, configurable: true })
}

export function resetTabs(): void {
  vi.restoreAllMocks()
  localStorage.clear()
  Reflect.deleteProperty(navigator, 'locks')
}

export const pause = (ms: number) => new Promise((r) => setTimeout(r, ms))
