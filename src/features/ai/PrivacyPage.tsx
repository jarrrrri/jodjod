import type { ReactNode } from 'react'
import { Page } from '../../components/ui/Page'

// Fill these in before letting other people use the app.
const CONTROLLER = '[ชื่อผู้ดูแลข้อมูล]'
const CONTACT = '[อีเมลติดต่อ]'

export function PrivacyPage() {
  return (
    <Page title="นโยบายความเป็นส่วนตัว">
      <div className="flex flex-col gap-4 rounded-[20px] border border-slate-200 bg-white p-4 text-[13px] leading-relaxed text-slate-700">
        <p className="text-xs text-muted">ปรับปรุงล่าสุด 21 ธันวาคม 2569</p>
        <Section title="ผู้ดูแลข้อมูล">
          <p>
            {CONTROLLER} ติดต่อได้ที่ {CONTACT}
          </p>
        </Section>
        <Section title="ข้อมูลที่แอปเก็บ">
          <p>ชื่อและอีเมลที่ใช้เข้าสู่ระบบ รายการรายรับรายจ่าย ข้อมูลบัตรที่คุณกรอก (ชื่อบัตร เลข 4 ตัวท้าย วงเงิน ยอด) รายการผ่อน subscription หมวดหมู่ และคำตอบเรื่องความยินยอมใช้ AI</p>
          <p>ใช้เพื่อแสดงและคำนวณข้อมูลให้คุณเท่านั้น เก็บไว้ในฐานข้อมูลของ Supabase ซึ่งตั้งค่าให้แต่ละบัญชีเปิดดูผ่านแอปได้เฉพาะข้อมูลของตัวเอง</p>
        </Section>
        <Section title="รูปสลิป">
          <p>อ่านในเครื่องของคุณ แอปไม่ส่งรูปออกไปและไม่เก็บรูปไว้</p>
        </Section>
        <Section title="การใช้ AI (เฉพาะเมื่อคุณยินยอม)">
          <p>เมื่อคุณพูด หรือพิมพ์ข้อความที่ระบบจับยอดหรือหมวดจากคำที่รู้จักเองไม่ได้ แอปจะส่งสิ่งต่อไปนี้ผ่านเซิร์ฟเวอร์ของแอปไปยัง Gemini API ของ Google เพื่อแยกรายการ ยอดเงิน และหมวด</p>
          <ul className="list-disc pl-5">
            <li>เสียงที่พูด หรือข้อความที่พิมพ์นั้น</li>
            <li>ชื่อหมวดและคำจับหมวดที่คุณสร้างเอง</li>
          </ul>
          <p>แอปไม่แนบชื่อ อีเมล ข้อมูลบัตร หรือรายการเก่าของคุณไปด้วย และไม่เก็บไฟล์เสียง เก็บเฉพาะข้อความที่ถอดได้ไว้กับรายการ</p>
          <p>แอปใช้ Gemini API แบบไม่เสียค่าใช้จ่าย ตามเงื่อนไขของ Google ข้อมูลที่ส่งอาจถูกนำไปพัฒนาผลิตภัณฑ์ อาจมีเจ้าหน้าที่อ่าน และอาจประมวลผลนอกประเทศไทย จึงไม่ควรพิมพ์หรือพูดข้อมูลส่วนตัว ข้อมูลอ่อนไหว หรือความลับ</p>
          <p>
            อ่านเพิ่มที่{' '}
            <a href="https://ai.google.dev/gemini-api/terms" target="_blank" rel="noreferrer" className="font-semibold text-indigo-700 underline">
              เงื่อนไข Gemini API
            </a>
          </p>
          <p>ส่วนนี้สำหรับผู้มีอายุ 18 ปีขึ้นไป และไม่เปิดให้ผู้ใช้ในเขตเศรษฐกิจยุโรป สหราชอาณาจักร และสวิตเซอร์แลนด์</p>
        </Section>
        <Section title="การถอนความยินยอม">
          <p>กดปุ่ม AI ในช่องพิมพ์ หรือเมนูบัญชี แล้วเลือกถอนความยินยอม แอปจะหยุดส่งข้อมูลให้ AI ตั้งแต่รายการถัดไป และยังใช้โหมดพิมพ์ได้ครบ ข้อมูลที่ส่งไปแล้วเป็นไปตามเงื่อนไขของ Google</p>
        </Section>
        <Section title="สิทธิของคุณ">
          <p>คุณแก้ไขหรือลบรายการได้ในแอป และขอสำเนา ขอให้แก้ไข หรือขอให้ลบข้อมูลทั้งบัญชีได้ที่ {CONTACT} รวมถึงร้องเรียนต่อสำนักงานคณะกรรมการคุ้มครองข้อมูลส่วนบุคคลได้</p>
          <p>ข้อมูลจะเก็บไว้จนกว่าคุณจะลบ หรือขอให้ลบบัญชี</p>
        </Section>
      </div>
    </Page>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-1.5">
      <h2 className="text-sm font-bold text-slate-900">{title}</h2>
      {children}
    </section>
  )
}
