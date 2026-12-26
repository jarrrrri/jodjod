# Backlog จดจ่าย — งานที่เหลือจากดีไซน์

> สำหรับ agent ทุกตัว: อย่าอ่านไฟล์นี้ทั้งไฟล์ อ่านแค่ตาราง "สถานะรวม" กับ ticket ของงานตัวเอง (`grep -n '^### JJ-' docs/BACKLOG.md` แล้ว `sed -n` เฉพาะช่วงนั้น) ticket ที่เสร็จแล้วอยู่ใน `docs/BACKLOG-DONE.md`
> ตรวจล่าสุด 22 ธ.ค. 2569 เทียบ ticket กับโค้ดบน `main` (ถึง PR #22) และ PR ที่ยังเปิด (#23–#29) ดูตาราง "สถานะรวม" ด้านล่าง
> ตรวจดีไซน์ครั้งแรก 21 ธ.ค. 2569 (Claude Design: canvas "จดจ่าย") การตรวจทำโดยค้นในโค้ด ยังไม่ได้รันแอปไล่ทุกหน้าจอ ถ้าเจอว่าข้อไหนในตาราง "เสร็จแล้ว" ยังไม่ครบ ให้เปิด ticket ใหม่ด้านล่าง

ดีไซน์: https://claude.ai/artifact/SDwz7kXqgrEoqxyKRemBGQ (เลขหน้าจอ เช่น `5j` คือชื่ออาร์ตบอร์ดบนแคนวาส)

**บทบาท:** session ของ PO เขียน requirement และดีไซน์เท่านั้น ไม่แก้โค้ดแอป งานโค้ดทั้งหมดเป็นของ agent ทีมพัฒนาตาม ticket ในไฟล์นี้ ถ้า requirement ไม่ชัด ให้เขียนคำถามไว้ใต้ ticket นั้นแล้วตั้งสถานะ "รอ PO ตอบ" อย่าเดาเอง

## วิธีรับงาน

1. เลือก ticket ที่สถานะเป็น `พร้อมทำ` และไม่มีอะไรมาบล็อก
2. ทำตาม `CLAUDE.md`: 1 ticket = 1 worktree = 1 branch ตั้งชื่อ branch ตามช่อง "Branch" ของ ticket
3. ลำดับ: `feature-dev` หรือ `bug-fixer` → `tester` → `reviewer` → เปิด PR ใส่เลข ticket ในชื่อ PR เช่น `JJ-01: ...`
4. Definition of Done ทุก ticket:
   - ผ่านเกณฑ์รับงาน (Acceptance criteria) ครบทุกข้อ
   - `npm test`, `npm run lint`, `npm run build` ผ่าน
   - มีเทสสำหรับสูตรคำนวณหรือ logic ใหม่ใน `src/lib/`
   - migration ใหม่ (ถ้ามี) ทำตามกฎใน `CLAUDE.md`
   - ไม่มีข้อมูลจริงจาก statement หรือสลิปในโค้ด เทส หรือ commit
   - Don't edit this file in a code PR. `/merge` updates the "สถานะรวม" table and moves the ticket to `docs/BACKLOG-DONE.md` after merging

---

## สถานะรวม (ณ 26 ธ.ค. 69)

| Ticket | เรื่อง | สถานะ |
|---|---|---|
| JJ-01 | ช่วยคำนวณยอดต่องวดจากดอกเบี้ย % ในฟอร์มผ่อน (ฉบับเล็ก) | เสร็จ (PR #252) ขึ้น prod แล้ว |
| JJ-02 | ช่องใบเสร็จ "เร็วๆ นี้" | เสร็จ (PR #22) |
| JJ-03 | รวมสินเชื่อในลำดับปิดหนี้ | เสร็จ (PR #59) ขึ้น prod แล้ว |
| JJ-04 | อ่านยอดจากรูปใบเสร็จ | เฟส 2 · รอดีไซน์ |
| JJ-05 | ลบข้อความในแชท | เสร็จ (PR #225) ขึ้น prod แล้ว |
| JJ-06 | แท็บสุขภาพการเงิน | **พักไว้ (PO 26 ธ.ค.)** |
| JJ-07 | นำเข้า Statement CardX | เสร็จ (PR #31) |
| JJ-08 | นำเข้า Statement กรุงศรี | เสร็จ (PR #32) |
| JJ-09 | หน้าแนบไฟล์: สลิปขึ้นบน | เสร็จ (PR #37) |
| JJ-10 | เตือนจดซ้ำ | **พักไว้ (PO 26 ธ.ค.)** |
| JJ-11 | แนะนำรายการที่จดบ่อยตอนพิมพ์ | **พร้อมทำ (ดีไซน์เสร็จ 26 ธ.ค., แก้เป็น tooltip)** · `feature-dev` · ดีไซน์ 1i / 1j / 1k บน Design canvas · ขนาด M |
| JJ-12 | Tutorial ครั้งแรก แตะตามจุด 4 ขั้น | **พักไว้ (PO 26 ธ.ค.)** · เดิม: รอ enhance · priority ต่ำ · ยังไม่ต้องทำ · รอ PO ตอบ 6 ข้อ · ดีไซน์ `T0`–`T5` |
| JJ-13 | ข้อมูลกระเป๋าเงิน + migration 0009 | เสร็จ (PR #24) ขึ้น prod แล้ว · `0009_wallets.sql` รันแล้ว |
| JJ-14 ถึง JJ-18 | หน้ากระเป๋าเงิน, รายละเอียด, ชีตเงินเข้าออก, เพิ่มกระเป๋า, แชทจ่ายจากกระเป๋า | เสร็จ (PR #25–#29) ขึ้น prod แล้ว |
| JJ-19 | แก้ชื่อที่แสดง | เสร็จ (PR #33) ขึ้น prod แล้ว |
| JJ-20 | ยกเลิกบัญชีและลบข้อมูล | เสร็จ (PR #34) ขึ้น prod แล้ว |
| JJ-21 | นำเข้า Statement: เพิ่มหรืออัปเดตรายการผ่อน และเสนอเพิ่มบัตรที่ไม่มีในแอป | เสร็จ (PR #61) ขึ้น prod แล้ว · `0011_installment_statement_ref.sql` รันแล้ว · ยังไม่ได้ลองนำเข้าไฟล์จริงในเบราว์เซอร์ |
| JJ-22 | แชท: เอายอดเงินออกจากชิป "จ่ายจาก" | เสร็จ (PR #35) ขึ้น prod แล้ว · change request ของ JJ-18 |
| JJ-23 | แก้ไขกระเป๋า | เสร็จ (PR #36) ขึ้น prod แล้ว · ดีไซน์ `W2` |
| JJ-24 | ลบกระเป๋า | เสร็จ (PR #38) ขึ้น prod แล้ว · `0010_archive_wallets.sql` รันแล้ว · ดีไซน์ `W2` |
| JJ-25 | หน้ากระเป๋าเงิน: เอายอดรวมที่หัวกลุ่มออก | เสร็จ (commit ea96421) · change request ของ JJ-14 |
| JJ-26 | ฟอร์มแก้ไข/เพิ่มรายการ: เลือกกระเป๋าได้ | เสร็จ (PR #39) ขึ้น prod แล้ว |
| JJ-27 | เปิดแอปแล้วโหลดช้า: วัดก่อนแล้วค่อยแก้ | เปิดไว้ ยังไม่ต้องทำ · รอ PO สั่งเริ่ม |
| JJ-28 | บัค: ฟอร์มรายการโอนระหว่างกระเป๋าเขียนผิด | เสร็จ (PR #39) ขึ้น prod แล้ว |
| JJ-29 | บัค: ย้อนกลับไปโผล่หน้ากระเป๋าอีกใบหลังโหลดหน้าใหม่ | เสร็จ (PR #57) ขึ้น prod แล้ว · ยังไม่ได้ลอง Google login / ลิงก์ตั้งรหัสใหม่ในเบราว์เซอร์ (โค้ดไม่แตะ URL) |
| JJ-33 | บัค: แก้รายการเดิมสองครั้งติดกัน แล้วหน้าจอกลับไปเป็นค่าเก่า | เสร็จ (PR #44) ขึ้น prod แล้ว |
| JJ-34 | บัค: ฟอร์มรายการ เมื่อกระเป๋าหรือบัตรถูกลบขณะเปิดค้างไว้ และชื่อบัตรยาวล้นชิป | เสร็จ (PR #53) ขึ้น prod แล้ว |
| JJ-36 | ลบบัตรได้ แม้เป็นบัตรใบสุดท้าย | เสร็จ (PR #91) ขึ้น prod แล้ว · ยังไม่ได้ลองลบจนเหลือ 0 ใบในแอปจริง · regression CD-5, CD-6 ยังไม่มี e2e spec |
| JJ-37 | กระเป๋าเงินต้องเหลืออย่างน้อยหนึ่งใบ: ปุ่มลบ disable พร้อมคำอธิบาย (enhancement ของ JJ-24) | เสร็จ (PR #71) ขึ้น prod แล้ว · enhancement ของ JJ-24 |
| JJ-38 | สลับบัญชีหลักโดยยอดไม่เพี้ยน + ลบบัญชีหลักได้ (change request ของ JJ-24) | เสร็จ (PR #75) ขึ้น prod แล้ว · `0012_switch_default_wallet.sql` รันแล้ว · ฝาก/ถอนคงชนิดเดิม ผูก `to_account_id` (PO ยืนยัน) · follow-up เล็ก 3 ข้อจาก reviewer เปิดเป็น JJ-48 แล้ว (รอ PO สั่งเริ่ม) |
| JJ-47 | JJ-38 follow-ups: pins ตกตอน replay, sign-out ระหว่างบันทึก, ลบกระเป๋าไม่ผ่าน `archive_wallet` | เสร็จ (PR #81) ขึ้น prod แล้ว · แก้บัคที่ tester/reviewer เจอเพิ่ม (show_in_chat หลัง replay, แถวเพิ่มระหว่างรอ) · follow-up เล็ก 3 ข้อจาก reviewer เปิดเป็น JJ-48 แล้ว (รอ PO สั่งเริ่ม) |
| JJ-39 | ตั้งเป็นบัญชีหลักในฟอร์มกระเป๋า + ป้าย + บัญชีหลักขึ้นก่อน | เสร็จ (PR #83) ขึ้น prod แล้ว · regression WA-8–WA-10 ยังไม่มี e2e spec (อยู่ใน JJ-45b) · ยังไม่ได้ดูหน้าตาในเบราว์เซอร์เทียบ W14 |
| JJ-30 | ฟอร์มบัตร: เพิ่ม CardX เป็นผู้ออกบัตรแยกจาก SCB | **พร้อมทำ (PO สั่งทำ 26 ธ.ค.)** · `feature-dev` · ขนาด S |
| JJ-31 | หน้าแนบไฟล์ตามดีไซน์ใหม่: อ่านและบันทึกสลิปในชีต + เมนูใบเสร็จ / Statement บัญชีธนาคาร (ปิดไว้ก่อน) | เสร็จ (PR #56) ขึ้น prod แล้ว · ส่วนผลอ่านสลิปสะอาดยังไม่ได้ลองในเบราว์เซอร์ |
| JJ-35 | หน้ากระเป๋าเงิน: ไม่กางแถวแรกให้เอง | เสร็จ (PR #69) ขึ้น prod แล้ว · change request ของ JJ-14 |
| JJ-40 | บัค: ปิด "แสดงในปุ่มจ่ายจาก" แล้ว กระเป๋ายังแสดงในแชท | เสร็จ (PR #87) ขึ้น prod แล้ว · ข้อสังเกตจาก reviewer (ยังไม่แก้): กระเป๋าที่เลือกค้างไว้ในเครื่องอื่นจะกลับมาถูกเลือกหลังเปิดสวิตช์คืนแล้วรีโหลด |
| JJ-41 | ชำระบิลบัตร: เลือกได้ว่าจ่ายจากกระเป๋าไหน หรือเงินสด | เสร็จ (PR #63) ขึ้น prod แล้ว |
| JJ-42 | นำเข้า Statement บัญชีธนาคาร 1/3: ตัวอ่าน SCB, KBank (ไทย/อังกฤษ) | เสร็จ (PR #93) ขึ้น prod แล้ว · ยังไม่มีหน้าจอ (JJ-44) · หลายหน้า / เดือนว่าง / SCB อังกฤษ ยังไม่ได้ลองกับไฟล์จริง |
| JJ-43 | นำเข้า Statement บัญชีธนาคาร 2/3: จับคู่กระเป๋า เช็กซ้ำ บันทึก + migration `0013` | เสร็จ (PR #132) ขึ้น prod แล้ว |
| JJ-44 | นำเข้า Statement บัญชีธนาคาร 3/3: หน้าจอจากแชท (B1–B4) และหน้ากระเป๋า (B5) | เสร็จ (PR #133) ขึ้น prod แล้ว |
| JJ-45 | Regression e2e (Playwright) ทั้งแอป + /regression · แยก 45a (เครื่องมือ, skill, กฎ, R1–R5) และ 45b (R6–R12) | เสร็จ (PR #78, #208) ขึ้น prod แล้ว |
| JJ-46 | ช่องกรอกจำนวนเงินทุกช่อง: ใส่ `,` ระหว่างพิมพ์ และเติม `.00` เมื่อออกจากช่อง | **เสร็จบางส่วน** (PR #116) ขึ้น prod แล้ว · เหลือช่องใน `RowEditor` (นำเข้า Statement), ทดสอบบน iPhone จริง และ e2e |
| JJ-48 | JJ-47 reviewer follow-ups: toast ลบหลังเปลี่ยนผู้ใช้, P0002 บนบัญชีหลัก, test sweep ไม่เริ่มจากบัญชีที่แสดงในแชท | เสร็จ (PR #209) ขึ้น prod แล้ว |
| JJ-49 | ประวัติการชำระบัตรในรายละเอียดบัตร: แสดง 2 รายการล่าสุด ที่เหลือซ่อน (enhancement) | เสร็จ (PR #88) ขึ้น prod แล้ว · regression CD-1–CD-4 ยังไม่มี e2e spec · ยังไม่ได้ดูในเบราว์เซอร์เทียบ E1/E2 |
| JJ-50 | รอบบิลจริง 1/6: logic บิลล่าสุด / ยอดรูดรอบนี้ / เหลือใช้ได้ | เสร็จ (PR #97) ขึ้น prod แล้ว · logic อย่างเดียว ยังไม่มีหน้าจอ (JJ-51–55) · follow-up JJ-56, JJ-57 |
| JJ-51 | รอบบิลจริง 2/6: แท็บบัตร + รายละเอียดบัตร (🧾 บิลล่าสุด / 🛒 ยอดรูดรอบนี้) | เสร็จ (PR #101) ขึ้น prod แล้ว · ครบกำหนดที่ผ่านแล้วแสดง "ครบกำหนด" (PO 23 ธ.ค.) · follow-up JJ-58, JJ-59, JJ-60, JJ-62, JJ-63 |
| JJ-52 | รอบบิลจริง 3/6: แชท หัว "เหลือใช้ได้" + ถามจ่ายบิลแล้วหรือยัง | เสร็จ (PR #102) ขึ้น prod แล้ว · เอากระดิ่งแดงออก, เก็บ "คงเหลือใน {กระเป๋า}" (PO 23 ธ.ค.) · follow-up JJ-58 |
| JJ-53 | รอบบิลจริง 4/6: สรุปรายเดือน การ์ดสั้น 3 ช่อง + แถบแยกยอด + ปุ่มสรุปบัตรทุกใบ | เสร็จ (PR #105) ขึ้น prod แล้ว |
| JJ-54 | รอบบิลจริง 5/6: หน้าใหม่ สรุปบัตรทุกใบ | เสร็จ (PR #106) ขึ้น prod แล้ว (deploy รอบแรกล้มจาก GitHub รันใหม่ผ่าน) |
| JJ-55 | รอบบิลจริง 6/6: W1 ยอดเข้า/ออกเดือนนี้ใช้รายการชุดเดียวกับสรุปรายเดือน (เดฟ ไม่มีดีไซน์) | เสร็จ (PR #100) ขึ้น prod แล้ว · ไม่มีบั๊ก เพิ่ม test เทียบ W1 กับสรุปรายเดือน |
| JJ-56 | รอบบิลจริง ต่อเนื่อง: แผนผ่อนที่จดหลังวันตัดรอบไม่ควรเพิ่มงวดในบิลที่ตัดแล้ว | เสร็จ (PR #154) ขึ้น prod แล้ว |
| JJ-57 | รอบบิลจริง ต่อเนื่อง: นำเข้า Statement แล้วบิลยังขึ้น "~" (all-dup / วันที่ตัดรอบเลื่อน) | เสร็จ (PR #160) ขึ้น prod แล้ว |
| JJ-58 | รอบบิลจริง ต่อเนื่อง (บั๊ก): `allocatePayment` แบ่งยอดตามเดือนปฏิทิน ไม่ใช่รอบบิล | เสร็จ (PR #107) ขึ้น prod แล้ว · PO ตัดสิน: จ่ายวันตัดรอบ = จ่ายบิลที่ออกวันนั้น · follow-up อยู่ใน JJ-65–JJ-69 |
| JJ-59 | ลบ `limitUse`/`LimitUse` ที่ไม่ได้ใช้จาก `calculators.ts` | เสร็จ (PR #113) ขึ้น prod แล้ว |
| JJ-60 | e2e specs + page objects: CD-7..16, MS-1..8, AS-1..10 + แก้คำใน CL-2/3/5–8 | เสร็จ (PR #267) |
| JJ-61 | ยอดรวมวงกลมหมวดหมู่ไม่เท่า "ใช้ไป" เมื่อมีผ่อนบัตร | เสร็จ (PR #256) ขึ้น prod แล้ว |
| JJ-62 | หนี้ & แผน และรายการสินเชื่อยังใช้ "คงเหลือ" และยอดตามเดือนปฏิทิน | **พักไว้** · PO 25 ธ.ค.: ยังไม่ต้องทำ · ขนาด M |
| JJ-63 | จ่ายยอดรูดล่วงหน้าจากแท็บบัตรไม่ได้แล้ว | เสร็จ (PR #268) ขึ้น prod แล้ว |
| JJ-64 | กันเหตุจ่ายสินเชื่อด้วยบัตรถูกนับซ้ำในสรุปรายเดือน | **พักไว้ (PO 26 ธ.ค.)** · เดิม: เขียนเตรียมไว้ · ทำเมื่อเส้นทางนี้เปิด · ขนาด S |
| JJ-65 | บั๊ก: `cycleView` ปิดแผนผ่อน A แล้วติ๊กงวดของแผน B ด้วย | เสร็จ (PR #114) ขึ้น prod แล้ว |
| JJ-66 | บั๊ก: เครดิตจ่ายเกินที่ครอบคลุมทั้งบิลไม่ถูกใช้หมดในงวดถัดไป | เสร็จ (PR #207) ขึ้น prod แล้ว |
| JJ-67 | บั๊ก: `editPayment` แก้วันที่/ยอดจ่ายบิลแล้วไม่จัดงวดผ่อนใหม่ | เสร็จ (PR #122) ขึ้น prod แล้ว |
| JJ-68 | เทสต์ `WalletSwitchQueue.test.ts` timeout เป็นบางครั้งตอนรันทั้งชุด | เสร็จ (PR #115) ขึ้น prod แล้ว |
| JJ-69 | ภาพประกอบหน้าล็อกอินยังมีชิปสีกุหลาบ "บิลครบในอีก 3 วัน" | **พักไว้ (PO 26 ธ.ค.)** · เดิม: รอ PO · ขนาด S |
| JJ-70 | แก้ไขรายการ: เปลี่ยนวันที่ได้ | เสร็จ (PR #118) ขึ้น prod แล้ว |
| JJ-71 | บั๊ก: กล่องประวัติชำระบิลในรายละเอียดบัตรสีเขียวอ่อนหายไป กลายเป็นเทา | เสร็จ (PR #119) ขึ้น prod แล้ว |
| JJ-72 | บั๊ก: รายการประจำยังขึ้น "โอน/เงินสด" แทนชื่อบัญชีหลัก | เสร็จ (PR #129) ขึ้น prod แล้ว |
| JJ-73 | รายการประจำ: เลือกกระเป๋าได้ ทั้งรายจ่ายและรายรับ | เสร็จ (PR #166) ขึ้น prod แล้ว |
| JJ-74 | บั๊ก: แก้ยอด/วันที่จ่ายบิลหนึ่งรายการ แล้วรายการจ่ายอื่นของบิลเดียวกันไม่จัดงวดใหม่ | เสร็จ (PR #134) ขึ้น prod แล้ว |
| JJ-75 | บั๊ก: แก้รายการจ่ายเก่าหลังนำเข้า Statement แล้วนับงวดผ่อนซ้ำ | เสร็จ (PR #130) ขึ้น prod แล้ว |
| JJ-76 | บั๊ก: ย้ายรายการ "ผ่อนเดือนนี้แล้ว" ไปรอบที่ติ๊กแล้ว ได้สองงวดในรอบเดียว | **ปิด ไม่ต้องทำ** · superseded by JJ-117 (ปุ่มถูกเอาออก) · พักไว้ (PO 26 ธ.ค.) |
| JJ-77 | บั๊ก: ลบรายการจ่ายบิลหนึ่งรายการ แล้วรายการจ่ายอื่นของบิลเดียวกันไม่จัดงวดใหม่ | เสร็จ (PR #143) ขึ้น prod แล้ว · regression CD-24 ยังไม่มี e2e spec |
| JJ-78 | หน้าสรุปรายเดือน: ลิงก์ "ดูทั้งหมด" | เสร็จ (PR #144) ขึ้น prod แล้ว · PR เดียวกับ JJ-79 |
| JJ-79 | หน้ารายการทั้งหมด: เลือกเดือน แถบสรุป รายการตามวัน | เสร็จ (PR #144) ขึ้น prod แล้ว · regression AT-1..10 ยังไม่มี e2e spec |
| JJ-80 | หน้ารายการทั้งหมด: ชิปกรอง | เสร็จ (PR #148) ขึ้น prod แล้ว |
| JJ-81 | หน้ารายการทั้งหมด: แตะแก้ไข/ลบแล้วกลับมาหน้านี้ | เสร็จ (PR #147) ขึ้น prod แล้ว |
| JJ-82 | ลบบัตร/บัญชีแล้วรายการยังผูกอยู่ (soft delete) แสดงชื่อ "(ลบแล้ว)" | เสร็จ (PR #156) ขึ้น prod แล้ว |
| JJ-83 | Lab เป้าหมาย: ตาราง goals + สูตรคำนวณ (ไม่มี UI) | เสร็จ (PR #161) ขึ้น prod แล้ว |
| JJ-84 | Lab เป้าหมาย: เมนูล่าง "เป้าหมาย" ย้ายหนี้ & แผน + G1, G2 | เสร็จ (PR #167) ขึ้น prod แล้ว |
| JJ-85 | Lab เป้าหมาย: เป้าปลดหนี้ระหว่างทาง G3 | เสร็จ (PR #171) ขึ้น prod แล้ว |
| JJ-86 | Lab เป้าหมาย: เป้าเก็บเงิน S1–S3 | **รอ PO สั่งเริ่ม** · PO ตัดสิน 26 ธ.ค.: ผูกเป้ากับกระเป๋าเก็บเงิน (JJ-138) · ต้องอัปเดตดีไซน์ก่อน · ขนาด M–L · หลัง JJ-84 |
| JJ-87 | Lab เป้าหมาย: การ์ดฉลองในแชท G4 | เสร็จ (PR #211) ขึ้น prod แล้ว · PO 26 ธ.ค.: ให้การ์ดอยู่ต่อ ไม่ถอด ไม่ทำเพิ่ม |
| JJ-88 | เป้าเก็บเงิน: ไม่ขึ้น "ช้ากว่าแผน" ในวันแรก | เสร็จ (PR #165) ขึ้น prod แล้ว |
| JJ-104 | e2e: ให้ SL-1 (อ่านสลิป OCR) รันได้ โดยเสิร์ฟข้อมูล tesseract ในเครื่อง | เสร็จ (PR #213) ขึ้น prod แล้ว |
| JJ-105 | e2e: เปิด AI ใน demo mode เฉพาะตอนเทส เพื่อให้ AI-2 รันได้ | เสร็จ (PR #214) |
| JJ-106 | แก้มูลค่าพอร์ตลงทุนแล้วค่าใหม่ต่อท้ายค่าเก่า (AC-2) | เสร็จ (PR #215) |
| JJ-107 | ชื่อบัญชีหลักใหม่ใน toast หลังลบ ไม่ตรงกับเซิร์ฟเวอร์ (P0002 บนบัญชีหลัก) | เสร็จ (PR #264) ขึ้น prod แล้ว |
| JJ-108 | e2e spec ของ REGRESSION flow WA-6b และ WA-6c | เสร็จ (PR #263) · WA-6b และ WA-6c เป็น `test.fixme` เพราะต้องมี Supabase |
| JJ-109 | e2e specs ของการลบบัตรและบัญชี (SD-1..SD-17) | เสร็จ (PR #280) |
| JJ-89 | เป้าหมาย G1: "หนี้ 0 ก้อน" ทั้งที่ยอดรวม > 0 (นับก้อนกับยอดรวมใช้กฎต่างกัน) | เสร็จ (PR #170) ขึ้น prod แล้ว |
| JJ-90 | รายการ "ลำดับการปิดหนี้ที่แนะนำ" ตกการ์ดที่เครดิตมากกว่าผ่อนคงเหลือ (ไม่ตรงกับยอดรวม) | เสร็จ (PR #177) ขึ้น prod แล้ว |
| JJ-91 | เมนูล่าง: เรียงใหม่ แชท > สรุป > บัญชี > เป้าหมาย | เสร็จ (PR #174) ขึ้น prod แล้ว |
| JJ-92 | เป้าปลดหนี้ G3 ถึงเป้าแล้ว: ปุ่ม "ตั้งเป้าเก็บเงินต่อ" ไปหน้าตั้งเป้าเก็บเงิน S2 | เสร็จ (PR #199) |
| JJ-93 | นำเข้า Statement: เลือกเพิ่มบัตรใหม่ได้หลายใบในครั้งเดียว (UOB เจอ 2 ใบ) | เสร็จ (PR #178) ขึ้น prod แล้ว |
| JJ-94 | ทรัพย์สินสุทธิในหน้าบัญชีของฉันนับหนี้บัตรไม่เหมือนยอดหนี้รวม (หักเครดิตกับผ่อน) | เสร็จ (PR #183) ขึ้น prod แล้ว |
| JJ-95 | เพิ่ม unit test ตรงให้ `newCardSpending` (ตอนนี้ทดสอบทางอ้อมอย่างเดียว) | เสร็จ (PR #202) |
| JJ-96 | หน้ารายการทั้งหมด: จัดชิปกรองให้อยู่กลาง | เสร็จ (PR #185) ขึ้น prod แล้ว |
| JJ-97 | ลบบัตร: pop-up แจ้งว่ารายการที่บันทึกไว้ไม่ถูกลบ มีปุ่ม "ดูรายการที่ผูกกับบัตรนี้" | เสร็จ (PR #196) |
| JJ-98 | หน้ารายการทั้งหมด: ส่วนหัวเป็นแถบพื้นขาวเดียว สรุป 3 คอลัมน์ ตามดีไซน์ | เสร็จ (PR #194) |
| JJ-99 | หน้ารายการทั้งหมด: กลุ่มวันเป็นการ์ดขาวมุมมน + เครื่องหมาย − หน้ารายจ่าย | เสร็จ (PR #198) |
| JJ-100 | หน้ารายการที่ผูกกับบัตร: เลือกหลายรายการแล้วลบทีเดียว | เสร็จ (PR #201) |
| JJ-101 | จัดลำดับบัญชีในหน้า "บัญชีของฉัน" (ปุ่ม "จัดลำดับ" + sheet ลากเรียง) | เสร็จ (PR #204) |
| JJ-102 | Design canvas: ไล่เทียบกับแอป แล้วติดป้ายสถานะทุก frame (live / ไม่ใช้แล้ว / ล้าสมัย / ยังไม่สร้าง) | พร้อมทำ · ต่ำ ทำทีหลังได้ · ขนาด S–M · main session + design skill |
| JJ-103 | ลบหลายรายการที่ผูกบัตรทีเดียว ไม่ติดลิมิต URL (RPC) | รอ enhance · priority ต่ำ · ยังไม่ต้องทำ |
| JJ-117 | ผ่อนเดินตามรอบบิลเอง ไม่ผูกกับการชำระบิล (เอาปุ่ม "ผ่อนเดือนนี้แล้ว" ออก) | เสร็จ (PR #245) ขึ้น prod แล้ว · `0021_installment_paid_as_of.sql` รันแล้ว |
| JJ-118 | นำเข้าสลิปหลายใบจากแกลเลอรีทีเดียว (สูงสุด 10) | เสร็จ (PR #228) |
| JJ-119 | แยก `src/store/data.ts` เป็นโมดูลตามโดเมน (ไม่เปลี่ยนพฤติกรรม) | เสร็จ (PR #278) |
| JJ-120 | จำกัด AI 50 ครั้งต่อคนต่อวัน | เสร็จ (PR #230) ขึ้น prod แล้ว · `0020_ai_usage.sql` รันแล้ว |
| JJ-121 | vitest ไม่รัน worktree อื่น + ล็อก Node 22 | เสร็จ (PR #234) |
| JJ-122 | refresh เฉพาะข้อมูลที่เปลี่ยน | รอ JJ-27 วัดผลก่อน · ขนาด M–L |
| JJ-123 | lazy-load หน้าที่ใช้น้อย | เสร็จ (PR #240) ขึ้น prod แล้ว |
| JJ-124 | แก้ lint warning React Compiler 3 จุด | เสร็จ (PR #239) ขึ้น prod แล้ว |
| JJ-125 | service worker ไม่ลบไฟล์ build เก่า | เสร็จ (PR #241) ขึ้น prod แล้ว |
| JJ-126 | design token: ขนาดตัวอักษร มุมโค้ง ความสูงปุ่ม | รอดีไซน์ · ทำทีละหน้า |
| JJ-127 | คอมโพเนนต์กลาง Button / Card / ListRow | รอดีไซน์ · หลัง JJ-126 |
| JJ-128 | ตัวอักษรเล็กสุด 12px | รอดีไซน์ · หลัง JJ-126 |
| JJ-129 | เปลี่ยนสี hex เป็น token | รอดีไซน์ · ต่ำ |
| JJ-130 | ชีตฝาก/ถอนเงินเก็บ แสดงยอดเงินสดคนละฐานกับ "เหลือใช้ได้" ในแชท | เสร็จ (PR #257) ขึ้น prod แล้ว |
| JJ-131 | งบต่อหมวดหมู่ + เตือนเมื่อใกล้ครบ | รอดีไซน์ / รอ PO สั่งเริ่ม · ขนาด M |
| JJ-132 | วางข้อความ SMS ธนาคารในแชท | รอ PO สั่งเริ่ม · ขนาด M |
| JJ-133 | คิวบันทึกตอนออฟไลน์ | รอ PO สั่งเริ่ม · ขนาด M–L |
| JJ-134 | ส่งออกข้อมูลทั้งหมดเป็น CSV | เสร็จ (PR #261) ขึ้น prod แล้ว |
| JJ-135 | การ์ดสรุปรายสัปดาห์ในแชท | รอดีไซน์ · ขนาด S–M |
| JJ-136 | ข้อเสนอ: JJ-01 เหลือแค่ 0% และ flat | PO ตัดสินใจ 25 ธ.ค.: ถูกแทนที่ด้วย JJ-01 ฉบับเล็ก (PR #217 ปิด) |
| JJ-137 | ข้อเสนอ: ตัด JJ-87 การ์ดฉลอง | **ปิด (PO 26 ธ.ค.)**: ไม่ทำเพิ่ม การ์ดที่ขึ้นแล้วอยู่ต่อ |
| JJ-138 | ข้อเสนอ: JJ-86 เป้าเก็บเงินเป็นเป้าบนกระเป๋าเก็บเงิน | **PO ตัดสินใจแล้ว 26 ธ.ค.: ผูกกับกระเป๋า** |
| JJ-139 | ข้อเสนอ: พัก ticket เก่า + ไม่เพิ่มตัวอ่าน Statement ธนาคารใหม่ | **ปิด (PO 26 ธ.ค.)**: พัก JJ-06/10/12/64/69/76 · หยุดเพิ่มตัวอ่านใหม่ → JJ-155 |
| JJ-141 | แก้ยอดบิลล่าสุดของบัตร + ป้าย "จาก Statement" ให้ตรงจริง | เสร็จ (PR #231) ขึ้น prod แล้ว · migration `0019_card_bill.sql` |
| JJ-142 | จ่ายค่างวดสินเชื่อ: ระบุยอด เลือกกระเป๋า และโปะเพิ่มได้ + จัดแนวปุ่ม | เสร็จ (PR #237) ขึ้น prod แล้ว |
| JJ-151 | บัตรเครดิต: เก็บ "ยอดที่ใช้ไป" แยกจากยอดบิลล่าสุด | เสร็จ (PR #273) ขึ้น prod แล้ว · migration `0022_card_used_anchor.sql` รันแล้ว |
| JJ-152 | บัตรเครดิต: หน้าเดียว "อัปเดตยอดจากแอปธนาคาร" + หน้าวงเงินแบบแอปธนาคาร | เสร็จ (PR #274) ขึ้น prod แล้ว · PO ลองบน iPhone จริงแล้ว ไม่มีปัญหา |
| JJ-143 | แถว "รายการที่ใช้บัตรนี้" ในหน้าบัตร เปิดหน้ารายการที่ผูกบัตร | เสร็จ (PR #238) ขึ้น prod แล้ว |
| JJ-144 | e2e spec ของ CD-34 และ CD-35 (แก้ยอดบิล, สวิตช์งวดผ่อน) | เสร็จ (PR #243) |
| JJ-145 | หน้าบัตร: แถวผ่อนชำระและรายจ่ายประจำเปิดหน้าของตัวเอง แถวที่ยังว่าง (ทั้ง 3 แถว) มีปุ่ม "เพิ่ม" | เสร็จ (PR #258) ขึ้น prod แล้ว |
| JJ-146 | ช่องเงินต่อท้ายยอดเดิมแทนการแทนที่ (เปิด JJ-106 ใหม่) | เสร็จ (PR #249) ขึ้น prod แล้ว |
| JJ-147 | แนบสลิปแล้วหน้าผลสลิปไม่ขึ้น | เสร็จ (PR #248) ขึ้น prod แล้ว |
| JJ-148 | ช่องเงินยังต่อท้ายยอดเดิมใน Chromium จริง (ต่อจาก JJ-146) | เสร็จ (PR #255) ขึ้น prod แล้ว |
| JJ-149 | หน้าบัตร: ปุ่ม "แก้ยอดบิล" ย้ายขึ้นมาบรรทัดเดียวกับหัวข้อ "บิลล่าสุด" | เสร็จ (PR #260) ขึ้น prod แล้ว |
| JJ-150 | วงเงินร่วมในหน้า "อัปเดตยอดจากแอปธนาคาร" และกล่องวงเงิน | เสร็จ (PR #274) ขึ้น prod แล้ว · PO ลองบน iPhone จริงแล้ว ไม่มีปัญหา |
| JJ-153 | แถวสินเชื่อ: ปุ่ม "แก้ยอดที่จ่าย / ยกเลิกการจ่าย" และลูกศร › ที่ทุกแถว | เสร็จ (PR #276) ขึ้น prod แล้ว |
| JJ-155 | ตัวอ่าน Statement ธนาคารอื่นๆ (ธนาคารใหม่) | **พักไว้ (PO 26 ธ.ค.)**: ทำเมื่อมีผู้ใช้ขอธนาคารนั้น |
| JJ-154 | จ่ายบิลบัตร / สินเชื่อ: "จ่ายจาก" ต้องแสดงทุกบัญชี ไม่ใช่แค่ที่เปิดให้แสดงในแชท | พร้อมทำ |
| JJ-156 | Docs: แก้ชื่อสวิตช์ใน flow RW-5 ของ REGRESSION.md ให้ตรงหน้าจอ | พร้อมทำ |
| JJ-157 | Test: e2e spec ของเป้าหมาย (`goals.spec.ts`) | พร้อมทำ |
| JJ-158 | Docs: แปลง 3 section ท้าย REGRESSION.md เป็นตาราง flow | พร้อมทำ |
| JJ-159 | Bug: นำเข้า Statement จาก sheet แนบไฟล์เปิดไม่ได้ (SI-1, SI-2) | พร้อมทำ (ต้องหาสาเหตุก่อน) |
| JJ-160 | Test: แก้ AS-3 และ AS-5 ที่ไม่ตรงกฎแล้ว (test ผิด แอปถูก) | พร้อมทำ |
| JJ-161 | Test: แก้ SD-1, SD-3, SD-5, SD-15, CD-10 ให้ตรงหน้าจอปัจจุบัน | พร้อมทำ |
| JJ-162 | Chore: เตือนชัดเจนเมื่อใช้ Node ต่ำกว่า 22 | พร้อมทำ |
| JJ-163 | Chore: script รอผล CI/PR แทนการ poll `gh pr checks` ของ session | พร้อมทำ |
| JJ-164 | บางครั้งไม่ขึ้นรายการที่จดบ่อย (JJ-11) | รอ investigate (เป็นอีกค่อยดู) · `bug-fixer` · ขนาดยังไม่รู้ |

**ลำดับที่แนะนำจาก review 25 ธ.ค.:** JJ-121 → JJ-117 และ JJ-118 → JJ-120 → JJ-119 (หลัง JJ-117, JJ-118) → ข้อเสนอลดขอบเขต JJ-136–139 (PO ตัดสินใจ) → JJ-126/JJ-127 ทีละหน้า → JJ-134 → JJ-131 → JJ-132

**เรื่อง Statement ถึงไหนแล้ว**
- **เสร็จแล้ว (PR #16):** นำเข้า Statement PDF ของ **ttb และ UOB** อ่านบนเครื่อง เปิดไฟล์ล็อกรหัสได้ ตรวจและแก้รายการก่อนบันทึก ไม่ติ๊กรายการที่น่าจะซ้ำ (รายการประจำ, ผ่อน, ชำระบัตร, เครดิต, เบิกเงินสด, จดไว้แล้ว, นำเข้าไฟล์นี้แล้ว) และปรับยอดรูดบัตรให้ตรงกับใบแจ้งยอด
- **เสร็จแล้ว (PR #31, #32):** CardX (JJ-07) และกรุงศรี (JJ-08) ตรวจกับไฟล์ตัวอย่างจริงแล้วยอดรวมตรง กรุงศรีไม่นำแถวสินเชื่อเข้ามา และยอดซื้อที่แปลงเป็นผ่อนไม่ถูกนับเป็นรายจ่าย
- **เสร็จแล้ว (PR #61):** สร้างหรืออัปเดตรายการผ่อนจากแถวผ่อนใน Statement และเพิ่มบัตรที่ยังไม่มีในแอปจากหน้านำเข้า (JJ-21)

---

## Sprint ถัดไป (เฟส 1)

## Revise: บัญชีของฉัน → กระเป๋าเงิน (ดีไซน์ W1–W9)

ดีไซน์อยู่แถว "Revise: แยกกระเป๋าเงิน — บัญชี / วอลเล็ต / เงินสด, เงินเข้า–เงินออก" บนแคนวาส (`W1` กดเล่นได้ทั้ง flow)

**ภาพรวม:** วันนี้แอปมีเงินสดก้อนเดียว (`payment_method = 'CASH_TRANSFER'`) กับบัญชีออม/ลงทุนที่ฝากถอนจากเงินสด รอบนี้ให้ผู้ใช้แยกเงินเป็นหลายกระเป๋า: บัญชีธนาคาร, e-Wallet, เงินสด, บัญชีเงินเก็บ แต่ละกระเป๋ามียอดคงเหลือของตัวเอง บันทึกเงินเข้า จ่ายออก และโอนระหว่างกระเป๋าได้ ตอนจดในแชทเลือกได้ว่า "จ่ายจาก" กระเป๋าไหน หน้า "บัญชีของฉัน" เปลี่ยนเป็น 3 แท็บ: **กระเป๋าเงิน / บัตร & สินเชื่อ / ลงทุน**

**ลำดับทำงาน (เพื่อไม่ให้แก้ไฟล์ชนกัน)**

| ลำดับ | Ticket | ทำพร้อมกันได้กับ | ไฟล์หลักที่เป็นเจ้าของ |
|---|---|---|---|
| 1 | JJ-13 ข้อมูลกระเป๋าเงิน (migration, type, สูตร, store) | – | migration ใหม่, `types/database.ts`, `lib/wallets.ts` (ใหม่), `store/data.ts`, `store/ui.ts`, services |
| 2 | JJ-14 แท็บใหม่ 3 แท็บ + หน้ารายการกระเป๋า (W1, W8, W9) | JJ-17 | `CardsTab.tsx` (ส่วนหัว), `features/wallets/WalletList.tsx` (ใหม่) |
| 2 | JJ-17 เพิ่มกระเป๋า (W6) | JJ-14 | `features/wallets/WalletForm.tsx` (ใหม่) |
| 3 | JJ-15 รายละเอียดกระเป๋า (W2) | JJ-16 | `features/wallets/WalletDetail.tsx` (ใหม่) |
| 3 | JJ-16 ชีตเงินเข้า / จ่ายออก / โอน (W3–W5) | JJ-15 | `features/wallets/WalletFlowSheet.tsx` (ใหม่) |
| 4 | JJ-18 แชท: เลือก "จ่ายจาก" กระเป๋า (W7) | – | `ChatTab.tsx`, `lib/multiParser.ts` ถ้าจำเป็น |

JJ-13 เพิ่ม sheet/screen ทุกตัวใน `store/ui.ts` ไว้ให้ก่อน (ยังเปิดหน้าว่างได้) ticket อื่นจะได้ไม่ต้องแก้ `store/ui.ts` พร้อมกัน

**การตัดสินใจของ PO** (21 ธ.ค. 69: PO ตอบทั้ง 5 ข้อ "ตามที่แนะนำ" ให้ถือคำแนะนำในแต่ละข้อเป็นคำตอบ)

1. **ประวัติเดิมที่ไม่มีกระเป๋า:** รายการเก่าทั้งหมดที่จ่ายด้วย "โอน/เงินสด" ไม่รู้ว่าออกจากกระเป๋าไหน
   แนะนำ: ทุกบัญชีผู้ใช้ได้กระเป๋าตั้งต้น 1 ใบ ชื่อ "บัญชีหลัก" (ประเภทบัญชีธนาคาร) สร้างอัตโนมัติ รายการเก่าทุกรายการที่ไม่มีกระเป๋านับเป็นของใบนี้ ยอดยกมา 0 ผู้ใช้แก้ชื่อหรือยอดทีหลังได้ (ต้องมีหน้าแก้กระเป๋า ดูคำถามข้อ 5)
2. **บัญชีเงินออมเดิม (`accounts.kind = 'save'`):** แท็บ "เงินออม" หายไป
   แนะนำ: ประเภท ออมทรัพย์ / ฝากประจำ / อื่นๆ ย้ายเป็นกระเป๋าประเภท "บัญชีเงินเก็บ" ประเภท "กองทุน" ย้ายไปแท็บลงทุน ยอดและประวัติฝากถอนเดิมอยู่ครบ
3. **จ่ายเกินยอดในกระเป๋า:** ดีไซน์ห้ามบันทึกจ่ายหรือโอนเกินยอดคงเหลือ แต่กระเป๋า "บัญชีหลัก" ที่ยอดยกมา 0 อาจติดลบตั้งแต่วันแรก ทำให้จดในแชทไม่ได้
   แนะนำ: ห้ามตามดีไซน์ ยกเว้นตอนยอดติดลบอยู่แล้วก่อนบันทึก ให้บันทึกได้ และขึ้นข้อความเตือนแทน ข้อความเตือนใช้: "ยอดใน {กระเป๋า} ติดลบอยู่ ฿x ลองแก้ยอดยกมาให้ตรงกับยอดจริง" (BA ร่าง PO ปรับได้)
4. **ชิป "จ่ายจาก" ในแชทกับปุ่มบัตรเดิม:** ดีไซน์ `W7` แสดงแค่กระเป๋า แต่แชทตอนนี้มีปุ่มบัตรเครดิตและบัตรปักหมุดด้วย (บล็อก JJ-18 เท่านั้น)
   แนะนำ: แถว "จ่ายจาก" แสดงกระเป๋าที่เปิด "แสดงในแชท" ก่อน ตามด้วยบัตรที่ปักหมุด เลือกบัตร = จ่ายด้วยบัตรเหมือนเดิม
5. **แก้ไข / ลบ / จัดลำดับกระเป๋า:** ยังไม่มีดีไซน์
   แนะนำ: เปิด ticket แยกหลังรอบนี้ ระหว่างนี้แตะชื่อกระเป๋าในหน้ารายละเอียดยังไม่ต้องทำอะไร
   อัปเดต 22 ธ.ค. 69: มีดีไซน์แก้ไขและลบแล้วใน `W2` → JJ-23, JJ-24 ส่วนจัดลำดับยังไม่มีดีไซน์

**สมมติฐานที่ใช้ในทุก ticket** (ดีไซน์ไม่ได้บอก ถ้า PO ไม่แย้งตอน review ให้ทำตามนี้)
- ชำระบิลบัตร ค่างวดสินเชื่อ รายการประจำที่บันทึกอัตโนมัติ สลิป และ Statement ที่จ่ายด้วยเงินสด/โอน: ยังไม่เลือกกระเป๋า นับเข้า "บัญชีหลัก" ทั้งหมด (ให้เลือกกระเป๋าได้เป็นงานรอบหน้า)
- ฝาก/ถอนบัญชีลงทุนยังทำจากเงินสดแบบเดิม ซึ่งตอนนี้นับเป็น "บัญชีหลัก"
- เงินเข้า/เงินออก "เดือนนี้" นับตามเดือนของ `tx_date` ตามวันที่ของ `useUi.today` ไม่รวมการโอนระหว่างกระเป๋า
- เงินจากการโอนระหว่างกระเป๋าไม่นับเป็นรายรับหรือรายจ่ายในสรุปรายเดือนและปฏิทิน (เหมือน `TRANSFER` วันนี้)
- แถบเมนูล่างคง 3 ปุ่มเหมือนเดิม ดีไซน์ W มีปุ่ม "สุขภาพการเงิน" แต่เป็นเฟส 3 (JJ-06)
- ตัวเลขทุกตัวในดีไซน์เป็นข้อมูลตัวอย่าง ห้ามนำมา hard-code

---

## ประสิทธิภาพ

### JJ-27 · เปิดแอปแล้วโหลดช้า: วัดก่อนว่าช้าตรงไหน แล้วค่อยแก้
| | |
|---|---|
| สถานะ | **เปิดไว้ ยังไม่ต้องทำ** รอ PO สั่งเริ่ม |
| ประเภท | ปรับประสิทธิภาพ |
| เฟส / ความสำคัญ | ยังไม่จัด |
| ขนาด | ยังประเมินไม่ได้ ขั้นวัดผลประมาณ S ส่วนขั้นแก้ขึ้นกับว่าเจออะไร |
| Branch | `fix/startup-performance` |
| ดีไซน์ | ไม่มี (ถ้าต้องเพิ่มหน้าโหลดหรือ skeleton ให้ถาม PO ก่อน) |
| ขึ้นกับ | ไม่มี |
| ไฟล์ที่น่าจะแตะ | `vite.config.ts`, `src/App.tsx`, `src/store/data.ts`, `src/lib/db.ts`, `public/sw.js`, `index.html` (ยืนยันหลังวัด) |

**User story:** ในฐานะผู้ใช้ ฉันอยากเปิดแอปแล้วเริ่มจดได้เร็ว ไม่ต้องรอหน้าโหลดนาน

**อาการที่ PO แจ้ง:** รู้สึกว่าตอนเปิดแอปโหลดช้า ยังไม่รู้สาเหตุ ยังไม่ได้วัดตัวเลข

**จุดที่น่าสงสัย (อ่านจากโค้ดบน `main` ยังไม่ได้วัด อย่าเพิ่งเชื่อว่าเป็นสาเหตุ)**
1. **โค้ดก้อนเดียวใหญ่:** `dist/` ที่ build ไว้ในเครื่องมี `index-*.js` ประมาณ 726 KB (ก่อน gzip) ไม่มี `React.lazy` เลย ทุกแท็บและทุกชีตโหลดตั้งแต่เปิดแอป มีแค่ `jsqr`, `tesseract.js` ที่ import ตอนใช้ ส่วน pdf.js แยกไฟล์อยู่แล้วแต่ยังต้องตรวจว่าถูกโหลดตอนเปิดแอปหรือเปล่า
2. **โหลดข้อมูลทั้งหมดก่อนแสดงผล:** `fetchAll` ใน `src/store/data.ts` ดึง 8 ตารางพร้อมกัน แล้วรอทุกตารางเสร็จก่อนเปลี่ยนสถานะเป็น `ready`
3. **รายการทั้งหมดดึงทีละหน้าต่อกัน:** `db.list` ใน `src/lib/db.ts` ดึง `transactions` ทั้งหมดทีละหน้าด้วย `.range()` หน้าถัดไปรอหน้าก่อนเสร็จ ยิ่งจดนาน ยิ่งต้องรอหลายรอบ
4. **ลำดับตอนเริ่ม:** ต้องรอ Supabase auth คืน session ก่อนจึงเริ่ม `startSession` เวลาสองช่วงนี้บวกกัน
5. **อื่นๆ:** ฟอนต์ IBM Plex Sans Thai จาก Google Fonts, `public/sw.js` เปิดหน้าแบบ network-first เน็ตช้าจะรอเครือข่ายก่อนทุกครั้ง, `billSubscriptions()` ที่รันต่อหลังโหลดเสร็จ

**ขั้นที่ 1: วัดผล (ทำก่อน ห้ามแก้ก่อนมีตัวเลข)**
- [ ] วัดบน build จริง (`npm run build` + `npm run preview` หรือบน GitHub Pages) Chrome DevTools จำลองมือถือ เน็ต Fast 4G และ CPU ช้าลง 4 เท่า ทั้งเปิดครั้งแรก (ไม่มี cache) และเปิดซ้ำ (มี service worker แล้ว)
- [ ] จดตัวเลข: ขนาด JS/CSS ที่โหลดตอนเปิด (gzip), เวลาเห็นหน้าแรก, เวลารอ auth, เวลา `fetchAll` แยกรายตาราง, จำนวนรอบที่ดึง `transactions`, เวลาจนพิมพ์ในแชทได้
- [ ] วัดด้วยบัญชีทดสอบที่มีรายการเยอะ (เช่น 2,000 รายการขึ้นไป สร้างด้วยข้อมูลปลอม) เทียบกับบัญชีที่มีรายการน้อย ห้ามใช้ข้อมูลจริงของใคร
- [ ] เขียนผลวัดไว้ใต้ ticket นี้ เรียงจากจุดที่กินเวลามากที่สุด แล้วเสนอว่าจะแก้ข้อไหน ตั้งสถานะ "รอ PO ตอบ"

**ขั้นที่ 2: แก้ (หลัง PO เลือกข้อที่จะแก้)**
- [ ] ตัวเลขหลังแก้ดีขึ้นจากขั้นที่ 1 ชัดเจน วัดแบบเดียวกัน ใส่ตัวเลขก่อนและหลังใน PR
- [ ] ข้อมูลที่แสดงหลังโหลดเสร็จเหมือนเดิมทุกหน้า (ยอดกระเป๋า ยอดบัตร สรุปรายเดือน รายการในปฏิทิน)
- [ ] โหมดทดลองและโหมดออฟไลน์ยังทำงานเหมือนเดิม
- [ ] `npm test`, `npm run lint`, `npm run build` ผ่าน

**ไม่อยู่ในขอบเขต:** ความเร็วของการนำเข้า Statement และอ่านสลิป, เปลี่ยน framework หรือ library หลัก

---

## เฟส 2

### JJ-04 · อ่านยอดจากรูปใบเสร็จ
| | |
|---|---|
| สถานะ | **บล็อก: ยังไม่มีดีไซน์** หน้าอ่านและหน้าตรวจรายการ |
| เฟส / ความสำคัญ | เฟส 2 |
| ขนาด | L (ประมาณ) |
| Branch | `feat/receipt-reader` |
| ดีไซน์ | `P2a` (มีแค่ปุ่มที่กดได้) |
| ขึ้นกับ | JJ-02, JJ-31 (เปิดเมนูใบเสร็จด้วยการเปลี่ยน `ATTACH_FEATURES.receipt` เป็น `true` และเพิ่มสถานะเปิดใน `AttachSheet` ตรงจุดเดียวกับช่องที่ปิดอยู่) |

**User story:** ในฐานะผู้ใช้ ฉันอยากถ่ายหรือเลือกรูปใบเสร็จ แล้วให้แอปอ่านยอด วันที่ และร้านให้ เพื่อไม่ต้องพิมพ์เอง

**แนวคิดตั้งต้น (ยืนยันตอนมีดีไซน์):**
- ใช้ OCR ในเครื่องแบบเดียวกับ `qr-slip-scanner` ก่อน รูปไม่ถูกส่งออกจากเครื่อง
- ถ้าจะส่งรูปให้ AI ภายนอก ต้องผ่านความยินยอม (`ConsentSheet`) และอาจต้องเพิ่ม `CONSENT_VERSION`
- ให้ผู้ใช้ตรวจและแก้ก่อนบันทึกเสมอ

---

## รอดีไซน์ (จดไว้คร่าวๆ ยังไม่มีรายละเอียด)

> อย่าเพิ่งรับงานในส่วนนี้ รอ PO ทำดีไซน์และเขียนเกณฑ์รับงานก่อน แล้วจะย้ายเข้า sprint

### JJ-10 · เตือนเมื่อจดรายการซ้ำ
| | |
|---|---|
| สถานะ | **พักไว้ (PO 26 ธ.ค.)** (เดิม: บล็อก รอดีไซน์) |
| Branch | `feat/duplicate-check` (ประมาณ) |

**แนวคิด:** ก่อนบันทึก ถ้าเจอรายการวันเดียวกัน ยอดเท่ากัน หมวดเดียวกัน และข้อความที่พิมพ์คล้ายกัน ให้ถามผู้ใช้ว่า "รายการนี้จดซ้ำหรือเปล่า" ผู้ใช้ต้องกดยืนยันก่อนจึงจะบันทึก เพื่อกันข้อมูลซ้ำ

**ต้องตัดสินตอนดีไซน์:** "คล้ายกัน" วัดแค่ไหน, หน้าตาคำถาม (ในแชทหรือ sheet), ใช้กับรายการที่นำเข้าจากสลิป/Statement ด้วยไหม

---

### JJ-11 · Frequent-entry suggestions while typing in chat
| | |
|---|---|
| Status | **พร้อมทำ (ดีไซน์เสร็จ 26 ธ.ค., แก้เป็น tooltip; PO เพิ่มปุ่ม X ไม่แนะนำอีก 26 ธ.ค., ดีไซน์ X เสร็จ: 1i–1l)** |
| Phase / Priority | Enhance / medium |
| Size | M |
| Owner | `feature-dev` |
| Branch | `feat/frequent-suggestions` |
| Design | Design canvas, chat page: [1i SuggestTyping](https://claude.ai/artifact/SDwz7kXqgrEoqxyKRemBGQ#artboard-SuggestTyping) · [1j SuggestNarrow](https://claude.ai/artifact/SDwz7kXqgrEoqxyKRemBGQ#artboard-SuggestNarrow) · [1k SuggestPicked](https://claude.ai/artifact/SDwz7kXqgrEoqxyKRemBGQ#artboard-SuggestPicked) · [1l SuggestDismissed](https://claude.ai/artifact/SDwz7kXqgrEoqxyKRemBGQ#artboard-SuggestDismissed) (X dismissed) |
| Depends on | none |
| Likely files | `src/features/chat-logger/ChatTab.tsx` (input form ~line 717 needs `relative`; `text` state), new `src/features/chat-logger/SuggestPopover.tsx`, new `src/features/chat-logger/frequentItems.ts` + test (pure function), new `src/features/chat-logger/suggestDismiss.ts` + test (re-show rule + storage), `src/services/authService.ts` (updateUser helper if needed), `src/store/data.ts` (read `transactions` only), `docs/REGRESSION.md` |
| Migration | none (computed from existing transactions; dismissals in auth `user_metadata`) |

**User story:** As a user who logs the same things often (e.g. "grabwin"), I want to see my usual names as I type the first letters, so that I can fill the input with one tap.

**Now:** the chat input is a plain `textarea`; nothing is suggested while typing. Every entry is typed in full or parsed by the AI.

**Decided (PO, 26 Dec; replaces the earlier chip-row and 8-in-90 decisions):**
1. Not chips. A small tooltip/popover anchored to the chat input, opening UPWARD (never below).
2. Frequent = same normalized name logged 5 or more times in the last 30 days (counting back from now; 30 days ago counts, 31 does not). Constants (5 threshold, 30 days, 5 max items) live in one place.
3. At most 5 items, most frequent first; ties: most recent first.
4. Match = case-insensitive prefix of the name. Example: frequent Grabfood, Grabwin, Grabcard: typing "G" shows all three; "Grabw" or "grabw" shows only Grabwin. (Thai has no spaces, so prefix on the whole name.)
5. Tap on a row fills the input with the name plus ONE trailing space (e.g. "Grabwin "), caret at the end, and the input keeps focus so the keyboard stays open. It does NOT send, the user types the amount next, the selected wallet/card is unchanged, and the category comes from the parser as today.
6. Hidden on empty input, when the text already equals a suggestion name exactly (case-insensitive, ignoring the trailing space), multi-line text, while recording, and when nothing matches.
7. Dismiss: each row has an X button. Tapping X removes that name from the popover and remembers it; a dismissed name stays hidden. It comes back only when, in a calendar month AFTER the month it was dismissed, it is logged 5+ times again. When it comes back, the dismissal record is cleared and the user can dismiss it again.
8. Close the popover on tap outside, when the input loses focus, and on Escape (mobile has no Escape).

**Name source (checked in code):** there is no `note` field. Use `item_title` (`src/types/database.ts:186`), trimmed + lowercased. Count only rows typed in chat (have `metadata.message_id`). Exclude: types TRANSFER and CARD_BILL_PAYMENT; statement imports (`metadata.statement`); slips (`metadata.slip`); subscriptions and loans (`metadata.subscription_id`, `metadata.loan_id`); the placeholder title `รายการ`. Known limitation, accepted by PO: the parser appends text after the amount to the title ("grabwin 50 ไปออฟฟิศ" becomes "grabwin ไปออฟฟิศ", see `src/lib/multiParser.ts:110-133`), so such variants count as separate names. Transactions are hard-deleted (no `deleted_at`), so deleted rows are never counted without any extra code.

**UI:** popover with header "จดบ่อย", then one row per item: 44px tap target, history icon, the typed prefix in bold, rest of the name normal, and an X button on the right (44px target, `aria-label` "ไม่แนะนำ <name> อีก"). Small caret at the bottom pointing down to the input. It sits inside the input form wrapper (`relative`), absolute `bottom-full` above the input, and covers the pay-chip row ("จ่ายด้วย") while open. No layout shift. Frames: 1i typing "G" (all matches), 1j narrowed ("Grabw"), 1k after tap (input filled, popover closed). The designer is adding the X to 1i/1j/1k on the same canvas; follow the frames once updated. Tapping X must not fill the input and must not close the popover through the blur rule while other items remain (use `onMouseDown`/`onPointerDown` `preventDefault` so the input keeps focus). Accessibility: popover is `role="listbox"` labelled "รายการที่จดบ่อย"; rows are options; the input has `aria-expanded` and `aria-controls` pointing at the popover. Arrow-key navigation is nice-to-have, not required.

**Dismiss storage (decided by main session):** Supabase auth `user_metadata` key `suggest_dismissed`: a map of normalized name to dismissal date `YYYY-MM-DD`, saved with `supabase.auth.updateUser({ data })` (usage example: `src/services/authService.ts:75`; merge with existing metadata keys, do not overwrite them). Syncs across devices, no migration. Demo mode: `localStorage`. If saving fails: keep it hidden locally for the session, no error toast. Prune entries older than about 3 months on write to keep it small.

**Findings / suggested approach:**
- `src/features/chat-logger/frequentItems.ts`: pure `frequentItems(transactions, now, typed, dismissed)` returning names only. Apply the exclusions above, normalize, count within 30 days, keep count >= 5, drop dismissed names unless the re-show rule says otherwise, filter by prefix of the normalized `typed`, drop a name equal to the typed text, sort by count desc then latest date desc, top 5. Show the original-case title of the latest entry.
- `src/features/chat-logger/suggestDismiss.ts` (+ test): pure re-show rule `shouldReshow(dismissedOn, entryDates, now)`: count only entries dated on or after the 1st of a calendar month later than the month of `dismissedOn`, and inside the 30-day window; re-show when that count >= 5. Plus storage helpers: read/write the map (user_metadata or localStorage in demo), prune old entries, clear a name's record when it re-shows.
- Example: dismissed 2026-12-26; 5 more logs on 28 Dec do NOT bring it back (same month); 4 logs in Jan 2027 do not; 5 logs in Jan 2027 do, and the record is cleared. Edge: if a dismissal is on 31 Dec and 5 logs fall on 1-5 Jan, it comes back.
- `SuggestPopover` is a small local component in the chat-logger folder; it reads the list and calls `onPick(name)` and `onDismiss(name)`.

**Acceptance criteria**
- [ ] A name logged 5 times in 30 days shows; 4 times does not (threshold edge).
- [ ] An entry dated 30 days ago counts; 31 days ago does not.
- [ ] At most 5 items; ordered by count desc, ties by most recent first.
- [ ] Prefix match is case-insensitive for Latin ("g" and "G" match "Grabwin"; "grabw" shows only Grabwin when Grabfood/Grabcard are also frequent) and works for Thai names; a name that only contains the typed text in the middle does not match.
- [ ] Not counted: TRANSFER, CARD_BILL_PAYMENT, statement-import, slip, subscription and loan rows, rows without `metadata.message_id`, and the title `รายการ`.
- [ ] Tapping a row sets the input to the name plus one trailing space, caret at the end, input keeps focus, does not send, wallet/card unchanged, popover closes.
- [ ] Tapping X hides that name from the popover at once, does NOT fill the input, and the popover stays open if other items remain.
- [ ] A dismissed name is still hidden after a page reload (and on another device for a signed-in user).
- [ ] Re-logging a dismissed name 5+ times in the same calendar month does not bring it back.
- [ ] In a later calendar month, 5 new logs bring it back and clear the dismissal record; 4 do not. After it returns the user can dismiss it again.
- [ ] Failed save: still hidden for the session, no error toast. Demo mode uses `localStorage`. Entries older than ~3 months are pruned; other `user_metadata` keys are kept.
- [ ] Hidden for empty input, text exactly equal to a suggestion name, multi-line text, while recording, and when nothing matches.
- [ ] Popover closes on tap outside, when the input loses focus, and on Escape.
- [ ] Popover opens upward above the input (`bottom-full`), never below; covers the pay-chip row while open; no layout shift; caret points down.
- [ ] Header "จดบ่อย"; rows 44px high with history icon, bold typed prefix and X button (44px target, `aria-label` "ไม่แนะนำ <name> อีก"); popover is a listbox labelled "รายการที่จดบ่อย"; input has `aria-expanded` and `aria-controls`.
- [ ] Works in demo mode and with no transactions (nothing shown, no error).
- [ ] Tests: `frequentItems` unit tests (5 vs 4, 30 vs 31 days, ties, max 5, Thai, Latin case, exact-match hide, excluded row types), `suggestDismiss` unit tests (re-show rule: same month, next month 4 vs 5, record cleared, prune), and a `ChatTab` test for show / tap (name + space, focus, not sent, wallet unchanged) / X (hidden, input not filled) / tap-outside close.
- [ ] `docs/REGRESSION.md` chat-logger flow gets the suggestion and dismiss steps.

**junior can do:** unit tests for `frequentItems` and for the re-show rule in `suggestDismiss.ts` once the signatures are fixed.

**Out of scope (noted):** the recurring-reminder idea (JJ-10); suggestions from other apps or from the AI; filling amount, category or wallet on tap; required arrow-key navigation; merging name variants such as "grabwin" and "grabwin ไปออฟฟิศ"; an "undo dismiss" screen (a dismissed name returns only by the re-show rule). New users will not see the feature for about a month after they start logging (30-day window); just a note.

---

### JJ-12 · Tutorial ครั้งแรก: แตะตามจุด 4 ขั้น (แชท → บัญชี → บัตร)
| | |
|---|---|
| สถานะ | **พักไว้ (PO 26 ธ.ค.)** · เดิม: รอ enhance · priority ต่ำ · ยังไม่ต้องทำ อย่าเพิ่งรับงานจนกว่า PO จะสั่งเริ่ม และมีคำถามรอ PO ตอบ (ด้านล่าง) |
| เฟส / ความสำคัญ | enhance / ต่ำ |
| ขนาด | M |
| Branch | `feat/onboarding-tutorial` |
| ดีไซน์ | กลุ่ม "Tutorial ครั้งแรก": `T0` ต้อนรับ, `T1` จดรายจ่ายแค่พิมพ์, `T2` บันทึกแล้ว, `T3` เพิ่มบัญชี / วอลเล็ต / เงินสด, `T4` แท็บ "บัตร & สินเชื่อ", `T5` จบ · artboard `#artboard-Tutorial` (กดเล่นได้ทั้ง flow), `#artboard-TutStep1` ถึง `TutStep5` |
| ขึ้นกับ | ไม่มีตัวบล็อก (กระเป๋าเงิน JJ-13 ถึง JJ-18, JJ-24 merge แล้ว) · ถ้าทำแบบไฮไลต์บนหน้าจอจริง (ทางเลือก B ข้อ 1) ต้องรอ JJ-25 (`WalletList.tsx`), JJ-26/JJ-28 (PR #39) และ JJ-31 (`ChatTab.tsx`) merge ก่อน |
| ไฟล์ที่น่าจะแตะ | ใหม่ `src/features/onboarding/Tutorial.tsx` + `tutorialSeen.ts` + เทส, `src/App.tsx` (`Main` เปิด tutorial), `src/features/auth/Account.tsx` (`LINKS` เพิ่ม "วิธีใช้งาน"), `src/store/ui.ts` (ถ้าเก็บ state เปิด/ปิด) |

**User story:** ในฐานะผู้ใช้ที่เพิ่งสมัคร ฉันอยากเห็นวิธีใช้แอปแบบแตะตามจุดสั้นๆ เพื่อรู้ว่าจดรายจ่ายแค่พิมพ์ในแชท และรู้ว่าเพิ่มบัญชีกับบัตรได้ที่ไหน

**ตอนนี้:**
- ยังไม่มี tutorial หรือ intro ในโค้ดเลย (ไม่มีคำว่า "วิธีใช้งาน" ใน `src/`)
- ของที่ tutorial อ้างถึงมีครบแล้วบน `main`:
  - "บัญชีหลัก" สร้างให้ทุกผู้ใช้ใหม่โดย trigger ใน DB (`0009_wallets.sql` `handle_new_user`, `is_default = true`) และโหมดทดลองสร้างใน `src/lib/db.ts` (`defaultWallet`, `user_id: 'demo'`)
  - แท็บล่าง "บัญชีของฉัน" (`App.tsx` `TABS` id `cards`) มีแท็บย่อย "กระเป๋าเงิน / บัตร & สินเชื่อ / ลงทุน" (`CardsTab.tsx` `ACCOUNT_TABS`, state `useUi().accountTab`)
  - ปุ่มเส้นประ "เพิ่มบัญชีธนาคาร / วอลเล็ต / เงินสด" ใต้กลุ่มกระเป๋าใช้จ่าย (`WalletList.tsx`) เปิด `{ kind: 'walletForm' }`
  - เพิ่มบัตร: `{ kind: 'cardForm' }` (ไม่ส่ง `cardId` = บัตรใหม่) หรือ `{ kind: 'addDebt' }` (เลือกบัตร/สินเชื่อ)
  - รูปโปรไฟล์ = `AccountButton` มุมขวาบนของแชทและบัญชีของฉัน เปิด `AccountSheet` ที่มีรายการลิงก์ `LINKS` ใน `Account.tsx`
- ผู้ใช้ใหม่ (ไม่ใช่โหมดทดลอง) จะเจอ `ConsentSheet first` ทันทีที่เข้าแอป เพราะ `aiConsent(profile) === 'ask'` (`App.tsx` `Main`) tutorial ต้องไม่ซ้อนกับหน้านี้
- ข้อความในแชทคือ `transactions` จริง (`ChatTab.tsx` จัดกลุ่มจากรายการ) ถ้าส่ง "ข้าวมันไก่ 60" ผ่านแชทจริงจะกลายเป็นรายการจริงทันที

**สิ่งที่พบ / วิธีแก้ที่แนะนำ:**

Flow ตามดีไซน์ (ตัวเลขขั้นที่แสดง = 1 ถึง 4, step ภายใน 0 ถึง 6)

| step | หน้าจอพื้นหลัง | สิ่งที่ไฮไลต์ (ช่องสว่าง + วงกระพริบ + มือชี้) | ข้อความในกล่อง | ไปขั้นถัดไปเมื่อ |
|---|---|---|---|---|
| 0 `T0` | แชท + ฉากมืด | ไม่มี (dialog กลางจอ `aria-modal`) | "ยินดีต้อนรับ!" + รายการ 3 ข้อ + "แอปสร้าง "บัญชีหลัก" ไว้ให้แล้ว เริ่มจดได้ทันที · ใช้ข้อมูลตัวอย่าง ไม่บันทึกจริง" | "เริ่มเลย" → 1 · "ข้ามไปก่อน" → ข้าม |
| 1 `T1` | แชท ช่องพิมพ์มีข้อความตัวอย่าง "ข้าวมันไก่ 60" | แถบช่องพิมพ์ + ปุ่มส่ง | "ขั้นที่ 1 จาก 4 · จดรายจ่ายแค่พิมพ์" | แตะปุ่มส่ง |
| 2 `T2` | แชทมีบับเบิล "ข้าวมันไก่ 60" + การ์ดตอบ "ข้าวมันไก่ −฿60 · อาหาร · จ่ายจาก บัญชีหลัก" | แท็บล่าง "บัญชีของฉัน" | "ขั้นที่ 2 จาก 4 · บันทึกแล้ว!" | แตะ "บัญชีของฉัน" |
| 3 `T3` | บัญชีของฉัน แท็บกระเป๋าเงิน มีแถว "บัญชีหลัก · บัญชีธนาคาร · แอปสร้างไว้ให้" | ปุ่ม "เพิ่มบัญชีธนาคาร / วอลเล็ต / เงินสด" | "ขั้นที่ 3 จาก 4 · เพิ่มบัญชีอื่นได้ที่นี่" | แตะปุ่มที่ไฮไลต์ (ไปขั้นต่อ ไม่เปิดฟอร์ม) |
| 4 `T4` | เหมือน 3 | แท็บย่อย "บัตร & สินเชื่อ" | "ขั้นที่ 4 จาก 4 · บัตรเครดิตอยู่แท็บนี้" | แตะแท็บที่ไฮไลต์ |
| 5 `T5` | บัญชีของฉัน + bottom sheet | ไม่มี | "เก่งมาก ใช้เป็นแล้ว!" | "เริ่มจดเลย" / "เพิ่มบัญชี" / "เพิ่มบัตรเครดิต" |
| 6 | หน้าจริง | แถบดำบนจอ + ปุ่ม "ดูอีกครั้ง" | ดูตารางข้อความหลังจบ | "ดูอีกครั้ง" → 0 |

- ข้อความทุกคำให้คัดจากดีไซน์ (`Tutorial.dc.html`) ตรงตัว อย่าแต่งเอง
- แตะนอกจุดไฮไลต์ในขั้น 1 ถึง 4: ไม่ไปต่อ บรรทัดคำแนะนำในกล่องขึ้นต้นด้วย "ลองอีกที: " และเปลี่ยนเป็นสีเหลืองเข้ม (`#B45309`) ไปขั้นถัดไปแล้วกลับเป็นปกติ
- ปุ่ม "ข้ามการแนะนำ" มุมขวาบน แสดงเฉพาะขั้น 1 ถึง 4
- ข้อความแถบหลังจบ (step 6):

| ออกจาก tutorial ด้วย | ข้อความ | ทำอะไรต่อ |
|---|---|---|
| "ข้ามไปก่อน" / "ข้ามการแนะนำ" | ข้ามการแนะนำแล้ว ดูอีกครั้งได้ที่ รูปโปรไฟล์ › วิธีใช้งาน | อยู่หน้าแชท |
| "เริ่มจดเลย" | พร้อมแล้ว! พิมพ์รายการแรกของคุณได้เลย | ไปแท็บแชท |
| "เพิ่มบัญชี" | ไม่มีแถบ (ข้อความในดีไซน์ "ในแอปจริงจะพาไป..." เป็นแค่คำอธิบายต้นแบบ) | ไปแท็บบัญชีของฉัน › กระเป๋าเงิน แล้วเปิด `{ kind: 'walletForm' }` |
| "เพิ่มบัตรเครดิต" | ไม่มีแถบ (เหตุผลเดียวกัน) | ไปแท็บบัญชีของฉัน › บัตร & สินเชื่อ แล้วเปิด `{ kind: 'cardForm' }` |

- ข้อมูลตัวอย่างต้องไม่แตะข้อมูลจริง: tutorial ห้ามเรียก action ใน `src/store/data.ts` (`addTransaction` ฯลฯ) และห้ามเขียน `transactions` ทั้งใน Supabase และ localStorage ของโหมดทดลอง ยอดและรายการตัวอย่าง ("ข้าวมันไก่ 60", "−฿60") แสดงในชั้น tutorial เท่านั้น
- กับดักในดีไซน์:
  - `T0` เขียนว่า "ไม่บันทึกจริง" แต่ `T5` เขียนว่า "รายการตัวอย่างจะถูกลบเมื่อปิดหน้านี้" ซึ่งฟังเหมือนบันทึกแล้วลบ ถ้าทำตามที่แนะนำ (ไม่บันทึกเลย) ประโยคใน `T5` ควรแก้ ดูคำถามข้อ 3
  - `T3` การ์ดบนสุดเขียน "เงินในทุกกระเป๋ารวมกัน ฿0" แต่แถวบัญชีหลักเขียน "ใช้ไปวันนี้ −฿60" ถ้าเริ่มจาก 0 แล้วจ่าย 60 ยอดรวมต้องเป็น −฿60 ดูคำถามข้อ 3
  - ชิปในแชทของดีไซน์เขียน "บัญชีใหม่" แต่โค้ดจริงเขียน "กระเป๋าใหม่" (`ChatTab.tsx` `AddChip`) ถ้าทำแบบหน้าจอจำลองให้ใช้ตามโค้ดจริง ("กระเป๋าใหม่") เพื่อไม่ให้ผู้ใช้งง เว้นแต่ PO บอกอื่น
  - หัวแชทจริงมีกล่องยอด "คงเหลือใน บัญชีหลัก" (`Summary`) ซึ่งดีไซน์ไม่มี และหน้าบัญชีของฉันจริงมีปุ่มเพิ่มมุมขวาบน ทรัพย์สินสุทธิ และปุ่ม "รายการประจำ" ก่อนถึงรายการกระเป๋า ตำแหน่งไฮไลต์ในดีไซน์ (พิกัดบน artboard 390×844) จึงใช้ตรงๆ กับหน้าจริงไม่ได้
- ทางเลือกการทำ (ดูคำถามข้อ 1):
  - **A (แนะนำ):** `Tutorial.tsx` วาดหน้าจอจำลองแบบย่อของแชทและบัญชีของฉันเองตามดีไซน์ ทับเต็มจอ ข้อมูลตัวอย่างอยู่ในคอมโพเนนต์ ไม่ต่อกับ store ข้อดี: ไม่มีทางบันทึกผิด ไม่ขึ้นกับข้อมูลจริงของผู้ใช้ ไม่แตะ `ChatTab.tsx`, `CardsTab.tsx`, `WalletList.tsx` ที่งานอื่นกำลังแก้ ข้อเสีย: หน้าจำลองอาจไม่เหมือนหน้าจริงเมื่อหน้าจริงเปลี่ยน
  - **B:** ไฮไลต์บนหน้าจริง ใส่ `data-tutorial="..."` ที่ปุ่มจริง วัดตำแหน่งด้วย `getBoundingClientRect` และฉีดบับเบิลตัวอย่างเข้าแชทชั่วคราว ข้อเสีย: แตะหลายไฟล์ที่ยังมีงานค้าง ต้องสลับ tab/accountTab จริง ต้องคุมไม่ให้ปุ่มจริงทำงานตอนแตะ และต้องรับมือกรณีผู้ใช้มีข้อมูลอยู่แล้ว
- การจำว่าดูแล้ว (ดูคำถามข้อ 2) แนะนำแบบไม่ต้องมี migration:
  - เปิดเองอัตโนมัติเมื่อ `status === 'ready'` และ ยังไม่เคยดูในเครื่องนี้ (localStorage `jodjai:tutorial-seen:<userId>` ตามแบบ `pickedKey` ใน `payFrom.ts`) และ ผู้ใช้ยังไม่มีรายการเลย (`transactions.length === 0`)
  - เงื่อนไข "ยังไม่มีรายการ" กันไม่ให้ผู้ใช้เดิมที่มีข้อมูลแล้วเจอ tutorial ตอนอัปเดตแอปหรือเปลี่ยนเครื่อง
  - ตั้งค่าว่าดูแล้วทันทีที่ออกจาก tutorial ไม่ว่าทางไหน (ข้าม / จบ / ปุ่มเพิ่มบัญชี / เพิ่มบัตร) ไม่ใช่ตอนเริ่ม
  - localStorage ใช้ไม่ได้ (Safari private): จับ error แล้วถือว่าดูแล้ว ไม่ให้ tutorial เด้งซ้ำทุกครั้ง
  - ถ้า PO อยากให้จำข้ามเครื่องจริง ทางเลือกคือ `supabase.auth.updateUser({ data: { tutorial_seen_at } })` (ไม่ต้อง migration) หรือคอลัมน์ใหม่ใน `profiles` (ต้อง migration เลขถัดไปตามกฎใน `CLAUDE.md`)
- ลำดับกับหน้าความยินยอม: เปิด tutorial หลังผู้ใช้ตอบ `ConsentSheet first` แล้วเท่านั้น (ตอนนี้ `askConsent` ทำให้ `main` เป็น `inert` อยู่)
- การเข้าถึง: ตามดีไซน์มี `role="dialog"`, `aria-live="polite"`, ปุ่มไฮไลต์มี `aria-label` และปิด animation เมื่อ `prefers-reduced-motion: reduce` ให้คงไว้ ปุ่มเป้าหมายต้องกดด้วยคีย์บอร์ดได้ และ focus ย้ายไปที่กล่องของขั้นใหม่ทุกครั้ง

**เกณฑ์รับงาน:**
- [ ] ผู้ใช้ใหม่ที่ตอบหน้าความยินยอมแล้ว และยังไม่มีรายการ เห็น `T0` อัตโนมัติครั้งแรกที่เข้าแอป
- [ ] ผู้ใช้ที่มีรายการอยู่แล้ว หรือเคยออกจาก tutorial แล้วในเครื่องนี้ ไม่เห็น tutorial อัตโนมัติ
- [ ] tutorial ไม่ขึ้นซ้อนกับ `ConsentSheet first`
- [ ] ทำครบ step 0 ถึง 6 ตามตาราง flow ข้อความตรงกับดีไซน์ทุกคำ (ยกเว้นที่ PO แก้ตามคำถามข้อ 3) ตัวนับ "ขั้นที่ n จาก 4" และจุดบอกขั้นถูกต้อง
- [ ] แตะนอกจุดไฮไลต์ในขั้น 1 ถึง 4 ไม่ไปต่อ และขึ้น "ลองอีกที: " สีเหลืองเข้ม พอไปขั้นถัดไปกลับเป็นปกติ
- [ ] "ข้ามไปก่อน" (step 0) และ "ข้ามการแนะนำ" (step 1 ถึง 4) ปิด tutorial และขึ้นแถบข้อความข้ามพร้อมปุ่ม "ดูอีกครั้ง"
- [ ] ปุ่มใน `T5`: "เริ่มจดเลย" ไปแชทพร้อมแถบ "พร้อมแล้ว!..." · "เพิ่มบัญชี" เปิดฟอร์มเพิ่มกระเป๋า (`walletForm`) · "เพิ่มบัตรเครดิต" เปิดฟอร์มเพิ่มบัตร (`cardForm`) บนแท็บที่ถูกต้อง
- [ ] "ดูอีกครั้ง" ในแถบ และลิงก์ใหม่ "วิธีใช้งาน" ใน `AccountSheet` (`LINKS` ใน `Account.tsx`) เปิด tutorial ที่ step 0 ได้ทุกเมื่อ
- [ ] จบ tutorial ทุกทางแล้วไม่มีรายการใหม่ใน `transactions` และยอดบัญชีหลักไม่เปลี่ยน ทั้งโหมด Supabase และโหมดทดลอง (เทสต้องตรวจว่าไม่มีการเรียก action ใน `data.ts`)
- [ ] ปิดเบราว์เซอร์กลาง tutorial แล้วเปิดใหม่: ยังนับว่ายังไม่ดู (เห็น `T0` อีกครั้ง) · localStorage ใช้ไม่ได้: ไม่ error และไม่เด้งซ้ำ
- [ ] focus ย้ายไปกล่องของขั้นใหม่ ปุ่มเป้าหมายกดด้วยคีย์บอร์ดได้ ปิด animation เมื่อ reduced motion
- [ ] เทสใน `src/features/onboarding/`: เงื่อนไขเปิดอัตโนมัติ (ยังไม่ดู/ดูแล้ว/มีรายการ/รอความยินยอม), เดิน flow ครบ, แตะพลาด, ข้ามจากทุกขั้น, ปุ่มทั้ง 3 ใน `T5`, ดูอีกครั้ง, localStorage พัง
- [ ] ลองบน iPhone จริงขนาดจอเล็ก (เช่น 375 กว้าง) กล่องข้อความและจุดไฮไลต์ไม่ล้นจอ ไม่ทับ safe area

**ไม่อยู่ในขอบเขต (รู้ไว้):**
- ปรับหน้าแรก / หน้าเข้าสู่ระบบ (`AuthScreens.tsx`, ดีไซน์ `0`) ที่เคยอยู่ใน JJ-12 เดิม ดีไซน์ชุดนี้ไม่มีส่วนนั้น ดูคำถามข้อ 5
- tutorial ของฟีเจอร์อื่น (สรุปรายเดือน, แนบสลิป, นำเข้า Statement, พูดแทนพิมพ์, รายการประจำ, สินเชื่อ)
- ใส่ข้อมูลตัวอย่างลงบัญชีจริงให้ผู้ใช้ลองแก้หรือลบ
- นับสถิติว่ามีผู้ใช้ข้ามหรือดูจบกี่คน

**คำถามที่ต้องได้คำตอบก่อน:**
1. ทำแบบหน้าจอจำลองใน tutorial (A, แนะนำ) หรือไฮไลต์บนหน้าจริง (B)? ถ้า B ต้องรอ JJ-25, PR #39 และ JJ-31 merge ก่อน
2. จำว่าดูแล้วแบบไหน: แนะนำ localStorage ต่อเครื่อง + เปิดเองเฉพาะผู้ใช้ที่ยังไม่มีรายการ (ไม่ต้อง migration) หรือต้องจำข้ามเครื่อง (user metadata / คอลัมน์ใน `profiles`)?
3. ข้อความในดีไซน์ที่ขัดกัน: (ก) `T5` "รายการตัวอย่างจะถูกลบเมื่อปิดหน้านี้" แนะนำเปลี่ยนเป็นข้อความที่บอกว่าไม่ได้บันทึก เช่น "รายการตัวอย่างไม่ได้บันทึกจริง" (PO ยืนยันคำ) (ข) `T3` ยอดรวม "฿0" กับ "ใช้ไปวันนี้ −฿60" แนะนำให้ยอดรวมเป็น −฿60 (ค) ชิป "บัญชีใหม่" ในดีไซน์ ใช้ "กระเป๋าใหม่" ตามโค้ดจริงได้ไหม
4. ผู้ใช้โหมดทดลอง (`isDemo`) ต้องเห็น tutorial ด้วยไหม? (แนะนำ: เห็น ใช้กติกาเดียวกัน)
5. ส่วน "ปรับหน้าแรก" ของ JJ-12 เดิม ยังต้องทำไหม? ถ้าต้องทำ แนะนำเปิด ticket ใหม่เมื่อมีดีไซน์ (JJ-32 ขึ้นไป) และ JJ-12 นี้เหลือแค่ tutorial
6. ระหว่าง tutorial กดปุ่มย้อนกลับของเบราว์เซอร์/Android หรือ Esc: แนะนำให้นับเป็น "ข้าม" · แถบหลังจบ (step 6) หายเองเมื่อไหร่: แนะนำหายเองหลัง 6 วินาที หรือเมื่อแตะที่อื่น

### JJ-102 · Design canvas audit: tag every frame Live / Deprecated / Outdated / Proposed

| | |
|---|---|
| Status | Ready, low priority: do later, not urgent |
| Phase / Priority | Housekeeping / Low |
| Size | S–M |
| Owner | main session using `.claude/skills/design/SKILL.md` (edits the canvas artifact, not the repo, so no `dispatch.sh`) |
| Branch | none (design-only: no app code, no migration) |
| Design | The one Design canvas https://claude.ai/artifact/SDwz7kXqgrEoqxyKRemBGQ . No new design artifacts. |
| Depends on | none |
| Likely files | none in the repo |

**User story:** As the PO I want every frame on the Design canvas sorted by whether it matches the live app, so that nobody builds from, or gets confused by, a screen that is no longer used or was redesigned.

**Now:** The canvas holds frames for screens the app no longer uses and for screens whose design was reworked since. Nothing on the canvas says which is which, so live, old and not-yet-built frames sit mixed together.

**Suggested approach:** Walk every frame and compare it with the app on prod. Give each frame exactly one status and move it into a labelled group in place:
- **Live on prod:** matches the app.
- **Deprecated / not used anymore:** screen no longer exists or is replaced.
- **Outdated, app differs:** screen exists but was reworked; the frame no longer matches.
- **Proposed, not built yet:** approved or draft design with no code yet.

**Acceptance criteria:**
- [ ] Every frame carries exactly one of the four status tags above.
- [ ] Each group is clearly labelled on the canvas.
- [ ] Deprecated frames are moved to a separate, clearly labelled area. Nothing is deleted unless the PO approves.
- [ ] Every "Outdated" frame has a sticky note saying what differs from prod.
- [ ] A short list (frame -> status) is posted on the team board and added to this ticket.
- [ ] Existing canvas structure, naming and style are kept; frame links already used in tickets still work.

**Out of scope (noted):** redesigning any frame; any app code change; deleting frames.

---

## รอ enhance (ยังไม่ตัดสินใจว่าจะทำ)

### JJ-30 · Card form: add CardX as its own issuer, separate from SCB
| | |
|---|---|
| Status | **พร้อมทำ** (PO 26 Dec 2026: separate SCB and CardX) |
| Phase / Priority | Enhance / low |
| Size | S |
| Owner | `feature-dev` |
| Branch | `feat/cardx-issuer` |
| Design | none (one more chip in the existing bank chip row) |
| Depends on | none (JJ-21 is merged) |
| Likely files | `src/lib/banks.ts` (`BANKS`), `src/lib/statement/newCard.ts` (`CARD_BANK`), `src/lib/statement/newCard.test.ts`, `src/lib/bankStatement/match.ts` (check only, ~line 90), `docs/REGRESSION.md` |

**User story:** As a CardX card holder, I want CardX to be its own bank in the card form, so that my card is not labelled SCB and shared limits do not mix with SCB cards.

**Now (checked against code):**
- The card form chips come from `BANKS` in `src/lib/banks.ts` (`CardForm.tsx:129` maps it); there is no `CardX` entry. Colour comes from the same list (`bankColor`), so a bank colour map does not exist elsewhere.
- `CARD_BANK` in `src/lib/statement/newCard.ts:7` maps `cardx: 'SCB'`, so `cardDraftFrom` fills the new card from a CardX statement as `SCB`.
- Shared limit groups by exact `bank_name` (`CardForm.tsx:45` filters `c.bank_name === f.bank`), so after the change CardX cards only share a limit with other CardX cards. No change needed there.
- `src/lib/bankStatement/match.ts:90` lists `cardx` as a card word under the `scb` issuer. It reads `${bank_name} ${card_name}`, so a card with bank `CardX` still matches a bank-statement row that names SCB plus a credit word. Verify with a test.

**Suggested fix:**
- Add `['CardX', <colour>]` to `BANKS`, before `'อื่นๆ'` (colour is a dev pick that reads differently from SCB's `#1E293B`; PO may change it).
- Change `CARD_BANK.cardx` to `'CardX'`.
- Update `newCard.test.ts` (the CardX case now expects `CardX` and its chip colour).
- Add a `match.ts` test: a card with `bank_name: 'CardX'` is matched by an SCB-named bank row with a credit-card word or its last 4 digits.

**Acceptance criteria**
- [ ] The card form shows a `CardX` chip with its own colour; picking it saves `bank_name = 'CardX'`.
- [ ] Importing a CardX statement into a new card pre-fills bank `CardX` with that chip's colour (not `SCB`).
- [ ] A CardX card and an SCB card never appear in each other's shared-limit pool list; two CardX cards can share a limit.
- [ ] A bank-statement row that pays a `CardX` card still matches it (test in `match` tests).
- [ ] Existing cards saved as `SCB` are not changed by the app (no migration).
- [ ] `npm test`, lint and build pass; `docs/REGRESSION.md` statement-import / cards flow gets a line: "import a CardX statement, new card is bank CardX; add a card by hand and the CardX chip exists".

**junior can do:** the `BANKS` entry and the `newCard.test.ts` expectation update.

**Decided (PO, 26 Dec):** existing CardX cards saved as `SCB` are NOT migrated automatically. Users change the bank themselves in the edit-card form.

**Out of scope (noted):** auto-moving existing cards; other issuers.

---

### JJ-103 · Linked-transactions multi-delete: no URL-length limit (RPC with an id array)
| | |
|---|---|
| Status | **Parked · low priority** (PO 24 Dec 2026: do later as an enhance; a card rarely has hundreds of linked rows) |
| Phase / Priority | Enhance · low |
| Size | S–M |
| Owner | `feature-dev` |
| Branch | `feat/bulk-delete-rpc` |
| Design | none (no UI change) |
| Depends on | JJ-100 (merged, PR #201) |
| Likely files | new migration (next free number after `0017`; check open branches), `src/lib/db.ts` (`removeTransactions`), `src/store/data.ts`, tests, `docs/REGRESSION.md` |

**User story:** As a user with a very long list of linked transactions, I want "เลือกทั้งหมด" then delete to work in one go, so that I do not have to delete in several rounds.

**Now:** `removeTransactions` in `src/lib/db.ts` runs `supabase.from('transactions').delete().in('id', ids)`, so every id goes into the request URL. With several hundred ids the URL can exceed the limit and the request fails. It fails safely (rows roll back, error shown), but the user cannot delete them all at once.

**Findings / suggested fix:**
- Add a Postgres function, e.g. `delete_transactions(ids uuid[])`, `security invoker` (RLS applies) and also `where user_id = auth.uid()`. Returns the number of deleted rows. Ids are sent in the POST body, so there is no URL limit.
- `removeTransactions` calls it through the existing `rpc` helper. Single statement = still all-or-none.
- Keep the store's optimistic update / rollback and the error message from JJ-100 unchanged.
- Migration: begin/commit, `create or replace function`, grant execute to `authenticated` only. Never edit a merged migration.
- Not urgent: do it only when the PO moves it into a sprint, or if a user reports the failure.

**Acceptance criteria:**
- [ ] Deleting 1000 selected rows in one action succeeds (no URL-length error).
- [ ] All-or-none: if the call fails, no row is deleted and the existing error + rollback behaviour still shows.
- [ ] RLS respected: ids belonging to another user are not deleted (function does not bypass RLS and filters on `user_id`).
- [ ] Migration is a new file with begin/commit, no edit of old migrations.
- [ ] Unit test: `removeTransactions` calls the rpc with the full id array (including 1000 ids) and propagates errors; store rollback test still passes.
- [ ] `docs/REGRESSION.md` flow for multi-delete updated (large selection).
- [ ] `npm test`, `npm run lint`, `npm run build` pass.

**Out of scope (noted):** any UI change; undo; deleting rows that are not linked to a card.

### JJ-46 · ช่องกรอกจำนวนเงินทุกช่อง: ใส่ `,` ให้ระหว่างพิมพ์ และเติม `.00` เมื่อออกจากช่อง (enhancement)

| | |
|---|---|
| Status | **Opened, not to be started yet** · waiting for the PO to start it |
| Type / size | Enhancement · M (small helper, but 13 inputs in 11 files to change and test) |
| Owner | `feature-dev` opus (a wrong format silently saves a wrong amount) |
| Branch | `feat/money-input-format` |
| Design | none, looks stay the same. PO screenshot: `ยอดที่ใช้ไป` in "แก้ไขบัตร" shows `100000` |
| Migration | none |
| Depends on | nothing. Shares files with JJ-39 (`WalletForm.tsx`), JJ-01 (`InstallmentSheets.tsx`) and other form tickets: don't run in parallel |
| Files likely touched | new: `src/components/ui/MoneyField.tsx`, a pure formatter in `src/lib/` + tests · edit: the 11 form files below, `WalletFormModel.ts` if the minus handling moves, `docs/REGRESSION.md` (once JJ-45a is merged) |

**User story:** As a user I want the amount I type to get its thousands separators as I type, so I can see at once whether it is 10,000 or 100,000.

**Now:** every money input only filters characters with `moneyOnly` (`src/components/ui/controls.tsx`). It keeps commas the user types but never adds any, and the decimal keypad on iOS has no comma key. Saved amounts are filled in with `String(number)`, so also without commas.

**Expected (PO):**
1. **While typing:** commas appear at once, with the keyboard still open. No tap elsewhere needed.
2. **When the user leaves the field** (✓ / hide keyboard, tap elsewhere, next field = `blur`): it is completed to 2 decimals.

| User does | Field shows |
|---|---|
| types `2` → `2` → `0` → `0` | `2` → `22` → `220` → `2,200` |
| then hides the keyboard | `2,200.00` |
| types `1000`, hides the keyboard | `1,000.00` |
| types `1234567` | `1,234,567` |
| deletes the last digit of `2,200` | `220` |
| types `1000.5`, hides the keyboard | `1,000.5` → `1,000.50` |
| types `1000.` (still typing) | `1,000.` (the dot must not disappear) |
| leaves the field empty | stays empty, the placeholder shows, **not** `0.00` |

**In scope: all 13 money inputs**

| # | Screen | Field | File (`src/features/`) |
|---|---|---|---|
| 1 | เพิ่ม/แก้ไขบัตร | วงเงิน / วงเงินร่วม | `cards-and-debt/CardForm.tsx` |
| 2 | เพิ่ม/แก้ไขบัตร | ยอดที่ใช้ไป | `cards-and-debt/CardForm.tsx` |
| 3 | รายการผ่อนในบัตร | ยอดต่องวด | `cards-and-debt/InstallmentSheets.tsx` |
| 4 | ชำระบิลบัตร | ระบุเอง (raw `<input>`) | `cards-and-debt/PaySheet.tsx` |
| 5 | เพิ่ม/แก้ไขรายการ, จากสลิป | จำนวนเงิน | `chat-logger/TransactionForm.tsx` |
| 6 | สินเชื่อ | ยอดคงเหลือ / เงินต้นคงเหลือ | `loans/LoanSheets.tsx` |
| 7 | สินเชื่อ | ค่างวด / เดือน | `loans/LoanSheets.tsx` |
| 8 | แก้ไขรายการจาก Statement | ยอดเงิน | `statement-import/RowEditor.tsx` |
| 9 | รายการประจำ | ยอดต่อเดือน / ปี / รอบ | `subscriptions/SubscriptionForm.tsx` |
| 10 | เงินเข้า / จ่ายออก / โอน | จำนวนเงิน + quick amount buttons | `wallets/WalletFlowSheet.tsx` |
| 11 | เพิ่ม/แก้ไขกระเป๋า | ยอดเงินตอนนี้ (raw `<input>`, may be negative when editing) | `wallets/WalletForm.tsx` |
| 12 | บัญชีเงินออม / พอร์ตลงทุน | ยอดเงินตอนนี้ / มูลค่าพอร์ต | `accounts/AccountForm.tsx` |
| 13 | ฝาก / ถอน | จำนวนเงิน | `accounts/TransferSheet.tsx` |

**Not money, must not change:** interest rates (`CardForm` ดอกเบี้ย, `LoanSheets` ดอกเบี้ย; both use `moneyOnly` today), เลข 4 หลักท้าย, days, number of installments, months per cycle. The chat text box is free text and also stays as it is.

**Approach:** one shared money input that does the formatting, used by all 13, instead of formatting in each form. Don't change `moneyOnly` itself: the interest rate fields use it. `toNumber` already ignores commas, so validation, calculations and what is saved stay the same.

**Watch out for:**
- **Caret:** reformatting a controlled input can send the caret to the end. Typing or deleting in the middle must keep it next to the same digit. Backspace right after a comma must not get stuck.
- **`WalletForm`:** `baseTouched` decides whether a new balance is saved. Formatting on blur or on opening must not set it, or just opening and leaving the field writes a balance adjustment.
- **Minus:** saved balances can be negative (overdrawn wallet, overpaid card). Formatting must never drop the minus and turn `-500` into `500`. `WalletForm` in edit mode still accepts a typed minus: `-1,500.00`.
- **`PaySheet`:** the box is only 124px wide with a ฿ in front; `100,000.00` has to be readable.
- **Save without blur** (Enter / submit while the field has focus) saves the same amount.
- **Amounts set by code** (saved value, slip, statement, quick amount buttons, picking a shared limit) must be formatted too, not only typed ones.

**Acceptance criteria:**
- [ ] All rows of the "Expected" table hold in all 13 inputs, on add and on edit
- [ ] Opening a form with a saved amount shows it formatted (`100000` → `100,000.00`), and saving without changes leaves the data unchanged
- [ ] The saved number equals what was typed; no amount changes because of formatting (test up to at least `999,999,999.99`)
- [ ] At most one dot and 2 decimals can be typed; pasting `฿1,234.50` gives `1,234.50`
- [ ] Editing in the middle and backspacing over a comma keep the caret in place
- [ ] Opening a wallet for editing, tapping the balance and leaving it creates no balance adjustment; negative balances keep their minus
- [ ] Interest rates, last 4 digits, days and installment counts behave as before
- [ ] The decimal keypad still opens (`inputMode="decimal"`, `type` is not `number`), and labels and error messages still work
- [ ] No cut-off text at 375px width with `9,999,999.99`, also in the `PaySheet` box
- [ ] Unit tests for the formatter (typing steps, delete, decimals, empty, paste, negative) and at least one test per form
- [ ] Checked in a real browser on all 13 inputs, and on iOS Safari (simulator or phone) for the ✓ button and the caret
- [ ] `docs/REGRESSION.md` flows that enter an amount are updated (JJ-45 standing rule, once it is merged)
- [ ] `npm test`, `npm run lint`, `npm run build` pass

**junior can do:** table tests of the pure formatter.

**Out of scope:** how amounts are shown outside inputs (`baht()` still hides `.00`), the chat text box, number formats of other locales.

**Questions for PO (non-blocking, defaults chosen):**
1. Tapping a field that shows `1,000.00` again: default hides the `.00` while editing (`1,000`), so more digits can be typed right away, and puts it back on leaving. Real satang such as `.50` stay.
2. A third decimal: default ignores the key press (today `1.239` is accepted and rounded to 1.24 on save).

---

## เฟส 3

### JJ-06 · แท็บสุขภาพการเงิน
| | |
|---|---|
| สถานะ | **พักไว้ (PO 26 ธ.ค.)** ยังไม่ทำเร็วๆ นี้ |
| ดีไซน์ | `3` สุขภาพการเงิน |
| อ้างอิง | `src/features/financial-health/README.md` |

ตอนนี้แถบเมนูล่างในโค้ดมี 3 แท็บ (แชท / สรุปรายเดือน / บัญชีของฉัน) ไม่มีแท็บนี้ ให้คงไว้แบบนี้

> **PO 25 Dec (review):** keep the hidden health tab as it is (`SHOW_HEALTH_TAB` off in `src/features/goals/GoalsTab.tsx`, `src/features/financial-health/README.md`, `profiles.monthly_income`): do not ship, do not delete. Parking it is proposed in JJ-139.

---

## เสร็จแล้ว (มีในโค้ดบน `main`)

| ดีไซน์ | ฟีเจอร์ | อ้างอิงในโค้ด |
|---|---|---|
| `0`, `0b`, `0c` | หน้าแรก เข้าสู่ระบบ สมัคร (รวม Google) | `features/auth`, `services/authService.ts` |
| `1`, `1b`, `1c` | แชทจด ปุ่มบัตรด่วน ปักหมุดบัตร | `features/chat-logger` |
| `1d` | แนบสลิปจากรูป (OCR + QR) | `features/qr-slip-scanner`, PR #2, #13 |
| `1e` | สลับจ่าย / รับ | `lib/direction.ts`, PR #1 |
| `1f`, `6a`–`6d` | พูดแทนพิมพ์ ความยินยอมใช้ AI โหมดพิมพ์อย่างเดียว ถอนความยินยอม | `features/ai`, PR #6, #7, #8, #10 |
| `2`, `2b`, `5b`, `5i` | หน้าบัตร เพิ่ม/แก้/ลบบัตร จัดลำดับบัตร | `features/cards-and-debt`, PR #5 |
| `4`, `4b` | สรุปรายเดือน ปฏิทิน กราฟวงกลม รายวัน | `features/monthly-summary` |
| `5` | แก้ / ลบรายการ | `TransactionForm.tsx` |
| `5c`, `5g`, `5h`, `8a`–`8c` | รายการประจำ รายรับประจำ รอบรายเดือน/3/6/ปี บันทึกอัตโนมัติ ชวนตั้งจากแชท | `features/subscriptions`, `lib/subscriptions.ts`, PR #4, #5, #11 |
| `5d` (เฉพาะแบบ 0%) | รายละเอียดผ่อน ผ่อนเดือนนี้แล้ว ปิดยอด | `InstallmentSheets.tsx` (ดอกเบี้ยดู JJ-01) |
| `5e`, `5f` | ชำระบิล 3 แบบ ที่มาของยอดที่ต้องชำระ | `PaySheet.tsx`, `CardsTab.tsx` |
| `7a`–`7c` | หมวดหมู่ที่ผู้ใช้สร้างเอง | `features/categories`, PR #6 |
| `9a`–`9e` | เงินออม การลงทุน ฝากเงิน (ไม่นับรายจ่าย) | `features/accounts`, PR #12 |
| `9f`–`9j` | วงเงินร่วม สินเชื่อ | `features/loans`, PR #14 |
| `9k` + แถบแยกวงเงิน | แท็บบัตร / สินเชื่อ / หนี้ & แผน แยกยอดวงเงิน | PR #15 |
| `10a`–`10f` | นำเข้า Statement บัตรเครดิต (PDF) ของ ttb, UOB, CardX (JJ-07, PR #31) และกรุงศรี (JJ-08, PR #32) | `features/statement-import`, `lib/statement`, PR #16 |
| `1d` ช่องใบเสร็จ | JJ-02 เมนูใบเสร็จ "เร็วๆ นี้" | `AttachSheet.tsx`, PR #22 |
| `W2` แก้ไข / ลบ | JJ-23 แก้ไขกระเป๋า, JJ-24 ลบกระเป๋า (ซ่อนด้วย `archived_at`) | `features/wallets`, PR #36, #38 |
| `5` เลือกกระเป๋า | JJ-26 เลือกกระเป๋าตอนเพิ่ม/แก้รายการ, JJ-28 ข้อความรายการโอน | `TransactionForm.tsx`, `payMethod.ts`, PR #39 |

---

## นำเข้า Statement บัญชีธนาคาร (ดีไซน์ B1–B5) · เขียนเตรียมไว้ ยังไม่ทำ

> **All three tickets: เขียนเตรียมไว้ ยังไม่ทำ · รอ PO สั่งเริ่ม.** Answers JJ-31 PO question 4 ("when to open the bank statement ticket"): design B1–B5 exists (23 Dec 2026) and sample files are in `example data/account-statement/`.
> Order: **JJ-42** (parser, done) · **JJ-43** (data + migration, after JJ-38) · **JJ-44** (screens, after JJ-43, JJ-39 and JJ-37). Split so each ships alone and no two touch the same file at once.
> Design (canvas https://claude.ai/artifact/SDwz7kXqgrEoqxyKRemBGQ, file `project/Wallet.dc.html`, row "เปิดนำเข้า Statement บัญชีธนาคาร"): board W13 verified by the main session on 23 Dec 2026 (see JJ-44 review). The BA still cannot open the canvas, so whoever takes JJ-44 compares the other screens (B1–B5, W10, W10b, W10c, W11, W12, W2) and reports anything that differs.

---

## Revise: รอบบิลจริง (ดีไซน์ R0, R0b, R0c · อ้างอิง R1–R17)

> **JJ-50 done (PR #97), moved to `docs/BACKLOG-DONE.md`; JJ-51–55 written, waiting for PO go-ahead.** PO answered JJ-50 a–d on 23 Dec 2026: **no payday anywhere this round** (many users have no regular income, so it can't be known); b–d as recommended.
> **Differs from the design on purpose:** R0 shows "ถึงเงินเดือนเข้า 25 ธ.ค.", "ก่อน 25 ธ.ค.", a "เงินเดือนเข้า" divider and "จะตัดยอดก่อนเงินเดือนเข้า". All of these are dropped or reworded below; follow the tickets, not R0, on these points.
> **Design source:** canvas https://claude.ai/artifact/SDwz7kXqgrEoqxyKRemBGQ, row "Revise: รอบบิลจริง". **R0 = `CycleApp.dc.html` (clickable) is the reference**; R0b = `CycSumNoCard` (no card, no debt), R0c = `CycSumCardOnly` (cards only), R0 = cards + loan. Prototype code: `Main.dc.html` (prop `cycleMode`), `Wallet.dc.html`, `CycleApp.dc.html`. R1–R17 are reference mockups: their sample numbers differ from R0; **where they disagree, R0 wins.** PO change notes: `.claude/team-board.md`, entries of 2026-12-23 "Revise รอบบิลจริง".
> **PO decisions behind this** (2026-12-23): a card shows at most two buckets, latest bill and spending this cycle · `initial_balance` counts entirely as the latest bill · amounts near the cut-off are estimates, a statement import makes them exact · an unpaid or part-paid bill carries into the next bill as is · interest is a separate estimate, never added to the balance · no red overdue alarm, a soft "paid?" prompt instead.
> **Order:** JJ-50 (logic, first) → JJ-51 (cards), JJ-52 (chat), JJ-53 (monthly summary) and JJ-55 (W1) in parallel, they own different files → JJ-54 (all-cards page, after JJ-53).

### Money rules (apply to JJ-50 to JJ-55)

1. **Only three money words:** "ต้องจ่ายรอบนี้" / "หนี้ทั้งหมด" / "เหลือใช้ได้". Remaining credit is **"วงเงินว่าง"** everywhere (never "ว่าง", "คงเหลือ", "ใช้ได้อีก").
2. **บิลล่าสุด (latest bill)** = what the card owed on its latest statement day: the imported statement's amount, or what the user typed (`initial_balance`), plus/minus rows up to that day. **ยอดรูดรอบนี้ (spending this cycle)** = card charges after the latest statement day; not due yet.
3. **Billed or not yet (one rule, every screen):** a card charge dated **after** that card's statement day is "ยังไม่ตัดรอบบิล". If this month's statement day has **not been reached yet**, every charge of this month on that card is "ยังไม่ตัดรอบบิล". Implemented once (`isUnbilled`, JJ-50); no screen re-implements it.
4. **Estimates carry `~`** (spending this cycle, "เหลือใช้ได้", a bill built from chat rows). Amounts from a statement are shown exactly as printed, with satang, no `~`. Estimated interest is rounded to whole baht and **never added** to any debt total.
5. **No red for overdue, no blaming words** ("ค้างชำระ", "เลยกำหนดแล้ว!" etc. are not used). Overdue is neutral grey text.
6. **วงเงินว่าง** = limit − (unpaid part of the latest bill + installment periods still to come + spending this cycle). For a shared limit, the sum over every card in the pool. The installment period already inside the bill is counted once (see JJ-50 point 6).
7. **เหลือใช้ได้** = all money in wallets − every unpaid latest card bill − loan installments and recurring payments (not on a card) still unpaid this month. No payday and no date in the label (PO, 23 Dec). Spending this cycle is not deducted.
8. **Same number on every screen:** amount on the card in the carousel = "ต้องจ่ายรอบนี้" in card detail = that card's row in the all-cards page. Sum of every card's spending this cycle = "ยังไม่ตัดรอบบิล" in the monthly summary. **PO 23 Dec:** the summary's "ยังไม่ตัดรอบบิล" counts **this calendar month's** charges only, while a card's 🛒 covers the whole cycle (it can include last month's tail), so the two may differ when a cycle started last month. Equality holds only when every cycle started this month.

### Worked example (fake numbers; use it in tests)

Today **20 Dec 2569**. Wallets total **฿50,000**.

| Card | Statement / due day | Limit · APR | Latest bill | Paid | This cycle |
|---|---|---|---|---|---|
| A | 3 / 23 | ฿80,000 · 16% | bill of 3 Dec: ฿10,000 (incl. ฿700 charged 1–3 Dec) | ฿0 | charges 4–20 Dec ฿1,800 |
| B | 24 / 10 next month | ฿30,000 · 16% | bill of 24 Nov: ฿3,000, due 10 Dec | ฿3,000 on 8 Dec | 24 Dec not reached → all Dec charges ฿2,500 |
| C | 10 / 25 | ฿20,000 · 16% | added 18 Dec, `initial_balance` 0 → no bill yet | – | ฿400 on 19 Dec |

Other: cash/transfer spending this month ฿5,000 · rent ฿8,000 recurring from a wallet on 24 Dec (unpaid) · car loan ฿6,200 due 28 Dec (unpaid).

Expected:
- A: ต้องจ่ายรอบนี้ `~฿10,000` (฿700 of chat rows are inside the bill, so it is an estimate until a statement for 3 Dec is imported) · due in 3 days · minimum ฿800 · interest if unpaid ~฿133 (10,000 × 16% / 12) · this cycle ~฿1,800 · วงเงินว่าง ฿68,200.
- B: จ่ายครบแล้ว · this cycle ~฿2,500 · cuts on 24 Dec, due 10 Jan.
- C: "ยังไม่มีบิล บิลแรกจะออกวันที่ 10 ม.ค. 70" · this cycle ~฿400.
- เหลือใช้ได้ = 50,000 − 10,000 (A) − 8,000 (rent) − 6,200 (loan) = **~฿25,800**.
- Cards tab box: บิลที่ยังต้องจ่าย (บัตร + สินเชื่อ) ฿16,200 (A 10,000 + loan 6,200) · ครบถัดไป 23 ธ.ค.
- Monthly summary: จ่ายสด/โอน ฿5,000 · รูดบัตรอยู่ในบิลแล้ว ฿700 · งวดผ่อนในบิล ฿0 · ยังไม่ตัดรอบบิล ~฿4,700 (1,800 + 2,500 + 400) · ใช้ไป ฿10,400.

### JJ-62 · หนี้ & แผน and loan list still use "คงเหลือ" and the calendar-month due (waiting for PO/design)

| | |
|---|---|
| Status | **Parked** · PO 25 Dec: not now, do not start |
| Phase / Priority | Phase 1 · medium |
| Size | M |
| Owner | `feature-dev` sonnet |
| Branch | `feat/debt-plan-billing-cycle` |
| Design | R14 (not drawn for this round) |
| Depends on | JJ-51 |
| Likely files | `src/features/cards-and-debt/*` (หนี้ & แผน, loan list) |

**Now:** หนี้ & แผน and the loan list still say "คงเหลือ" (money rule 1 allows only "ต้องจ่ายรอบนี้" / "หนี้ทั้งหมด" / "เหลือใช้ได้", and "วงเงินว่าง"). The หนี้ & แผน "ต้องจ่ายเดือนนี้" still comes from `cardView.remaining` (calendar month), not the JJ-50 cycle, so it can disagree with the cards tab.

**Questions to answer first:**
- a. Design for หนี้ & แผน with the cycle numbers (R14)?
- b. Which word replaces "คงเหลือ" on loans (suggest "หนี้ทั้งหมด" for the loan total)?

**Acceptance criteria (once answered):**
- [ ] "ต้องจ่ายเดือนนี้" for cards equals the sum of the cards tab `due` values.
- [ ] No "คงเหลือ" on these screens. `npm test`, lint, build pass.

### JJ-64 · Loan payment by credit card would be counted twice in the monthly summary (guard, low)

| | |
|---|---|
| Status | **พักไว้ (PO 26 ธ.ค.)** · was: written ahead, not started · only when the case becomes reachable |
| Phase / Priority | low |
| Size | S |
| Owner | `bug-fixer` opus |
| Branch | `fix/loan-card-double-count` |
| Design | none |
| Depends on | none |
| Likely files | `src/lib/calculators.ts` (`monthSpendSplit`), tests |

**Now:** a loan payment made by credit card would count twice: in box 3 (`loanPaid`) and in ใช้ไป "รูดบัตร" via `monthSpendSplit`. It is unreachable today: `payLoan` always records cash and `editPayment` can't change the method.

**Acceptance criteria (do when it becomes possible):**
- [ ] `monthSpendSplit` excludes `isLoanPayment` rows from the card parts (billed, installments, unbilled) as it does from cash/transfer.
- [ ] A test with a loan payment row paid by card: ใช้ไป excludes it, box 3 includes it once.

### JJ-69 · Login-screen illustration still has a rose "บิลครบในอีก 3 วัน" chip (PO question, low)

| | |
|---|---|
| Status | **พักไว้ (PO 26 ธ.ค.)** (was: Waiting on PO) |
| Phase / Priority | low |
| Size | S |
| Owner | `feature-dev` (main session) once answered |
| Branch | `fix/auth-illustration-chip` |
| Design | needs PO answer |
| Depends on | none |
| Likely files | `src/features/auth/AuthScreens.tsx` (about line 125) |
| Migration | none |

**Now:** the illustration on the login screen shows a rose chip "บิลครบในอีก 3 วัน". The no-red rule (JJ-52, money rule 5) removed red bills warnings from the app; this chip is still rose.

**Questions to answer first (PO):**
a. Restyle the chip to a neutral colour (same text), change the text, or keep it as decoration only?

**Acceptance criteria (after answer):**
- [ ] The chip follows the PO answer; no rose/red left on the screen. `npm test`, lint, build pass.

### JJ-76 · Moving a "ผ่อนเดือนนี้แล้ว" payment into an already ticked cycle gives the plan two periods there (bug, follow-up of JJ-67)

> **Superseded by JJ-117 (review 25 Dec):** the "ผ่อนเดือนนี้แล้ว" button and per-payment periods are removed, so this cannot happen. Do not start.

| | |
|---|---|
| Status | **Closed, not doing** · superseded by JJ-117 (25 Dec) |
| Phase / Priority | Phase 1 · low (no figure changes today, the two ticks are only in the wrong cycle) |
| Size | S |
| Owner | `bug-fixer` **model opus** (money) then `tester` |
| Branch | `fix/move-installment-payment` |
| Design | none |
| Depends on | #116 merged (`TransactionForm.tsx`); after JJ-74 (both change `editPayment`) |
| Likely files | `src/lib/calculators.ts`, `src/features/chat-logger/TransactionForm.tsx`, `src/store/data.ts`, tests |
| Migration | none |

**User story:** As a user who corrects the date of an installment payment, I don't want one bill to end up with the same plan paid twice.

**Now:** `reallocatePayment` returns null for `installment` rows (they keep their tick whatever the date), and nothing checks the cycle the row moves into. `payInstallmentMonth` refuses a second tick in a cycle, editing does not.

**Repro (fake numbers):** statement day 3, plan 3,500 x 10. "ผ่อนเดือนนี้แล้ว" on 10 Nov and on 5 Dec (2/10). Edit the 10 Nov one to 11 Dec.
- Actual: saved. Both rows are in the Dec cycle, Nov has none, plan still 2/10, bill and `due` unchanged.
- Same when the Dec tick came from a full bill payment instead.

**Confirmed** on `main` (496718e) with both variants. **Not found:** any total, bill or `due` that becomes wrong from this alone. Not checked in a browser.

**Questions to answer first (PO):**
a. What happens on save? **Recommend: refuse the date** and show an inline error in "แก้ไขรายการ" (BA draft: "รอบนี้จ่ายงวดผ่อนนี้แล้ว เลือกวันอื่น"). Alternatives: allow as now and close this ticket; or ask to delete the duplicate row.

**Acceptance criteria (if a = refuse):**
- [ ] The repro cannot be saved: the error shows, the row and the plan stay as they were. Both variants.
- [ ] A move within the same cycle, or into a cycle with no tick for that plan, saves as today.
- [ ] Amount, title and wallet edits of a row already sharing a cycle still save.
- [ ] A move across the statement day itself follows JJ-58.
- [ ] Tests for the above. `npm test`, lint, build pass.
- [ ] `docs/REGRESSION.md` flow updated. E2e spec optional; if skipped, `ba` opens a follow-up.

**Out of scope (noted):** "ปิดยอดผ่อน" rows (they cover every period left) · two ticks that already exist.

---

### Not in this round (whole revise)

Payday / "ก่อนเงินเดือนเข้า" (PO 23 Dec: users may have no regular income) · red overdue alarms · late fees · exact interest calculation · new card form R16 (keep 2b) · new pay sheet R10 (keep 5e) · changes to wallets, investments or how chat records rows · "หนี้ & แผน" R14 and card sort by "หนี้ทั้งหมด" R17 (a later ticket when the PO asks) · R11 "จ่ายเร็ว ๆ นี้" (replaced by the R0 box in JJ-51).

---

## New feature: รายการทั้งหมด (design N1–N3)

Design: canvas row "ฟีเจอร์ใหม่ · รายการทั้งหมด" · `N1` = `AllTxEntry.dc.html`, `N2` = `AllTxList.dc.html`, `N3` = `AllTxFilter.dc.html`. Prototype code is in `Main.dc.html` behind the prop `allTxOn` (state `allTx`, `atFilter`, view model `atVM`).

**Flag decision:** no feature flag in code (the app has no flag system). The page is on for everyone. To avoid a link to a page that does not exist, JJ-78 and JJ-79 ship in **one PR**; JJ-80 and JJ-81 follow.

**Shared rules for JJ-78 to JJ-81**

- **One source of rows.** The page reads `useData((s) => s.transactions)`, the same rows as the monthly summary and the calendar (`monthSummary` in `src/lib/calculators.ts`, `DaySheet.tsx`). No new fetch, no copy of the list.
- **Kind of each row** (one pure function in `src/lib/`, e.g. `allTransactions.ts`, with tests):

  | Row | Kind | Amount shown |
  |---|---|---|
  | `INCOME` | รายรับ | `+฿` green (`text-emerald-700`) |
  | `EXPENSE` without `metadata.loan_id` | รายจ่าย | `−฿` dark |
  | `EXPENSE` with `metadata.loan_id` (loan payment) | ชำระบัตร / โอนเก็บ (PO 24 Dec) | no sign, grey |
  | `CARD_BILL_PAYMENT` | ชำระบัตร / โอนเก็บ | no sign, grey |
  | `TRANSFER` (deposit, withdraw, wallet) | ชำระบัตร / โอนเก็บ | no sign, grey |

- **Totals match the summary (PO 24 Dec):** "รับ" = `monthSummary(...).income` (= box "เงินเข้า", without "รอเข้า"); "จ่าย" = `monthSummary(...).expense` (= total of the category pie, rows only). It is **not** the "ใช้ไป" box: "ใช้ไป" also holds installment periods billed this month, which are not rows. Count = all rows of the month, every kind. Reuse `monthSummary`, don't recompute the rules.

---


## Lab: new bottom menu "เป้าหมาย" (design G1–G4, S1–S3) · รอ PO สั่งเริ่ม

Design: Claude Design canvas row "ทดลอง (Lab) · เมนูล่างใหม่ เป้าหมาย", main file `DebtGoal.dc.html` (playable). Artboards: `G1` debt, no goal yet · `G2` set debt goal · `G3` debt goal in progress · `G4` celebration card in chat · `S1` no debt, invite to save · `S2` set savings goal · `S3` savings goal in progress. Row "พักไว้" (`G0` goals menu with the health tab, screen `3` financial health) gets no ticket this round (see JJ-06).

**Every ticket here is Lab: status "รอ PO สั่งเริ่ม". Nobody starts one until the PO says so.** Dev takes layout and copy from the artboard; where the artboard and the ticket disagree on a rule or a number, the ticket wins and the PR says so.

**Split and order**

| # | Ticket | Size | Needs |
|---|---|---|---|
| 1 | JJ-83 Data: `goals` table + pure goal math in `src/lib/goals.ts` (no UI) | M | none |
| 2 | JJ-84 Menu "เป้าหมาย", move "หนี้ & แผน" there, `G1` + `G2` | M | JJ-83 |
| 3 | JJ-85 Debt goal in progress `G3` | M | JJ-84 |
| 4 | JJ-86 Savings goal `S1`–`S3` | M–L | JJ-84 (menu), JJ-83 |
| 5 | JJ-87 Celebration card in chat `G4` (enhance, last, PO may skip) | S–M | JJ-85 |

JJ-85 and JJ-86 can run in parallel after JJ-84 (different files except `src/store/data.ts` goal actions, which JJ-83 adds). All are money display: `feature-dev` **opus**, `--model opus --review-model opus`.

**Shared rules for JJ-83 to JJ-87**

- **One source of debt.** "หนี้ทั้งหมด" of a goal = `debtParts(cards, loans.map((l) => l.balance)).total` (`src/lib/calculators.ts:436`), the same number the "หนี้คงเหลือทั้งหมด" box shows (`DebtSummary`, `CardsTab.tsx:568`). Cards and loans soft-deleted by JJ-82 are already left out of it. Never recompute it another way.
- **One debt item ("ก้อน")** = one card with `owed > 0` or one loan with `balance > 0`, as in `payoffOrder` (`calculators.ts:405`). A card holds its normal spending and its installments left in one item, so installment periods and loan periods are inside the monthly amount, not added on top.
  Note: the sum of item balances can differ from the total when a card has a credit (negative normal spending): `debtParts` floors normal spending per card, `owed` floors the card as a whole. Ring and totals use `debtParts`; item balances are only for the list and "closed" checks.
- **Payments this month** = rows of the current calendar month with `type = 'CARD_BILL_PAYMENT'` plus loan payments (`isLoanPayment`, `src/lib/loans.ts:12`), from `useData.transactions`. No new fetch.
- **Average paid now** ("ตามที่จ่ายอยู่ตอนนี้") = total of those rows over the 3 full calendar months before the current month ÷ the number of those months that have at least one such row (1–3). No row in all 3 months → no average (option disabled, see JJ-84).
- **Month counting.** A goal of N months counts the current month as month 1: set in Dec 2569 with 6 months → target month พ.ค. 2570. "เดือนที่เหลือ" = months from the current month to the target month, both included, at least 1.
- **Money rounding.** Monthly amounts round **up** to whole baht (`Math.ceil`), so paying the shown amount every month reaches the goal. Totals use `round2` as elsewhere.
- **Interest is not modelled.** Every screen that shows a monthly debt amount shows "ยังไม่รวมดอกเบี้ยที่จะเกิด".
- **Tone.** Behind plan = amber (`amber-*`) or neutral, on plan / passed = green (`emerald-*`). No red, no blaming words ("ไม่ถึง", "ล้มเหลว", "ต้องพยายามมากกว่านี้"). Behind copy states the gap only: "ยังขาดอีก ฿X เดือนนี้".
- **Real data.** Tests and fixtures use made-up names and amounts only.

### JJ-86 · Savings goal (`S1`, `S2`, `S3`)

| | |
|---|---|
| Status | **รอ PO สั่งเริ่ม** (Lab) · PO decided 26 Dec: goal is tied to a savings wallet (JJ-138); design must be updated first |
| Phase / Priority | Lab · medium |
| Size | M–L (may split: `S1`+`S2` then `S3`) |
| Owner | `feature-dev` **opus** (`scripts/dispatch.sh JJ-86 feat/savings-goal --model opus --review-model opus`) |
| Branch | `feat/savings-goal` |
| Design | `S1`, `S2`, `S3` |
| Depends on | JJ-84 merged (menu), JJ-83 |
| Likely files | new `src/features/goals/SaveGoalStart.tsx` (`S1`), `SaveGoalSetup.tsx` (`S2`), `SaveGoalProgress.tsx` (`S3`), `GoalsTab.tsx`, `src/store/ui.ts` (`walletFlow` sheet gets optional `toId`), `src/features/wallets/WalletFlowSheet.tsx` (use `toId`), `src/features/wallets/WalletDeleteSheet.tsx` (warning line) |
| Migration | none (JJ-83 table) |

**User story:** As a user (with or without debt), I want to set an amount to save by a month in a savings wallet and see my progress, so that I save steadily.

**PO decision 26 Dec 2026 (JJ-138): the goal lives on a savings wallet.** A savings goal is a target (amount, month) attached to one `save` wallet; progress is that wallet's balance, the same figure as บัญชีของฉัน. Rules that follow:
- Every goal has a wallet (`account_id` required for `kind: 'save'`); no goal without a wallet and no separate deposit ledger. "โอนเข้าเป้านี้" stays the normal wallet transfer.
- The S2 wallet choice (new `save` wallet or an existing one) already matches this. Keep the S1–S3 screens below as the scope; the design `S1`–`S3` must be updated to the wallet-based version first (wallet shown on S2 and S3, wallet balance as progress, wallet-gone state) before a dev starts. Design task goes to the Design canvas; this ticket stays "รอ PO สั่งเริ่ม".
- Open for design: whether the wallet row in บัญชีของฉัน shows a small progress bar for its goal.

**`S1` · no debt, no savings goal**
- Praise line that there is no debt left (artboard copy).
- Idea chips: "เที่ยว", "เงินสำรองฉุกเฉิน", "ของชิ้นใหญ่", "ตั้งเอง". A chip fills the name in `S2` ("ตั้งเอง" leaves it empty).
- Button "ตั้งเป้าเก็บเงิน" → `S2`.

**`S2` · set the goal**
- Fields: ชื่อเป้า (required, ≤ 40 chars), ยอดที่อยากได้ (บาท, > 0), อยากได้ภายในเดือนไหน (month picker from next month up to 10 years; default 12 months), เก็บไว้ในกระเป๋าไหน.
- Wallet choice: default "สร้างกระเป๋าเงินเก็บใหม่ชื่อ '<ชื่อเป้า>'" (kind `save`, created on start with `base_amount` 0, default colour of `save`) or one of the user's active `save` wallets (`walletGroups` savings group, `src/lib/wallets.ts:184`) with its balance. Wallets already linked to an active goal are not offered (only one active savings goal anyway).
- Live: "ต้องเก็บเดือนละ ฿X" = `ceil((target − balance of the chosen wallet now) ÷ months)`; new wallet balance = 0. Target ≤ balance → "กระเป๋านี้มียอดถึงเป้าแล้ว" and the start button is disabled.
- "เริ่มเป้าเก็บเงิน" → create the wallet if needed, then `createGoal({ kind: 'save', name, target_amount, target_month, account_id, start_amount: balance, monthly_amount })` → `S3`. If wallet creation succeeds and the goal fails, the wallet stays (it is a valid wallet) and an error toast says to try again; no half goal.
- Edit ("แก้เป้า" in `S3`): change name, amount, month; wallet change only when the wallet is gone (edge 1). `start_amount` stays.

**`S3` · in progress (from `saveProgress`)**
- Ring "เก็บได้ X%"; "เก็บได้แล้ว ฿X" (= the linked wallet balance, same as บัญชีของฉัน) · "ต้องเก็บเดือนละ ฿X" · "ถึงเป้าภายใน <เดือน>".
- On plan / behind: green "ตามแผนแล้ว" or amber "ยังขาดอีก ฿X เดือนนี้" (`gap`); no red.
- Milestones 25 / 50 / 75 / 100% with "ผ่านแล้ว" / "ใกล้แล้ว".
- Buttons "แก้เป้า" (→ `S2` edit) and "โอนเข้าเป้านี้" → opens the existing wallet flow sheet (`W5`, `{ kind: 'walletFlow', mode: 'xfer' }`) from the default wallet with the destination already set to the goal wallet: add optional `toId` to the sheet kind (`src/store/ui.ts:42`) and use it as the initial `toId` (`WalletFlowSheet.tsx:42`). The user can still change both. If the goal wallet is the default wallet, source = the first other active wallet.
- With debt, `S3` shows as a second card under the debt part (JJ-84 §2).

**States:** none (`S1`, or the link when there is debt) · setting (`S2`) · onTrack · behind · overdue · reached · walletGone.

**Edge cases**
1. **Linked wallet deleted** (archived): `walletGone`: "กระเป๋าของเป้านี้ถูกลบแล้ว" with "เลือกกระเป๋าใหม่" (→ `S2` with only the wallet field open; `start_amount` reset to the new wallet balance) or "เลิกเป้านี้". The wallet delete sheet shows before deleting: "กระเป๋านี้ผูกกับเป้า '<ชื่อ>' อยู่" (warning, not a block).
2. **Withdrawal from the goal wallet:** `saved` and % go down, milestones recompute (may go back), behind state may appear; no blaming copy.
3. **Reached before the month** (saved ≥ target): `reached`: 100%, celebration from the artboard, buttons "ตั้งเป้าใหม่" and "เสร็จ" (`completeGoal`). Money stays in the wallet.
4. **Target month passed, not reached:** `overdue`: amber "เลยเดือนเป้ามาแล้ว · ยังขาด ฿X" + "ตั้งเดือนใหม่" (→ `S2` edit).
5. **Debt to no debt / no debt to debt:** the savings goal is not touched; only the debt part changes (JJ-84 table).
6. **Wallet balance already ≥ target at start:** start blocked (see `S2`).
7. **Wallet balance changed from elsewhere** (transfer out to pay a card, statement import): numbers follow the wallet; nothing stored.

**Acceptance criteria**
- [ ] Given no debt and no savings goal, then Goals shows `S1` with the 4 ideas; "เที่ยว" opens `S2` with the name "เที่ยว".
- [ ] Given target 60,000 in 12 months, new wallet, then "ต้องเก็บเดือนละ ฿5,000"; with an existing wallet holding 12,000, then ฿4,000.
- [ ] Given "เริ่มเป้าเก็บเงิน" with a new wallet, then a `save` wallet named like the goal appears in บัญชีของฉัน › เงินเก็บ and the goal links to it.
- [ ] Given the goal wallet has 15,000 of 60,000, then `S3` shows 25% and "เก็บได้แล้ว ฿15,000", the same as the wallet row in บัญชีของฉัน.
- [ ] Given "โอนเข้าเป้านี้", then the transfer sheet opens in "โอน" mode with the goal wallet already set as the destination; after a 5,000 transfer the ring and the wallet row both show 20,000.
- [ ] Given a withdrawal back to 10,000, then the 25% milestone is no longer passed and the copy has no blaming words or red.
- [ ] Given the user deletes the goal wallet, then the delete sheet warns first; after the delete `S3` shows the wallet-gone state with both choices.
- [ ] Given saved reaches the target, then the reached state shows; "เสร็จ" saves `done`.
- [ ] Given the user has debt, then "หรือตั้งเป้าเก็บเงินควบคู่ไปด้วย" under the debt goal opens `S2`, and after starting both goals show on the page.
- [ ] `docs/REGRESSION.md`: flow "เป้าเก็บเงิน" (start with a new wallet, transfer in, check ring = wallet balance, withdraw, delete wallet warning).

**Out of scope:** several savings goals at once (DB allows one active per kind); interest on savings; auto transfers; push reminders.

---

## E2E follow-ups from JJ-45b (PR #208, three `test.fixme`)

### JJ-109 · e2e specs for the card/account delete flows (JJ-97, JJ-100, JJ-82 base)

| | |
|---|---|
| Status | Ready |
| Phase / priority | Test coverage · low |
| Size | M |
| Owner | `tester` (test-only, sonnet: no money calculation logic) |
| Branch | `test/card-delete-e2e` |
| Design | none |
| Migration | none |
| Depends on | none (JJ-97 and JJ-100 are merged). WA-6b/WA-6c (JJ-48) are NOT here: they stay in JJ-108 |
| Likely files | new `e2e/specs/card-delete.spec.ts`, `e2e/pages/cards.ts` (add locators), `e2e/support/seed.ts` (only if a seed builder is missing), `docs/REGRESSION.md` |

**User story:** As the PO I want the delete-card flows covered by Playwright, so that `/regression` checks the delete pop-up, the linked-transactions list and multi-delete without manual steps.

**Now:** `docs/REGRESSION.md` section "ลบบัตร/บัญชีแล้วรายการยังอยู่" has SD-1 to SD-17 (JJ-82 base, JJ-97 pop-up and linked list, JJ-100 multi-delete) marked "no spec yet". `e2e/specs/cards-and-debt.spec.ts` covers only CD-31..33; no `SD-*` test exists.

**Findings / suggested fix:** one new spec file `e2e/specs/card-delete.spec.ts`, one `test()` per flow id, title starting with the id (e.g. `SD-3 ...`), following `e2e/specs/_template.spec.ts` and the fixtures in `e2e/support/fixtures.ts`. Seed cards and transactions with `seed.store(...)` (no clicking through other features); made-up names only. Demo mode has no network, so the two offline flows cannot reach a failing save.

Scope (flow id → decision):
- Real tests: SD-1, SD-2, SD-3, SD-4, SD-5, SD-6, SD-7, SD-8, SD-9, SD-10, SD-12, SD-13, SD-14, SD-15, SD-17. Tags as in the REGRESSION table (`smoke` on SD-1, SD-2, SD-3, SD-15) plus `@cards`.
- `test.fixme` with reason "demo store has no remote, save cannot fail": SD-11 and SD-16. Each fixme body states the manual steps in a comment. Try `context.setOffline(true)` first; keep the fixme only if the toast and rollback cannot be reached.
- Not here: WA-6b, WA-6c (JJ-108); CD-5 is already in `cards-and-debt.spec.ts`.

**Acceptance criteria:**
- [ ] `e2e/specs/card-delete.spec.ts` exists with a test for each flow id listed under "Real tests", each asserting that row's Expected column.
- [ ] SD-11 and SD-16 are `test.fixme` with the reason above (or real tests if offline mode works in demo).
- [ ] Tags: REGRESSION `smoke` rows tagged `@smoke`, all tagged with the feature tag used by existing specs.
- [ ] `npx playwright test --list` shows every new test; the agent does not run them (only `/regression` does).
- [ ] `docs/REGRESSION.md`: section header "(JJ-82, no spec yet)" updated to name the spec file; coverage table updated; SD-11/SD-16 marked as fixme.
- [ ] `npm test`, `npm run lint`, `npm run build` pass.

**Out of scope (noted):** WA-6b/WA-6c (JJ-108); running `/regression`; app code changes.

---

## App review 25 Dec (JJ-117 to JJ-139)

Source: code + design-system review approved by the PO on 25 Dec. Suggested order: JJ-121 (T5) → JJ-117 (T1) and JJ-118 (F5) → JJ-120 (T7) → JJ-119 (T2, after T1 and F5 merged) → scope proposals (PO decides) → JJ-126/JJ-127 screen by screen → JJ-134 → JJ-131 → JJ-132.

### JJ-119 · Split `src/store/data.ts` into per-domain modules (no behaviour change)

| | |
|---|---|
| Status | Ready · **start only after JJ-117 and JJ-118 are merged**, and when no open PR touches `src/store/data.ts` |
| Phase / Priority | Tech debt · medium |
| Size | M |
| Owner | `feature-dev` (sonnet; pure move, opus not needed unless logic changes) |
| Branch | `refactor/split-data-store` |
| Design | none |
| Depends on | JJ-117, JJ-118 merged; check `gh pr list` for `src/store/data.ts` before starting |
| Likely files | `src/store/data.ts` → `src/store/data/{core,cards,installments,wallets,accounts,loans,subscriptions,goals,categories,transactions,statements}.ts`, `src/store/data.ts` kept as a re-export barrel |
| Migration | none |

**User story:** As a developer I want the store split by domain so that two tasks rarely edit the same file and a session reads only the part it needs.

**Now:** `src/store/data.ts` is about 1,700 lines. Almost every feature PR touches it, so PRs conflict and merges queue up (e.g. #211 and #217 both edit it now). Agents have to read large slices to find one action.

**Findings / suggested fix:** move code only. `useData`, `refresh`, `commit`/`updateTxs` and the undo/edit queues stay in `core.ts`; domain actions import them. `src/store/data.ts` re-exports every current public name so no import elsewhere changes. Watch for module-level state (`txEdits`, pending queues): it must stay a single instance in `core.ts`. Do it in one PR on a quiet queue.

**Acceptance criteria:**
- [ ] No file in `src/store/data/` over ~400 lines; `src/store/data.ts` only re-exports.
- [ ] Every existing import of `../store/data` still compiles unchanged; no exported name removed or renamed.
- [ ] No behaviour change: all tests pass without edits other than import paths in `src/store/*.test.ts` that mock internals (list any).
- [ ] `npm test`, `npm run lint`, `npm run build` pass.

**Trade-off:**
- Gain: fewer merge conflicts, smaller reads per session (tokens).
- Give up: one large diff that conflicts with every open PR touching the store, so it must run alone, and blame history is harder to follow.

**Out of scope (noted):** changing store logic or the Zustand shape.

---

### JJ-122 · Incremental refresh instead of refetching every table

| | |
|---|---|
| Status | Waiting: after JJ-27 measures where load time goes (รอ PO สั่งเริ่ม JJ-27) |
| Phase / Priority | Performance · medium |
| Size | M–L |
| Owner | `feature-dev` **model opus** (migrations, RLS) |
| Branch | `feat/incremental-refresh` |
| Design | none |
| Depends on | JJ-27 numbers |
| Likely files | `src/store/data.ts` (`refresh`, ~L120), `src/lib/db.ts`, `src/App.tsx` (~L115-132), new migration |
| Migration | likely (`updated_at` + trigger per table, tombstones for deletes) |

**Now:** `refresh()` refetches all 9 tables, including every transaction (paged by 1000 in `src/lib/db.ts`), on every tab focus (`App.tsx:117`) and day change (`App.tsx:132`). Cost grows with history.

**Options:**
- (a) `updated_at` + trigger on each table, plus a `deleted_at` tombstone or a deletes log, and fetch rows changed since the last sync.
- (b) Supabase realtime subscriptions.
- (c) Only throttle refresh on focus (e.g. at most once per 5 min). Smallest step; may be enough per JJ-27.

**Acceptance criteria (after JJ-27):**
- [ ] Option chosen from JJ-27 data and written here.
- [ ] Focus refresh transfers only changed rows (or is throttled).
- [ ] Deletes and edits from another device still show.
- [ ] Measured before/after numbers in the PR.

**Trade-off:**
- Gain: faster resume, less mobile data.
- Give up: (a) needs triggers and a tombstone design on every table, (b) is a new always-on connection to handle, (c) means data from another device shows later.

---

### JJ-126 · Design tokens for font size, radius and control height

| | |
|---|---|
| Status | รอดีไซน์ (PO picks the scale in the canvas) |
| Phase / Priority | Design system · medium |
| Size | M (spread over several S PRs) |
| Owner | `feature-dev`, one screen per PR |
| Branch | `feat/ds-tokens` then `feat/ds-tokens-<screen>` |
| Design | needs a token sheet in the Design canvas |
| Likely files | `src/index.css` (`@theme`), then screen files one by one |
| Migration | none |

**Now:**
- Font sizes are ad hoc: `text-[10/11/13/15/17/22/26/28px]` (`text-[13px]` alone appears 176×).
- Radii: `rounded-[10/14/18/20px]` mixed with `xl`/`2xl`.
- Control heights: 46, 50 and 52 px.

**Acceptance criteria:**
- [ ] Token names and values agreed in the canvas and added to `@theme`.
- [ ] Migration is incremental: first PR adds the tokens and converts one screen; each following PR converts one screen with no visual change beyond the agreed rounding.
- [ ] No `text-[Npx]`, `rounded-[Npx]` or `h-[Npx]` left on a converted screen.

**Trade-off:**
- Gain: consistent look, easier design changes.
- Give up: many small PRs touching UI files that features also touch (conflicts), and slight visual shifts where values get rounded to the scale.

---

### JJ-127 · Shared `<Button>`, `<Card>`, `<ListRow>` components

| | |
|---|---|
| Status | รอดีไซน์ (after JJ-126 tokens) |
| Phase / Priority | Design system · medium |
| Size | M (incremental) |
| Owner | `feature-dev` |
| Branch | `feat/ds-components` |
| Design | variants in canvas: primary / secondary / danger / ghost |
| Depends on | JJ-126 |
| Likely files | new `src/components/ui/Button.tsx`, `Card.tsx`, `ListRow.tsx`; screens one by one |
| Migration | none |

**Now:** about 53 inline `bg-indigo-600` buttons, each with its own height, radius and disabled style.

**Acceptance criteria:**
- [ ] Components with variants + disabled + loading states, unit tested.
- [ ] Screens converted one per PR; no visual change beyond the agreed design.

**Trade-off:** less duplicated styling and consistent states; a wrapper to learn, and the same conflict risk as JJ-126.

---

### JJ-128 · Minimum text size 12 px

| | |
|---|---|
| Status | รอดีไซน์ (PO checks layouts that wrap) |
| Phase / Priority | Design system / accessibility · medium |
| Size | S–M |
| Owner | `feature-dev` |
| Branch | `feat/min-text-12` |
| Design | canvas check of dense screens (cards tab, summary, all transactions) |
| Depends on | JJ-126 (do it as part of the scale) |
| Likely files | files with `text-[10px]`/`text-[11px]` (97 uses) |
| Migration | none |

**Now:** 97 places use 10–11 px; Thai tone marks become hard to read on phones.

**Acceptance criteria:**
- [ ] No text under 12 px; screens at 375 px wide have no overflow or clipped labels (320 px is low priority).

**Trade-off:** easier to read; some rows wrap or need layout tweaks, and dense screens show less at once.

---

### JJ-129 · Replace hard-coded hex colours with tokens

| | |
|---|---|
| Status | รอดีไซน์ · low |
| Phase / Priority | Design system · low |
| Size | S–M |
| Owner | `feature-dev` |
| Branch | `feat/ds-colors` |
| Depends on | JJ-126 |
| Likely files | 51 hex colours in `src/` (card/wallet colour lists stay data, not tokens) |
| Migration | none |

**Acceptance criteria:**
- [ ] UI hex colours mapped to `@theme` colour tokens; user-chosen card/wallet colours untouched.

**Trade-off:** themeable later (dark mode); little user value now.

---

### JJ-131 · Category budgets with a near-limit warning

| | |
|---|---|
| Status | รอดีไซน์ / รอ PO สั่งเริ่ม |
| Phase / Priority | New feature · medium |
| Size | M |
| Owner | `feature-dev` **model opus** (new table + RLS) |
| Branch | `feat/category-budgets` |
| Design | needed: set a budget, progress per category, warning style (no red per money rule 5) |
| Likely files | new migration (`category_budgets`), `src/store/data.ts`, summary tab, categories screen, `src/lib/` helper + tests |
| Migration | yes: new table with RLS, `user_id … on delete cascade` |

**User story:** As a user I want a monthly budget per category and a heads-up near it so that I can slow down before I overspend.

**Acceptance criteria (draft, final after design):**
- [ ] Set/clear a monthly amount per category; spend uses the same rows as the category pie (`monthSummary`).
- [ ] Warning at a threshold (PO decides, e.g. 80%) and at 100%, shown where the design says.
- [ ] Table per CLAUDE.md; tests for the spend-vs-budget helper.

**Trade-off:** a feature people expect from a budgeting app; another table and screen, and card installments/JJ-61 rules make "spent" subtle.

---

### JJ-132 · Paste bank SMS / notification text into chat

| | |
|---|---|
| Status | รอ PO สั่งเริ่ม |
| Phase / Priority | New feature · medium |
| Size | M |
| Owner | `feature-dev` |
| Branch | `feat/paste-bank-sms` |
| Design | none expected (same chat reply card) |
| Likely files | `src/lib/multiParser.ts` + tests |
| Migration | none |

**User story:** As a user who gets bank SMS/push messages I want to paste one into chat so that the amount, payee and time are filled without typing.

**Acceptance criteria (draft):**
- [ ] Recognises the common Thai bank message shapes (list agreed at start, from sample texts the PO provides, never committed as real data).
- [ ] Extracts amount, direction, date/time and counterpart; falls back to today's parser when unsure.
- [ ] Tests use made-up messages in the real format only.

**Trade-off:** fast logging without AI cost; bank text formats change without notice, so it needs upkeep.

---

### JJ-133 · Offline logging queue

| | |
|---|---|
| Status | รอ PO สั่งเริ่ม |
| Phase / Priority | New feature · low–medium |
| Size | M–L |
| Owner | `feature-dev` **model opus** (store core) |
| Branch | `feat/offline-queue` |
| Design | small: "รอส่ง" state on chat rows |
| Depends on | JJ-119 (store split) recommended first |
| Likely files | `src/store/data.ts` (`commit`, ~L141), `src/store/data.undo.test.ts` |
| Migration | none |

**Now:** a save while offline fails and rolls back. Two known gaps are `it.fails` in `src/store/data.undo.test.ts:361` and `:372` (a lost delete after or between lost edits does not give back the stored row). A persistent queue would fix them.

**Acceptance criteria (draft):**
- [ ] Adds/edits/deletes made offline are queued (persisted), shown as pending, and sent in order when online.
- [ ] The two `it.fails` above pass and become plain `it`.

**Trade-off:** reliable logging on bad signal; conflict cases (edited on two devices) and a much more complex store core.

---

### JJ-135 · Weekly summary card in chat

| | |
|---|---|
| Status | รอดีไซน์ |
| Phase / Priority | New feature · low |
| Size | S–M |
| Owner | `feature-dev` |
| Branch | `feat/weekly-summary-card` |
| Design | needed (card in chat, when it shows, dismiss) |
| Likely files | `src/features/chat-logger/ChatTab.tsx`, `src/lib/` helper + tests |
| Migration | none |

**Acceptance criteria (draft):** after design: once a week, a card with spend vs last week and top categories, dismissible, shown once per week per user.

**Trade-off:** a reason to come back weekly; more chat clutter, overlaps the monthly summary.

---

### JJ-136 · Proposal: JJ-01 interest types, keep 0% and flat only

| | |
|---|---|
| Status | **Decided 25 Dec: superseded.** JJ-01 is cut to a small form helper; PR #217 closed, not merged |
| Size | changes JJ-01 L → about M |
| Related | JJ-01 is already built in PR #217 (HOLD) with 4 types: 0%, flat, reducing (rate ranges + schedule table), manual |

**Proposal:** ship only 0% and flat (plus manual, which is cheap). Drop reducing balance and the schedule table from PR #217 before it merges.

**Trade-off:**
- Gain: smaller money-code surface, simpler form, and JJ-117 has less to rework.
- Give up: reducing-balance users (personal-loan style plans) must type the amount by hand; work already done in #217 is thrown away.

**(Superseded, not applied to #217.)** If approved the JJ-01 owner would have removed the reducing type and schedule from #217; JJ-01 acceptance criteria updated by ba.

---

### JJ-137 · Proposal: cut JJ-87 (celebration card in chat)

| | |
|---|---|
| Status | **Closed 26 Dec 2026** (PO: no further work, the live card stays) |
| Related | JJ-87 has PR #211 open (conflicting with main) |

**Decision (PO, 26 Dec):** no further work on the celebration card `G4`, and the card that is already live (PR #211, `src/features/goals/GoalChatCard.tsx`) stays. Nothing to remove. JJ-87 is done.

**Original proposal:** do not ship G4. Close PR #211 instead of rebasing it.

**Trade-off:**
- Gain: no rebase work, less chat clutter, fewer celebration edge cases (repeat, reset, undo).
- Give up: the "reward" moment when a goal is reached; the PR work done so far.

---

### JJ-138 · Proposal: JJ-86 savings goal becomes a target on a "save" wallet

| | |
|---|---|
| Status | **Decided 26 Dec 2026: YES, tie the goal to a wallet** (PO) |
| Related | JJ-86 (S1–S3, M–L); savings wallets already exist |

**Decision:** the goal is tied to a savings wallet. JJ-86 is rewritten to say so (S1–S3 kept as scope; design to be updated). The "S1 only" size cut below was not chosen.

**Original proposal:** keep S1 only: a savings goal is a target amount (and optional date) attached to an existing "save" wallet; progress = that wallet's balance. No separate goal ledger or deposit flow.

**Trade-off:**
- Gain: no second system that overlaps savings wallets; size M–L → about S–M.
- Give up: goals not tied to a wallet (e.g. "save for a trip" across accounts), and the S2/S3 screens as designed.

---

### JJ-139 · Proposal: park old ideas and stop adding statement parsers

| | |
|---|---|
| Status | **Closed: fully decided 26 Dec 2026** (PO) |

**Decided so far (PO, 26 Dec):**
- JJ-11 comes OUT of the park list: PO wants it built (now a proper ticket, "รอดีไซน์").
- JJ-30 comes OUT: PO wants it built (now "พร้อมทำ").
- JJ-05 is already done (PR #225); removed from the list.

**Also decided (PO, 26 Dec, later):** PARK JJ-06, JJ-10, JJ-12, JJ-64, JJ-69, JJ-76 (status "พักไว้ (PO 26 ธ.ค.)" on each). JJ-48 was meant to be done now, but it is already done (PR #209, live), so nothing to start; see the change log.

**Decided:** STOP adding new bank statement parsers. The "start when a user asks for that bank" rule is now ticket JJ-155 (parked).

**Proposal:** move these to "parked" (or close):
- ~~JJ-05 delete chat messages~~ (done, PR #225)
- JJ-06 health tab
- JJ-10 duplicate warning
- ~~JJ-11 suggestions~~ (PO: build)
- JJ-12 tutorial
- ~~JJ-30 CardX issuer~~ (PO: build)
- JJ-48 reviewer follow-ups
- JJ-64 loan-by-card double count
- JJ-69 login chip colour
- JJ-76 (superseded by JJ-117 anyway)

Also: no new bank statement parsers until users ask for a bank.

**Trade-off:**
- Gain: a shorter backlog that reflects what will really be built; less parser upkeep.
- Give up: some small polish items stay undone; users of other banks import by hand.

---

### JJ-155 · New bank statement parsers (other banks)

| | |
|---|---|
| Status | **พักไว้ (PO 26 ธ.ค.): ทำเมื่อมีผู้ใช้ขอธนาคารนั้น** |
| Phase / Priority | Parked · low |
| Size | M per bank |
| Owner | `feature-dev` (opus: statement parsers read money) |
| Design | none |
| Likely files | new `src/lib/statement/<bank>.ts` + test with a made-up sample, `src/lib/statement/parse.ts` (`parseLines` detection order), `src/lib/statement/types.ts` (`StatementBank`, `BANK_LABEL`), `src/lib/statement/newCard.ts` (`CARD_BANK`), `src/lib/banks.ts` (`BANKS` chip if missing), `docs/REGRESSION.md` |

**Context (PO 26 Dec 2026, from JJ-139):** stop adding new bank statement parsers. Do not start any until the trigger below.

**Supported today:**
- Credit card statement PDFs (`src/lib/statement`): `ttb`, `uob`, `cardx`, `krungsri` (`StatementBank`).
- Bank account statements (`src/lib/bankStatement`, used to match card payments): `scb`, `kbank` (`BankCode`).
- Other banks: users import by hand.

**What adding one involves:** a detector (`isXxx`) placed in `parseLines` before the loose `ttb` test, a parser for the bank's own line format (dates, amounts, installments, card number and limit; Thai text in these PDFs is often garbled, so rely on dates, amounts and English words), a `StatementBank` entry with label, a `CARD_BANK` mapping to the form chip, and unit tests on fake sample lines in the real layout (opening balance plus items must equal the bill total). Real statements are needed from the user who asks, never committed.

**Trigger to start:** a real user asks for a specific bank and can share a sample statement. Then this ticket is split into one ticket per bank.

**Out of scope (noted):** everything until the trigger.

---

### JJ-154 · Bug: card and loan pay sheets hide wallets that are switched off for the chat

| | |
|---|---|
| Status | พร้อมทำ |
| Phase / Priority | Bug · high |
| Size | S |
| Owner | `bug-fixer` (list filter only, no money calculation) |
| Branch | `fix/pay-sheet-all-wallets` |
| Design | none; same chips, more of them (they already wrap) |
| Files | `src/lib/wallets.ts` (`payWallets`), `src/features/wallets/PayFromChips.tsx` (comments), `src/features/chat-logger/TransactionForm.tsx` (stale comment), tests in `PaySheet.test.tsx`, `LoanPaySheet.test.tsx`, `TransactionForm.test.tsx`, `docs/REGRESSION.md` |
| Migration | none |

**Reported (PO, 26 Dec 2026, iPhone):** "ชำระบิลบัตร" and the loan pay sheet list only the wallets switched on for "จ่ายจาก". That switch is a pin for the chat row only. It must not limit other screens.

**Cause:** `payWallets` keeps only wallets with `show_in_chat`, the default wallet and the saved one. This was the written rule of the original card-payment ticket (`feat/card-payment-wallet`); **this ticket replaces that rule**. `PayFromChips` is the only app code that uses it, so the pay sheets and the edit/slip forms of card and loan payments are all affected.

**Rules**
- `show_in_chat` affects only the chat's "จ่ายจาก" row (`chat-logger/payFrom.ts`). Don't change that file.
- "จ่ายจาก" when paying a card bill or a loan lists every wallet in use: spending first, then savings, the default first in its group. This is the order and list of `walletChoices` (`payMethod.ts`); reuse one helper rather than keeping two copies.
- Still never listed: cards, investments, deleted wallets. Exception as today: the deleted wallet a saved payment came from, shown as "(ลบแล้ว)".
- The default wallet is still picked first. The "ยอดใน … มีแค่ …" warning is unchanged.

**Acceptance criteria**
- [ ] Card pay sheet (`PaySheet`) shows a wallet with "แสดงในปุ่ม จ่ายจาก" off, savings included; paying from it lowers only that wallet's balance
- [ ] Loan pay sheet (`LoanPaySheet`): same
- [ ] Editing a card or loan payment, and a slip that pays an own card: same list
- [ ] The chat's "จ่ายจาก" row still hides wallets that are switched off
- [ ] Investments and deleted wallets are not listed; a payment saved from a deleted wallet still shows it
- [ ] Tests that expect the hidden wallet to be missing (`payWallets` and "starts with the default wallet" in `PaySheet.test.tsx`) now expect it; a new test covers the loan sheet
- [ ] `docs/REGRESSION.md`: add a flow for paying a card and a loan from a wallet hidden in the chat (e2e spec optional)

---

### JJ-156 · Docs: fix stale RW-5 wallet label in REGRESSION.md

| | |
|---|---|
| Status | พร้อมทำ |
| Phase / Priority | Docs · low |
| Size | XS |
| Owner | main session |
| Branch | `docs/regression-rw5` |
| Design | none |
| Files | `docs/REGRESSION.md` (flow RW-5, section "recurring items · wallet (JJ-72, JJ-73)", ~line 373) |
| Migration | none |

**User story:** As the person running `/regression`, I want the flow text to match the screen so that I don't hunt for a toggle that was renamed.

**Now:** RW-5 says 'Savings wallet with "แสดงในแชท" off'. The wallet form toggle is now "แสดงในปุ่ม “จ่ายจาก” ตอนจดในแชท" (`src/features/wallets/WalletForm.tsx:263`). `ba` may not edit `docs/REGRESSION.md`, so this is a ticket, not a direct fix.

**Acceptance criteria**
- [ ] RW-5 uses the current toggle label; grep `docs/REGRESSION.md` for other uses of "แสดงในแชท" and fix any that refer to the same toggle
- [ ] Same check for `e2e/` page objects and specs (report only if they use the old label; fix if text-matched)

**Context:** last recorded regression run was 2026-12-25 14:20 (52/52). About 13 PRs have merged since, so the user should run `/regression` (agents never start it).

**Out of scope (noted):** other wording changes.

---

### JJ-157 · Test: e2e spec for goals (`goals.spec.ts`)

| | |
|---|---|
| Status | พร้อมทำ (SG rows wait for JJ-138, see below) |
| Phase / Priority | Test · medium |
| Size | M |
| Owner | `tester` |
| Branch | `test/e2e-goals` |
| Design | none |
| Depends on | JJ-138 decides what the savings-goal rows (SG-*) look like; do the debt-goal rows first |
| Files | new `e2e/specs/goals.spec.ts`, new `e2e/pages/goals.ts`, seed builders in `e2e/` (goals), `docs/REGRESSION.md` (Coverage table, flow headings) |
| Migration | none |

**User story:** As the PO, I want the goals flows covered by an automated spec so that `/regression` catches goal breakage without me tapping through it.

**Now:** `npm run e2e:coverage` reports "missing: e2e/specs/goals.spec.ts". The flows exist only on paper in `docs/REGRESSION.md`: "เป้าหมาย data (JJ-83)" (GD-*, SQL checks, not e2e), "เป้าปลดหนี้: ตั้งเป้า (JJ-84)" (DG-*), "เป้าเก็บเงิน (JJ-86)" (SG-1..SG-13), "เป้าปลดหนี้: ระหว่างทาง (JJ-85)" (GP-*), ~lines 410–483. Headings still say "no spec yet".

**Findings / suggested fix**
- Follow the "Add a feature" steps in `docs/REGRESSION.md` (line 47): page object, seed builders, spec, Coverage table row.
- Cover at least the rows tagged `smoke`; skip GD-* (database checks, not UI).
- JJ-138 (proposal) rewrites the JJ-86 savings goal as a target on a "save" wallet. Check its status first; if undecided, automate DG-* and GP-* only, mark SG-* as pending in the table and say so in the PR.

**Acceptance criteria**
- [ ] `e2e/pages/goals.ts`, goal seed builders and `e2e/specs/goals.spec.ts` exist; flows tagged `@goals`
- [ ] Every `smoke` row of DG-*, GP-* (and SG-* if JJ-138 allows) is covered, with the flow id in the test title
- [ ] `docs/REGRESSION.md`: Coverage table has a goals row, flow headings drop "no spec yet"
- [ ] `npm run e2e:coverage` reports 13/13 (or lists SG-* as the only gap, with the reason)
- [ ] Spec is green under `npm run e2e -- --grep @goals`. The user runs regression; the agent writes the spec and reports what it could not run
- [ ] No real data in seeds

**Context:** last recorded regression run was 2026-12-25 14:20 (52/52); about 13 PRs merged since, so the user should run `/regression`.

**Out of scope (noted):** GD-* SQL checks, unit tests.

---

### JJ-158 · Docs: turn three bullet-only REGRESSION.md sections into flow tables

| | |
|---|---|
| Status | พร้อมทำ |
| Phase / Priority | Docs · low |
| Size | S |
| Owner | main session |
| Branch | `docs/regression-flow-tables` |
| Design | none |
| Files | `docs/REGRESSION.md` only (~lines 583–600) |
| Migration | none |

**User story:** As the person running `/regression`, I want every flow to have an id and a table row so that I can cite it, tag it and see it in coverage.

**Now:** the last three sections use `##` (not `###` under Flows) and plain bullets with no ids: "JJ-117 · Installments move on by billing cycle", "JJ-134 · Export all my data as CSV (zip)", "JJ-119 · Data store split by domain".

**Findings / suggested fix**
- Use the file's table format (Id | Steps | Expected | Tags), `###` headings, same content, no new behaviour.
- JJ-117 belongs in the `cards-and-debt` group (ids like `CD-*`, continue the highest existing number; check the Coverage table so spec-less rows are labelled). JJ-134 can sit under accounts/profile or stay its own section; pick the closest existing group and say so in the PR. JJ-119 is a smoke-only flow: one row, tag `smoke`.
- Tag `smoke` only where a break would block core use (e.g. export download, JJ-119 smoke).
- Update the Coverage table if rows land under a feature whose spec status text lists ranges.

**Acceptance criteria**
- [ ] The three sections are `###` with Id | Steps | Expected | Tags tables; each bullet maps to one row, nothing dropped
- [ ] Ids are unique (grep the file); JJ-117 rows sit with cards-and-debt
- [ ] `npm run e2e:coverage` still runs and its output is unchanged except for any new "no spec" notes
- [ ] No real data

**Out of scope (noted):** writing specs for these flows.

---

### JJ-159 · Bug: statement import sheet closes before the import page opens (SI-1, SI-2)

| | |
|---|---|
| Status | พร้อมทำ (cause not confirmed, reproduce first) |
| Phase / Priority | Bug · high (statement import is a smoke flow) |
| Size | S–M |
| Owner | `bug-fixer` |
| Branch | `fix/attach-statement-sheet` |
| Design | none |
| Likely files | `src/features/statement-import/AttachSheet.tsx`, `src/App.tsx` (sheet routing, `ChunkGuard`), `src/store/ui.ts` (`replaceSheet`, `listenToBack`), `e2e/pages/statements.ts` |
| Migration | none |

**User story:** As a user, I want "นำเข้า Statement บัตรเครดิต" in the attach sheet to open the import page so that I can load my monthly statement.

**Now:** regression run on main `d600881` (26 Dec) failed both SI flows, new since the last run.
- SI-2: after the click on `แนบสลิป ใบเสร็จ หรือ statement`, `getByRole('button', {name: /นำเข้า Statement บัตรเครดิต/})` is never found. The failure snapshot is the plain chat tab with no sheet open.
- SI-1: gets past that click, then `getByLabel('เลือกไฟล์ PDF')` (`StatementPage.tsx:375`) is never found; the snapshot is again the plain chat tab.
- The tile still exists (`AttachSheet.tsx:91`, `replaceSheet({ kind: 'statement' })`), and the slip flow SL-1 through the same attach button passes, so the button and the sheet can open.
- The trace of SI-2 shows `AttachSheet.tsx` loaded but `StatementPage.tsx` never requested, and Playwright logged a navigation to `/` after the click. So the sheet seems to be closed (popstate or reload) rather than the tile missing.
- PR #288 (JJ-30 CardX) only touched `banks.ts`, `newCard.ts` and tests, so it is probably not the cause. Both specs seed a CardX card (`bank_name: 'CardX'`); SL-1 does not. Suspect something card-dependent, or a race in `Nav.toChat()` then click (`e2e/pages/statements.ts:15-17`).

**Findings / suggested fix**
- Reproduce first: `npm run e2e -- --grep @statement-import` (run only on request, per CLAUDE.md; otherwise open the app in demo mode with one CardX card, tap the attach button, tap the statement tile). Open the Playwright trace for the first closing event.
- Decide the verdict and write it in the PR: app bug (fix in `src/`) or e2e race (fix the page object, e.g. wait for the sheet before clicking). Do not weaken the assertions.
- If `ChunkGuard` closed the sheet (lazy chunk failed), the toast "โหลดหน้านี้ไม่ได้ ลองใหม่เมื่อออนไลน์" would show; check whether the e2e network block blocks the `StatementPage` chunk (it imports pdf.js).

**Acceptance criteria**
- [ ] Cause found and stated in the PR (app or test)
- [ ] SI-1 and SI-2 pass in `npm run e2e -- --grep @statement-import` (ask the user to run it; agents do not start `/regression`)
- [ ] If the app was wrong, a unit or component test covers the fix; `npm test`, `npm run lint`, `npm run build` pass

**Out of scope (noted):** parser changes, new banks (JJ-155).

---

### JJ-160 · Test: fix stale AS-3 and AS-5 expectations (all-cards summary)

| | |
|---|---|
| Status | พร้อมทำ |
| Phase / Priority | Test · low |
| Size | S |
| Owner | `tester` (or main session) |
| Branch | `test/as-3-as-5-stale` |
| Design | none |
| Likely files | `e2e/specs/monthly-summary.spec.ts` (AS-3 line ~160, AS-5 line ~177) |
| Migration | none |

**User story:** As the person running `/regression`, I want AS-3 and AS-5 to match the documented rules so that a red run means a real bug.

**Verdict: the e2e test is wrong, the app is right.** No money code to change, so no opus needed.

**Now:** the suite runs this block with today = 20 Dec 2569 (`TODAY_20_DEC`, not the 15 Dec default). Seed `billingExample`: card A statement day 3, due 23; card B statement day 24, due 10; card C new.
- AS-3 expects `dueOrder()` = `[บัตรเอทดสอบ, บัตรบีทดสอบ]`; the app shows B then A. The rule in JJ-54 (BACKLOG-DONE) and `REGRESSION.md` AS-3 is "sorted by due date". On 20 Dec, B's bill (cut 24 Nov) was due 10 Dec (paid) and A's is due 23 Dec, so B comes first.
- AS-5 expects "บิลครบกำหนด 10 ม.ค. · จ่ายครบแล้ว" for B; the app shows "บิลครบกำหนด 10 ธ.ค. · จ่ายครบแล้ว". Today is before B's 24 Dec cut, so its latest bill is the November one, due 10 Dec. 10 Jan is B's next due date and belongs to AS-4 ("ตัดยอด 24 ธ.ค. · ครบกำหนด 10 ม.ค."). The app unit test `AllCardsSummary.test.tsx:108` already asserts "10 ธ.ค.".

**Acceptance criteria**
- [ ] AS-3 expects order `[บัตรบีทดสอบ, บัตรเอทดสอบ]` (keep the paid-row and "อีก 3 วัน" checks)
- [ ] AS-5 expects "บิลครบกำหนด 10 ธ.ค. · จ่ายครบแล้ว"
- [ ] `docs/REGRESSION.md` AS-3 wording gets an example if it says nothing about a paid card with an earlier due date (optional)
- [ ] AS-1 to AS-6 pass in `npm run e2e -- --grep @monthly-summary` (user runs it)

**Out of scope (noted):** any change to the sorting rule. If the PO wants unpaid bills first, that is a new ticket.

---

### JJ-161 · Test: bring card-delete (SD-1, SD-3, SD-5, SD-15) and CD-10 e2e in line with the UI

| | |
|---|---|
| Status | พร้อมทำ |
| Phase / Priority | Test · medium (SD-1, SD-3, SD-15 are smoke) |
| Size | S |
| Owner | `tester` (or main session) |
| Branch | `test/card-delete-stale` |
| Design | none |
| Likely files | `e2e/pages/summary.ts` (`dayCell`, line ~102), `e2e/pages/cards.ts` (`openBillFormFromNoBill`, line ~240), `e2e/specs/card-delete.spec.ts` (SD-1 text), `e2e/specs/cards-and-debt.spec.ts` (CD-10) |
| Migration | none |

**User story:** As the person running `/regression`, I want the card-delete and new-card flows to match the current screens so that a red run means a real bug.

**Verdict: all five failures are stale e2e code. The app is right.** Correction to the run note: in SD-1 the dialog `ลบบัตร บัตรลบทดสอบ?` does appear (the snapshot shows it); only a list item text differs.

**Findings (three causes, one ticket because each is a one-line fix in the e2e files)**
- SD-1: the app text is built in `src/lib/deletedLabel.ts` `cardEffects`: `plans` joins with `' และ '`, so the item reads "จะถูกลบ: รายการผ่อน 1 รายการ และ รายจ่ายประจำ 1 รายการของบัตรนี้จะถูกลบด้วย". The spec expects "และรายจ่ายประจำ" without a space. Fix the spec string.
- SD-3, SD-5, SD-15: `Summary.dayCell` matches `ที่ 15 ธ\.ค\. 2569 ใช้จ่าย ฿120`, but the day button label comes from `longDate` (`src/lib/format.ts:35`) with the full month, e.g. "จันทร์ที่ 15 ธันวาคม 2569 ใช้จ่าย ฿120" (`SummaryTab.tsx:151`). Fix the regex to `ธันวาคม 2569`. Check that `expectDayRow` and `openDay` in the same file use the same pattern.
- CD-10: JJ-152 (PR #274) replaced the bill form with the sheet "อัปเดตยอดจากแอปธนาคาร". `openBillFormFromNoBill()` still waits for dialog "แก้ยอดบิลล่าสุด". The new dialog has "ยอดบิลเต็มจำนวน" and "ขั้นต่ำ (ไม่บังคับ)" as empty fields (verified in the snapshot), so only the dialog name changes. Also grep `e2e/` for other uses of "แก้ยอดบิลล่าสุด".
- Also check that the `docs/REGRESSION.md` rows for SD-1 and CD-10 name the current dialog text.

**Acceptance criteria**
- [ ] SD-1, SD-3, SD-5, SD-15 and CD-10 pass in `npm run e2e -- --grep @cards-and-debt` (user runs it)
- [ ] No assertion removed or weakened; only the stale text, regex and dialog name change
- [ ] No other e2e spec or page object still uses the old day-button regex or dialog name (grep)

**Out of scope (noted):** changing the app text.

---

### JJ-162 · Chore: fail early with a clear message when Node is older than 22

| | |
|---|---|
| Status | พร้อมทำ |
| Phase / Priority | Tech debt · low |
| Size | S |
| Owner | main session |
| Branch | `chore/node-version-guard` |
| Design | none |
| Likely files | new `scripts/check-node.mjs`, `package.json` (`pretest`, `pree2e`) |
| Migration | none |

**User story:** As a dev on a laptop with Node 20, I want `npm test` to say "use Node 22" so that I do not mistake 3 files that fail to load for real failures.

**Now:** JJ-121 added `.nvmrc` (22) and `"engines": { "node": ">=22" }`, but npm only warns. On Node v20.20.2 the run on 26 Dec had 3 test files that fail to load ("Node.js 20 detected without native WebSocket support"): `slipBatch.test.ts`, `WalletFormModel.test.ts`, `WalletPrimaryHint.test.ts`. Everything else passed (2575 tests), so the failure looks like noise.

**Findings / suggested fix**
- `scripts/check-node.mjs`: if `process.versions.node` major is below 22, print one line (current version, "run `nvm use`, see `.nvmrc`") and exit 1. Hook as `pretest` and `pree2e`.
- Do not add a WebSocket polyfill; the app targets Node 22.
- The merge desk and CI already use Node 22, so nothing changes there.

**Acceptance criteria**
- [ ] On Node 20, `npm test` stops before vitest with the one-line message; on Node 22 it runs as before
- [ ] `npm run lint` and `npm run build` still pass
- [ ] CLAUDE.md untouched (not in scope for this file); mention in the PR that a one-line note there is optional

**junior can do:** `scripts/check-node.mjs` (about 8 lines, fixed spec above).

**Out of scope (noted):** polyfills, changing `engines`.

### JJ-163 · Chore: script that waits for PR checks so sessions stop polling `gh pr checks` / `gh run`

| | |
|---|---|
| Status | พร้อมทำ |
| Phase / Priority | Tech debt (token cost) · medium |
| Size | M |
| Owner | feature-dev (or `scripts/dispatch.sh`) |
| Branch | `chore/pr-ready-script` |
| Design | none (no app or UI change) |
| Likely files | new `scripts/pr-ready.sh` (+ `scripts/pr-ready-lib.mjs`, test), `scripts/merge-queue.mjs`, `scripts/merge-queue-lib.mjs`, `scripts/dispatch.sh`, `scripts/dispatch/prompt.txt`, `.claude/agents/feature-dev.md`, `.claude/agents/bug-fixer.md`, `.claude/skills/merge/SKILL.md`, `docs/TOKENS.md` |
| Migration | none |

**User story:** As the PO paying for tokens, I want CI and PR state to be watched by a script so that Claude sessions do not spend a full large-context turn on every `gh pr checks` / `gh run` poll.

**Now:** `npm run tokens` (By task, 19-26 Dec, 909M total): "CI / PR polling" = 115.9M tokens (13%), about 1,500 calls. Main-checkout sessions (merge desk, pm) ~61M / 722 calls; worktree sessions ~48M / 477; subagents ~4M. Each poll is one full turn re-reading the whole context. Where sessions are told to wait or look:
- `.claude/skills/merge/SKILL.md`: line 58 (`gh pr checks <n>`), line 98 (`gh pr checks <n> --watch --fail-fast`), line 118 (`gh run list --workflow deploy.yml ...` for the deploy).
- `.claude/skills/pm/SKILL.md`: lines 13 and 22 (`gh pr list`, `gh run list --limit 5`).
- `scripts/dispatch/prompt.txt` and `scripts/dispatch.sh`: the worker is told to open the PR and stop, but nothing gives it a way to wait for checks, so it (and sessions run by hand) improvise with `gh pr checks` loops. `.claude/agents/feature-dev.md` / `bug-fixer.md` say nothing about waiting for CI.
- `scripts/dispatch/settings.template.json` and `.claude/night-run/settings.template.json` allow `Bash(gh pr checks:*)`; they must also allow the new script.
- Already good: `scripts/merge-queue.mjs` (`auto`) polls inside Node and wakes the desk only when someone must look. Reuse its `gh` wrappers and board parsing (`merge-queue-lib.mjs` `parseBoard`).

**Findings / suggested fix**
1. **`scripts/pr-ready.sh <pr> [--board <file>] [--migration <file|none>] [--depends <none|#n>]`** (thin wrapper over a Node lib so it can be unit-tested):
   - Blocks until all checks on the PR head commit finish (poll inside the script, e.g. every 20 s, timeout 20 min, exit code 3 on timeout). "No checks reported yet" right after pushing is retried for about 60 s, then an error.
   - Prints at most ~6 lines on pass: `PR #<n> checks pass <sha7>`. On fail: the failing job name(s) plus the last ~30 lines of that job's log (`gh run view --log-failed`, tail), exit 1. A pending/skipped/cancelled state is never read as pass.
   - **Board line.** Only when checks pass AND (a) the PR is docs-only per CLAUDE.md (only `.md` outside `src/`, `supabase/`, `.github/`, `.claude/`, `CLAUDE.md`) or (b) the board has a reviewer "ready to merge" verdict for this branch (reuse `parseBoard`). Then append `PR #<n> ready · <branch> · migration: <none|file> · depends on: <none|#n>` to the board. Default target is the main-checkout board (`git rev-parse --git-common-dir`); `--board <file>` writes to the worker's `$OUT/board-<name>.md` instead, because dispatch workers must not touch the real board. Migration is detected from the PR file list (`supabase/migrations/*`), the flag only overrides when it cannot be.
   - If the verdict is missing for a code PR, the branch name is ambiguous, the PR is a draft, or anything is unexpected: print the reason, exit 2, write nothing. It never merges, never approves, never edits the PR.
2. **CI is the source of truth.** Read `gh pr checks <n> --json name,state,bucket,link` (or `gh run`); if the JSON shape or auth is not what the lib expects, stop with `pr-ready: unexpected gh output (<what>)` and exit 1. No guessing from log text.
3. **Merge desk side.** Move checks and deploy watching into `merge-queue.mjs` (it already polls); `/merge` SKILL.md replaces the manual `gh pr checks --watch` and `gh run list` steps with the script output, and the desk session is woken only when a PR is mergeable or has a clash, failure or failed deploy (existing exit codes). The script itself never merges; merging stays in `/merge`. Add a read-only `merge-queue.mjs plan` line per PR for check state so `pm` can stop running `gh pr list` / `gh run list` itself (pm SKILL.md points to `plan`). Only edit `merge-queue*.mjs` here if no other open PR touches them (check `gh pr list --json files`).
4. **Adoption is enforced, not requested.** `dispatch.sh` calls `pr-ready.sh <pr> --board "$OUT/board-$NAME.md"` itself after `claude -p` exits (it knows the branch, finds the PR with `gh pr list --head`), so a worker never has to poll or remember to write the ready line. The prompt tells the worker only "open the PR, then stop". For hand-run sessions, `feature-dev.md` and `bug-fixer.md` get one line: "after opening the PR run `scripts/pr-ready.sh <pr>` once instead of polling" (agent files, not CLAUDE.md). Optionally a `PreToolUse` hook that rejects `gh pr checks --watch` / repeated `gh run list` from non-merge-desk sessions with a message naming the script; decide in the PR, mention why if skipped. No new rule in CLAUDE.md (lesson from `junior`: a rule agents must remember is not used).
5. **Rule sources to keep in sync:** the "PR ready" definition in CLAUDE.md is the contract; the script implements it and must not change it.

**Acceptance criteria**
- [ ] `scripts/pr-ready.sh <pr>` blocks until checks finish; pass prints <= 6 lines; fail prints the failing job and last ~30 log lines and exits non-zero; timeout exits 3
- [ ] Ready line written only when checks pass AND (docs-only OR a reviewer "ready to merge" for that branch is on the board); otherwise exit 2 with a reason and nothing written; draft PRs never get a line
- [ ] `--board <file>` writes there and leaves the real board untouched; default writes to the main-checkout board by append only (`>>`), never overwrite
- [ ] Unexpected `gh` output (JSON shape, auth error, no PR) stops with one clear message and exit 1; nothing written
- [ ] `dispatch.sh` runs the script after the worker exits and its ready line (or the reason it was withheld) lands in the worker board note that dispatch copies to the board
- [ ] `feature-dev.md`, `bug-fixer.md`, `scripts/dispatch/prompt.txt` and both settings templates updated; CLAUDE.md untouched
- [ ] `/merge` SKILL.md and `pm` SKILL.md use script/`plan` output instead of manual `gh pr checks` / `gh run` polls; the merge-queue still never merges without approval
- [ ] Unit tests (`node --test` or the repo's runner, like `merge-queue.test.mjs`) with fake `gh` JSON: pass, fail, pending then pass, no checks, docs-only vs code PR with/without verdict, unexpected shape, draft
- [ ] `npm test`, `npm run lint`, `npm run build` still pass; no real data in fixtures
- [ ] **Measurement** in the PR description and board: run `node scripts/tokens.mjs --since <a> --until <b>` for the 7 days before the merge and, after 7 days of use, the 7 days after (same TASKS rule order, no changes to the rules in between). Report the "CI / PR polling" row and tokens per merged PR for both. Target: polling row down at least 50% (from ~116M per week-equivalent). Add the result to `docs/TOKENS.md`. The "after" number is filled by a follow-up board note, not by blocking the PR.

**junior can do:** the fake-`gh` fixtures and unit tests in the last-but-one acceptance item once the lib's function signatures are fixed; the one-line edits in the agent files and settings templates.

**Out of scope (noted):** migration-number reservation, board hooks, a pm status script (separate tickets later); auto-merging; changing what counts as "PR ready" in CLAUDE.md; watching Supabase or Pages status beyond the existing deploy check.

---

### JJ-164 · Bug: JJ-11 frequent-entry popover intermittently does not show

| | |
|---|---|
| Status | รอ investigate (เป็นอีกค่อยดู) (parked, not ready for dev; reopen when it recurs) |
| Phase / Priority | Bug · medium |
| Size | unknown |
| Owner | bug-fixer (when reopened) |
| Branch | `fix/jj11-popover-intermittent` |
| Design | none (see JJ-11, frames 1i / 1j / 1k) |
| Depends on | JJ-11 (shipped, PR #294) |
| Likely files | `src/features/chat-logger/ChatTab.tsx`, `src/features/chat-logger/frequentItems.ts`, `src/features/chat-logger/suggestDismiss.ts`, `src/features/chat-logger/SuggestPopover.tsx` |

**User story:** As a user who logs the same item often, I want the suggestion popover to show every time I type a matching prefix so that I can rely on it.

**Now:** Reported 2026-12-26 by PO right after JJ-11 shipped (PR #294, deployed about 11:24 local). PO had logged the same item 5+ times via chat (e.g. "item 5") and typed its first letters in normal order (not a Thai tone-mark ordering issue). The popover did not show on iPhone Safari (also after force-closing the app and in a Private tab), and later not on desktop Chrome after a refresh, though desktop Chrome had shown it earlier. A few minutes later it showed again with no change. Not reproducible now.

**Findings (ruled out):**
- Deploy: the bundle contains the feature.
- Stale service worker: a Private tab also failed.
- Dismissal via X: it would hide the item until next month, but it came back the same day.
- WebKit date parsing of Supabase timestamps: checked.
- Playwright WebKit / iPhone 13 emulation with the demo build: popover shows. Chromium: shows.
- Data load is `select('*')` of all rows; `message_text` survives reload, so metadata persists.

**Leads to check when it recurs:**
- Textarea `focused` state going stale (`ChatTab.tsx` `onFocus` / `onBlur`, about line 805; `suggestOpen`, about line 590).
- `escaped` state staying true.
- The `nowMs`-keyed `useMemo` of suggestions (about line 584) not recomputing.
- Transactions not yet loaded, or a race with `loadDismissed` (`suggestDismiss.ts`).
- Real-device-only behaviour (iOS keyboard); needs Safari Web Inspector.

**When it recurs, ask the PO:** which device, what time, what was typed, and a screenshot. With PO consent, do a read-only check of that account's `user_metadata.suggest_dismissed` and the matching rows' `item_title`, `metadata.message_id`, `tx_date`. Keep real data out of the ticket.

**Acceptance criteria:**
- [ ] Root cause found and written under this ticket.
- [ ] Fix makes the popover show whenever a prefix matches an item logged 5+ times in 30 days and not dismissed.
- [ ] Regression test for the cause found (unit test on `frequentItems.ts` / `suggestDismiss.ts`, or component test for the focus state).

**Out of scope (noted):** any change to JJ-11 rules (5+ times, 30 days, max 5, prefix match).

---

## บันทึกการเปลี่ยนแปลงจาก PO

| วันที่ | เรื่อง | การเปลี่ยนแปลง |
|---|---|---|
| 21 ธ.ค. 69 | สร้าง backlog | ไล่เทียบดีไซน์กับโค้ด เปิด JJ-01 ถึง JJ-06 |
| 21 ธ.ค. 69 | ดีไซน์: แถว "รอ enhance" | ย้าย `1g`, `1h` (ลบข้อความในแชท) ไปพักไว้ → JJ-05 |
| 21 ธ.ค. 69 | ดีไซน์: เฟส 2 | เมนูใบเสร็จในเฟส 1 กดไม่ได้ มีป้าย "เร็วๆ นี้" (→ JJ-02) หน้าที่กดได้ย้ายไป `P2a` (→ JJ-04) |
| 21 ธ.ค. 69 | ดีไซน์: เฟส 3 | ย้ายหน้า `3` สุขภาพการเงินไปเฟส 3 (→ JJ-06) |
| 21 ธ.ค. 69 | JJ-03 | PO ยืนยันให้รวมสินเชื่อทุกประเภทในลำดับปิดหนี้ อัปเดตดีไซน์ `9k` สถานะเป็นพร้อมทำ |
| 21 ธ.ค. 69 | JJ-07, JJ-08 | เปิด ticket นำเข้า Statement CardX (SCB) และกรุงศรี จากไฟล์ตัวอย่างล็อกรหัส ลบร่าง JJ-03 เก่าที่ค้างอยู่ในไฟล์ |
| 21 ธ.ค. 69 | JJ-09 | ดีไซน์หน้าแนบไฟล์: สลิปกับใบเสร็จขึ้นบน ปุ่ม Statement ลงล่างใต้ "หรือนำเข้าทั้งรอบบิล" ขนาดเท่าช่องสลิป เปิด JJ-09 · JJ-02 เสร็จแล้ว (PR #22) |
| 21 ธ.ค. 69 | JJ-10, JJ-11, JJ-12 | จดไอเดียคร่าวๆ รอดีไซน์: เตือนจดซ้ำ, แนะนำรายการที่จดบ่อย, หน้าแรกและ intro |
| 21 ธ.ค. 69 | JJ-13 ถึง JJ-18 | BA เขียน requirement revise "บัญชีของฉัน" เป็นกระเป๋าเงิน ตามดีไซน์ W1–W9 แยก 6 ticket พร้อมลำดับทำงาน JJ-13 และ JJ-18 รอ PO ตอบคำถาม 4 ข้อ (มีคำตอบที่แนะนำ) |
| 21 ธ.ค. 69 | JJ-13, JJ-18 | PO ตอบคำถามกระเป๋าเงินทั้ง 5 ข้อตามที่ BA แนะนำ JJ-13 พร้อมทำ JJ-18 รอ JJ-13 และ JJ-17 |
| 22 ธ.ค. 69 | JJ-19, JJ-20 | ดีไซน์ A1–A4 บัญชีผู้ใช้: แก้ชื่อที่แสดง (ชื่อเล่น) และยกเลิกบัญชีพร้อมลบข้อมูลทั้งหมด ป๊อปอัปแจ้งข้อมูลที่จะถูกลบและต้องติ๊กยืนยันก่อน เปิด JJ-19, JJ-20 |
| 22 ธ.ค. 69 | JJ-21 | BA เขียน requirement นำเข้า Statement แล้วเสนอเพิ่มรายการผ่อนใหม่ หรืออัปเดตงวดของรายการผ่อนที่จดไว้แล้ว เพิ่มคอลัมน์ `statement_ref` ไว้จับคู่เดือนถัดไป รอ PO ตอบ 4 ข้อ (มีคำตอบที่แนะนำ) และรอดีไซน์การ์ด "รายการผ่อนในบิลนี้" |
| 22 ธ.ค. 69 | อัปเดตสถานะ | ไล่เทียบ backlog กับ `main` (ถึง PR #22) และ PR ที่เปิดอยู่ เพิ่มตาราง "สถานะรวม" และสรุปเรื่อง Statement · JJ-13 ถึง JJ-18 เปิด PR แล้ว (#24–#29) รอ merge · ticket อื่นที่ "พร้อมทำ" ยังไม่มีใครเริ่ม |
| 22 ธ.ค. 69 | JJ-21 | รวมเรื่องเสนอเพิ่มบัตรใหม่เมื่อบัตรใน Statement ไม่ตรงกับบัตรไหนในแอป (เทียบ `last4`): ปุ่ม "เพิ่มบัตรใหม่" ในกล่องเลือกบัตร เปิดฟอร์มเพิ่มบัตรที่กรอกจาก Statement ไว้ให้ แล้วกลับมานำเข้าต่อได้ทันที เพิ่มคำถาม PO ข้อ 5–6 (ธนาคารของ CardX, เก็บบัตรไว้ไหมถ้าไม่บันทึกการนำเข้า) และต้องมีดีไซน์ส่วนนี้ด้วย |
| 22 ธ.ค. 69 | JJ-21 | PO ทำดีไซน์ `10e` การ์ดรายการผ่อนที่พบ, `10g` บัตรใหม่, `10h` เลือกบัตรที่มีอยู่ เพิ่ม "หมายเหตุดีไซน์" ใน JJ-21 ยังรอ PO ตอบคำถาม 6 ข้อ |
| 22 ธ.ค. 69 | JJ-21 | PO ตอบคำถามทั้ง 6 ข้อตามที่แนะนำ (นับงวด = งวดในบิล − 1, ติ๊กผ่อนใหม่ไว้ให้, ยังไม่ปิดผ่อนอัตโนมัติ, ดอกผ่อนไม่นับเป็นรายจ่าย, CardX ใช้ SCB, บัตรที่เพิ่มเก็บไว้ทันที) สถานะเป็นพร้อมทำหลัง JJ-07, JJ-08 |
| 22 ธ.ค. 69 | JJ-07, JJ-08 | merge และ deploy แล้ว (PR #31 CardX, PR #32 กรุงศรี) ตรวจกับไฟล์ตัวอย่างจริง ยอดรวมตรงทุกไฟล์ JJ-21 ไม่ถูกบล็อกแล้ว |
| 22 ธ.ค. 69 | JJ-22 (แก้ JJ-18) | PO ขอเอายอดเงินออกจากชิป "จ่ายจาก" ในแชท แสดงแค่ชื่อกระเป๋า เปิดเป็น change request ยอดที่หัวแชทและการ์ดตอบกลับคงเดิม · อัปเดตตารางสถานะรวมว่า JJ-13 ถึง JJ-18 ขึ้น prod แล้ว |
| 22 ธ.ค. 69 | JJ-19, JJ-22 | merge และ deploy แล้ว (PR #33 แก้ชื่อที่แสดง, PR #35 ชิป "จ่ายจาก" แสดงแค่ชื่อกระเป๋า) |
| 22 ธ.ค. 69 | JJ-23, JJ-24 | PO เพิ่มปุ่มแก้ไขและลบกระเป๋าใน `W2` เปิด 2 ticket แก้ไขพร้อมทำ ส่วนลบรอ PO ตอบว่าลบบัญชีหลักได้ไหม และต้องซ่อนกระเป๋าแทนการลบแถว ไม่อย่างนั้นยอดบัญชีหลักจะเพี้ยน |
| 22 ธ.ค. 69 | JJ-24 | PO ยืนยันว่าลบบัญชีหลักไม่ได้ แก้ชื่อ ประเภท และยอดได้ สถานะเป็นพร้อมทำหลัง JJ-23 |
| 22 ธ.ค. 69 | JJ-13 ถึง JJ-18 | แก้สถานะในตัว ticket เป็นเสร็จแล้ว (PR #24 ถึง #29 ขึ้น prod แล้ว) |
| 22 ธ.ค. 69 | JJ-25, JJ-26 | PO แจ้ง 2 เรื่องหลังลองบน prod: เอายอดรวมที่หัวกลุ่มกระเป๋าออก และฟอร์มแก้ไข/เพิ่มรายการต้องเลือกกระเป๋าได้ พร้อมทำหลัง JJ-24 |
| 22 ธ.ค. 69 | JJ-27 | PO รู้สึกว่าเปิดแอปแล้วโหลดช้า ยังไม่รู้สาเหตุ เปิด ticket ไว้ก่อน ยังไม่ต้องทำ ให้วัดผลก่อนแก้ |
| 22 ธ.ค. 69 | JJ-09, JJ-20, JJ-23, JJ-24 | merge แล้ว (PR #37, #34, #36, #38) JJ-23 และ JJ-24 ขึ้น prod แล้ว · JJ-25, JJ-26 ไม่ถูกบล็อกแล้ว · JJ-23 เพิ่มจาก ticket: แก้ยอดเป็นค่าติดลบได้ (PO อนุมัติ) |
| 22 ธ.ค. 69 | JJ-28, JJ-29 | เปิดบัคเดิม 2 ข้อที่เจอตอนทดสอบ JJ-24: ข้อความในฟอร์มรายการโอนผิด และย้อนกลับไปโผล่กระเป๋าอีกใบหลังโหลดหน้าใหม่ |
| 22 ธ.ค. 69 | JJ-26, JJ-28 | merge และ deploy แล้ว (PR #39) |
| 22 ธ.ค. 69 | JJ-33, JJ-34 | เปิดบัคที่เจอตอนตรวจ JJ-26: หน้าจอกลับไปเป็นค่าเก่าหลังแก้ซ้ำ และฟอร์มเมื่อกระเป๋าหรือบัตรถูกลบขณะเปิดค้างไว้ (JJ-31, JJ-32 ใช้อยู่ใน branch อื่น) |
| 22 ธ.ค. 69 | JJ-21, JJ-30 | PO ตอบข้อ 5: บัตร CardX ใช้ธนาคาร `SCB` ไปก่อน แม้ CardX แยกบริษัทแล้ว เปิด JJ-30 (รอ enhance) ไว้เพิ่ม CardX เป็นผู้ออกบัตรของตัวเอง · ข้อ 6 ตามที่แนะนำ |
| 22 ธ.ค. 69 | JJ-21 | PO ยืนยันคำตอบข้อ 1–4 ตามที่แนะนำ requirement ครบแล้ว แต่ให้พักไว้ก่อน เปลี่ยนสถานะเป็น "รอ PO สั่งเริ่ม" อย่าเพิ่งรับงาน |
| 22 ธ.ค. 69 | JJ-31 (แก้ JJ-02, JJ-09) | ดีไซน์ชีตแนบไฟล์ใหม่: เพิ่มเมนู "นำเข้า Statement บัญชีธนาคาร" ใต้ Statement บัตร ปิดไว้แบบเดียวกับใบเสร็จ (เร็วๆ นี้) หัวข้อล่างเป็น "หรือนำเข้าทั้งเดือนจาก Statement" ช่องสลิปข้อความรอง "เลือกจากแกลเลอรี" สีตัวอักษรช่องที่ปิดเข้มขึ้นตามดีไซน์ และเปิดปิดใบเสร็จ / Statement บัญชีได้จาก `ATTACH_FEATURES` จุดเดียว JJ-04 ใช้สวิตช์นี้ตอนเปิดใบเสร็จ |
| 22 ธ.ค. 69 | JJ-31 | PO ให้ทำตามดีไซน์ทั้งหน้าใน ticket เดียว: เพิ่มส่วนที่ 2 อ่านและบันทึกสลิปในชีต (การ์ดผลอ่าน, "คำอธิบายรายการ", "หมวดที่ตรวจพบ", "จ่ายด้วย", ปุ่ม "บันทึกสลิปเข้าแชท") บันทึกเป็นข้อความแชทพร้อม `slip.ref` สลิปที่อ่านไม่ครบ ชำระบัตร บัตรไม่รู้จัก หรือซ้ำ ยังไปฟอร์ม "เพิ่มจากสลิป" แบบเดิม ขนาดเป็น L รอ PO ตอบข้อ 1 (บล็อกส่วนที่ 2) ข้อ 2–3 มีคำตอบที่แนะนำ |
| 22 ธ.ค. 69 | JJ-31 | PO ตอบข้อ 1–3 ตามที่แนะนำ: สลิปที่อ่านครบบันทึกจากชีตได้เลย แก้ทีหลังในแชท สลิปที่มีปัญหาเปิดฟอร์ม "เพิ่มจากสลิป" แบบเดิม · ไม่พิมพ์คำอธิบาย ชื่อใช้ผู้รับ ถ้าไม่มีใช้ "โอนผ่าน QR" · หมวดเป็น "อื่นๆ" ได้ · ส่วนที่ 2 พร้อมทำ |
| 22 ธ.ค. 69 | JJ-12 | PO เพิ่มดีไซน์ Tutorial ครั้งแรก `T0`–`T5` BA เขียน requirement ลง JJ-12 (เปลี่ยนชื่อเป็น tutorial) เก็บเป็น enhance priority ต่ำ ยังไม่ต้องทำ รอ PO ตอบ 6 ข้อ (วิธีทำ, การจำว่าดูแล้ว, ข้อความที่ขัดกันในดีไซน์, โหมดทดลอง, ส่วนหน้าแรกเดิม, ปุ่มย้อนกลับ) |
| 22 ธ.ค. 69 | JJ-35 (แก้ JJ-14) | PO ไม่อยากให้หน้ากระเป๋าเงินกางแถวแรก (บัญชีหลัก) ให้เอง ให้ผู้ใช้กดกางเอง เปิดเป็น change request ขนาด S PO ตอบแล้ว: ใบเดียวก็หุบ, ย้อนกลับมาหุบหมดไม่จำค่า · ยังไม่แจกงาน |
| 22 ธ.ค. 69 | JJ-36 | PO ขอให้ลบบัตรได้ทุกใบ รวมใบสุดท้าย (ลูกค้าเห็นว่าปุ่มลบหาย) เปลี่ยนจากกฎเดิมตั้งแต่ MVP v1 ที่ห้ามลบใบสุดท้าย เปิดเป็น change request ขนาด S ยังไม่แจกงาน dev |
| 22 ธ.ค. 69 | JJ-37, JJ-38 (แก้ JJ-24) | PO สั่ง: กระเป๋าเงินต้องมีอย่างน้อยหนึ่งใบเสมอ ลบใบไหนก็ได้ (รวมบัญชีหลัก) จนเหลือใบสุดท้าย ใบสุดท้ายปุ่ม "ลบ" disable และมีข้อความ "ต้องมีอย่างน้อยหนึ่งบัญชี" บัตรเครดิตกับพอร์ตลงทุนลบจนไม่เหลือได้ · JJ-24 เดิมห้ามลบบัญชีหลักเด็ดขาด จึงแยก JJ-37 (กฎใบสุดท้าย + ปุ่ม) กับ JJ-38 (ลบบัญชีหลัก ต้องมี migration และย้ายฝั่งนัยของรายการ รอ PO ตอบ 3 ข้อ) |
| 22 ธ.ค. 69 | JJ-37, JJ-38, JJ-39 | PO ตอบ JJ-38 ครบ: บัญชีหลักใหม่ = ใบแรกตามลำดับ แอปเลือกเอง · อนุมัติบรรทัดเตือนในชีตลบ · "ตั้งเป็นบัญชีหลัก" อยู่ในขอบเขต (ดีไซน์ W14) · JJ-38 กลายเป็นตั๋วฐาน: ฟังก์ชันสลับบัญชีหลัก `set_default_wallet` + แปลงแถว `account_id = null`/ฝาก/ถอนให้ชี้ใบเดิม ใช้ทั้งตอนลบและตอนตั้ง · เปิด JJ-39 (M) หน้าจอตั้งบัญชีหลัก ป้าย และบัญชีหลักขึ้นก่อน รอ JJ-38 · ลำดับ JJ-37 → JJ-38 → JJ-39 · ดีไซน์ขัด PO 2 จุด (ชีตใบสุดท้ายแทนปุ่ม disable, เลือกบัญชีหลักใหม่จากใบที่เปิดในแชทก่อน) ยึด PO และจดคำถามไว้ |
| 22 ธ.ค. 69 | JJ-37, JJ-38, JJ-39 | PO ตอบคำถามค้างครบ: ใบสุดท้ายปุ่มลบ disable + "ต้องมีอย่างน้อยหนึ่งบัญชี" ไม่มีชีต · บัญชีหลักใหม่ตามลำดับหน้ารายการ · ชีตลบบัญชีหลักมีบรรทัดเตือนที่อนุมัติ + toast · ไม่ล็อกสวิตช์ "แสดงในปุ่มจ่ายจาก" ของบัญชีหลัก · PO สั่งพักไว้ก่อน ยังไม่ส่ง dev |
| 23 ธ.ค. 69 | JJ-40 | PO reported: a savings wallet with "แสดงในปุ่มจ่ายจาก" off still shows in the chat. Opened as a bug, size S, not to be started yet |
| 23 ธ.ค. 69 | JJ-41 | PO asked to choose the wallet (or cash) a credit card bill is paid from, when paying and when editing. Started right away |
| 23 ธ.ค. 69 | JJ-21, JJ-38 | JJ-21 merged and deployed on the PO's order (PR #61). It took migration 0011, so JJ-38 now plans 0012 |
| 23 ธ.ค. 69 | JJ-42, JJ-43, JJ-44 | PO designed the bank account statement import (B1–B5: from chat 4 steps, from wallet detail 3 steps, after saving go to the wallet) and asked for tickets, prepared only, not to be started. Split into parser (JJ-42, SCB + KBank TH/EN from the sample files) → data + migration 0013 (JJ-43, after JJ-38) → screens (JJ-44, after JJ-39, JJ-37). Answers JJ-31 question 4. 4 PO questions open on JJ-44 (a–d). Design canvas not opened by BA |
| 23 ธ.ค. 69 | JJ-45 | PO approved Playwright for an on-demand regression suite (R1–R8 in demo mode) + user-typed `/regression` skill. Never run by agents, hooks or CI. Ready |
| 23 ธ.ค. 69 | JJ-45 | PO ขยายขอบเขตเป็นทั้งแอป (กระเป๋า/บัญชี, หมวดหมู่, สแกนสลิป, auth, AI แบบ mock) แยกเป็น 45a (เครื่องมือ + R1–R5) และ 45b (R6–R12) รวมขนาด L · กฎถาวร: ฟีเจอร์ใหม่ทุกตัวต้องเพิ่มโฟลว์ใน `docs/REGRESSION.md` |
| 23 ธ.ค. 69 | JJ-46 | PO asked for thousands commas while typing in every money input, and `.00` once the keyboard is hidden. Opened as an enhancement, size M (13 inputs), not to be started yet |
| 23 ธ.ค. 69 | JJ-47 | PO ordered a fix for three minor edge cases the reviewer found in JJ-38 (pins in replay, sign-out mid-save, wallet delete via `archive_wallet`), before JJ-39 starts. Status: in progress, no migration |
| 23 ธ.ค. 69 | JJ-48 | PO asked for tickets only, nobody starts now. Opened JJ-48 for the reviewer's 3 minor follow-ups from PR #81 (delete toast after a user change, P0002 on a default wallet archived elsewhere, test sweeps never starting with a shown non-default). Low priority, size S, no migration. JJ-38 and JJ-47 status rows now point to it |
| 23 ธ.ค. 69 | JJ-45b, JJ-39 | Added the JJ-39 regression flows WA-8 to WA-10 (rows already in `docs/REGRESSION.md`) to JJ-45b scope, extending `e2e/specs/wallets.spec.ts`. JJ-45b stays ready, now marked รอ PO สั่งเริ่ม. The "visual check vs W14" note on JJ-39 is kept as is, no ticket |
| 23 ธ.ค. 69 | JJ-49 | PO asked for a new enhancement: card payment history in the card detail shows only the 2 latest entries (newest on top), the rest behind a toggle "ดูประวัติการชำระทั้งหมด (อีก N รายการ) ⌄" / "ซ่อนรายการเก่า ⌃". Design E1/E2 ready. Size S, no migration, not started (รอ PO สั่งเริ่ม). Current order is store order (oldest first), so the ticket requires an explicit newest-first sort |
| 23 ธ.ค. 69 | JJ-43 | Added JJ-42 reviewer notes: same `BankLine.key` twice in one statement (per-key counts, not a Set), lookup per wallet only, TH/EN copies caught by row keys not `fingerprint`, `balanceChecks` false handling. New PO question e (block saving or only warn). JJ-42 marked done in the dependency note |
| 23 ธ.ค. 69 | JJ-43, JJ-44 | PO answered JJ-43 question e: `balanceChecks` false blocks saving; JJ-44 review shows an error state instead (not in design) |
| 23 ธ.ค. 69 | JJ-56, JJ-57 | Added two follow-ups from the JJ-50 reviewer: JJ-56 (plan created after the statement date adds a period to the cut bill) and JJ-57 (bill still "~" after an all-duplicate or date-shifted statement import, needs a migration). Both after JJ-50, waiting for PO go-ahead and answers |
| 23 ธ.ค. 69 | JJ-51–JJ-53, JJ-58–JJ-64 | PO decisions: JJ-53 short card drops คงเหลือสุทธิ / เฉลี่ยใช้ต่อวัน / จำนวนรายการ; rule 8 clarified ("ยังไม่ตัดรอบบิล" in the summary = this calendar month only, a card's 🛒 = whole cycle, so they can differ); JJ-52 keeps a small "คงเหลือใน {wallet}" on the right of the chat header and removes the old red 7-day bell; JJ-51 shows "ครบกำหนด {d mon}" when the nearest due date has passed; pie total mismatch left for now (JJ-61). Opened follow-ups from tester/reviewer findings: JJ-58 (allocatePayment bug, in progress), JJ-59, JJ-60, JJ-61, JJ-62, JJ-63 (PO question), JJ-64. Note added to JJ-43 about JJ-55 |
| 23 ธ.ค. 69 | JJ-58, JJ-50, JJ-65–JJ-69 | PO decision: a payment dated ON a card's statement day pays the bill issued that day (the one `cycleView` shows), not the previous one; paying the shown due clears it and ticks the installment period once; statement import follows the same cutoff and does not subtract a same-day payment the statement already prints. JJ-50 rule text updated (in BACKLOG-DONE). JJ-58 is in PR #107 (reviewer ready) and its scope grew (cycleView, import cutoffs, installment screens, payBillFromSlip). Opened follow-ups: JJ-65 (installment close hits all plans), JJ-66 (overpay credit not carried), JJ-67 (editPayment doesn't re-allocate), JJ-68 (flaky WalletSwitchQueue test), JJ-69 (rose chip on login illustration, PO question). JJ-56 gets a note to flip its `it.fails` |
| 23 ธ.ค. 69 | JJ-43, JJ-44 | Design check of W13 (main session): "เทียบยอด" box is a warning only (green match / amber gap, saving allowed, disabled only with no ticked row) and a "บันทึกไว้แล้ว N รายการ" group exists. PO confirmed two separate checks: `balanceChecks` false (file read wrong) blocks saving with an error state (not in design, reuse card import errors for it, wrong password and unknown file), the W13 gap is warning only. JJ-43 finding 10/question e reworded, JJ-44 design row, review point 6 and AC updated, "design not verified" note narrowed |
| 24 ธ.ค. 69 | JJ-70 | PO asked to change the date in "แก้ไขรายการ", urgent. Card bill payments are left out until JJ-67 |
| 24 ธ.ค. 69 | JJ-71 | PO reported from a phone screenshot that the light green of the card payment history box is gone. Confirmed as a JJ-51 regression, bug ticket opened, fix started on `fix/payment-history-green` |
| 24 ธ.ค. 69 | JJ-72 | PO reported from phone screenshots that recurring items are still tagged "โอน/เงินสด"; they should at least default to the main wallet. Confirmed as display only, balances already use the default wallet. Bug ticket opened |
| 24 ธ.ค. 69 | JJ-73, JJ-72 | PO decided that the user can choose the wallet of a recurring item, for recurring expenses and also for recurring income. Opened JJ-73 (size M, migration), after JJ-72, which stays display only and has its PO question answered |
| 24 ธ.ค. 69 | JJ-73 | PO answered both questions: switching the default wallet does not move recurring items (the user moves them), so items always save their wallet and existing ones are backfilled; deleting a wallet that recurring items use shows a warning |
| 24 ธ.ค. 69 | JJ-74, JJ-75, JJ-76 | Follow-up of the known limits of JJ-67 (PR #122), asked by the PO: other payments of a bill not re-split, a period counted twice after a statement import, two periods in one cycle after moving a "ผ่อนเดือนนี้แล้ว" payment. All three confirmed in code. JJ-76 waits for the PO; JJ-74 and JJ-75 have one side question each |
| 24 ธ.ค. 69 | JJ-77 | PO decided JJ-74 covers editing only; deleting a bill payment is split into this ticket with the same re-split rule, undo and failed delete restore every row. JJ-74 side question closed |
| 24 ธ.ค. 69 | JJ-78 to JJ-81 | New feature "รายการทั้งหมด" from design N1–N3: entry link, page, filter chips, edit from a row. PO answered: "จ่าย" equals the category pie total (rows only, not "ใช้ไป"); loan payments go under "ชำระบัตร / โอนเก็บ". No feature flag: JJ-78 ships in the same PR as JJ-79 |
| 24 ธ.ค. 69 | JJ-56, JJ-57 | PO answered both tickets as recommended: JJ-56 counts a hand-typed plan with paid_months > 0 on the current bill, paid_months = 0 starts next bill, by created_at only. JJ-57 tolerance ±3 days, and beyond that show a hint (copy fixed in the ticket), no button. Both now ready; JJ-56 first |
| 24 ธ.ค. 69 | JJ-82 | PO decided deleting a card or account becomes a soft delete: transactions stay linked and show "(ลบแล้ว)", the confirm states the count of linked rows. Installments and subscriptions of the card are still deleted. Deleting linked rows, undo, system message and an all-transactions filter are deferred |
| 24 ธ.ค. 69 | JJ-83 to JJ-87 | Lab feature "เป้าหมาย" from design G1–G4, S1–S3 (`DebtGoal.dc.html`): data, menu + G1/G2, G3, savings S1–S3, chat card G4 (enhance, last). All "รอ PO สั่งเริ่ม". BA decision: "หนี้ & แผน" tab leaves บัญชีของฉัน and moves to Goals, with a link row left behind. G0 and the health tab stay parked (JJ-06) |
| 24 ธ.ค. 69 | JJ-88 | PO decided (JJ-83 review) a savings goal must not show "behind" on its first day. Root cause: `saveProgress` counts the start month as a month already elapsed, so `expectedByNow` includes a full `monthly_amount` on day one. Fix: the start month expects nothing, behind can first show in the next month. Size S, ready. Question: grace for late starters, and whether the debt goal needs a neutral start month too |
| 24 ธ.ค. 69 | JJ-88 | PO answered: grace is one full month counted from the start day (not the calendar month); the first "behind" can show on the same day next month, month-end starts clamp to the last day. Debt goal needs no change (day-one wording intended). Questions removed, ticket rewritten |
| 24 ธ.ค. 69 | JJ-89 | BA ticket from the JJ-84 worker report: G1 shows "หนี้ 0 ก้อน · รวม ฿X" when a card has credit on normal spending that is at least its installments left. Root cause: `debtParts` does not net credit against installments, `debtStartItems` does (`owed`). Fix: items follow the total |
| 24 ธ.ค. 69 | JJ-90 | BA ticket from the JJ-89 worker: `payoffOrder` still nets credit against installments (`owed`), so a card with `normalSigned -500`, `instRemain 300` is in the debt total but not in "ลำดับการปิดหนี้ที่แนะนำ". Fix: share `cardDebt`; the list, count and total agree. Goals saved before JJ-89 show the card as "มีหนี้ก้อนใหม่": no special handling. |
| 24 ธ.ค. 69 | JJ-91, JJ-92 | JJ-91 (bottom nav order chat > summary > accounts > goals) shipped in PR #174. PO approved JJ-92: on the JJ-85 reached screen a button "ตั้งเป้าเก็บเงินต่อ" opens S2. BA decisions: hidden when a savings goal already exists; does not complete the debt goal; no pre-filled values |

| 24 ธ.ค. 69 | JJ-93 | PO request: a UOB statement with 2 unknown cards lets the user add only one; wants to tick and add both at once. Root cause: single `form` state in `StatementPage` and "เพิ่มบัตรและบันทึก" saves right after the shown card is added, skipping the other. Ticket written with 2 questions (edit per card or not, copy). |
| 24 ธ.ค. 69 | JJ-94 | PO confirmed: net worth on บัญชีของฉัน must count card debt like the debt total (`cardDebt`). BA ticket: line 44 of `CardsTab.tsx` still sums netted `c.owed`, so ฿500 credit + ฿300 installments counts ฿0 there and ฿300 in the total. |
| 24 ธ.ค. 69 | JJ-95 | BA ticket (test only): add direct unit tests for `newCardSpending` in `src/lib/goals.test.ts` (normal, overpaid credit, before start, card added later, loans). No PO decision needed. |
| 24 ธ.ค. 69 | JJ-96 | User report: the filter chips on "รายการทั้งหมด" are not centered. Cause: the `tablist` row has no centering (follow-up of JJ-80). User confirmed it means horizontal (left-right); vertical spacing is out of scope. |
| 24 ธ.ค. 69 | JJ-97 | PO request (enhance): deleting a card shows a pop-up saying recorded transactions stay, with confirm, "ดูรายการที่ผูกกับบัตรนี้" (view and delete them first) and cancel; replaces the current message. PO makes the design. |
| 24 ธ.ค. 69 | JJ-98 | PO report: the summary header of "รายการทั้งหมด" does not match the design (white band). Cause: title row, summary pill and chips sit on the gray page background (JJ-79 built a separate pill). Ticket: one white band, 3-column summary. Day cards and minus sign listed as possible follow-up |
| 24 ธ.ค. 69 | JJ-99 | PO confirmed both design items: day groups as white rounded bordered cards on gray, and "−" on expense amounts. Split from JJ-98. `kindSign` is only used by the all-transactions list, so it changes there (expense only; loan, bill payment and wallet stay unsigned) |
| 24 ธ.ค. 69 | JJ-97, JJ-100 | PO design D1–D3 done. JJ-97 ready. Multi-select delete in the list was added by PO on purpose: split into JJ-100 so JJ-97 stays M. PO: list includes income rows (same rule as `linkedCount`). Delegated: debt line hidden at 0. |
| 24 ธ.ค. 69 | JJ-101 | PO asked to choose which wallet comes first on "บัญชีของฉัน". Design W15–W17 done. `sort_order` already exists and every list follows it, so no migration: needs a sheet and `reorderWallets`. PO approved: the main wallet stays pinned first (JJ-39); button hidden with 1 wallet. |
| 24 ธ.ค. 69 | JJ-102 | PO asked for a later, non-urgent design task: audit every canvas frame against prod and sort into Live / Deprecated / Outdated / Proposed, deprecated ones moved to a separate area, not deleted. Design-only, no code. |
| 24 ธ.ค. 69 | JJ-103 | PO: batch delete of linked rows (JJ-100) may hit URL length at several hundred rows; fails safely. Parked as a later enhance (RPC with id array), not urgent. |
| 24 ธ.ค. 69 | JJ-104, JJ-105, JJ-106 | BA tickets from the JJ-45b worker (PR #208), one per `test.fixme`: SL-1 needs tesseract data served locally, AI-2 needs a test-only AI flag in demo mode, AC-2 portfolio value edit appends to the old value (money input, reproduce first). All Ready |
| 24 ธ.ค. 69 | JJ-107, JJ-108 | BA tickets from the JJ-48 worker (PR #209): the delete toast can name a different next default than the server after P0002 (JJ-107, PO asked), and the e2e spec for WA-6b/WA-6c was skipped (JJ-108). Both wait for PO to start and for PR #209 |
| 24 ธ.ค. 69 | JJ-109 | PO asked for e2e specs for the delete flows of JJ-97, JJ-100 and JJ-48. SD-1..SD-17 become JJ-109 (SD-11 and SD-16 fixme: demo has no remote); JJ-48 WA-6b/6c already is JJ-108. |
| 25 ธ.ค. 69 | JJ-117 to JJ-139 | App review approved by the PO. Decided: JJ-117 installments advance by billing cycle (option A; "ผ่อนเดือนนี้แล้ว" removed, users fix periods in the edit form; supersedes JJ-66, JJ-76), JJ-118 multi-slip import max 10 (do first), JJ-120 AI limit 50 per user per day, JJ-119 store split after JJ-117/118. Tech debt JJ-121–125, design system JJ-126–129 (wait for design), JJ-130 transfer-sheet cash figure (PO picks option), features JJ-131–135. Scope-cut proposals JJ-136–139 recorded only, PO has not decided; existing tickets unchanged. JJ-06: keep the health tab hidden. |
| 25 ธ.ค. 69 | JJ-142 | PO: the loan row can only record the fixed monthly amount. Needs a pay sheet like the credit card (amount, wallet), extra payments (โปะ) and aligned buttons. BA proposed: an extra payment does not count as a period. |
| 25 ธ.ค. 69 | Status sync | Overview synced with git: JJ-01 HOLD (PO paused, PR #217 not deployed); JJ-105 (#214), JJ-106 (#215), JJ-118 (#228) done, sections moved to BACKLOG-DONE; JJ-120 PR #230 open |
| 25 ธ.ค. 69 | JJ-141 | Merged in PR #231 (migration 0019). Ticket text recorded here; follow-up e2e spec is JJ-144. |
| 25 ธ.ค. 69 | JJ-143 | PO approved a row "รายการที่ใช้บัตรนี้" on the card page that opens the linked-transactions page in a view mode (no delete-card bar). Frames pending. |
| 25 ธ.ค. 69 | JJ-144 | BA follow-up: e2e spec for CD-34 and CD-35 (skipped in PR #231). |
| 25 ธ.ค. 69 | JJ-145 | PO: on the card page, "รายการผ่อนชำระ" and "รายจ่ายประจำที่ผูกกับบัตรนี้" use ">" like "รายการที่ใช้บัตรนี้" and each opens its own full page; no in-place expand. |
| 25 ธ.ค. 69 | JJ-01, JJ-136, JJ-117 | PO closed PR #217 (4 interest types, migration 0018): too complex, risk of amounts not matching the bank. JJ-01 rewritten as an S form helper (optional "ดอกเบี้ย % ต่อเดือน" fills "ยอดต่องวด", rate not stored, no migration), starts after JJ-117 merges. JJ-136 superseded. JJ-117 unblocked, migration 0021 |
| 25 ธ.ค. 69 | JJ-145 | PO: on the card page, a row with 0 items shows a small "เพิ่ม" button instead of ">"; a row with 1+ items shows ">". Applies to "รายการที่ใช้บัตรนี้" (no longer hidden at 0), "รายการผ่อนชำระ" and "รายจ่ายประจำที่ผูกกับบัตรนี้". Frame `CardRowsEmpty`. Size S to M. |
| 25 ธ.ค. 69 | JJ-146, JJ-147 | BA: two bugs from the 25 Dec regression run (commit 9424d40): money input appends to the old amount (reopen of JJ-106); slip result sheet not shown (`useEffect` returns a Promise in `AttachSheet.tsx`). |
| 25 ธ.ค. 69 | JJ-134 | BA: spec finalized: one CSV per entity (8 files, no zip lib), built from `useData`, Thai headers, BOM, Bangkok time, names not ids, no migration; 3 defaults for PO to confirm. Design in the Design canvas. |
| 25 ธ.ค. 69 | JJ-61, JJ-62, JJ-63, JJ-76, JJ-130 | PO answers: JJ-61 option c (note under the pie, criteria added, ready); JJ-62 parked; JJ-63 cause recorded (side effect of JJ-51: button needs `due > 0`, PaySheet caps at `due`), PO deciding; JJ-76 closed (superseded by JJ-117); JJ-130 option (a), ready |
| 25 ธ.ค. 69 | JJ-134 | PO answers: one zip (store-only writer in `src/lib/zip.ts`, no dependency), add `โปรไฟล์.csv` (display name, monthly income), CE dates, design option B (one tap) with final copy. Status ready, size S–M. |
| 25 ธ.ค. 69 | JJ-148 | BA: follow-up of JJ-146 (#249): AC-2 and CD-34 still fail in real Chromium at fc4190a. PO allows a throwaway Playwright repro script of one money field (not committed, not `/regression`, no e2e suite). |
| 25 ธ.ค. 69 | JJ-149 | User: move the "แก้ยอดบิล" button up to the "บิลล่าสุด" heading row, right-aligned. The design canvas is being updated by the main session. |
| 25 ธ.ค. 69 | JJ-63 | PO answer: option a, paying ahead is allowed. Cap is `due + cycleSpend`; acceptance criteria added; status ready, owner opus. |
| 25 ธ.ค. 69 | JJ-151, JJ-152 | PO: editing the bill moves "used" and leaves an unexplained gap. Decided: used and bill are separate anchors, one combined sheet "อัปเดตยอดจากแอปธนาคาร", warn on conflict but still save, installment hold unchanged, bank-style limit/used/available view. JJ-151 = data and calculation (migration, opus), JJ-152 = UI (waits for design). |
| 25 ธ.ค. 69 | JJ-150 (new), JJ-151, JJ-152 | PO: used is per card, the limit is one pool, available = limit − used of all cards in the pool, same on every card. JJ-150 specifies the shared limit in the bank-update sheet and card box, built with JJ-152. JJ-151: a spend logged the same day after the update must still count. JJ-152: design frame links added. |
| 25 ธ.ค. 69 | JJ-150, JJ-151, JJ-152 | PO took the three JJ-150 defaults. Duplicate ids fixed: used-anchor ticket JJ-143 → JJ-151, bank-update sheet JJ-144 → JJ-152 (the linked-rows JJ-143 and e2e JJ-144 keep their ids). |
| 25 ธ.ค. 69 | JJ-152, JJ-150 | PO approved the CuApp design frames; JJ-152 + JJ-150 go to one worker after JJ-151 merges. |
| 25 ธ.ค. 69 | JJ-153 (new) | PO read the payment buttons "แก้ไข / ยกเลิก" as the loan's own edit and delete. Not a bug. PO approved: rename to "แก้ยอดที่จ่าย / ยกเลิกการจ่าย" and add an arrow on every loan row. Ticket only, no code yet. |
| 26 ธ.ค. 69 | JJ-154 (new) | PO: the "จ่ายจาก" switch is a pin for the chat only. Card and loan payments must list every wallet. Replaces the list rule of the card-payment wallet ticket. |
| 26 ธ.ค. 69 | JJ-137, JJ-138, JJ-139, JJ-11, JJ-30 | PO decided: JJ-137 cut the celebration card (JJ-87); JJ-138 savings goal tied to a savings wallet (JJ-86 rewritten, design to be updated); JJ-139 partly: JJ-11 and JJ-30 taken out of the park list and will be built, rest still open. JJ-11 expanded into a ticket, "รอดีไซน์" (Design canvas, chat page). JJ-30 ready for `feature-dev`; existing SCB-labelled CardX cards not auto-moved (question left for PO). JJ-109 and JJ-119 marked done in the overview. Open question: remove the already-live JJ-87 card? |
| 26 ธ.ค. 69 | JJ-139, JJ-06, JJ-10, JJ-12, JJ-64, JJ-69, JJ-76, JJ-48 | PO parked JJ-06, 10, 12, 64, 69, 76 (status rows updated). PO asked to do JJ-48 now, but JJ-48 is already done (PR #209) and its follow-ups JJ-107 (PR #264) and JJ-108 (PR #263) are done too, so it was NOT moved back from `BACKLOG-DONE.md`. Waiting for PO to say what is still missing, if anything. |
| 26 ธ.ค. 69 | JJ-87, JJ-137, JJ-30, JJ-139, JJ-155 (new) | PO answers: JJ-87 live card stays (done, nothing to remove; JJ-137 closed); JJ-30 existing SCB-labelled CardX cards are not auto-migrated, users edit them; JJ-139 closed: stop adding new bank statement parsers. Opened JJ-155 (parked) to start a bank only when a user asks for it |
| 26 ธ.ค. 69 | JJ-11 | Design done (frames 1i, 1j). Settled: 5+ times, 90 days, max 3, tap fills "name amount" without sending, prefix match. Status now ready for `feature-dev`. |
| 26 ธ.ค. 69 | JJ-11 | PO changed design from canvas comment: tooltip popover above the input (not chips); frequent = 8+ times in 90 days; max 5; prefix match; tap fills name only. Frames 1i, 1j, 1k. Still ready for `feature-dev`. |
| 26 ธ.ค. 69 | JJ-156, JJ-157, JJ-158 (new) | From a REGRESSION.md audit against main: stale RW-5 label, goals has no e2e spec, three sections without flow ids. No PO decision needed. Last regression run 25 ธ.ค. 14:20; user should run /regression. |
| 26 ธ.ค. 69 | JJ-11 | PO decisions: frequent = 5+ times in 30 days (was 8 in 90); each suggestion has an X to dismiss, it returns only when logged 5+ times again in a later calendar month; dismissals stored in auth `user_metadata.suggest_dismissed` (localStorage in demo, no migration); name from `item_title`, chat-typed rows only; tap fills name + trailing space and keeps focus; close on tap outside/blur/Escape; listbox a11y. Size M. Designer to add the X to frames 1i/1j/1k. |
| 26 ธ.ค. 69 | JJ-159, JJ-160, JJ-161, JJ-162 (new) | From regression run main d600881 (9 failures). SI-1/SI-2 cause unconfirmed (app or e2e race); AS-3/AS-5, SD-*, CD-10 are stale e2e (app correct); Node 22 guard. Goals e2e already exists as JJ-157. No PO decision needed. |
| 26 ธ.ค. 69 | JJ-163 (new) | PO asked for a script that watches PR/CI so sessions stop polling (CI / PR polling = 116M tokens, 13%). Size M, no migration. Docs say nothing for PO to decide; ticket enforces adoption through dispatch.sh and agent files, not CLAUDE.md. |
| 26 ธ.ค. 69 | JJ-164 (new) | PO saw the JJ-11 popover not show on iPhone Safari and desktop Chrome, then show again by itself. Not reproducible; ticket parked until it recurs, with leads and what to ask the PO. |
