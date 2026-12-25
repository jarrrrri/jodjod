import { findWallet, isLastWallet, nextDefaultWallet, pinDefaultRows } from '../../lib/wallets'
import * as accountService from '../../services/accountService'
import * as transactionService from '../../services/transactionService'
import { type Account } from '../../types/database'
import { showToast, useUi } from '../ui'
import { type Data, useData, pending, version, lastSave, commit, patched, find } from './core'

/** Rows a switch pinned, by id, with the wallet each side shows now (null: back to no wallet). */
interface Pins {
  from: Map<string, string | null>
  to: Map<string, string | null>
}
const noPins = (): Pins => ({ from: new Map(), to: new Map() })

/**
 * JJ-38: a change of the default wallet shown but not answered yet. The server runs them in the
 * order they were made (`commit`), so the first one waiting starts from the default the server has.
 */
interface Switch {
  userId: string | undefined
  /** archive_wallet: the wallet deleted. It moves the default only if it is the default then. */
  archive?: string
  /** The wallet that becomes the default. */
  target: string
  /** The default before and after it, as the server will have them; the same if it moves nothing. */
  oldId: string | undefined
  newId: string | undefined
  /**
   * `target`'s show_in_chat before it, put back if it showed it and does not become the default after
   * all. One that moves nothing shows nothing, so it puts nothing back.
   */
  shown: boolean
  /**
   * Rows with no wallet it pinned to `oldId`, as `set_default_wallet` pins them. One that moves
   * nothing keeps the rows it would pin, with no wallet, and the rows still waiting when it runs
   * (JJ-47), so a later replay that has it move the default pins them; the first to move wins.
   */
  pins: Pins
}
let switches: Switch[] = []

/** Shows the switch: pins the old default's rows that name no wallet to it (`pinDefaultRows`), so no balance moves. */
function applySwitch(s: Switch, d: Data): Partial<Data> {
  if (s.newId === s.oldId) {
    // Moves nothing now, but a replay may have it move the default (JJ-47): it keeps the rows it
    // would pin then, still with no wallet, so that replay can pin them.
    if (s.oldId) {
      pinDefaultRows(d.transactions, s.oldId).forEach((t, i) => {
        const was = d.transactions[i]
        if (t.account_id !== was.account_id) s.pins.from.set(t.id, null)
        if (t.to_account_id !== was.to_account_id) s.pins.to.set(t.id, null)
      })
    }
    switches.push(s)
    return {}
  }
  const pinned = s.oldId ? pinDefaultRows(d.transactions, s.oldId) : d.transactions
  pinned.forEach((t, i) => {
    const was = d.transactions[i]
    if (t.account_id !== was.account_id) s.pins.from.set(t.id, t.account_id!)
    if (t.to_account_id !== was.to_account_id) s.pins.to.set(t.id, t.to_account_id!)
  })
  // A switch before it that keeps one of these rows sees it pinned now.
  for (const o of switches) {
    for (const [id, wallet] of s.pins.from) if (o.pins.from.has(id)) o.pins.from.set(id, wallet)
    for (const [id, wallet] of s.pins.to) if (o.pins.to.has(id)) o.pins.to.set(id, wallet)
  }
  switches.push(s)
  const flags = (a: Account): Account =>
    a.id === s.newId ? { ...a, is_default: true, show_in_chat: true } : a.id === s.oldId ? { ...a, is_default: false } : a
  return { accounts: d.accounts.map(flags), transactions: pinned }
}

/**
 * Called once the server has answered `s` and its default is `serverDefault`, when that is not what
 * the store shows: on a failed save, or archive_wallet picking another wallet. Replays the switches
 * still waiting from there the way the server will run them, so the store ends with the server's one
 * default and every row pinned as the server will pin it. `waiting`: rows the store pinned that the
 * server has not; the next switch that moves the default pins them, or none does and they go back to
 * no wallet. A row changed since it was pinned is left alone.
 */
function resettle(s: Switch, serverDefault: string | undefined, waiting: Pins, d: Data, shownId?: string): Partial<Data> {
  const at = switches.indexOf(s)
  if (at < 0) return {}
  const later = switches.slice(at + 1)
  switches = later
  // Each row: the value the store shows, and the wallet it ends with. The server pins a row once,
  // by the first switch that moves the default while it names no wallet, so the first one wins.
  const from = new Map<string, [string | null, string | null]>()
  const to = new Map<string, [string | null, string | null]>()
  const unclaimed = (pins: Pins): Pins => ({
    from: new Map([...pins.from].filter(([id]) => !from.has(id))),
    to: new Map([...pins.to].filter(([id]) => !to.has(id))),
  })
  const merged = (a: Pins, b: Pins): Pins => ({ from: new Map([...a.from, ...b.from]), to: new Map([...a.to, ...b.to]) })
  const claim = (pins: Pins, wallet: string | null): Pins => {
    for (const [id, was] of pins.from) from.set(id, [was, wallet])
    for (const [id, was] of pins.to) to.set(id, [was, wallet])
    return { from: new Map([...pins.from.keys()].map((id) => [id, wallet])), to: new Map([...pins.to.keys()].map((id) => [id, wallet])) }
  }
  // The switches whose wallet the store shows in the chat now, before the replay.
  const showing = new Set([s, ...later].filter((o) => o.newId !== o.oldId))
  let current = serverDefault
  let pending = unclaimed(waiting)
  const held: Switch[] = []
  for (const o of later) {
    pending = merged(pending, unclaimed(o.pins))
    const moves = o.archive ? o.archive === current : o.target !== current
    if (moves) {
      // From no default there is nothing to pin: the rows go back to no wallet.
      const pinned = claim(pending, current ?? null)
      o.pins = current ? pinned : noPins()
      pending = noPins()
    } else {
      o.pins = pending
      held.push(o)
    }
    o.oldId = current
    if (moves) current = o.target
    o.newId = current
  }
  claim(pending, null)
  // A switch that moves nothing keeps its rows with the wallet they end with, here or at a later switch.
  for (const o of held) {
    o.pins = {
      from: new Map([...o.pins.from.keys()].map((id) => [id, from.get(id)![1]])),
      to: new Map([...o.pins.to.keys()].map((id) => [id, to.get(id)![1]])),
    }
  }
  // show_in_chat (JJ-47). Each switch keeps its wallet's value from before it, as the server will
  // have it: the value from before the first of them for that wallet, or true once one of them
  // moves the default there (set_default_wallet shows it). A wallet that becomes the default in the
  // replay is shown; one shown by a switch that no longer moves it gets its value back. A wallet no
  // switch has shown keeps whatever the store has, e.g. after a delete that moved nothing.
  const before = new Map<string, boolean>()
  if (shownId) before.set(shownId, true)
  const shown = new Map<string, boolean>()
  for (const o of [s, ...later]) {
    if (before.has(o.target)) o.shown = before.get(o.target)!
    else before.set(o.target, o.shown)
    const moves = o !== s && o.newId !== o.oldId
    if (moves) before.set(o.target, true)
    if (moves || showing.has(o)) shown.set(o.target, true)
  }
  for (const id of shown.keys()) shown.set(id, before.get(id)!)
  if (shownId) shown.set(shownId, true)
  const pinnedTo = <V extends string | null | undefined>(map: Map<string, [string | null, string | null]>, id: string, value: V) => {
    const p = map.get(id)
    return p && p[0] === value ? p[1] : value
  }
  return {
    accounts: d.accounts.map((a) => {
      const is_default = a.id === current
      const show = shown.get(a.id)
      return a.is_default === is_default && (show === undefined || a.show_in_chat === show)
        ? a
        : { ...a, is_default, ...(show !== undefined && { show_in_chat: show }) }
    }),
    transactions: d.transactions.map((t) => {
      const account_id = pinnedTo(from, t.id, t.account_id)
      const to_account_id = pinnedTo(to, t.id, t.to_account_id)
      return account_id === t.account_id && to_account_id === t.to_account_id ? t : { ...t, account_id, to_account_id }
    }),
  }
}

/** The switch is saved as planned: nothing left to take back. */
function settled(s: Switch) {
  const at = switches.indexOf(s)
  if (at >= 0) switches = switches.slice(at + 1)
}

/** The user who made the switch has signed out (JJ-47): the store holds another user's data now. */
const userChanged = (s: Switch) => useData.getState().user?.id !== s.userId

/**
 * Saves the switch. When the user changes before the save fails, `commit` takes nothing back: that
 * user's switches waiting are dropped, and the new user's are kept.
 */
async function saveSwitch<T>(s: Switch, save: () => Promise<T>) {
  try {
    return await save()
  } catch (err) {
    if (userChanged(s)) switches = switches.filter((o) => o.userId !== s.userId)
    throw err
  }
}

/** The chat keeps null for the default wallet, so a wallet picked that becomes the default is forgotten. */
export function forgetPickedDefault(id: string) {
  if (useUi.getState().chatWalletId === id) useUi.setState({ chatWalletId: null })
  if (loadPickedWallet() === id) savePickedWallet(null)
}

/**
 * JJ-38: makes the wallet the default ("บัญชีหลัก"), keeping every balance and the total as they
 * were, and shows it in "จ่ายจาก". The one way to change the default; see `set_default_wallet`.
 */
export function setDefaultWallet(id: string) {
  const { accounts, user } = useData.getState()
  const wallet = findWallet(accounts, id)
  if (!wallet) {
    showToast(find(accounts, id) ? 'ตั้งเป็นบัญชีหลักไม่ได้' : 'ไม่พบกระเป๋านี้ อาจถูกลบไปแล้ว')
    return Promise.resolve(false)
  }
  if (wallet.is_default) return Promise.resolve(true)
  const old = accounts.find((a) => a.is_default)
  const s: Switch = { userId: user?.id, target: id, oldId: old?.id, newId: id, shown: wallet.show_in_chat, pins: noPins() }
  return commit(
    (d) => applySwitch(s, d),
    (d) => resettle(s, s.oldId, s.pins, d),
    async () => {
      await saveSwitch(s, () => accountService.setDefaultWallet(id))
      settled(s)
    },
  ).then((saved) => {
    if (saved) forgetPickedDefault(id)
    return saved
  })
}

/**
 * Deletes a wallet by hiding it. Nothing recorded in it is touched, so every other balance, the
 * monthly summary and its name in the history stay as they are. The default wallet first moves to
 * `nextDefaultWallet` (JJ-38), its rows that name no wallet pinned to it, all in one save.
 * Every delete goes through archive_wallet (JJ-47): a switch still waiting may make this wallet the
 * default there after all, so the server decides and the store follows the default it returns.
 */
export function archiveWallet(id: string) {
  const { accounts, user } = useData.getState()
  const wallet = findWallet(accounts, id)
  if (!wallet) return Promise.resolve(false)
  // Checked here too, not only by the disabled button: another tab may have deleted the others.
  if (isLastWallet(accounts, id)) {
    showToast('ต้องมีอย่างน้อยหนึ่งบัญชี')
    return Promise.resolve(false)
  }
  const archived_at = new Date().toISOString()
  const old = accounts.find((a) => a.is_default)
  const next = nextDefaultWallet(accounts, id)!
  const newId = wallet.is_default ? next.id : old?.id
  const s: Switch = { userId: user?.id, archive: id, target: next.id, oldId: old?.id, newId, shown: next.show_in_chat, pins: noPins() }
  let newDefault: string | undefined
  let stale = false
  const saving = commit(
    (d) => {
      const switched = applySwitch(s, d)
      return { ...switched, accounts: patched(switched.accounts ?? d.accounts, id, { archived_at }) }
    },
    (d) => {
      const back = { ...d, accounts: patched(d.accounts, id, { archived_at: null }) }
      return { accounts: back.accounts, ...resettle(s, s.oldId, s.pins, back) }
    },
    async () => {
      const moved = await saveSwitch(s, () => accountService.archiveWallet(id, archived_at))
      // Signed out meanwhile: the store holds the next user's wallets, which this must not touch.
      if (userChanged(s)) return settled(s)
      // JJ-48: no new default although the store moved it: the wallet was gone already (P0002),
      // deleted on another device, which moved the default and pinned the rows itself, maybe to
      // another wallet than the one shown. The store takes the server's wallets and rows instead.
      if (moved === null && s.newId !== s.oldId) {
        stale = true
        return settled(s)
      }
      newDefault = moved ?? (s.newId !== s.oldId ? s.newId : undefined)
      // The server picks the next default itself: follow it if it picked another wallet, e.g. one
      // whose delete failed after this was shown. Rows stay pinned to the old default, as there.
      if (!moved || moved === s.newId) return settled(s)
      useData.setState((d) => resettle(s, moved, noPins(), d, moved))
    },
  )
  return saving.then(async (saved) => {
    if (saved && stale) newDefault = await reloadWallets(s.userId)
    if (saved && newDefault) forgetPickedDefault(newDefault)
    return saved
  })
}

/**
 * JJ-48: the store's default and pins are a guess the server did not follow. Once every save waiting
 * has answered, loads the wallets and rows from the server in their place; tried again if something
 * changed meanwhile, kept as shown when offline or signed out. Returns the server's default.
 */
async function reloadWallets(userId: string | undefined) {
  for (let tries = 0; tries < 3; tries++) {
    while (pending) await lastSave
    const before = version
    try {
      const [accounts, transactions] = await Promise.all([accountService.listAccounts(), transactionService.listTransactions()])
      if (useData.getState().user?.id !== userId) return undefined
      if (before !== version || pending) continue
      useData.setState({ accounts, transactions })
      return accounts.find((a) => a.is_default)?.id
    } catch {
      return undefined
    }
  }
  return undefined
}

/** The wallet last picked, kept on this device for each user so the chat starts with it after a reload. */
const pickedKey = (userId: string) => `jodjai:chat-wallet:${userId}`
/** Kept for every user of the device before it was kept for each user; removed when a user's is read. */
const OLD_PICKED_KEY = 'jodjai:chat-wallet'

export function loadPickedWallet(): string | null {
  const user = useData.getState().user?.id
  if (!user) return null
  try {
    localStorage.removeItem(OLD_PICKED_KEY)
    return localStorage.getItem(pickedKey(user))
  } catch {
    return null
  }
}

export function savePickedWallet(id: string | null) {
  const user = useData.getState().user?.id
  if (!user) return
  try {
    if (id) localStorage.setItem(pickedKey(user), id)
    else localStorage.removeItem(pickedKey(user))
  } catch {
    // Private mode: it is only kept until the page is reloaded.
  }
}
