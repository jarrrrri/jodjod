# จดจ่าย — จดรายรับรายจ่ายแบบแชท พร้อมจัดการหนี้บัตรเครดิต

React (Vite) + TypeScript + Tailwind + Supabase

```bash
npm install
npm run dev      # http://localhost:5173
npm test
npm run build
```

ถ้ายังไม่ได้ใส่ key ของ Supabase แอปจะเปิดเป็นโหมดทดลอง เก็บข้อมูลในเบราว์เซอร์เครื่องนั้น

## ต่อ Supabase

1. สร้างโปรเจกต์ที่ [supabase.com](https://supabase.com) แล้ววาง `supabase/migrations/0001_init.sql` ทั้งไฟล์ใน SQL Editor กด Run ครั้งเดียว แล้วทำแบบเดียวกันกับ `0002_subscription_billing.sql`, `0003_cash_subscriptions.sql`, `0004_subscription_cycles_card_order.sql` และ `0005_ai_consent_categories.sql` ตามลำดับ
2. Project Settings → API Keys: คัดลอก Project URL กับ anon / publishable key (อย่าใช้ `service_role` / secret key)
   - ในเครื่อง: คัดลอก `.env.example` เป็น `.env.local` แล้วใส่ค่า
   - GitHub Pages: repo → Settings → Secrets and variables → Actions เพิ่ม (แท็บ Secrets หรือ Variables ก็ได้) `VITE_SUPABASE_URL` และ `VITE_SUPABASE_ANON_KEY`
3. Authentication → URL Configuration
   - Site URL: `https://jarrrrri.github.io/jodjod/`
   - Redirect URLs: เพิ่ม URL ด้านบน และ `http://localhost:5173/`
4. Google login: สร้าง OAuth client แบบ Web application ใน Google Cloud Console ใส่ Authorized redirect URI เป็น `https://<project-ref>.supabase.co/auth/v1/callback` แล้วนำ Client ID กับ Secret ไปใส่ที่ Supabase → Authentication → Providers → Google
5. ถ้าจะให้คนอื่นสมัครด้วยอีเมลหรือใช้ลืมรหัสผ่าน ต้องตั้ง SMTP ของตัวเองใน Supabase ตัวส่งอีเมลที่แถมมามีไว้ทดสอบเท่านั้น

## AI (Gemini)

ผู้ใช้ที่ยินยอมจะได้ AI แยกรายการ จัดหมวด และพูดแทนพิมพ์ คนที่ไม่ยินยอม หรือตอนที่ AI ใช้ไม่ได้ แอปใช้ `multiParser.ts` แทน

แอปไม่เรียก Gemini จากเบราว์เซอร์ แต่เรียกผ่าน Edge Function `ai-parse` ซึ่งตรวจการเข้าสู่ระบบและความยินยอมในฐานข้อมูลก่อนทุกครั้ง **อย่าตั้งชื่อ key ขึ้นต้นด้วย `VITE_`** เพราะจะติดไปกับหน้าเว็บ

```bash
npx supabase login
npx supabase secrets set GEMINI_API_KEY=... --remote=<project-ref>
npx supabase functions deploy ai-parse --use-api --remote=<project-ref>
```

- แบบฟรีของ Gemini: Google นำข้อมูลไปพัฒนาบริการและอาจมีคนอ่าน ใช้ได้เฉพาะผู้ใช้อายุ 18 ปีขึ้นไป และห้ามเปิดให้ผู้ใช้ใน EEA/UK/สวิตเซอร์แลนด์ ถ้าจะเปิดให้คนทั่วไปใช้ควรเปลี่ยนเป็นแบบเสียเงิน
- ก่อนให้คนอื่นใช้ ใส่ชื่อผู้ดูแลและอีเมลใน `src/features/ai/PrivacyPage.tsx`
- ถ้าเปลี่ยนข้อมูลที่ส่งหรือผู้รับ ให้แก้ข้อความใน `ConsentSheet.tsx` และเพิ่ม `CONSENT_VERSION` ทั้งใน `src/lib/consent.ts` และ `supabase/functions/ai-parse/index.ts` แอปจะขอความยินยอมใหม่

## ลบบัญชี

ผู้ใช้ลบบัญชีเองได้จากรูปโปรไฟล์ แอปเรียก Edge Function `delete-account` ซึ่งลบได้เฉพาะเจ้าของ token ข้อมูลทุกตารางหายตามด้วย `on delete cascade` **ต้อง deploy function ก่อน deploy เว็บ** ไม่อย่างนั้นปุ่มลบจะใช้ไม่ได้

```bash
npx supabase functions deploy delete-account --use-api --remote=<project-ref>
```

ไม่ต้องตั้ง secret เอง Supabase ใส่ `SUPABASE_URL` และ `SUPABASE_SERVICE_ROLE_KEY` ให้ทุก function อยู่แล้ว ห้ามนำ service role key มาใส่ในโค้ดเว็บหรือตั้งชื่อขึ้นต้นด้วย `VITE_`

## โครงสร้าง

- `src/lib/multiParser.ts` แยกข้อความแชทเป็นรายการและเดาหมวด
- `src/lib/categories.ts` หมวดของแอปและหมวดที่ผู้ใช้สร้าง ลบหมวดแล้วรายการกลับไปอยู่ “อื่นๆ” หรือ “รายรับ”
- `src/features/ai/` หน้าขอความยินยอม นโยบายความเป็นส่วนตัว และการอัดเสียง
- `supabase/functions/ai-parse/` ส่งข้อความหรือเสียงให้ Gemini
- `supabase/functions/delete-account/` ลบบัญชีของผู้เรียกและข้อมูลทั้งหมด
- `src/features/qr-slip-scanner/` อ่านสลิปจากรูปในเครื่องผู้ใช้: ยอด วันที่ ผู้รับจาก OCR (tesseract.js) และเลขอ้างอิงจาก QR ไว้เตือนสลิปซ้ำ รูปไม่ถูกส่งออกหรือเก็บไว้ แต่ครั้งแรกต้องต่อเน็ตเพื่อโหลดข้อมูลภาษา
- `src/lib/calculators.ts` สูตรทั้งหมด: เงินสด ยอดบัตร งวดผ่อน สรุปเดือน ลำดับปิดหนี้
- `src/lib/subscriptions.ts` สร้างรายจ่ายของ subscription เมื่อถึงวันตัดเงิน (ตรวจตอนเปิดแอป)
- `src/lib/db.ts` อ่านเขียน Supabase (หรือ localStorage ในโหมดทดลอง)
- `src/services/` คำสั่งข้อมูลแยกตามตาราง
- `src/store/` state กลาง แก้แล้วทุกแท็บคำนวณใหม่ทันที
- `src/features/` หน้าจอแยกตามฟีเจอร์

ยอดบัตร สถานะจ่ายแล้ว และงวดผ่อน คำนวณจากตาราง `transactions` เสมอ การยกเลิกการชำระจึงเป็นแค่การลบรายการนั้น
