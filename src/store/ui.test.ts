import { beforeEach, describe, expect, it, vi } from 'vitest'

// A browser history of our own: go() fires popstate on the next tick, like a browser.
type Entry = unknown
let entries: Entry[] = [null]
let at = 0
const listeners = new Set<(e: { state: Entry }) => void>()
vi.stubGlobal('window', {
  addEventListener: (_: string, f: (e: { state: Entry }) => void) => void listeners.add(f),
  removeEventListener: (_: string, f: (e: { state: Entry }) => void) => void listeners.delete(f),
})
vi.stubGlobal('history', {
  pushState: (state: Entry) => {
    entries = [...entries.slice(0, at + 1), state]
    at = entries.length - 1
  },
  replaceState: (state: Entry) => void (entries[at] = state),
  go: (n: number) => {
    at = Math.max(0, Math.min(entries.length - 1, at + n))
    setTimeout(() => listeners.forEach((f) => f({ state: entries[at] })))
  },
})
const tick = () => new Promise((r) => setTimeout(r))

const { listenToBack, openSheet, openWalletDetail, selectTab, useUi } = await import('./ui')
listenToBack()

beforeEach(() => {
  entries = [null]
  at = 0
  useUi.setState({ tab: 'cards', sheets: [], walletDetailId: null })
})

describe('selectTab', () => {
  it('switches tabs', () => {
    selectTab('summary')
    expect(useUi.getState().tab).toBe('summary')
    expect(entries).toHaveLength(1)
  })

  it('closes the wallet details, and their history entry, before leaving the tab', async () => {
    openWalletDetail('w1')
    expect(useUi.getState()).toMatchObject({ tab: 'cards', walletDetailId: 'w1' })
    expect(at).toBe(1)
    selectTab('chat')
    expect(useUi.getState()).toMatchObject({ tab: 'chat', walletDetailId: null })
    await tick()
    expect(at).toBe(0)
    expect(useUi.getState()).toMatchObject({ tab: 'chat', walletDetailId: null })
    // Back on the accounts tab, the list shows.
    selectTab('cards')
    expect(useUi.getState()).toMatchObject({ tab: 'cards', walletDetailId: null })
  })

  it('goes back to the list when the accounts tab is tapped on the details', async () => {
    openWalletDetail('w1')
    selectTab('cards')
    await tick()
    expect(useUi.getState()).toMatchObject({ tab: 'cards', walletDetailId: null })
    expect(at).toBe(0)
  })

  it('keeps the details under a sheet when the sheet is closed with back', async () => {
    openWalletDetail('w1')
    openSheet({ kind: 'walletForm' })
    history.go(-1)
    await tick()
    expect(useUi.getState()).toMatchObject({ sheets: [], walletDetailId: 'w1' })
  })
})

describe('back after a reload', () => {
  it('brings wallet details back only on the accounts tab', async () => {
    // Entries left from before a reload: the store starts empty but history still names a wallet.
    history.pushState({ depth: 0, walletDetailId: 'w1' }, '')
    history.pushState({ depth: 1, walletDetailId: 'w1' }, '')
    useUi.setState({ tab: 'chat' })
    history.go(-1)
    await tick()
    expect(useUi.getState()).toMatchObject({ tab: 'chat', walletDetailId: null })
    useUi.setState({ tab: 'cards' })
    history.go(1)
    history.go(-1)
    await tick()
    expect(useUi.getState()).toMatchObject({ tab: 'cards', walletDetailId: 'w1' })
  })
})

describe('defaults', () => {
  it('opens the accounts tab on cards until JJ-14 turns the wallet list on', async () => {
    vi.resetModules()
    const fresh = await import('./ui')
    expect(fresh.useUi.getState().accountTab).toBe('cards')
  })
})
