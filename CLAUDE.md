# จดจ่าย

React (Vite) + TypeScript + Tailwind + Zustand + Supabase · `npm test` · `npm run lint` · `npm run build`

- push ขึ้น `main` = deploy ขึ้น GitHub Pages ทันที ห้าม commit หรือ push ขึ้น main โดยตรง ทุกงานไปทาง PR
- ห้ามใส่ข้อมูลจริงจาก statement หรือสลิป (ชื่อ เลขบัตร ที่อยู่) ลงในโค้ด เทส หรือ commit

## ทำงานหลาย session พร้อมกัน

1 session = 1 worktree = 1 branch = 1 งาน

- ก่อนแก้ไฟล์ ให้เช็กว่าอยู่ใน worktree ของตัวเอง (`git worktree list`, `git branch --show-current`) ถ้ายังอยู่ที่ checkout หลักบน main ให้สร้าง worktree ใหม่ก่อน อย่าแก้ไฟล์ใน checkout หลัก
- ห้าม `git switch` หรือ `git checkout` ไป branch อื่นใน worktree ที่ไม่ใช่ของตัวเอง
- ชื่อ branch: `fix/...` สำหรับแก้บัค, `feat/...` สำหรับฟีเจอร์ใหม่, `test/...` สำหรับเพิ่มเทสอย่างเดียว
- อย่าแก้ไฟล์เดียวกับงานอื่นที่ยังไม่ merge ถ้าจำเป็นต้องแก้ ให้บอกผู้ใช้ก่อน

## Migration (supabase/migrations)

- ห้ามแก้ไฟล์ migration ที่ merge เข้า main แล้ว ให้สร้างไฟล์ใหม่เสมอ
- ก่อนตั้งเลข ให้ `git fetch` แล้วดูเลขสูงสุดทั้งใน main และ branch อื่นที่ยังเปิดอยู่ (`git ls-tree -r --name-only origin/<branch> supabase/migrations`) แล้วใช้เลขถัดไป เพื่อไม่ให้สอง session ใช้เลขเดียวกัน
- ทุกไฟล์ต้องมี begin/commit และใช้ if not exists, เปิด RLS และมี policy ทุกตารางใหม่

## ทีม agent (.claude/agents)

- `bug-fixer` แก้บัค · `feature-dev` ฟีเจอร์ใหม่ · `tester` เขียนและรันเทส · `reviewer` รีวิว อ่านอย่างเดียว
- ลำดับปกติ: bug-fixer หรือ feature-dev → tester → reviewer → เปิด PR
