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

const { closeSheet, closeSlipSummary, closeWalletDetail, listenToBack, openSheet, openSlipSummary, openWalletDetail, selectTab, useUi } = await import('./ui')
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
  // Entries left from before a reload: the store starts empty but history still names wallet C.
  const reloadOver = (...states: object[]) => {
    for (const st of states) history.pushState({ ...st, load: 'before-reload' }, '')
  }
  const details = () => useUi.getState().walletDetailId

  it('goes back to the list, not C, after opening and closing B', async () => {
    reloadOver({ depth: 0, walletDetailId: 'C' })
    openWalletDetail('B')
    // Deleting B and the in-app back button both close the details this way.
    closeWalletDetail()
    await tick()
    expect(useUi.getState()).toMatchObject({ tab: 'cards', sheets: [], walletDetailId: null })
  })

  it('goes back to the list, not C, with browser back', async () => {
    reloadOver({ depth: 0, walletDetailId: 'C' })
    openWalletDetail('B')
    history.go(-1)
    await tick()
    expect(details()).toBeNull()
    history.go(-1)
    await tick()
    expect(details()).toBeNull()
  })

  it('never shows C when reloaded with a sheet open over it', async () => {
    reloadOver({ depth: 0, walletDetailId: 'C' }, { depth: 1, walletDetailId: 'C' })
    openWalletDetail('B')
    for (let i = 0; i < 3; i++) {
      history.go(-1)
      await tick()
      expect(useUi.getState()).toMatchObject({ sheets: [], walletDetailId: null })
    }
    // Forward again reaches only this load's entry for B.
    history.go(1)
    history.go(1)
    await tick()
    expect(details()).toBeNull()
    history.go(1)
    await tick()
    expect(details()).toBe('B')
  })

  it('closes a sheet opened after the reload, without a wallet', async () => {
    reloadOver({ depth: 0, walletDetailId: 'C' })
    openSheet({ kind: 'walletForm' })
    expect(useUi.getState().sheets).toHaveLength(1)
    history.go(-1)
    await tick()
    expect(useUi.getState()).toMatchObject({ sheets: [], walletDetailId: null })
  })

  it('keeps B under its sheet, then drops to the list, not C', async () => {
    reloadOver({ depth: 0, walletDetailId: 'C' })
    openWalletDetail('B')
    openSheet({ kind: 'walletForm' })
    history.go(-1)
    await tick()
    expect(useUi.getState()).toMatchObject({ sheets: [], walletDetailId: 'B' })
    history.go(-1)
    await tick()
    expect(useUi.getState()).toMatchObject({ sheets: [], walletDetailId: null })
  })

  it('treats entries with no load id (from before this fix) as the plain tab', async () => {
    history.pushState({ depth: 1, walletDetailId: 'C' }, '')
    openWalletDetail('B')
    history.go(-1)
    await tick()
    expect(useUi.getState()).toMatchObject({ sheets: [], walletDetailId: null })
    history.go(-1)
    await tick()
    expect(useUi.getState()).toMatchObject({ sheets: [], walletDetailId: null })
  })

  it('shows no old wallet when reloaded on another tab, then opening accounts and going back', async () => {
    reloadOver({ depth: 0, walletDetailId: 'C' })
    useUi.setState({ tab: 'chat' })
    selectTab('cards')
    openWalletDetail('B')
    history.go(-1)
    await tick()
    expect(useUi.getState()).toMatchObject({ tab: 'cards', walletDetailId: null })
  })

  it('leaves the old entries and the URL alone', () => {
    reloadOver({ depth: 0, walletDetailId: 'C' })
    openWalletDetail('B')
    expect(entries[1]).toEqual({ depth: 0, walletDetailId: 'C', load: 'before-reload' })
  })
})

describe('slip summary (JJ-165)', () => {
  const state = () => useUi.getState()
  beforeEach(async () => {
    // A popstate onto a plain entry forgets any summary left by an earlier test.
    history.go(0)
    await tick()
    useUi.setState({ sheets: [], slipSummary: false })
    entries = [null]
    at = 0
  })
  const attach = () => {
    openSheet({ kind: 'attach' })
    expect(openSlipSummary()).toBe(true)
  }

  it('adds one entry over the attach sheet', () => {
    attach()
    expect(entries).toHaveLength(3)
    expect(state()).toMatchObject({ slipSummary: true })
    expect(state().sheets).toHaveLength(1)
  })

  it('back goes to the menu, then back again closes the sheet', async () => {
    attach()
    closeSheet()
    await tick()
    expect(state()).toMatchObject({ slipSummary: false })
    expect(state().sheets).toHaveLength(1)
    history.go(-1)
    await tick()
    expect(state().sheets).toHaveLength(0)
  })

  it('save pops both entries in one step, and forward does not bring the summary back', async () => {
    attach()
    closeSlipSummary()
    await tick()
    expect(at).toBe(0)
    expect(state()).toMatchObject({ sheets: [], slipSummary: false })
    history.go(1)
    history.go(1)
    await tick()
    expect(state().slipSummary).toBe(false)
  })

  it('never stacks a second entry when read again', () => {
    attach()
    expect(openSlipSummary()).toBe(true)
    expect(entries).toHaveLength(3)
  })

  it('reading again after back gives one new entry', async () => {
    attach()
    closeSheet()
    await tick()
    openSlipSummary()
    expect(entries).toHaveLength(3)
    expect(state().slipSummary).toBe(true)
  })

  it('a form over the summary pops back to the same summary', async () => {
    attach()
    openSheet({ kind: 'tx', date: new Date() })
    expect(state().sheets).toHaveLength(2)
    expect(state().slipSummary).toBe(true)
    closeSheet()
    await tick()
    expect(state().sheets).toHaveLength(1)
    expect(state().slipSummary).toBe(true)
  })

  it('closing the attach sheet with a form over it passes the summary entry too', async () => {
    attach()
    openSheet({ kind: 'tx', date: new Date() })
    closeSheet(2)
    await tick()
    expect(at).toBe(0)
    expect(state()).toMatchObject({ sheets: [], slipSummary: false })
  })

  it('does not push when the attach sheet is no longer on top', () => {
    expect(openSlipSummary()).toBe(false)
    expect(entries).toHaveLength(1)
  })

  it('shows no summary on an entry from before a reload', async () => {
    attach()
    entries[at] = { ...(entries[at] as object), load: 'before-reload' }
    history.go(0)
    await tick()
    expect(state()).toMatchObject({ sheets: [], slipSummary: false })
  })
})

describe('defaults', () => {
  it('opens the accounts tab on the wallet list', async () => {
    vi.resetModules()
    const fresh = await import('./ui')
    expect(fresh.useUi.getState().accountTab).toBe('wallets')
  })
})
