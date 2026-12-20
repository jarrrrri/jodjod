import { ChevronLeft } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { ErrorNote, Field } from '../../components/ui/controls'
import { isDemo } from '../../lib/supabase'
import { authErrorText, sendPasswordReset, setNewPassword, signInWithEmail, signInWithGoogle, signOut, signUpWithEmail } from '../../services/authService'

type Screen = 'welcome' | 'login' | 'signup' | 'forgot'

export function AuthScreens() {
  const [screen, setScreen] = useState<Screen>('welcome')
  switch (screen) {
    case 'welcome':
      return <Welcome go={setScreen} />
    case 'login':
      return <Login go={setScreen} />
    case 'signup':
      return <Signup go={setScreen} />
    case 'forgot':
      return <Forgot go={setScreen} />
  }
}

type Go = (screen: Screen) => void

/** Runs an auth request with a busy flag and a Thai error message. */
function useAuthAction() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError('')
    try {
      await action()
    } catch (err) {
      console.error('auth failed', err)
      setError(authErrorText(err))
    } finally {
      setBusy(false)
    }
  }
  return { busy, error, setError, run }
}

export function Logo() {
  return (
    <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true">
      <rect width="40" height="40" rx="12" fill="#4F46E5" />
      <path d="M11 13a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3h-7l-5 4v-4a3 3 0 0 1-3-3z" fill="#FFF" />
      <path d="M16 16h8M16 20h5" stroke="#4F46E5" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  )
}

function GoogleButton({ label, onClick, disabled }: { label: string; onClick: () => void; disabled: boolean }) {
  return (
    <button type="button" disabled={disabled} onClick={onClick} className="flex h-[52px] w-full items-center justify-center gap-2.5 rounded-[14px] bg-slate-900 text-[15px] font-semibold text-white disabled:opacity-60">
      <span aria-hidden="true" className="grid size-[26px] place-items-center rounded-full bg-white text-sm font-bold text-slate-900">
        G
      </span>
      {label}
    </button>
  )
}

function Divider() {
  return (
    <div className="flex items-center gap-3 text-xs text-muted">
      <span className="h-px flex-1 bg-slate-200" />
      หรือใช้อีเมล
      <span className="h-px flex-1 bg-slate-200" />
    </div>
  )
}

function Page({ title, subtitle, onBack, children }: { title: string; subtitle: string; onBack?: () => void; children: ReactNode }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto bg-page px-6 pt-4 pb-6">
      {onBack && (
        <button aria-label="ย้อนกลับ" onClick={onBack} className="-ml-2.5 grid size-11 shrink-0 place-items-center rounded-xl">
          <ChevronLeft size={22} />
        </button>
      )}
      <div className="flex flex-col gap-1.5">
        <h1 className="text-[26px] font-bold">{title}</h1>
        <p className="text-sm leading-relaxed text-slate-600">{subtitle}</p>
      </div>
      {children}
    </div>
  )
}

const primary = 'h-[50px] w-full rounded-[14px] bg-indigo-600 text-[15px] font-semibold text-white disabled:opacity-60'
const switchLink = 'mt-auto h-11 text-sm text-slate-700'

function Welcome({ go }: { go: Go }) {
  const { busy, error, run } = useAuthAction()
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto bg-page px-6 pt-7 pb-6">
      <div className="flex items-center gap-2.5">
        <Logo />
        <span className="text-xl font-bold">จดจ่าย</span>
      </div>
      <div aria-hidden="true" className="flex flex-col gap-2.5 rounded-3xl border border-slate-200 bg-white px-4 py-[18px] shadow-[0_8px_24px_rgba(15,23,42,0.06)]">
        <span className="self-end rounded-2xl rounded-br bg-indigo-600 px-3.5 py-2 text-sm text-white">บุฟเฟต์ 699</span>
        <div className="flex w-[236px] flex-col gap-2 rounded-2xl rounded-tl border border-slate-200 px-3 py-2.5">
          <span className="text-[11px] font-semibold text-emerald-700">บันทึกรายการแล้ว · จัดหมวดอัตโนมัติ</span>
          <div className="flex items-center justify-between">
            <span className="flex flex-col items-start gap-1">
              <span className="text-sm font-semibold">บุฟเฟต์</span>
              <span className="rounded-full bg-amber-100 px-2 text-[10px] font-semibold text-amber-700">อาหาร</span>
            </span>
            <span className="text-[15px] font-bold">฿699</span>
          </div>
          <span className="rounded-lg bg-violet-50 px-2 py-1 text-[11px] text-violet-800">บวกเข้ายอดหนี้บัตร KTC Platinum แล้ว</span>
        </div>
        <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold">
          <span className="flex items-center gap-1.5 rounded-full border-[1.5px] border-slate-200 px-2.5 py-1 text-slate-700">
            <span className="size-[7px] rounded-full bg-emerald-500" />
            โอน/เงินสด
          </span>
          <span className="flex items-center gap-1.5 rounded-full border-[1.5px] border-indigo-500 bg-indigo-50 px-2.5 py-1 text-indigo-800">
            <span className="h-[9px] w-3.5 rounded-[2px] bg-indigo-800" />
            KTC Platinum
          </span>
          <span className="rounded-full bg-rose-50 px-2.5 py-1.5 text-rose-700">บิลครบในอีก 3 วัน</span>
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <h1 className="text-[28px] leading-tight font-bold">แค่พิมพ์ ก็จดรายจ่ายได้</h1>
        <p className="text-[15px] leading-relaxed text-slate-600">เลือกบัตรที่จ่ายได้ในแตะเดียว ดูหนี้บัตรทุกใบ และรู้ว่าควรปิดใบไหนก่อน</p>
      </div>
      <div className="mt-auto flex flex-col gap-2.5">
        {isDemo && (
          <p className="rounded-xl bg-amber-50 px-3 py-2.5 text-[13px] leading-relaxed text-amber-800">
            โหมดทดลอง: ยังไม่ได้ต่อ Supabase กดปุ่มไหนก็เข้าได้เลย ข้อมูลเก็บในเครื่องนี้เท่านั้น
          </p>
        )}
        {error && <ErrorNote>{error}</ErrorNote>}
        <GoogleButton label="สมัครด้วยบัญชี Google" disabled={busy} onClick={() => void run(signInWithGoogle)} />
        <button onClick={() => go('signup')} className="h-12 rounded-[14px] border border-slate-300 bg-white text-[15px] font-semibold">
          สมัครด้วยอีเมล
        </button>
        <button onClick={() => go('login')} className="h-11 text-sm text-slate-700">
          มีบัญชีอยู่แล้ว? <span className="font-bold text-indigo-700">เข้าสู่ระบบ</span>
        </button>
      </div>
    </div>
  )
}

function Login({ go }: { go: Go }) {
  const { busy, error, setError, run } = useAuthAction()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  function submit(e: FormEvent) {
    e.preventDefault()
    if (!email.trim() || !password) return setError('กรอกอีเมลและรหัสผ่านก่อน')
    void run(() => signInWithEmail(email.trim(), password))
  }
  return (
    <Page title="เข้าสู่ระบบ" subtitle="ยินดีต้อนรับกลับ เข้าด้วยบัญชีที่เคยสมัครไว้" onBack={() => go('welcome')}>
      <GoogleButton label="เข้าสู่ระบบด้วย Google" disabled={busy} onClick={() => void run(signInWithGoogle)} />
      <Divider />
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        <Field label="อีเมล" type="email" autoComplete="email" placeholder="you@example.com" value={email} onValue={setEmail} />
        <Field label="รหัสผ่าน" type="password" autoComplete="current-password" value={password} onValue={setPassword} />
        <button type="button" onClick={() => go('forgot')} className="h-8 self-end text-[13px] font-semibold text-indigo-700">
          ลืมรหัสผ่าน?
        </button>
        {error && <ErrorNote>{error}</ErrorNote>}
        <button disabled={busy} className={primary}>
          เข้าสู่ระบบ
        </button>
      </form>
      <button onClick={() => go('signup')} className={switchLink}>
        ยังไม่มีบัญชี? <span className="font-bold text-indigo-700">สมัครสมาชิก</span>
      </button>
    </Page>
  )
}

function Signup({ go }: { go: Go }) {
  const { busy, error, setError, run } = useAuthAction()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [sent, setSent] = useState(false)
  if (sent) return <CheckEmail email={email} text="เปิดลิงก์ในอีเมลเพื่อยืนยันบัญชี แล้วเริ่มใช้งานได้เลย" go={go} />
  function submit(e: FormEvent) {
    e.preventDefault()
    if (!name.trim() || !email.trim()) return setError('กรอกชื่อและอีเมลก่อน')
    if (password.length < 8) return setError('รหัสผ่านต้องยาวอย่างน้อย 8 ตัวอักษร')
    void run(async () => setSent(await signUpWithEmail(name.trim(), email.trim(), password)))
  }
  return (
    <Page title="สร้างบัญชีใหม่" subtitle="แนะนำให้สมัครด้วย Google ไม่ต้องตั้งรหัสผ่านใหม่ เสร็จในไม่กี่วินาที" onBack={() => go('welcome')}>
      <div className="relative">
        <span className="absolute -top-2.5 right-3 z-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800">แนะนำ</span>
        <GoogleButton label="สมัครด้วยบัญชี Google" disabled={busy} onClick={() => void run(signInWithGoogle)} />
      </div>
      <Divider />
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        <Field label="ชื่อที่ใช้แสดง" autoComplete="name" placeholder="เช่น J" value={name} onValue={setName} />
        <Field label="อีเมล" type="email" autoComplete="email" placeholder="you@example.com" value={email} onValue={setEmail} />
        <Field label="ตั้งรหัสผ่าน" type="password" autoComplete="new-password" placeholder="อย่างน้อย 8 ตัวอักษร" value={password} onValue={setPassword} />
        {error && <ErrorNote>{error}</ErrorNote>}
        <button disabled={busy} className="h-[50px] rounded-[14px] border border-slate-300 bg-white text-[15px] font-semibold disabled:opacity-60">
          สมัครด้วยอีเมล
        </button>
      </form>
      <button onClick={() => go('login')} className={switchLink}>
        มีบัญชีอยู่แล้ว? <span className="font-bold text-indigo-700">เข้าสู่ระบบ</span>
      </button>
    </Page>
  )
}

function Forgot({ go }: { go: Go }) {
  const { busy, error, setError, run } = useAuthAction()
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  if (sent) return <CheckEmail email={email} text="ถ้าอีเมลนี้มีบัญชีอยู่ จะได้รับลิงก์ตั้งรหัสผ่านใหม่ เปิดลิงก์ในเบราว์เซอร์เดียวกับที่ใช้ตอนนี้" go={go} />
  function submit(e: FormEvent) {
    e.preventDefault()
    if (!email.trim()) return setError('กรอกอีเมลก่อน')
    void run(async () => {
      await sendPasswordReset(email.trim())
      setSent(true)
    })
  }
  return (
    <Page title="ลืมรหัสผ่าน" subtitle="กรอกอีเมลที่ใช้สมัคร เราจะส่งลิงก์สำหรับตั้งรหัสผ่านใหม่ให้" onBack={() => go('login')}>
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        <Field label="อีเมล" type="email" autoComplete="email" placeholder="you@example.com" value={email} onValue={setEmail} />
        {error && <ErrorNote>{error}</ErrorNote>}
        <button disabled={busy} className={primary}>
          ส่งลิงก์
        </button>
      </form>
    </Page>
  )
}

function CheckEmail({ email, text, go }: { email: string; text: string; go: Go }) {
  return (
    <Page title="ตรวจอีเมลของคุณ" subtitle={`${email} · ${text}`}>
      <button onClick={() => go('login')} className={primary}>
        กลับไปหน้าเข้าสู่ระบบ
      </button>
    </Page>
  )
}

/** Shown after opening the link from a password reset email. */
export function NewPassword({ onDone }: { onDone: () => void }) {
  const { busy, error, setError, run } = useAuthAction()
  const [password, setPassword] = useState('')
  function submit(e: FormEvent) {
    e.preventDefault()
    if (password.length < 8) return setError('รหัสผ่านต้องยาวอย่างน้อย 8 ตัวอักษร')
    void run(async () => {
      await setNewPassword(password)
      onDone()
    })
  }
  return (
    <Page title="ตั้งรหัสผ่านใหม่" subtitle="ใช้รหัสนี้ในการเข้าสู่ระบบครั้งต่อไป">
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        <Field label="รหัสผ่านใหม่" type="password" autoComplete="new-password" placeholder="อย่างน้อย 8 ตัวอักษร" value={password} onValue={setPassword} />
        {error && <ErrorNote>{error}</ErrorNote>}
        <button disabled={busy} className={primary}>
          บันทึกรหัสผ่าน
        </button>
      </form>
      <button
        className={switchLink}
        onClick={() =>
          void run(async () => {
            await signOut()
            onDone()
          })
        }
      >
        ยกเลิกและออกจากระบบ
      </button>
    </Page>
  )
}
