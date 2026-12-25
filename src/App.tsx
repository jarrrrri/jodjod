import { CalendarDays, MessageSquare, Target, Wallet } from 'lucide-react'
import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import { ConfirmDialog } from './components/ui/ConfirmDialog'
import { ConsentSheet } from './features/ai/ConsentSheet'
import { AccountSheet } from './features/auth/Account'
import { AccountDeleted, DeleteAccountDialog } from './features/auth/DeleteAccount'
import { AuthScreens, Logo, NewPassword } from './features/auth/AuthScreens'
import { CardDeleteDialog, CardLinkedPage } from './features/cards-and-debt/CardDeleteSheets'
import { BankUpdateSheet } from './features/cards-and-debt/BankUpdateSheet'
import { CardForm } from './features/cards-and-debt/CardForm'
import { AccountForm } from './features/accounts/AccountForm'
import { TransferSheet } from './features/accounts/TransferSheet'
import { AddDebtSheet, LoanForm } from './features/loans/LoanSheets'
import { LoanPaySheetFor } from './features/loans/LoanPaySheet'
import { CardsTab } from './features/cards-and-debt/CardsTab'
import { CardInstallmentsPage, CardSubscriptionsPage } from './features/cards-and-debt/CardItemPages'
import { InstallmentForm, InstallmentSheet } from './features/cards-and-debt/InstallmentSheets'
import { PaySheet } from './features/cards-and-debt/PaySheet'
import { SortSheet } from './features/cards-and-debt/SortSheet'
import { WalletSortSheet } from './features/wallets/WalletSortSheet'
import { CategoryForm } from './features/categories/CategoryForm'
import { ChatTab } from './features/chat-logger/ChatTab'
import { LeftToSpendSheet } from './features/chat-logger/LeftToSpendSheet'
import { PinSheet } from './features/chat-logger/PinSheet'
import { TransactionForm } from './features/chat-logger/TransactionForm'
import { DaySheet } from './features/monthly-summary/DaySheet'
import { SummaryTab } from './features/monthly-summary/SummaryTab'
import { GoalsTab } from './features/goals/GoalsTab'
import { SubscriptionForm } from './features/subscriptions/SubscriptionForm'
import { WalletDeleteSheet } from './features/wallets/WalletDeleteSheet'
import { WalletDetail } from './features/wallets/WalletDetail'
import { WalletFlowSheet } from './features/wallets/WalletFlowSheet'
import { WalletForm } from './features/wallets/WalletForm'
import { aiConsent } from './lib/consent'
import { aiAvailable } from './lib/aiAvailable'
import { onAuthChange, signOut, type AuthUser } from './services/authService'
import { refresh, startSession, useCardViews, useData } from './store/data'
import { closeSheet, hideToast, showToast, listenToBack, selectTab, useUi, watchToday, type Sheet, type Tab } from './store/ui'

export default function App() {
  // undefined while the saved login is being restored.
  const [user, setUser] = useState<AuthUser | null | undefined>(undefined)
  const [recovering, setRecovering] = useState(false)
  const deletedEmail = useUi((s) => s.deletedEmail)
  useEffect(
    () =>
      onAuthChange((next, isRecovery) => {
        setUser(next)
        if (isRecovery) setRecovering(true)
      }),
    [],
  )
  useEffect(() => {
    if (user !== undefined) void startSession(user)
  }, [user])

  return (
    <div className="relative mx-auto flex h-dvh max-w-[480px] flex-col overflow-hidden bg-page pt-[env(safe-area-inset-top)]">
      {deletedEmail !== null ? <AccountDeleted email={deletedEmail} /> : user === undefined ? <Splash /> : !user ? <AuthScreens /> : recovering ? <NewPassword onDone={() => setRecovering(false)} /> : <Main user={user} />}
      <Toast />
    </div>
  )
}

const AttachSheet = lazy(() => import('./features/statement-import/AttachSheet').then((m) => ({ default: m.AttachSheet })))
const BankStatementPage = lazy(() => import('./features/statement-import/BankStatementPage').then((m) => ({ default: m.BankStatementPage })))
const StatementPage = lazy(() => import('./features/statement-import/StatementPage').then((m) => ({ default: m.StatementPage })))
const PrivacyPage = lazy(() => import('./features/ai/PrivacyPage').then((m) => ({ default: m.PrivacyPage })))
const CategoriesPage = lazy(() => import('./features/categories/CategoriesPage').then((m) => ({ default: m.CategoriesPage })))
const SubscriptionsPage = lazy(() => import('./features/subscriptions/SubscriptionsPage').then((m) => ({ default: m.SubscriptionsPage })))

function Splash() {
  return (
    <div role="status" className="m-auto flex flex-col items-center gap-3 text-sm text-muted">
      <Logo />
      กำลังโหลด…
    </div>
  )
}

// A lazy chunk that fails to load (offline before first visit, or stale after a deploy)
// closes its sheet with a toast instead of blanking the app.
class ChunkGuard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch() {
    closeSheet()
    showToast('โหลดหน้านี้ไม่ได้ ลองใหม่เมื่อออนไลน์')
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

function SheetSpinner() {
  return (
    <div role="status" aria-label="กำลังโหลด" className="fixed inset-0 z-50 flex items-center justify-center bg-page/60">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-muted border-t-transparent" />
    </div>
  )
}

function Toast() {
  const toast = useUi((s) => s.toast)
  const action = useUi((s) => s.toastAction)
  return (
    <div role="status" className="pointer-events-none absolute inset-x-4 top-[max(16px,env(safe-area-inset-top))] z-60 flex justify-center">
      {toast && (
        <span className="flex items-center gap-3 rounded-xl bg-slate-900 px-4 py-2.5 text-center text-[13px] font-medium text-white shadow-lg">
          {toast}
          {action && (
            <button
              onClick={() => {
                hideToast()
                action.run()
              }}
              className="pointer-events-auto -my-1.5 h-9 shrink-0 rounded-lg px-2 font-bold text-indigo-300"
            >
              {action.label}
            </button>
          )}
        </span>
      )}
    </div>
  )
}

const TABS: { id: Tab; label: string; icon: typeof Wallet }[] = [
  { id: 'chat', label: 'แชทจดบันทึก', icon: MessageSquare },
  { id: 'summary', label: 'สรุปรายเดือน', icon: CalendarDays },
  { id: 'cards', label: 'บัญชีของฉัน', icon: Wallet },
  { id: 'goals', label: 'เป้าหมาย', icon: Target },
]

function Main({ user }: { user: AuthUser }) {
  const status = useData((s) => s.status)
  const { tab, sheets, today, walletDetailId } = useUi()
  const askConsent = useData((s) => aiAvailable && aiConsent(s.profile) === 'ask')

  useEffect(() => {
    const stops = [listenToBack(), watchToday()]
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeSheet()
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('keydown', onKey)
    return () => {
      for (const stop of stops) stop()
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('keydown', onKey)
    }
  }, [])

  // A new day may bring recurring items to record. Does nothing while the first load is running.
  useEffect(() => void refresh(), [today])

  if (status === 'error') {
    return (
      <div className="m-auto flex max-w-72 flex-col items-center gap-3 text-center text-sm text-slate-600">
        <p>โหลดข้อมูลไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วลองใหม่</p>
        <button onClick={() => void startSession(user)} className="h-11 rounded-xl bg-indigo-600 px-5 font-semibold text-white">
          ลองใหม่
        </button>
        <button onClick={() => void signOut().catch(() => {})} className="h-11 px-4 font-semibold text-slate-700">
          ออกจากระบบ
        </button>
      </div>
    )
  }
  if (status !== 'ready') return <Splash />

  return (
    <>
      <main className="flex min-h-0 flex-1 flex-col" inert={sheets.length > 0 || askConsent}>
        {tab === 'chat' && <ChatTab />}
        {tab === 'summary' && <SummaryTab />}
        {tab === 'goals' && <GoalsTab />}
        {tab === 'cards' && (walletDetailId ? <WalletDetail walletId={walletDetailId} /> : <CardsTab />)}
        <nav aria-label="เมนูหลัก" className="grid shrink-0 grid-cols-4 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)]">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button key={id} aria-current={tab === id ? 'page' : undefined} onClick={() => selectTab(id)} className={`flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-semibold ${tab === id ? 'text-indigo-600' : 'text-slate-500'}`}>
              <Icon size={22} />
              {label}
            </button>
          ))}
        </nav>
      </main>
      {askConsent && (
        <div inert={sheets.length > 0}>
          <ConsentSheet first />
        </div>
      )}
      {sheets.map((sheet, i) => (
        <div key={i} inert={i < sheets.length - 1}>
          <ChunkGuard>
            <Suspense fallback={<SheetSpinner />}>
              <SheetView sheet={sheet} />
            </Suspense>
          </ChunkGuard>
        </div>
      ))}
    </>
  )
}

function SheetView({ sheet }: { sheet: Sheet }) {
  const categories = useData((s) => s.categories)
  const accounts = useData((s) => s.accounts)
  const cards = useCardViews()
  const card = 'cardId' in sheet ? cards.find((c) => c.id === sheet.cardId) : undefined
  const installments = cards.flatMap((c) => c.installments.map((item) => ({ card: c, item })))
  switch (sheet.kind) {
    case 'account':
      return <AccountSheet />
    case 'deleteAccount':
      return <DeleteAccountDialog />
    case 'pins':
      return <PinSheet />
    case 'cardForm':
      return <CardForm card={card} />
    case 'bankUpdate':
      return card && <BankUpdateSheet card={card} isNew={sheet.isNew} />
    case 'cardDelete':
      return card && <CardDeleteDialog card={card} />
    case 'cardLinked':
      return card && <CardLinkedPage card={card} view={sheet.view} />
    case 'installments':
      return card && <CardInstallmentsPage card={card} />
    case 'cardSubs':
      return card && <CardSubscriptionsPage card={card} />
    case 'sortCards':
      return <SortSheet />
    case 'sortWallets':
      return <WalletSortSheet />
    case 'day':
      return <DaySheet date={sheet.date} />
    case 'tx':
      return <TransactionForm tx={sheet.tx} slip={sheet.slip} date={sheet.date} cardId={sheet.cardId} />
    case 'pay':
      return card && <PaySheet card={card} />
    case 'installment': {
      const found = installments.find((x) => x.item.id === sheet.id)
      return found && <InstallmentSheet {...found} />
    }
    case 'installmentForm':
      return card && <InstallmentForm card={card} item={card.installments.find((i) => i.id === sheet.id)} />
    case 'subscriptions':
      return <SubscriptionsPage />
    case 'subscriptionForm':
      return <SubscriptionForm cardId={sheet.cardId} id={sheet.id} type={sheet.type} draft={sheet.draft} />
    case 'accountForm':
      return <AccountForm id={sheet.id} type={sheet.type} />
    case 'transfer': {
      const account = accounts.find((a) => a.id === sheet.accountId)
      return account && <TransferSheet account={account} direction={sheet.direction} />
    }
    case 'walletFlow':
      return <WalletFlowSheet walletId={sheet.walletId} mode={sheet.mode} amount={sheet.amount} toId={sheet.toId} />
    case 'walletDelete':
      return <WalletDeleteSheet walletId={sheet.walletId} />
    case 'walletForm':
      return <WalletForm id={sheet.id} onAdded={sheet.onAdded} />
    case 'addDebt':
      return <AddDebtSheet />
    case 'loanForm':
      return <LoanForm id={sheet.id} />
    case 'loanPay':
      return <LoanPaySheetFor id={sheet.id} extra={sheet.extra} />
    case 'consent':
      return <ConsentSheet />
    case 'privacy':
      return <PrivacyPage />
    case 'categories':
      return <CategoriesPage />
    case 'categoryForm':
      return <CategoryForm category={categories.find((c) => c.id === sheet.id)} type={sheet.type} onCreated={sheet.onCreated} />
    case 'attach':
      return <AttachSheet />
    case 'statement':
      return <StatementPage />
    case 'bankStatement':
      return <BankStatementPage walletId={sheet.walletId} />
    case 'confirm':
      return <ConfirmDialog sheet={sheet} />
    case 'leftToSpend':
      return <LeftToSpendSheet />
  }
}
