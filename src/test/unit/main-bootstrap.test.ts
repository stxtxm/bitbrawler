import { describe, it, expect, vi } from 'vitest'

const { initializeRemoteConfig, createRoot, render } = vi.hoisted(() => ({
  initializeRemoteConfig: vi.fn(),
  createRoot: vi.fn(),
  render: vi.fn(),
}))

vi.mock('../../config/remoteConfig', () => ({ initializeRemoteConfig }))
vi.mock('react-dom/client', () => ({ default: { createRoot } }))

describe('main bootstrap', () => {
  it('initializes remote config before mounting the app', async () => {
    createRoot.mockReturnValue({ render })

    await import('../../main')

    expect(initializeRemoteConfig).toHaveBeenCalledTimes(1)
    expect(createRoot).toHaveBeenCalledTimes(1)
    expect(render).toHaveBeenCalledTimes(1)
    expect(initializeRemoteConfig.mock.invocationCallOrder[0]).toBeLessThan(
      createRoot.mock.invocationCallOrder[0],
    )
  })
})
