import { afterEach, describe, expect, it, vi } from 'vitest'
import { api } from './client'

const down = () => new Response('{"detail":"backend unavailable"}', { status: 503, headers: { 'x-backend-down': '1' } })
const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 })

describe('API client while the backend boots', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('retries a request the proxy could not deliver and then succeeds', async () => {
    vi.useFakeTimers()
    const fetchMock = vi.fn().mockResolvedValueOnce(down()).mockResolvedValueOnce(down()).mockResolvedValueOnce(ok([{ id: 1 }]))
    vi.stubGlobal('fetch', fetchMock)
    const p = api.listProducts()
    await vi.advanceTimersByTimeAsync(5000)
    await expect(p).resolves.toEqual([{ id: 1 }])
    expect(fetchMock).toHaveBeenCalledTimes(3)
    vi.useRealTimers()
  })

  it('does not retry a real server error', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('{"detail":"nope"}', { status: 500 }))
    vi.stubGlobal('fetch', fetchMock)
    await expect(api.getProduct(1)).rejects.toMatchObject({ status: 500 })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('never repeats a write when the dev server itself is unreachable', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError('failed'))
    vi.stubGlobal('fetch', fetchMock)
    await expect(api.deleteProduct(1)).rejects.toMatchObject({ status: 0 })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})
