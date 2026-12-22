# จดจ่าย

React (Vite) + TypeScript + Tailwind + Zustand + Supabase · `npm test` · `npm run lint` · `npm run build`

- push ขึ้น `main` = deploy ขึ้น GitHub Pages ทันที ห้าม commit หรือ push ขึ้น main โดยตรง ทุกงานไปทาง PR
- ห้ามใส่ข้อมูลจริงจาก statement หรือสลิป (ชื่อ เลขบัตร ที่อยู่) ลงในโค้ด เทส หรือ commit

## ทำงานหลาย session พร้อมกัน

1 session = 1 worktree = 1 branch = 1 งาน

- ก่อนแก้ไฟล์ ให้เช็กว่าอยู่ใน worktree ของตัวเอง (`git worktree list`, `git branch --show-current`) ถ้ายังอยู่ที่ checkout หลักบน main ให้สร้าง worktree ใหม่ก่อน อย่าแก้ไฟล์ใน checkout หลัก
- ห้าม `git switch` หรือ `git checkout` ไป branch อื่นใน worktree ที่ไม่ใช่ของตัวเอง
- ชื่อ branch: `fix/...` สำหรับแก้บัค, `feat/...` สำหรับฟีเจอร์ใหม่, `test/...` สำหรับเพิ่มเทสอย่างเดียว, `docs/...` สำหรับ requirement และ backlog
- อย่าแก้ไฟล์เดียวกับงานอื่นที่ยังไม่ merge ถ้าจำเป็นต้องแก้ ให้บอกผู้ใช้ก่อน

## Migration (supabase/migrations)

- ห้ามแก้ไฟล์ migration ที่ merge เข้า main แล้ว ให้สร้างไฟล์ใหม่เสมอ
- ก่อนตั้งเลข ให้ `git fetch` แล้วดูเลขสูงสุดทั้งใน main และ branch อื่นที่ยังเปิดอยู่ (`git ls-tree -r --name-only origin/<branch> supabase/migrations`) แล้วใช้เลขถัดไป เพื่อไม่ให้สอง session ใช้เลขเดียวกัน
- ทุกไฟล์ต้องมี begin/commit และใช้ if not exists, เปิด RLS และมี policy ทุกตารางใหม่
- ทุกตารางใหม่ที่เก็บข้อมูลผู้ใช้ ต้องมี `user_id ... references auth.users on delete cascade` เพื่อให้การลบบัญชีลบข้อมูลครบ

## บอร์ดทีม: อัปเดตทุกครั้งที่ทำงาน

ทุก session และทุก agent เขียนลงไฟล์เดียวกัน คือ `.claude/team-board.md` ใน checkout หลัก ไฟล์นี้ไม่เข้า git ทุก worktree หาไฟล์เจอด้วย

```bash
BOARD="$(git rev-parse --path-format=absolute --git-common-dir)/../.claude/team-board.md"
```

ต้องอัปเดตเมื่อ
1. **ก่อนเริ่มงาน:** อ่านบอร์ดก่อน ดูว่ามีใครกำลังแก้ไฟล์เดียวกันอยู่ไหม แล้วเขียนว่าจะทำอะไร และจะแตะไฟล์หรือส่วนไหน
2. **ทำเสร็จหรือส่งต่อ:** เขียนว่าทำอะไรไป แก้ไฟล์ไหน ผลเทสเป็นยังไง และส่งต่อให้ใคร
3. **ติดปัญหา:** เขียนว่าติดอะไร และรอใคร

วิธีเขียน
- ต่อท้ายไฟล์ด้วย `cat >> "$BOARD" <<'EOF'` เท่านั้น ห้ามใช้ Edit หรือ Write เขียนทับทั้งไฟล์ เพราะหลาย session อาจเขียนพร้อมกัน
- ห้ามแก้หรือลบรายการของคนอื่น
- เขียนสั้น ๆ เป็นภาษาไทย และไม่ใส่ข้อมูลจริงจาก statement หรือสลิป
- เวลาใช้ `date '+%Y-%m-%d %H:%M'`

รูปแบบ
```
## 2026-12-21 17:05 · bug-fixer · fix/slip-amount
สถานะ: เริ่ม | เสร็จ | ส่งต่อ | ติดปัญหา
งาน: ยอดในสลิป ttb อ่านผิดเมื่อมีจุลภาค
ไฟล์: src/lib/multiParser.ts, src/lib/multiParser.test.ts
migration: ไม่มี
เทส: npm test ผ่าน 142/142
ส่งต่อ: tester ตรวจเคสยอดเกิน 1 ล้าน
```

ตอนเปิด PR ให้สรุปรายการในบอร์ดของ branch นั้นไว้ใน description ของ PR ด้วย

## ทีม agent (.claude/agents)

- `ba` เขียน requirement และ ticket ใน `docs/BACKLOG.md` ไม่แก้โค้ด · `bug-fixer` แก้บัค · `feature-dev` ฟีเจอร์ใหม่ · `tester` เขียนและรันเทส · `reviewer` รีวิว อ่านอย่างเดียว
- ถามสถานะงานทั้งหมด: พิมพ์ `/pm` (skill ใน `.claude/skills/pm` ทำงานใน session หลัก ไล่ถาม session ที่ไม่ได้อัปเดตบอร์ดได้ อ่านอย่างเดียว)
- ลำดับปกติ: (ba ถ้างานยังไม่มี ticket หรือยังไม่ชัด) → bug-fixer หรือ feature-dev → tester → reviewer → เปิด PR
- ทุกตัวต้องอัปเดตบอร์ดทีมตอนเริ่ม ตอนเสร็จหรือส่งต่อ และตอนติดปัญหา

## ประหยัด token

- `docs/BACKLOG.md` ห้ามอ่านทั้งไฟล์ อ่านแค่ตาราง "สถานะรวม" กับ ticket ที่ทำ (`grep -n '^### JJ-'` แล้ว `sed -n` เฉพาะช่วง) ticket ที่เสร็จแล้วอยู่ใน `docs/BACKLOG-DONE.md`
- agent ทุกตัวใช้ sonnet เป็นค่าเริ่มต้น ส่ง `model: "opus"` ตอนเรียก Agent เฉพาะงาน L, งานที่แตะเงินหรือการคำนวณ (`src/lib/calculators.ts`, parser statement), migration, RLS หรือ auth
- งาน S ที่แตะไม่เกิน 2 ไฟล์ และไม่ใช่เรื่องในข้อบน: session หลักทำเอง แล้วรัน `npm test` กับ `npm run lint` ไม่ต้องเปิด agent ทีละตัวจนครบสาย
- junior-dev (qwen ในเครื่อง ไม่เสีย token): ตอนรับ ticket ให้แยกงานย่อยที่โค้ดจะยาวกว่าคำสั่งราว 3 เท่าขึ้นไป (ส่วนใหญ่คือเทสของฟังก์ชันล้วน ลิสต์คงที่ mapping) และไม่แตะไฟล์ต้องห้าม ส่ง `npm run junior -- "งาน" <ไฟล์:บรรทัด-บรรทัด>` แล้วรีวิวแค่ `git diff` งานแก้ 1–3 บรรทัดให้ทำเองเลย เพราะคำสั่งยาวพอ ๆ กับโค้ด ถ้าได้ `FAIL` ให้ทำเองทันที ห้ามส่งซ้ำ ไม่ต้องมีขั้นตอนหรือ agent แยกไว้แบ่งงาน รายละเอียดอยู่ใน `docs/JUNIOR.md`
