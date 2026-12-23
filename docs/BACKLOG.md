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

## สถานะรวม (ณ 23 ธ.ค. 69)

| Ticket | เรื่อง | สถานะ |
|---|---|---|
| JJ-01 | ดอกเบี้ยรายการผ่อนในบัตร | พร้อมทำ · ยังไม่มีใครเริ่ม |
| JJ-02 | ช่องใบเสร็จ "เร็วๆ นี้" | เสร็จ (PR #22) |
| JJ-03 | รวมสินเชื่อในลำดับปิดหนี้ | เสร็จ (PR #59) ขึ้น prod แล้ว |
| JJ-04 | อ่านยอดจากรูปใบเสร็จ | เฟส 2 · รอดีไซน์ |
| JJ-05 | ลบข้อความในแชท | พักไว้ |
| JJ-06 | แท็บสุขภาพการเงิน | เฟส 3 · พักไว้ |
| JJ-07 | นำเข้า Statement CardX | เสร็จ (PR #31) |
| JJ-08 | นำเข้า Statement กรุงศรี | เสร็จ (PR #32) |
| JJ-09 | หน้าแนบไฟล์: สลิปขึ้นบน | เสร็จ (PR #37) |
| JJ-10, JJ-11 | เตือนจดซ้ำ, แนะนำรายการ | รอดีไซน์ |
| JJ-12 | Tutorial ครั้งแรก แตะตามจุด 4 ขั้น | รอ enhance · priority ต่ำ · ยังไม่ต้องทำ · รอ PO ตอบ 6 ข้อ · ดีไซน์ `T0`–`T5` |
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
| JJ-36 | ลบบัตรได้ แม้เป็นบัตรใบสุดท้าย | **รอ PO สั่งเริ่ม** · change request ของ MVP v1 · ขนาด S |
| JJ-37 | กระเป๋าเงินต้องเหลืออย่างน้อยหนึ่งใบ: ปุ่มลบ disable พร้อมคำอธิบาย (enhancement ของ JJ-24) | เสร็จ (PR #71) ขึ้น prod แล้ว · enhancement ของ JJ-24 |
| JJ-38 | สลับบัญชีหลักโดยยอดไม่เพี้ยน + ลบบัญชีหลักได้ (change request ของ JJ-24) | **รอ PO สั่งเริ่ม** · JJ-37 เสร็จแล้ว (PR #71) · ขนาด L · `feature-dev` opus · migration `0012` · PO ตอบครบแล้ว |
| JJ-39 | ตั้งเป็นบัญชีหลักในฟอร์มกระเป๋า + ป้าย + บัญชีหลักขึ้นก่อน | **รอ PO สั่งเริ่ม** · ทำหลัง JJ-38 · ขนาด M · `feature-dev` sonnet · ดีไซน์ W6, W14 |
| JJ-30 | ฟอร์มบัตร: เพิ่ม CardX เป็นผู้ออกบัตรแยกจาก SCB | รอ enhance · ยังไม่ต้องทำ |
| JJ-31 | หน้าแนบไฟล์ตามดีไซน์ใหม่: อ่านและบันทึกสลิปในชีต + เมนูใบเสร็จ / Statement บัญชีธนาคาร (ปิดไว้ก่อน) | เสร็จ (PR #56) ขึ้น prod แล้ว · ส่วนผลอ่านสลิปสะอาดยังไม่ได้ลองในเบราว์เซอร์ |
| JJ-35 | หน้ากระเป๋าเงิน: ไม่กางแถวแรกให้เอง | เสร็จ (PR #69) ขึ้น prod แล้ว · change request ของ JJ-14 |
| JJ-40 | บัค: ปิด "แสดงในปุ่มจ่ายจาก" แล้ว กระเป๋ายังแสดงในแชท | เปิดไว้ ยังไม่ต้องทำ · รอ PO สั่งเริ่ม · ขนาด S |
| JJ-41 | ชำระบิลบัตร: เลือกได้ว่าจ่ายจากกระเป๋าไหน หรือเงินสด | เสร็จ (PR #63) ขึ้น prod แล้ว |
| JJ-42 | นำเข้า Statement บัญชีธนาคาร 1/3: ตัวอ่าน SCB, KBank (ไทย/อังกฤษ) | **เขียนเตรียมไว้ ยังไม่ทำ · รอ PO สั่งเริ่ม** · ขนาด M · `feature-dev` opus · ไม่ขึ้นกับตั๋วอื่น |
| JJ-43 | นำเข้า Statement บัญชีธนาคาร 2/3: จับคู่กระเป๋า เช็กซ้ำ บันทึก + migration `0013` | **เขียนเตรียมไว้ ยังไม่ทำ · รอ PO สั่งเริ่ม** · ทำหลัง JJ-38 และ JJ-42 · ขนาด L · `feature-dev` opus |
| JJ-44 | นำเข้า Statement บัญชีธนาคาร 3/3: หน้าจอจากแชท (B1–B4) และหน้ากระเป๋า (B5) | **เขียนเตรียมไว้ ยังไม่ทำ · รอ PO สั่งเริ่ม** · ทำหลัง JJ-43, JJ-39, JJ-37 · ขนาด L · `feature-dev` sonnet · PO ตอบ a–d แล้ว (ตามที่แนะนำ) · ดีไซน์ B1–B5 |
| JJ-45 | Regression e2e (Playwright) ทั้งแอป + /regression · แยก 45a (เครื่องมือ, skill, กฎ, R1–R5) และ 45b (R6–R12) | พร้อมทำ · รวมขนาด L (45a M, 45b M ทำหลัง 45a) · `feature-dev` sonnet · รันเฉพาะเมื่อผู้ใช้พิมพ์ `/regression` · ฟีเจอร์ใหม่ทุกตัวต้องเพิ่มโฟลว์ใน `docs/REGRESSION.md` |
| JJ-46 | ช่องกรอกจำนวนเงินทุกช่อง: ใส่ `,` ระหว่างพิมพ์ และเติม `.00` เมื่อออกจากช่อง | เปิดไว้ ยังไม่ต้องทำ · รอ PO สั่งเริ่ม · enhancement · ขนาด M · `feature-dev` opus |

**เรื่อง Statement ถึงไหนแล้ว**
- **เสร็จแล้ว (PR #16):** นำเข้า Statement PDF ของ **ttb และ UOB** อ่านบนเครื่อง เปิดไฟล์ล็อกรหัสได้ ตรวจและแก้รายการก่อนบันทึก ไม่ติ๊กรายการที่น่าจะซ้ำ (รายการประจำ, ผ่อน, ชำระบัตร, เครดิต, เบิกเงินสด, จดไว้แล้ว, นำเข้าไฟล์นี้แล้ว) และปรับยอดรูดบัตรให้ตรงกับใบแจ้งยอด
- **เสร็จแล้ว (PR #31, #32):** CardX (JJ-07) และกรุงศรี (JJ-08) ตรวจกับไฟล์ตัวอย่างจริงแล้วยอดรวมตรง กรุงศรีไม่นำแถวสินเชื่อเข้ามา และยอดซื้อที่แปลงเป็นผ่อนไม่ถูกนับเป็นรายจ่าย
- **เสร็จแล้ว (PR #61):** สร้างหรืออัปเดตรายการผ่อนจากแถวผ่อนใน Statement และเพิ่มบัตรที่ยังไม่มีในแอปจากหน้านำเข้า (JJ-21)

---

## Sprint ถัดไป (เฟส 1)

### JJ-01 · รูปแบบดอกเบี้ยของรายการผ่อนในบัตร
| | |
|---|---|
| สถานะ | พร้อมทำ |
| เฟส / ความสำคัญ | เฟส 1 · สูง (กระทบยอดหนี้และยอดที่ต้องจ่าย) |
| ขนาด | L |
| Branch | `feat/installment-interest` |
| ดีไซน์ | `5d` รายละเอียดรายการผ่อน, `5j` ดอกเบี้ยคงที่, `5k` ลดต้นลดดอกแบบอัตราตามช่วงเดือน + ตารางผ่อน |
| ไฟล์ที่น่าจะแตะ | `src/lib/calculators.ts`, `src/features/cards-and-debt/InstallmentSheets.tsx`, `src/types/database.ts`, `src/services/installmentService.ts`, migration ใหม่ |

**User story:** ในฐานะคนผ่อนของผ่านบัตร ฉันอยากเลือกว่าผ่อนแบบไหนและดอกเท่าไร เพื่อให้ยอดต่องวดและหนี้คงเหลือในแอปตรงกับที่ธนาคารเรียกเก็บ

**ตอนนี้:** ฟอร์มผ่อนไม่มีดอกเบี้ย ทุกรายการคิดเหมือนผ่อน 0%

**เกณฑ์รับงาน**
- [ ] ฟอร์มเพิ่มหรือแก้รายการผ่อนเลือกรูปแบบได้ 4 แบบ:
  - **0%**: งวดละ = ยอดต้น ÷ จำนวนงวด
  - **ดอกคงที่ต่อเดือน (flat)**: ดอกต่องวด = ยอดต้น × อัตรา% ต่อเดือน งวดละ = ยอดต้น ÷ งวด + ดอกต่องวด
  - **ลดต้นลดดอก (reducing)**: อัตรา% ต่อปี คิดดอกจากเงินต้นคงเหลือ งวดเท่ากันแบบ amortization
  - **ระบุงวดเอง (manual)**: ผู้ใช้กรอกยอดต่องวดเอง
- [ ] แบบลดต้นลดดอกตั้งอัตราเป็นช่วงเดือนได้ เช่น เดือน 1–3 อัตราหนึ่ง เดือน 4–6 อีกอัตรา (เพิ่มหรือลบช่วงได้)
- [ ] ถ้าผู้ใช้ไม่กรอกอัตรา ให้ใช้ค่าเริ่มต้น: flat 0.74% ต่อเดือน, ลดต้นลดดอก 16% ต่อปี และบอกบนฟอร์มว่าเป็นค่าเริ่มต้น
- [ ] เปลี่ยนรูปแบบแล้วอัตราเปลี่ยนเป็นค่าเริ่มต้นของรูปแบบใหม่ (ไม่ใช้ตัวเลขเดิมข้ามหน่วย %/เดือน กับ %/ปี)
- [ ] หน้ารายละเอียดผ่อนแสดงตารางงวด: งวดที่, เงินต้น, ดอกเบี้ย, ยอดงวด, คงเหลือ
- [ ] ยอดผ่อนคงเหลือ ยอดต้องจ่ายเดือนนี้ การ "ปิดยอด" และแถบแยกวงเงินในหน้าบัตร ใช้ยอดจากตารางงวดเดียวกัน
- [ ] รายการผ่อนเดิมที่ไม่มีข้อมูลรูปแบบ ทำงานเป็น 0% เหมือนเดิม (migration ใส่ค่า default)
- [ ] เทสใน `calculators.test.ts` ครอบคลุมทั้ง 4 แบบ รวมแบบหลายช่วงอัตรา ตัวอย่างจากต้นแบบ: flat 24,000 บาท 10 งวด 0.74% → งวดละ 2,577.60 บาท (ตัวเลขแบบช่วงอัตราให้เทียบกับหน้าจอ `5k`)

**หมายเหตุ:** อย่ารวมเรื่องดอกเบี้ยค้างจ่าย ค่าธรรมเนียม หรือ VAT ใน ticket นี้

---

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

### JJ-40 · Bug: wallet hidden from the chat still shows as a "จ่ายจาก" chip
| | |
|---|---|
| สถานะ | **เปิดไว้ ยังไม่ต้องทำ** · waiting for the PO to start it |
| Type / size | Bug (JJ-18, JJ-23) · S |
| Branch | `fix/hidden-wallet-chip` |
| Likely files | `src/features/chat-logger/payFrom.ts`, `src/features/wallets/WalletFormModel.ts` (`saveWalletEdit`), tests: `payFrom.test.ts`, `ChatTab.test.tsx`, `WalletEdit.test.tsx` |
| Migration | none |
| Depends on | nothing. JJ-38 and JJ-39 touch the same area (default wallet, wallet form): don't run in parallel |

**Reported (PO, 23 Dec 2026, iPhone):** the switch "แสดงในปุ่ม “จ่ายจาก” ตอนจดในแชท" is off for a savings wallet, but the wallet is still in the chat's "จ่ายจาก" row, selected, and the header shows "คงเหลือใน {that wallet}".

**Steps** (from reading the code, not reproduced in a running app)
1. Pick a non-default wallet in the chat's "จ่ายจาก" row.
2. Edit that wallet, turn the switch off, save.
3. Back to the chat: its chip is still there and still selected. Same after a reload.

**Expected:** the chip is gone and the chat pays from the default wallet.

**Cause:** `chatWallets` (`payFrom.ts:16-19`) keeps a wallet when `show_in_chat || w.id === picked?.id`, and `chatWallet` (`payFrom.ts:10-13`) accepts a picked wallet without looking at `show_in_chat`. The pick (`chatWalletId`, plus `localStorage` `jodjai:chat-wallet:{userId}`) is not cleared when the switch is turned off; only `deleteWallet` clears it. This was deliberate: `ChatTab.test.tsx` "keeps showing a wallet that is picked even when it is set to not show in the chat" asserts it and must be changed.

**Impact:** new messages and slips keep being paid from a wallet the user meant to keep out of spending. The chip disappears only after another wallet is picked.

**Suggested fix**
- `chatWallet`: a picked wallet that is not `show_in_chat` counts as not picked, so it falls back to the default wallet. The header, saving and the slip sheet all use this function, so they stay in step.
- Clear the pick (store and `localStorage`) once the switch-off is saved, so turning the switch on later does not silently select the wallet again.
- Keep the exception for the **default wallet**: hidden but in use, its chip still shows (see JJ-39, the switch is not locked for it).

**Acceptance criteria**
- [ ] Picked non-default wallet, switch turned off and saved: no chip in the chat, the default wallet is selected, the header shows the default wallet's name and balance
- [ ] Still so after a reload, and when the switch was turned off on another device
- [ ] The next chat message and the next slip are saved to the default wallet, not the hidden one
- [ ] Turning the switch on again brings the chip back, not selected
- [ ] Saving the switch-off fails (offline): the wallet and its chip come back as before
- [ ] Default wallet with the switch off: its chip still shows while it is the one in use
- [ ] A card picked as the payer stays picked
- [ ] Earlier transactions and wallet balances do not change; the hidden wallet stays on the wallet page and in "ทุกกระเป๋ารวม"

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
| สถานะ | **บล็อก: รอดีไซน์** |
| Branch | `feat/duplicate-check` (ประมาณ) |

**แนวคิด:** ก่อนบันทึก ถ้าเจอรายการวันเดียวกัน ยอดเท่ากัน หมวดเดียวกัน และข้อความที่พิมพ์คล้ายกัน ให้ถามผู้ใช้ว่า "รายการนี้จดซ้ำหรือเปล่า" ผู้ใช้ต้องกดยืนยันก่อนจึงจะบันทึก เพื่อกันข้อมูลซ้ำ

**ต้องตัดสินตอนดีไซน์:** "คล้ายกัน" วัดแค่ไหน, หน้าตาคำถาม (ในแชทหรือ sheet), ใช้กับรายการที่นำเข้าจากสลิป/Statement ด้วยไหม

---

### JJ-11 · แนะนำรายการที่จดบ่อยตอนพิมพ์
| | |
|---|---|
| สถานะ | **บล็อก: รอดีไซน์** |
| Branch | `feat/frequent-suggestions` (ประมาณ) |

**แนวคิด:** รายการที่ผู้ใช้จดบ่อย (ประมาณ 5–10 ครั้งขึ้นไป เช่น "grabwin") ถือว่าใช้ประจำ พอพิมพ์ตัวแรก เช่น "G" ให้ขึ้นคำแนะนำ "grabwin" ให้กดเลือกได้เลย

**ต้องตัดสินตอนดีไซน์:** เกณฑ์จำนวนครั้ง, นับย้อนหลังนานแค่ไหน, แนะนำได้กี่รายการ, กดแล้วเติมแค่ข้อความหรือเติมหมวด/ยอดด้วย

---

### JJ-12 · Tutorial ครั้งแรก: แตะตามจุด 4 ขั้น (แชท → บัญชี → บัตร)
| | |
|---|---|
| สถานะ | **รอ enhance · priority ต่ำ · ยังไม่ต้องทำ** อย่าเพิ่งรับงานจนกว่า PO จะสั่งเริ่ม และมีคำถามรอ PO ตอบ (ด้านล่าง) |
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

---

## รอ enhance (ยังไม่ตัดสินใจว่าจะทำ)

### JJ-05 · ลบข้อความในแชท
| | |
|---|---|
| สถานะ | **พักไว้** อย่าทำจนกว่า PO จะย้ายเข้า sprint |
| ดีไซน์ | `1g` ปัดขวาแล้วมีปุ่มลบ, `1h` กดค้างหรือกด "เลือก" เพื่อลบหลายข้อความ |

ข้อควรรู้ถ้าได้ทำ: ลบข้อความที่เป็นการชำระสินเชื่อ ต้องย้อนยอดสินเชื่อด้วย ต้นแบบทำแบบนี้ไว้

### JJ-30 · ฟอร์มบัตร: เพิ่ม CardX เป็นผู้ออกบัตรแยกจาก SCB
| | |
|---|---|
| สถานะ | **รอ enhance** อย่าทำจนกว่า PO จะย้ายเข้า sprint |
| เฟส / ความสำคัญ | ต่ำ (ตอนนี้บัตร CardX บันทึกเป็น `SCB` ใช้งานได้ปกติ) |
| ขนาด | S |
| Branch | `feat/cardx-issuer` |
| ไฟล์ที่น่าจะแตะ | `src/features/cards-and-debt/CardForm.tsx` (`BANKS`), `src/lib/statement/newCard.ts` (จาก JJ-21) |
| ขึ้นกับ | JJ-21 (ใช้ตารางแปลงธนาคารของ `cardDraftFrom`) |

**ที่มา:** CardX แยกบริษัทออกจาก SCB แล้ว แต่ฟอร์มเพิ่มบัตรมีแค่ชิป `SCB` ใน JJ-21 PO ให้บันทึกบัตร CardX เป็น `SCB` ไปก่อน (คำถามข้อ 5)

**ถ้าได้ทำ:**
- เพิ่มชิป `CardX` ในรายการผู้ออกบัตรของฟอร์ม พร้อมสีของตัวเอง
- Statement ของ CardX (`bank: 'cardx'`) กรอกธนาคารเป็น `CardX` แทน `SCB`
- วงเงินร่วมจับกลุ่มด้วย `bank_name` บัตร CardX จึงแชร์วงเงินได้แค่กับบัตร CardX ด้วยกัน
- บัตร CardX ที่บันทึกเป็น `SCB` ไว้แล้ว: ไม่ย้ายให้อัตโนมัติ ผู้ใช้เปลี่ยนเองในฟอร์มแก้ไขบัตร (ถ้า PO อยากให้ย้ายให้ ต้องคุยกันก่อน เพราะแยกไม่ได้แน่ว่าบัตร SCB ใบไหนเป็น CardX)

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
| สถานะ | **พักไว้** ยังไม่ทำเร็วๆ นี้ |
| ดีไซน์ | `3` สุขภาพการเงิน |
| อ้างอิง | `src/features/financial-health/README.md` |

ตอนนี้แถบเมนูล่างในโค้ดมี 3 แท็บ (แชท / สรุปรายเดือน / บัญชีของฉัน) ไม่มีแท็บนี้ ให้คงไว้แบบนี้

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

### JJ-36 · ลบบัตรได้ แม้เป็นบัตรใบสุดท้าย (change request ของ MVP v1)

| | |
|---|---|
| สถานะ | **รอ PO สั่งเริ่ม อย่าเพิ่งทำ** · requirement ครบ |
| เฟส / ความสำคัญ | เฟส 1 · กลาง (ลูกค้าแจ้งว่าปุ่มลบหาย) |
| ขนาด | S |
| ผู้ทำ | session หลัก (แตะ 2 ไฟล์โค้ด + เทส ไม่แตะ migration หรือ `calculators.ts`) ใช้ sonnet |
| Branch | `fix/delete-last-card` |
| ดีไซน์ | ไม่มีหน้าใหม่ ใช้หน้าว่างที่มีอยู่แล้วใน `CardsList` |
| ไฟล์ที่น่าจะแตะ | `src/features/cards-and-debt/CardsTab.tsx`, `src/store/data.ts`, เทสของ `deleteCard` |

**User story:** ในฐานะลูกค้า ฉันอยากลบบัตรของตัวเองได้ทุกใบ รวมถึงใบสุดท้าย เพื่อให้ข้อมูลในแอปตรงกับที่ฉันมีจริง

**กฎเดิมที่เปลี่ยน:** ตั้งแต่ MVP v1 (commit `456e100`) ห้ามลบบัตรใบสุดท้าย เปลี่ยนเป็น **ลบได้ทุกใบ** ตามที่ PO สั่ง ไม่มี requirement เขียนไว้ใน backlog เรื่องนี้ มีแค่ในโค้ด

**ตอนนี้:** กันไว้ 2 ชั้น
- `CardsTab.tsx` ส่ง `canDelete={cards.length > 1}` ให้ `CardDetail` พอเหลือใบเดียว ปุ่ม "ลบบัตร" ไม่แสดงและไม่มีคำอธิบาย ผู้ใช้เลยเห็นเป็นบัค
- `deleteCard` ใน `src/store/data.ts` คืน `false` ทันทีถ้า `before.cards.length <= 1`

**สิ่งที่พบ / วิธีแก้ที่แนะนำ:**
1. เอา `canDelete` ออก (หรือให้เป็น true เสมอ) ให้ปุ่ม "ลบบัตร" แสดงทุกใบ และเอาเงื่อนไข `before.cards.length <= 1` ใน `deleteCard` ออก เก็บ `!card` ไว้
2. ไล่จุดที่อาจพังเมื่อเหลือ 0 บัตร ส่วนใหญ่รับได้อยู่แล้ว ให้ dev ยืนยันด้วยเทสหรือเปิดดูจริง ไม่ต้องแก้ถ้าไม่พัง:
   - `CardsList` (`CardsTab.tsx:107`) `selected` เป็น `undefined` ได้ โค้ดมีหน้าว่าง "เพิ่มบัตรใบแรก..." และ `index` ตกเป็น 0 อยู่แล้ว ปุ่มเพิ่มอยู่ที่หัวหน้า ("เพิ่มบัตร & สินเชื่อ") ต้องกดได้ตอน 0 บัตร
   - `CardCarousel` เมื่อ `cards` ว่าง ต้องไม่ error (`cards[index]`, ลูกศร)
   - `deleteCard` ล้าง `cardId` และ `payWith` (ถ้าตรงกับบัตรที่ลบ) ใน `useUi` อยู่แล้ว ส่วนรายการเดิมถูกตั้ง `card_id: null` และเก็บ `card_name_snapshot` ไว้ในประวัติ
   - แชท: `ChatTab` ใช้ `cards.find` และแสดง "บัตรที่ลบแล้ว" ได้ `PinSheet` มีข้อความกรณีไม่มีบัตรแล้ว
   - นำเข้า Statement (`StatementPage.tsx:458`) มีข้อความ "ยังไม่มีบัตรในแอป" แล้ว
   - `CardForm.tsx:42` ใช้ `p.cards[0]` ของ pool ซึ่ง pool มีบัตรอย่างน้อย 1 ใบเสมอ ไม่กระทบ
   - หน้าสรุปรายเดือน, `limitPools`, `debtParts`, แท็บ "หนี้ & แผน": ตรวจว่ายอดบัตรเป็น 0 ไม่ใช่ NaN และไม่ error เมื่อ `cards = []` (มีสินเชื่อเหลืออยู่ได้)
   - สินเชื่อ (loans) ไม่ผูกกับบัตร ต้องยังใช้งานได้ปกติ
3. ข้อความยืนยันเดิม (`ลบบัตร {ชื่อ}?` / "รายการผ่อนและรายจ่ายประจำของบัตรนี้จะถูกลบด้วย ส่วนรายการที่เคยบันทึกไว้ยังอยู่ในประวัติ") ยังถูกต้อง ใช้ต่อได้ ไม่ต้องเพิ่มข้อความพิเศษสำหรับใบสุดท้าย
4. ลบบัตรเป็นแบบ optimistic พร้อมย้อนกลับถ้าบันทึกไม่สำเร็จ (`commit`) ต้องใช้กับกรณีใบสุดท้ายได้เหมือนกัน
5. ไม่ต้องมี migration การลบแถวบัตรลบ installments/subscriptions ผ่าน `on delete cascade` อยู่แล้ว (`0001_init.sql`) และรายการธุรกรรมเป็น `set null`

**เกณฑ์รับงาน:**
- [ ] บัญชีที่มีบัตร 1 ใบ เห็นปุ่ม "ลบบัตร" คู่กับ "แก้ไขบัตร" กดแล้วขึ้นยืนยัน กด "ลบเลย" แล้วบัตรหาย
- [ ] หลังลบใบสุดท้าย หน้าบัตรแสดงข้อความ "เพิ่มบัตรใบแรก..." และปุ่มเพิ่มบัตรที่หัวหน้ายังกดได้ เพิ่มบัตรใหม่ได้ตามปกติ
- [ ] แท็บ "บัตรเครดิต" แสดง 0 และ "หนี้ & แผน" แสดงเฉพาะสินเชื่อ ไม่มี NaN ไม่ขึ้นหน้าจอขาว
- [ ] หน้าแชท, สรุปรายเดือน, PinSheet, ฟอร์มจดรายการ (เลือกจ่ายด้วยบัตรไม่มีตัวเลือกบัตร), นำเข้า Statement เปิดได้โดยไม่ error เมื่อไม่มีบัตร
- [ ] รายการที่เคยจ่ายด้วยบัตรที่ลบยังอยู่ในประวัติ แสดงชื่อเดิมจาก `card_name_snapshot`
- [ ] รีเฟรชหน้าหลังลบ ยังไม่มีบัตร (บันทึกลงฐานข้อมูลจริง) และถ้าบันทึกล้มเหลว บัตรกลับมา
- [ ] เทส: `deleteCard` กับ `cards` 1 ใบ คืน `true` และ `cards` ว่าง; เรนเดอร์ `CardsList` ด้วย `cards=[]` ไม่ error; ปุ่ม "ลบบัตร" แสดงเมื่อมีบัตรใบเดียว (ตอนนี้ไม่มีเทสไหนยึดกฎเดิม จึงไม่ต้องแก้เทสเก่า แต่ให้ `grep` ยืนยันอีกรอบ)
- [ ] `npm test`, `npm run lint`, `npm run build` ผ่าน

**ไม่อยู่ในขอบเขต (รู้ไว้):**
- บังคับให้ผู้ใช้สร้างบัตรแรกตอนสมัคร ไม่มีอยู่แล้ว ไม่เพิ่ม
- ยกเลิกการลบ (undo) หลังลบ และกู้บัตรที่ลบแล้ว
- เปลี่ยนข้อความยืนยันหรือดีไซน์ปุ่ม

**จุดเสี่ยง:** ตอนนี้โค้ดมองว่า "ต้องมีบัตรอย่างน้อย 1 ใบ" ที่เดียว (2 จุดข้างบน) ส่วนอื่นรับ 0 บัตรได้ตามที่อ่านโค้ด แต่ยังไม่ได้รันจริง ให้ dev เปิดแอปด้วยบัญชีเทสแล้วลบจนเหลือ 0 ก่อนปิดงาน

---

### JJ-38 · สลับบัญชีหลักโดยยอดไม่เพี้ยน + ลบบัญชีหลักได้ (change request ของ JJ-24)

| | |
|---|---|
| สถานะ | **รอ PO สั่งเริ่ม อย่าเพิ่งทำ** · ทำหลัง JJ-37 merge · PO ตอบครบแล้ว (22 ธ.ค. 69) |
| เฟส / ความสำคัญ | เฟส 1 · กลาง |
| ขนาด | L (migration + trigger + แปลงแถวรายการ + store/เดโม) |
| ผู้ทำ | `feature-dev` **model opus** (แตะเงิน, migration, trigger, RLS) แล้วให้ `tester` (opus) ตรวจยอดก่อน reviewer · junior ไม่ได้ ยกเว้นข้อความในชีตลบ |
| Branch | `feat/delete-default-wallet` |
| ดีไซน์ | ชีตลบเดิมใน W2 + toast จาก `Wallet.dc.html` (`deleteWallet`) · ตัวเลือกบัญชีหลักใหม่ตาม PO (ข้อ 3) |
| ขึ้นกับ | **JJ-37 ต้อง merge ก่อน** (แก้ `archiveWallet` / `WalletDeleteModel.ts` ชุดเดียวกัน) · **JJ-39 ต้องรออันนี้** (ใช้ `setDefaultWallet` และแก้ `src/lib/wallets.ts` ชุดเดียวกัน) |
| ไฟล์ที่น่าจะแตะ | migration ใหม่ `0012_switch_default_wallet.sql` (เช็กเลขล่าสุดทุก branch ก่อนตั้ง ณ วันนี้สูงสุด 0011 จาก JJ-21), `src/store/data.ts` (`archiveWallet`, `setDefaultWallet` ใหม่), `src/services/accountService.ts`, `src/lib/db.ts` (เดโม), `src/lib/wallets.ts`, `src/features/wallets/WalletDeleteSheet.tsx`, `WalletDeleteModel.ts`, `src/types/database.ts` (คอมเมนต์ `is_default`), เทสทั้งหมดที่เกี่ยว |

**ตั๋วนี้รับผิดชอบ:** ทุกอย่างที่ทำให้ `is_default` ย้ายจากใบหนึ่งไปอีกใบ ทั้งตอนลบบัญชีหลัก (ตั๋วนี้) และตอนผู้ใช้ติ๊ก "ตั้งเป็นบัญชีหลัก" (JJ-39 เรียกใช้ ไม่เขียนเอง) มีทางเดียวคือฟังก์ชัน DB `set_default_wallet` และฟังก์ชัน store `setDefaultWallet` ที่ตั๋วนี้ทำ ห้ามตั๋วอื่นเขียน `is_default` ตรง ๆ

**User story:** ในฐานะลูกค้า ฉันอยากลบกระเป๋าไหนก็ได้ รวมถึง "บัญชีหลัก" ที่แอปสร้างให้ ขอแค่ยังเหลืออีกใบ เพื่อให้ข้อมูลตรงกับที่ฉันใช้จริง ไม่ต้องคงบัญชีที่ไม่ใช้แล้วไว้

**กฎเดิมที่เปลี่ยน:** JJ-24 ห้ามลบบัญชีหลักเด็ดขาด (ชีต "ลบ “…” ไม่ได้", `accounts_default_not_archived_check`, policy delete `not is_default`, trigger `keep_default_wallet`) เปลี่ยนเป็น **ลบได้ ถ้ายังเหลือกระเป๋าอื่นที่ใช้อยู่** ตามที่ PO สั่ง

**ตอนนี้ / ทำไมไม่ใช่แค่เอา `if is_default` ออก:**
- ไม่มีหน้าจอไหน "ตั้งกระเป๋าอื่นเป็นบัญชีหลัก" (ค้นแล้ว: `is_default` ถูกอ่านอย่างเดียว ตั้งค่าได้แค่ตอนสร้าง = `false` เสมอ) และฐานข้อมูลยังห้ามด้วย (trigger `keep_default_wallet`, unique index `accounts_one_default_idx`) PO ทำดีไซน์ W14 มาแล้ว หน้าจอแยกเป็น JJ-39
- **แถว `account_id = null` ยังถูกเขียนใหม่ทุกวัน ไม่ใช่แค่ข้อมูลเก่า:** แชทเลือกบัญชีหลักแล้วเก็บ `chatWalletId = null` (`pickWallet` ใน `ChatTab.tsx:519-524`) แล้ว `logMessage` (`store/data.ts:206-225`) เขียน `account_id: walletId` = `null` ชำระบิลบัตร ค่างวด รายการประจำ สลิป Statement ที่จ่ายเงินสด/โอน ก็เขียน `null` ฝาก/ถอนพอร์ตลงทุน (`TransferSheet.tsx`) อีกฝั่งเป็นบัญชีหลักโดยนัย และลบพอร์ต (`deleteAccount`) ตั้ง `account_id = null` ให้แถวของพอร์ต ทั้งหมดนี้ "ตามบัญชีหลักปัจจุบัน" ไปเงียบ ๆ ถ้าสลับ
- `is_default` ฝังอยู่ในการนับเงิน: แถวที่ `account_id` เป็น `null` ถือว่าเป็นของบัญชีหลัก (`owns` ใน `src/lib/wallets.ts`) และรายการ ฝาก / ถอน (`metadata.transfer = 'deposit' | 'withdraw'`) เก็บแค่ฝั่งกระเป๋า อีกฝั่ง "บัญชีหลัก" เป็นนัย (`walletEffect`, `walletOf`) ถ้าแค่สลับ `is_default` ไปกระเป๋าอื่น ยอดเก่าจะย้ายตามไปเงียบ ๆ
- ตัวอย่าง (ตัวเลขแต่ง): บัญชีหลัก ยอดยกมา 1,000 · กระเป๋า B ยอดยกมา 500 · ฝากจากบัญชีหลักเข้า B 200 → บัญชีหลัก 800, B 700 ลบบัญชีหลักแล้วสลับ default เป็น B ตรง ๆ: รายการฝากกลายเป็น B ฝากเข้า B เอง B เหลือ 500 ทั้งที่ควรยัง 700 (ยอดของ B ห้ามเปลี่ยนเพราะลบกระเป๋าอื่น ตามหลักเดียวกับ JJ-24 "ลบ B แล้วบัญชีหลักยัง 1,000")
- ตัวอย่างตอนติ๊กตั้งเป็นบัญชีหลัก (JJ-39, ตัวเลขแต่ง): บัญชีหลัก A ยอดยกมา 1,000 จดในแชท "ข้าว 300" (`account_id = null`) → A 700 · B ยอดยกมา 500 ตั้ง B เป็นบัญชีหลักตรง ๆ: A กลับเป็น 1,000 และ B เหลือ 200 ที่ถูกคือ A 700, B 500 ยอดรวม 1,200 เท่าเดิม

**สิ่งที่พบ / วิธีแก้ที่แนะนำ:**
1. **ฟังก์ชันเดียวสำหรับสลับบัญชีหลัก `public.set_default_wallet(p_wallet uuid)`** ใช้ทั้งตอนลบ (ข้อ 9) และตอนติ๊กตั้งเป็นบัญชีหลัก (JJ-39) ทำให้ฝั่งนัยชัดเจนก่อนเปลี่ยน ในธุรกรรมเดียว (`security definer` ตั้ง `search_path = ''` ตรวจ `auth.uid()` ว่าเป็นเจ้าของทั้งสองใบ `new` ต้องไม่ archived และไม่ใช่ `invest` ห้าม anon เรียก) ถ้า `p_wallet` เป็นบัญชีหลักอยู่แล้ว ไม่ทำอะไร ทำตามลำดับ โดย `old` = บัญชีหลักเดิม, `new` = `p_wallet`:
   - แถว `INCOME` / `EXPENSE` ที่จ่ายด้วยเงินโอน/เงินสด, `CARD_BILL_PAYMENT`, และ `TRANSFER` ชนิด wallet ที่ `account_id is null` → ตั้ง `account_id = old` (ประวัติอยู่กับกระเป๋าที่ถูกลบ ไม่ย้ายไป `new`)
   - ~~`TRANSFER` ชนิด `deposit` → เปลี่ยนเป็นชนิด wallet~~ · ~~`withdraw` → wallet~~ **(PO เปลี่ยน 23 ธ.ค. 69 ตามที่ dev พบ)**: แปลงเป็น wallet จะทำให้ยอดพอร์ตลงทุน สรุปเงินสดรายเดือน และป้ายฝาก/ถอนในแชทเพี้ยน → **คงชนิด `deposit` / `withdraw` ไว้ แล้วตั้ง `to_account_id = old` เป็นฝั่งกระเป๋า** (`null` = บัญชีหลักปัจจุบัน) โค้ดยอดและประวัติอ่านฝั่งนี้
   - ~~`TRANSFER` ชนิด wallet ที่ `to_account_id is null` ให้ตั้ง `to_account_id = old`~~ **ไม่ทำ (PO ยืนยัน 23 ธ.ค. 69):** `null` ตรงนี้คือกระเป๋าปลายทางถูกลบ ไม่เคยนับเป็นเงินของบัญชีหลัก ถ้าเติมจะเพิ่มเงินให้กระเป๋าเดิม
   - แถว `TRANSFER` ชนิด `deposit` / `withdraw` ที่ `account_id is null` (พอร์ตที่ถูกลบไปแล้ว `deleteAccount` unlink ไว้) อย่าแปลงเป็น wallet ข้ามไปได้ แต่ต้องมีเทสว่ายอดของกระเป๋าทุกใบไม่เปลี่ยน ถ้าเปลี่ยนให้แจ้งกลับ
   - ตั้ง `old.is_default = false` แล้วตั้ง `new.is_default = true` (ต้องผ่าน unique index: ทำ `old` ก่อน) และตั้ง `new.show_in_chat = true` (ดีไซน์ `setPrimary` เปิดให้เสมอ)
   - ฝั่ง store ต้องมีฟังก์ชันล้วนคู่กันใน `src/lib/wallets.ts` เช่น `pinDefaultRows(transactions, oldId)` ที่แปลงแถวเหมือน SQL ทุกข้อ ใช้ทำ optimistic update และเทียบผลกับ SQL ในเทส
   - ถ้าโครงสร้างเดิมของ `metadata` ไม่ตรงกับที่เขียนนี้ ให้ dev เปิดดู `WalletFlowSheet.tsx` / `recordWalletTransfer` ที่เขียนแถวเหล่านี้จริงก่อน แล้วแจ้งกลับ อย่าเดา
2. **ผลที่ตั้งใจ:** หลังลบ ยอดของกระเป๋าที่เหลือทุกใบ **เท่าเดิมทุกบาท** ยอดรวมลดลงเท่ายอดของใบที่ลบ (เหมือนการลบกระเป๋าทั่วไปที่ชีตบอกอยู่แล้ว "จะหายไปจากยอดรวม") สรุปรายเดือน รายการเงินเข้าออก และชื่อกระเป๋าในประวัติ (`walletLabel` "(ลบแล้ว)") ไม่เปลี่ยน · สลับโดยไม่ลบ (`setDefaultWallet` ที่ JJ-39 เรียก): ยอดทุกใบ **และ** ยอดรวมเท่าเดิมทุกบาท
3. **ใครเป็นบัญชีหลักใหม่ (PO ตอบแล้ว):** แอปเลือกเอง ใบแรกที่เจอตามลำดับ ผู้ใช้ไปเปลี่ยนเองทีหลังได้ (JJ-39) "ลำดับ" = ลำดับที่ผู้ใช้เห็นในหน้ารายการหลังเอาใบที่ลบออก คือ `walletGroups(activeWallets(accounts))` กลุ่มใช้จ่าย (`bank`, `ewallet`, `cash`) ตาม `sort_order` ก่อน แล้วกลุ่มเงินเก็บ (`save`) ไม่เอา `invest` (`accounts_default_wallet_check`) ออมทรัพย์เป็นบัญชีหลักได้ (PO ไม่ห้าม ดีไซน์ก็ให้ติ๊กได้ทุกประเภท) ทำเป็นฟังก์ชันล้วน `nextDefaultWallet(accounts, removedId)` ใน `src/lib/wallets.ts` ฝั่ง SQL ใช้ลำดับเดียวกัน (`kind = 'save'` ไว้หลัง แล้ว `sort_order`, `created_at`) **หมายเหตุดีไซน์:** `deleteWallet` ในดีไซน์เลือก `rest.find(x => x.chat) || rest[0]` คือใบแรกที่เปิด "แสดงในปุ่มจ่ายจาก" ก่อน ต่างจาก PO เล็กน้อย ยึด PO ไว้ (ส่วนใหญ่ผลเท่ากันเพราะกระเป๋าใช้จ่ายเปิดไว้ เงินเก็บปิดไว้) ดูคำถามข้อ 1
4. **ปลายทางที่ต้องไม่พัง:** แชท `loadPickedWallet` / `chatWalletId` ที่ชี้ใบที่ลบ (ล้างแล้วใน `deleteWallet`) และ fallback `wallets.find(w => w.is_default)` ใน `payFrom.ts`, `payMethod.ts` ต้องได้ default ใหม่ทันทีหลังลบหรือสลับ ทั้งในสถานะ optimistic และหลัง refresh · `chatWalletId = null` แปลว่า "บัญชีหลักปัจจุบัน" อยู่แล้ว จึงตามใบใหม่เอง (ตรงกับดีไซน์ที่ตั้ง `chatW: null` ตอนสลับ) แต่ถ้า `chatWalletId` เก็บ id ของใบที่เพิ่งได้เป็นบัญชีหลัก ให้ตั้งเป็น `null` ด้วย (`savePickedWallet`) ให้เก็บค่าแบบเดียวกับ `pickWallet` · ป้าย "คงเหลือใน {ชื่อ} / 'บัญชีหลัก'" ใน `ChatTab.tsx:194` และ `WalletDetailRows.ts:81,93` (หาฝั่งนัยจาก `is_default`) ไม่ต้องแก้ แต่ต้องมีเทสว่าหลังสลับแสดงใบใหม่
5. **กันที่ฐานข้อมูล (ต้องมี migration):** ไฟล์ใหม่ `0012_switch_default_wallet.sql` ห้ามแก้ 0009/0010 ของเดิมแต่ละตัวเป็นแบบนี้:

   | ของเดิม | ทำอะไรใน 0012 |
   |---|---|
   | `accounts_default_wallet_check` (default ห้ามเป็น `invest`) | คงไว้ |
   | unique index `accounts_one_default_idx` | คงไว้ ฟังก์ชันต้องปลด `old` ก่อนตั้ง `new` |
   | `accounts_default_not_archived_check` (0010) | **คงไว้** ใช้ได้เพราะฟังก์ชันย้าย default ออกก่อนแล้วค่อย archive ใบเดิม |
   | trigger `keep_default_wallet` (ห้าม true → false) | `create or replace` ให้ยอมเฉพาะเมื่อฟังก์ชันสลับตั้ง flag ในธุรกรรม (เช่น `set_config('app.switching_default', 'on', true)`) เพราะ RLS update ของ `accounts` เปิดให้ผู้ใช้แก้แถวตัวเองผ่าน PostgREST ได้ ถ้าไม่กัน ผู้ใช้ตั้ง `is_default` ตรง ๆ แล้วข้ามการแปลงแถวได้ และห้ามตั้ง `false → true` ตรง ๆ ด้วย (นอก flag) |
   | policy delete `not is_default` (0009) | คงไว้ (กระเป๋าไม่ลบแถวจริง ใช้ archive) |
   | (ใหม่) trigger ใบสุดท้าย | `before update of archived_at`: ห้าม archive ถ้าเป็นกระเป๋า (`kind <> 'invest'`) ใบสุดท้ายที่ยังไม่ archived ของ `user_id` error `ต้องมีอย่างน้อยหนึ่งบัญชี` |
   | (ใหม่) `set_default_wallet(uuid)`, `archive_wallet(uuid)` | `create or replace`, `security definer`, `search_path = ''`, `revoke execute ... from public, anon`, `grant ... to authenticated` |

   RLS ของ `accounts` และ `transactions` ต้องยังเปิดอยู่ ไม่เพิ่มตารางใหม่ จึงไม่ต้องเพิ่ม `user_id` / policy ใหม่ รันซ้ำได้ (`begin;`/`commit;`, `if exists`, `create or replace`) ทดลองกับข้อมูลที่มีอยู่ก่อน deploy (ทุกผู้ใช้มี default อยู่แล้ว 1 ใบ)
6. **เดโม (`src/lib/db.ts`):** จำลองกฎเดียวกันทั้งหมด (`demoDb.update` / `remove` ตอนนี้ throw "ลบบัญชีหลักไม่ได้" และมีบรรทัดจำลอง trigger) ให้ฟังก์ชันสลับเดโมทำสิ่งเดียวกันกับ SQL
7. **ชีตลบ (`WalletDeleteSheet.tsx:25-34`):** เอาชีต "ลบ “…” ไม่ได้" ของบัญชีหลักออก ใช้ชีตลบปกติ (บรรทัด 36-66) ถ้าเป็นบัญชีหลักเพิ่มบรรทัดในกล่องข้อความ (PO อนุมัติแล้ว): "“{ชื่อใหม่}” จะเป็นบัญชีหลักแทน รายการที่ไม่ได้เลือกกระเป๋าจะนับเข้าใบนี้" `{ชื่อใหม่}` = `nextDefaultWallet(...)` ปุ่ม "โอนเงินไปกระเป๋าอื่นก่อน" ใช้ได้เหมือนเดิม · หลังลบสำเร็จ toast ตามดีไซน์: บัญชีหลัก `ลบ “{ชื่อเดิม}” แล้ว · “{ชื่อใหม่}” เป็นบัญชีหลักแทน` ใบอื่น `ลบ “{ชื่อ}” แล้ว` (ถ้าโค้ดเดิมใช้ข้อความอื่นสำหรับใบอื่น คงของเดิม) **หมายเหตุดีไซน์:** ชีตลบในดีไซน์ไม่มีบรรทัดเตือนนี้ มีแค่ toast ให้ใส่ทั้งสองอย่าง (ดูคำถามข้อ 2)
8. ย้อนกลับถ้าบันทึกไม่สำเร็จ: ทั้งชุด (archive + สลับ default + แก้แถวรายการ) ต้อง rollback ใน store ด้วย `commit` แบบเดิม ถ้าฟังก์ชันฝั่ง DB ล้ม แถวรายการต้องไม่ถูกแก้ครึ่งเดียว (ธุรกรรมเดียว)
9. **store:** `setDefaultWallet(id): Promise<boolean>` ใหม่ (export ให้ JJ-39 ใช้ ไม่มี UI ในตั๋วนี้) optimistic ด้วย `pinDefaultRows` + สลับ `is_default` + `show_in_chat = true` แล้วเรียก `accountService` → RPC `set_default_wallet` toast เมื่อล้มเหลว · `archiveWallet(id)`: ถ้าเป็นบัญชีหลัก ทำ `pinDefaultRows` + สลับไป `nextDefaultWallet` + archive ใน `commit` เดียว เรียก RPC `archive_wallet` (ฝั่ง SQL เรียก `set_default_wallet` ข้างใน แล้วค่อยตั้ง `archived_at`) กฎใบสุดท้ายจาก JJ-37 ยังเช็กก่อนเสมอ

**คำตอบ PO (22 ธ.ค. 69):**
1. ลบบัญชีหลักแล้ว แอปเลือกบัญชีหลักใหม่เอง ใบแรกที่เจอตามลำดับ ลูกค้าเปลี่ยนเองทีหลังได้ (ข้อ 3)
2. บรรทัดเตือนในชีตลบบัญชีหลักตามที่ BA เสนอ: อนุมัติ (ข้อ 7)
3. "ตั้งเป็นบัญชีหลัก": อยู่ในขอบเขต PO ทำดีไซน์ W14 แล้ว แยกเป็น JJ-39

**คำตอบ PO รอบ 2 (22 ธ.ค. 69):** ข้อ 1 ยึดลำดับหน้ารายการตามคำตอบเดิมของ PO (ข้อ 3) · ข้อ 2 ใส่บรรทัดเตือนในชีตลบตามที่ PO อนุมัติ และ toast หลังลบตามดีไซน์

<details><summary>คำถามรอบ 2 (ตอบแล้ว)</summary>

1. ดีไซน์เลือกบัญชีหลักใหม่จากใบแรกที่เปิด "แสดงในปุ่มจ่ายจาก" ก่อน แต่ PO ตอบว่า "ใบแรกที่เจอ" ยึดตาม PO (ลำดับหน้ารายการ) ถูกไหม? **ที่แนะนำ:** ตาม PO
2. ชีตลบในดีไซน์ไม่มีบรรทัด "“…” จะเป็นบัญชีหลักแทน" มีแค่ toast หลังลบ ใส่ทั้งบรรทัดในชีต (PO อนุมัติ) และ toast (ดีไซน์) ได้ไหม? **ที่แนะนำ:** ใส่ทั้งสอง เพราะผู้ใช้ควรรู้ก่อนกดลบ

</details>

<details><summary>คำถามเดิม (ตอบแล้ว)</summary>

1. บัญชีหลักใหม่หลังลบ ให้เป็นใบแรกในรายการที่ไม่ใช่ออมทรัพย์โดยอัตโนมัติ (ข้อ 3 ข้างบน) หรืออยากให้ผู้ใช้เลือกเองในชีตลบ? **ที่แนะนำ:** อัตโนมัติ และบอกชื่อในชีต เพราะตอนนี้ไม่มีหน้าจอ "ตั้งเป็นบัญชีหลัก" และไม่ต้องสร้างหน้าใหม่
2. ข้อความบรรทัดเตือนในชีตลบบัญชีหลัก (ข้อ 7) ใช้ตามที่เสนอได้ไหม หรือมีดีไซน์ใหม่?
3. PO เข้าใจว่า "สร้างบัญชีใหม่แล้วตั้งเป็นบัญชีหลักได้" แต่ตอนนี้ไม่มีปุ่มนั้น ต้องการปุ่ม "ตั้งเป็นบัญชีหลัก" ในหน้าแก้ไขกระเป๋าด้วยไหม (จะเป็น ticket แยก ต้องมีดีไซน์) หรือพอแค่ให้ลบบัญชีหลักได้ตามข้อ 1?

</details>

**เกณฑ์รับงาน:**
- [ ] ตัวอย่าง 1,000 / 500 / ฝาก 200 ข้างบน: ลบบัญชีหลัก แล้ว B ยังเป็น 700 ทุกบาท ยอดรวมจาก 1,500 เหลือ 700 บัญชีหลักใหม่คือ B
- [ ] ครบทุกชนิดแถว: รายรับ รายจ่ายเงินโอน/เงินสด ชำระบิลบัตร ฝาก ถอน โอนระหว่างกระเป๋าทั้งสองทิศ ที่ `account_id` เป็น `null` และไม่เป็น หลังลบแล้วยอดของกระเป๋าที่เหลือทุกใบเท่าเดิม
- [ ] สรุปรายเดือน เงินเข้า-ออก และหน้าประวัติเหมือนเดิม ชื่อกระเป๋าที่ลบขึ้น "(ลบแล้ว)"
- [ ] รายการใหม่ที่ไม่เลือกกระเป๋า หลังลบ นับเข้าบัญชีหลักใหม่ และแชท "จ่ายจาก" ตกไปที่บัญชีหลักใหม่
- [ ] เหลือใบเดียว: ลบไม่ได้ ทั้งที่ UI (JJ-37) store และฐานข้อมูล (ทดสอบ SQL หรือเทียบเท่าในเดโม)
- [ ] migration ใหม่ไม่แก้ไฟล์เก่า รันซ้ำได้ RLS เปิดอยู่ ผู้ใช้อื่นเรียกฟังก์ชันกับข้อมูลคนอื่นไม่ได้ anon เรียกไม่ได้
- [ ] ลบบัญชีหลักไม่สำเร็จ (ออฟไลน์/ฟังก์ชันล้ม): หน้าจอกลับเป็นเดิมทั้งหมด รวมแถวรายการและบัญชีหลัก
- [ ] ชีตลบบัญชีหลักมีบรรทัด "“{ชื่อใหม่}” จะเป็นบัญชีหลักแทน..." ชื่อตรงกับใบที่ได้จริงหลังลบ และ toast ตามข้อ 7
- [ ] `setDefaultWallet` (ยังไม่มี UI เทสผ่าน store): ตัวอย่าง A 1,000 แชท 300 / B 500 ตั้ง B เป็นบัญชีหลัก แล้ว A 700, B 500 ยอดรวม 1,200 และรายการ "ข้าว 300" ยังอยู่ที่ A · `B.show_in_chat` เป็น `true` · ตั้งใบที่เป็นบัญชีหลักอยู่แล้วไม่เปลี่ยนอะไร · ตั้ง `invest` หรือใบที่ archived ถูกปฏิเสธ
- [ ] ยิง update `is_default` ตรง ๆ ผ่าน client (ไม่ผ่านฟังก์ชัน) ถูก trigger ปฏิเสธทั้ง true → false และ false → true
- [ ] เทส: ตัวอย่างตัวเลข, ทุกชนิดแถว, `pinDefaultRows` เทียบกับเดโม, `nextDefaultWallet` (มี save/invest/archived ปนอยู่ มีแต่ save), ใบสุดท้ายถูกปฏิเสธ, rollback, ลบบัญชีหลักที่ถูกเลือกในแชท
- [ ] `npm test`, `npm run lint`, `npm run build` ผ่าน

**junior ได้:** เฉพาะบรรทัดข้อความในชีตลบ `WalletDeleteSheet.tsx:39-47` หลัง dev ส่ง prop/ตัวแปร `nextName` มาแล้ว ("เพิ่ม `{wallet.is_default && nextName && <p>“{nextName}” จะเป็นบัญชีหลักแทน รายการที่ไม่ได้เลือกกระเป๋าจะนับเข้าใบนี้</p>}` ก่อน `<p>ลบแล้วกู้คืนไม่ได้</p>`") ที่เหลือห้ามส่ง (migration, `src/store/data*`, `src/lib/wallets.ts` ที่นับเงิน, `src/lib/db.ts`)

**ไม่อยู่ในขอบเขต (รู้ไว้):** หน้าจอ "ตั้งเป็นบัญชีหลัก" ป้าย และลำดับบัญชีหลักขึ้นก่อน (JJ-39) · เลิกเขียน `account_id = null` ตอนจดในแชท (ไม่จำเป็นเพราะฟังก์ชันแปลงแถวตอนสลับ) · กู้คืนกระเป๋าที่ลบ · บัตรเครดิต (JJ-36) · พอร์ตลงทุน

---

### JJ-39 · ตั้งเป็นบัญชีหลักในฟอร์มกระเป๋า + ป้าย "บัญชีหลัก" + บัญชีหลักขึ้นก่อน (ดีไซน์ W6, W14)

| | |
|---|---|
| สถานะ | **รอ PO สั่งเริ่ม อย่าเพิ่งทำ** · ทำหลัง JJ-38 merge · PO ทำดีไซน์แล้ว (W14) |
| เฟส / ความสำคัญ | เฟส 1 · กลาง |
| ขนาด | M |
| ผู้ทำ | `feature-dev` sonnet (UI + ลำดับ ไม่แตะ migration ไม่เขียนการแปลงแถวเอง เรียก `setDefaultWallet` ของ JJ-38) แล้ว `tester` sonnet · ส่วนป้ายและข้อความส่ง junior ได้ ดู "junior ได้" |
| Branch | `feat/set-default-wallet` |
| ดีไซน์ | `Wallet.dc.html` อาร์ตบอร์ด W14 `WalletPrimary` (แก้ไขบัญชี ติ๊กตั้งเป็นบัญชีหลักแทน), W6 `WalletAdd` (เพิ่มบัญชี มีช่องติ๊กเดียวกัน), W2 `WalletDetail` (ป้ายในหน้ารายละเอียด) |
| ขึ้นกับ | **JJ-38 ต้อง merge ก่อน** (`setDefaultWallet`, และแก้ `src/lib/wallets.ts` ชุดเดียวกัน) |
| ไฟล์ที่น่าจะแตะ | `src/features/wallets/WalletForm.tsx`, `WalletFormModel.ts` (`initialWalletForm`, `saveWalletForm`), `WalletList.tsx`, `WalletDetail.tsx`, `src/lib/wallets.ts` (`walletGroups`), `src/features/chat-logger/payFrom.ts` (`chatWallets`), `ChatTab.tsx` (ชิป), เทสของทุกไฟล์ |

**User story:** ในฐานะลูกค้า ฉันอยากตั้งกระเป๋าที่ฉันใช้จริงเป็นบัญชีหลักแทนใบที่แอปสร้างให้ เพื่อให้แชทเลือกกระเป๋านั้นไว้ก่อน และเห็นมันอยู่บนสุด

**ตอนนี้:** ไม่มีที่ไหนตั้ง `is_default` ได้ (ดู JJ-38) ฟอร์ม `WalletForm.tsx` มีแค่สวิตช์ "แสดงในปุ่ม “จ่ายจาก” ตอนจดในแชท" (บรรทัด 209-216) ไม่มีป้าย "บัญชีหลัก" ที่ไหนเลย `walletGroups` (`src/lib/wallets.ts:139-145`) เรียงตาม `sort_order` อย่างเดียว ชิปแชท (`chatWallets` ใน `payFrom.ts`) ใช้ลำดับเดียวกัน

**สิ่งที่พบในดีไซน์ / วิธีทำ:**
1. **ช่องติ๊ก "ตั้งเป็นบัญชีหลัก"** ในฟอร์มทั้งเพิ่มและแก้ไข อยู่ใต้ "สีกระเป๋า" เหนือสวิตช์ "แสดงในปุ่มจ่ายจาก" มีให้ทุกประเภทในฟอร์มนี้ (`bank`, `ewallet`, `cash`, `save`) พอร์ตลงทุนใช้ `AccountForm` แยก ไม่มีช่องนี้ ติ๊กแล้วกล่องเป็นสีม่วงอ่อน มีป้าย "บัญชีหลัก" ต่อท้ายหัวข้อ และเปิดสวิตช์ "แสดงในปุ่มจ่ายจาก" ให้อัตโนมัติ
2. **ใบที่เป็นบัญชีหลักอยู่แล้ว:** ช่องติ๊กถูกติ๊กและ `disabled` เอาออกไม่ได้ (เปลี่ยนได้ทางเดียวคือไปติ๊กใบอื่น)
3. **ข้อความใต้หัวข้อ (ตามดีไซน์ ใช้ตรงตัว):**
   - ใบนี้เป็นบัญชีหลักอยู่: `บัญชีนี้เป็นบัญชีหลักอยู่ ถ้าจะเปลี่ยน ให้ไปแก้ไขบัญชีอื่นแล้วติ๊กตั้งเป็นบัญชีหลักแทน`
   - ติ๊กอยู่ (ยังไม่บันทึก): `จะเปลี่ยนบัญชีหลักจาก “{ชื่อบัญชีหลักตอนนี้}” มาเป็นบัญชีนี้ ตอนจดในแชทจะเลือกบัญชีนี้ไว้ให้ก่อน`
   - ไม่ติ๊ก: `บัญชีหลักตอนนี้คือ “{ชื่อบัญชีหลักตอนนี้}” บัญชีหลักจะถูกเลือกไว้ก่อนตอนจดในแชท และขึ้นเป็นอันดับแรก`
   - ทำเป็นฟังก์ชันล้วน `primaryHint({ editingIsDefault, checked, defaultName })` ใน `WalletFormModel.ts`
4. **บันทึก:** เพิ่มใหม่ + ติ๊ก = สร้างกระเป๋าแล้วเรียก `setDefaultWallet(newId)` toast `เพิ่ม “{ชื่อ}” และตั้งเป็นบัญชีหลักแล้ว` · แก้ไข + ติ๊กใบที่ยังไม่เป็นบัญชีหลัก = บันทึกฟิลด์แล้วเรียก `setDefaultWallet(id)` toast `ตั้ง “{ชื่อ}” เป็นบัญชีหลักแทน “{ชื่อเดิม}” แล้ว` · ไม่ติ๊ก = toast เดิม · ถ้า `setDefaultWallet` ล้มเหลว กระเป๋าที่เพิ่ม/แก้ยังบันทึกอยู่ แต่ไม่เป็นบัญชีหลัก และขึ้น toast ผิดพลาดของ JJ-38 ห้ามเขียน `is_default` ใน `addWallet` / `updateWallet` ตรง ๆ
5. **ป้าย "บัญชีหลัก"** (ตัวเล็ก พื้น `#EEF2FF` ตัวอักษร `#3730A3` มุมมน) ต่อท้ายชื่อในแถวหน้ารายการ (`WalletList.tsx`) และในหน้ารายละเอียด (`WalletDetail.tsx`) ชิปในแชทต่อท้าย `· หลัก`
6. **ลำดับ:** ในแต่ละกลุ่ม (ใช้จ่าย / เงินเก็บ) บัญชีหลักขึ้นก่อน ที่เหลือตาม `sort_order` เหมือนเดิม (`walletGroups`) ชิปในแชท บัญชีหลักขึ้นก่อนทั้งแถว แล้วตามลำดับเดิม (ดีไซน์เรียงแบบนี้) ไม่แก้ `sort_order` ในฐานข้อมูล **กับดัก:** `nextDefaultWallet` ของ JJ-38 ใช้ `walletGroups` ถ้าเปลี่ยนลำดับแล้วต้องยังได้ "ใบแรกหลังเอาใบที่ลบออก" เหมือนเดิม (ใบที่ลบคือบัญชีหลักเดิมที่ถูกดันขึ้นบน เอาออกแล้วลำดับที่เหลือเท่ากับ `sort_order`) ให้รันเทสของ JJ-38 ผ่านด้วย
7. **แชท:** หลังตั้งบัญชีหลักใหม่ แชทเลือกใบใหม่ไว้ให้ (JJ-38 ตั้ง `chatWalletId` ให้แล้ว ตรวจด้วยเทส)

**เกณฑ์รับงาน:**
- [ ] ฟอร์มเพิ่มและแก้ไขมีช่อง "ตั้งเป็นบัญชีหลัก" ตามตำแหน่งในดีไซน์ ข้อความใต้หัวข้อเปลี่ยนตาม 3 กรณี
- [ ] ติ๊กแล้วสวิตช์ "แสดงในปุ่มจ่ายจาก" เปิดเอง เอาติ๊กออกแล้วสวิตช์ไม่ถูกปิดกลับ
- [ ] แก้ไขบัญชีหลัก: ช่องติ๊ก checked + disabled
- [ ] ตั้งใบอื่นเป็นบัญชีหลักผ่านฟอร์มแก้ไข: ป้ายย้ายไปใบใหม่ ใบใหม่ขึ้นบนสุดของกลุ่ม toast ตามดีไซน์ ยอดทุกใบและยอดรวมเท่าเดิม (ตัวอย่าง A 1,000 แชท 300 / B 500 → A 700, B 500)
- [ ] เพิ่มกระเป๋าใหม่พร้อมติ๊ก: ได้เป็นบัญชีหลักทันที toast ตามดีไซน์
- [ ] ตั้งเงินเก็บ (`save`) เป็นบัญชีหลักได้ ขึ้นบนสุดของกลุ่มเงินเก็บ และแชทเลือกไว้ให้
- [ ] ชิปแชท: บัญชีหลักอยู่ซ้ายสุด มี "· หลัก" หลังสลับแชทเลือกใบใหม่
- [ ] `setDefaultWallet` ล้มเหลว: ป้ายกลับใบเดิม กระเป๋าที่เพิ่ม/แก้ยังอยู่
- [ ] เทส: `primaryHint` 3 กรณี, `walletGroups` บัญชีหลักขึ้นก่อนในแต่ละกลุ่ม, `chatWallets` ลำดับ, ฟอร์ม (disabled/เปิดสวิตช์/บันทึกเรียก `setDefaultWallet`), ป้ายในรายการ/รายละเอียด/ชิป
- [ ] `npm test`, `npm run lint`, `npm run build` ผ่าน

**junior ได้ (สั่งทีละงาน หลัง JJ-38 merge):**
- ป้ายในแถวรายการ `src/features/wallets/WalletList.tsx:118`: เปลี่ยน `<span className="truncate text-[15px] font-semibold">{w.name}</span>` เป็น `<span className="flex min-w-0 items-center gap-1.5"><span className="truncate text-[15px] font-semibold">{w.name}</span>{w.is_default && <span className="shrink-0 rounded-full bg-[#EEF2FF] px-1.5 text-[11px] font-bold text-[#3730A3]">บัญชีหลัก</span>}</span>` ห้ามแก้ส่วนอื่น
- ชิปแชท `src/features/chat-logger/ChatTab.tsx:627-630`: หลัง `{w.name}` เพิ่ม `{w.is_default && <span className="text-[10px] font-bold text-[#3730A3]">· หลัก</span>}`
- ฟังก์ชันล้วน `primaryHint` ใน `WalletFormModel.ts` (ไฟล์ 181 บรรทัด ระบุช่วงท้ายไฟล์) + เทส ตามข้อความ 3 กรณีในข้อ 3 (ส่ง `WalletFormModel.test.ts` เป็น `--ref`)
- ป้ายในหน้ารายละเอียด `WalletDetail.tsx` ตำแหน่งให้ dev กำหนดในคำสั่ง (header ตอนนี้มีแค่ `<h1>` บรรทัด 52)
- ห้ามส่ง: `walletGroups` / `chatWallets` (กระทบลำดับที่ JJ-38 ใช้), การบันทึกใน `WalletFormModel.saveWalletForm`, ช่องติ๊กพร้อม state ใน `WalletForm.tsx`

**ไม่อยู่ในขอบเขต (รู้ไว้):** การแปลงแถวและฐานข้อมูล (JJ-38) · ให้ผู้ใช้ลากเรียงลำดับเอง · ตั้งบัญชีหลักจากเมนูอื่นนอกฟอร์ม (ดีไซน์ไม่มี) · พอร์ตลงทุน (เป็นบัญชีหลักไม่ได้)

**คำตอบ PO (22 ธ.ค. 69):** ข้อ 1 ตามที่แนะนำ ไม่ล็อกสวิตช์

<details><summary>คำถามเดิม (ตอบแล้ว)</summary>

1. บัญชีหลักปิดสวิตช์ "แสดงในปุ่มจ่ายจาก" เองทีหลังได้ไหม? ดีไซน์ไม่ล็อกสวิตช์ (แชทยังเลือกบัญชีหลักไว้และแสดงชิปของใบที่เลือกอยู่แล้ว ตาม `chatWallets`) **ที่แนะนำ:** ปล่อยตามดีไซน์ ไม่ล็อก

</details>

## นำเข้า Statement บัญชีธนาคาร (ดีไซน์ B1–B5) · เขียนเตรียมไว้ ยังไม่ทำ

> **All three tickets: เขียนเตรียมไว้ ยังไม่ทำ · รอ PO สั่งเริ่ม.** Answers JJ-31 PO question 4 ("when to open the bank statement ticket"): design B1–B5 exists (23 Dec 2026) and sample files are in `example data/account-statement/`.
> Order: **JJ-42** (parser, can start any time once the PO says go) · **JJ-43** (data + migration, after JJ-38 and JJ-42) · **JJ-44** (screens, after JJ-43, JJ-39 and JJ-37). Split so each ships alone and no two touch the same file at once.
> Design not verified by BA: the canvas (https://claude.ai/artifact/SDwz7kXqgrEoqxyKRemBGQ, row "เปิดนำเข้า Statement บัญชีธนาคาร") could not be opened from the BA's tools. Tickets follow the PO's note of 23 Dec 2026. Whoever takes JJ-44 must open B1–B5, W10, W10b, W10c, W11–W13, W2 first and report anything that differs.

### JJ-42 · Bank account statement parser: SCB and KBank (TH/EN)

| | |
|---|---|
| Status | **เขียนเตรียมไว้ ยังไม่ทำ · รอ PO สั่งเริ่ม** |
| Phase / Priority | Phase 1 · medium |
| Size | M |
| Owner | `feature-dev` **model opus** (statement parser, money) then `tester` |
| Branch | `feat/bank-statement-parser` |
| Design | none (no screen) |
| Depends on | nothing. JJ-43 and JJ-44 wait for this |
| Likely files | new `src/lib/bankStatement/` (`types.ts`, `parse.ts`, `scb.ts`, `kbank.ts`, tests), `src/lib/statement/read.ts` (split out the PDF reading so both importers share it) |

**User story:** As a user I want the app to read my bank account statement PDF on my phone, so that every deposit and withdrawal of the month is there without typing.

**Now:** Only credit card statements are read. `readStatement` (`src/lib/statement/read.ts`) opens the PDF (password via `askPassword`), turns pages into lines with `pageLines` (`lines.ts`, columns joined by ` | `), then calls the card-only `parseLines` (`parse.ts:13`), which throws `unknown_bank` for these files. `Statement` / `StatementLine` (`types.ts`) are card shaped (cards, last4, `LineKind` purchase/payment/...), with no running balance and no deposit/withdrawal direction.

**Findings / suggested fix:**
1. **Share the PDF reading.** Move the open/password/`pageLines`/fingerprint part of `readStatement` into `readPdfLines(file, askPassword, onStage) → { lines, fingerprint }`. Card `readStatement` keeps its behaviour and tests; the bank reader is `readBankStatement(...)` = `readPdfLines` + `parseBankLines`.
2. **New types** (keep them apart from the card ones):
   ```ts
   type BankCode = 'scb' | 'kbank'
   interface BankLine { date: string /* YYYY-MM-DD */; time?: string /* HH:MM */; description: string; amount: number /* baht, + in, − out */; balance: number /* after this row */; kind: 'in' | 'out' | 'interest'; key: string }
   interface BankStatement { fingerprint: string; bank: BankCode; accountLast4: string; holderName?: string; periodFrom: string; periodTo: string; openingBalance: number; closingBalance: number; lines: BankLine[]; balanceChecks: boolean }
   ```
   `key` = `date|time|amountSatang|balanceSatang`. It is the same in the Thai and English copy of one statement and in two statements whose periods overlap (JJ-43 uses it for "already imported"). `holderName` is only for spotting own transfers in JJ-43: never saved, never logged.
3. **Direction comes from the running balance**, not from words: `balance − previous balance` must equal `+amount` (in) or `−amount` (out), to the satang. Previous balance of the first row = opening balance. A row that fits neither → `balanceChecks = false`. Checked on all three sample files: every row fits.
4. **`balanceChecks`** = every row fits (point 3) **and** opening + ins − outs = closing **and** the printed totals and item counts match. Work in satang (integers), like the card parsers.
5. **Detect the bank** from the text: SCB has `STATEMENT OF SAVING ACCOUNT` or `THE SIAM COMMERCIAL BANK`; KBank has `KBPDF-` or `K-Contact Center`. Neither → `StatementError('unknown_bank')`. A card statement fed here also → `unknown_bank` (and a bank statement fed to the card import must still say `unknown_bank`, add a test).
6. **Years:** both banks print 2-digit years in rows that are **CE** (`26` = 2026), and a 4-digit CE period in the header. Take the century from the header period; don't assume BE like the ttb card.
7. **SCB savings** (sample: 1 file, 1 page, Thai template). Lines as the code sees them (fake values):
   ```
   เลขที่บัญชี | 123-456789-0
   วันที่ | 01/12/2026 - 15/12/2026
   ยอดเงินคงเหลือยกมา (BALANCE BROUGHT FORWARD) | 2,500.00
   05/12/26 09:15 | X2 | ENET | 300.00 | 2,200.00 PromptPay x1111 นาย ทดสอบ ตัวอย่าง
   06/12/26 12:00 | X1 | ENET | 1,000.00 | 3,200.00 รับโอนจาก KBANK x2222 นาย ทดสอบ ตัวอย่าง
   08/12/26 18:30 | X2 | ENET | 450.50 | 2,749.50 จ่ายบิล ร้านตัวอย่าง
   TOTAL AMOUNTS (Debit) | 750.50
   TOTAL AMOUNTS (Credit) | 1,000.00
   TOTAL ITEMS | 2 | 1
   ```
   - Row: `DD/MM/YY HH:MM | code | channel | amount | balance description`. **Trap:** the balance and the description share one cell (no ` | ` between them): split at the first space after the balance number.
   - Code `X1` = in, `X2` = out in the sample; use it only as a cross-check of point 3.
   - Account number `ddd-dddddd-d` after `เลขที่บัญชี`; holder after `ชื่อ - สกุล |`. Closing balance is not printed: closing = last row's balance (or opening when there are no rows); check against opening + credit − debit totals.
   - Description is cut by the bank (names end mid-word). Keep as printed.
8. **KBank savings** (samples: the same statement in English and Thai, 1 page each). English (fake values):
   ```
   Account MR. SAMPLE TEST | Reference Code 00000000000000000000
   ... | Account Number 123-4-56789-0
   Period | 01/12/2026 - 15/12/2026
   Ending Balance | 1,615.25
   Total Withdrawal 2 Items | 385.00
   Total Deposit 1 Items | 500.25
   01-12-26 | Beginning Balance | 1,500.00
   03-12-26 | 10:20 Transfer Withdrawal | 85.00 | 1,415.00 K PLUS | To PromptPay X3333 MR. SAMPLE TEST+
   05-12-26 | 14:05 Transfer Deposit | 500.25 | 1,915.25 Internet/Mobile SCB | From SCB X4444 MR. SAMPLE TEST+
   09-12-26 | 19:45 Payment | 300.00 | 1,615.25 EDC/K SHOP/MYQR | Paid for Ref X5555 SAMPLE SHOP
   สาขาตัวอย่าง
   KBPDF-...
   ```
   - Thai copy: `ชื่อบัญชี {name} | เลขที่อ้างอิง`, `เลขที่บัญชีเงินฝาก`, `รอบระหว่างวันที่ |`, `ยอดยกไป |` (closing), `รวมถอนเงิน N รายการ |`, `รวมฝากเงิน N รายการ |`, `ยอดยกมา` (opening row). Row types: `โอนเงิน`, `รับโอนเงิน`, `ชำระเงิน`, `หักบัญชี`, `รับดอกเบี้ยเงินฝาก` (EN: `Transfer Withdrawal`, `Transfer Deposit`, `Payment`, `Direct Debit`, `Interest Deposit`).
   - Row: `DD-MM-YY | HH:MM type | amount | balance channel | details`. **Trap:** time and type share the 2nd cell; balance and channel share the 4th.
   - **Trap: continuation lines.** Long details wrap to the next line(s) with no date (in the Thai copy one line is just `+`). Append them to the previous row's description until the next dated row or the footer (`KBPDF-`, `For more information`, `สอบถามข้อมูล`, `Issued by`, `ออกโดย`). Strip a trailing `+` (bank's "cut here" mark).
   - `kind = 'interest'` for `Interest Deposit` / `รับดอกเบี้ยเงินฝาก`.
   - The EN and TH copy must give the same lines, amounts, balances and keys (descriptions differ). Add a test with both fake copies.
9. **Not seen in samples (write defensive code + say so in the PR):** more than one page (headers may repeat on each page; don't read a second "Beginning Balance" / `ยอดยกมา` as a row), an empty month (no rows), SCB English template. Thai text came out clean in these files, but still apply `normalizeThai` like the ttb card.
10. **Passwords:** all three samples are locked, password is 8 digits (the bank's own rule, likely a date of birth `DDMMYYYY`). The existing password flow already handles it. Never put the real password or any real line in tests.

**Acceptance criteria:**
- [ ] `readPdfLines` split out of `readStatement`; all existing card statement tests pass unchanged
- [ ] `parseBankLines` reads the fake SCB, KBank EN and KBank TH lines above: bank, last4 (`7890`), period, opening, closing, every line's date/time/amount sign/balance, `balanceChecks = true`
- [ ] KBank EN and TH fake copies give identical `key`s and amounts
- [ ] Continuation lines join the previous row; trailing `+` removed; footer lines never become rows
- [ ] A changed amount in a fake row → `balanceChecks = false` (row chain broken), and a changed printed total → `false`
- [ ] Card statement text → `unknown_bank` here; bank statement text → `unknown_bank` in card `parseLines`
- [ ] Ran the 3 real files locally (scratch script, not committed): balance chain and totals match for all three; PR says so without quoting any value
- [ ] Tests use only made-up names/numbers; `npm test`, `npm run lint`, `npm run build` pass

**junior can do:** the KBank Thai-copy test once the English one exists (send the EN test as `--ref`, give the Thai row types from point 8).

**Out of scope (noted):** other banks (ttb, Krungsri, BBL, KTB savings) until there are sample files · current accounts · saving anything (JJ-43) · screens (JJ-44).

### JJ-43 · Bank statement import: wallet matching, duplicate check, save (migration 0013)

| | |
|---|---|
| Status | **เขียนเตรียมไว้ ยังไม่ทำ · รอ PO สั่งเริ่ม** · after JJ-38 and JJ-42 merge |
| Phase / Priority | Phase 1 · medium |
| Size | L |
| Owner | `feature-dev` **model opus** (money, migration) then `tester` (opus) checks balances before reviewer |
| Branch | `feat/bank-statement-import-data` |
| Design | none for this part (W11–W13 rows/flags are shown in JJ-44) |
| Depends on | **JJ-38** (rows with `account_id = null` mean "the default wallet" until JJ-38 makes switching safe; imported rows must not drift. Same files: `src/store/data.ts`, `src/lib/wallets.ts`, migrations) · **JJ-42** (types, parser) · related, not blocking: JJ-10 (duplicate warning in chat, waiting on design), JJ-40 |
| Likely files | new migration `0013_wallet_statement_account.sql` (**re-check the number per CLAUDE.md at start**: JJ-38 plans 0012), `src/types/database.ts` (`Account`), new `src/lib/bankStatement/match.ts` + test, `src/store/data.ts` (new `importBankStatement`), `src/services/accountService.ts`, `src/lib/db.ts` (demo) |

**User story:** As a user I want the imported rows to land in the right wallet, without the ones I already wrote down, so that my wallet balance matches the bank.

**Now:** Wallets (`accounts`, kinds `bank`/`ewallet`/`cash`/`save`) have only free-text `institution`; no account number, so a statement can't be tied to a wallet or checked against the one the user picked. Card import's `buildRows` (`src/lib/statement/match.ts:73`) and `importStatement` (`src/store/data.ts:392`) are card-only (`card_id`, `CREDIT_CARD`). Wallet balance = `base_amount` + `walletEffect` (`src/lib/wallets.ts:58`): `INCOME`/`EXPENSE` count only with `payment_method = 'CASH_TRANSFER'` and `owns(wallet, account_id)`.

**Findings / suggested fix:**
1. **Migration** (`begin/commit`, `if not exists`, no new table so RLS stays as is): `accounts.statement_bank text null` and `accounts.account_last4 text null check (account_last4 ~ '^[0-9]{4}$')`. Store only the last 4 digits, never the full number. Not unique (two banks can share last 4); match on the pair. Add both to `Account` (optional, like `archived_at`) and the demo db.
2. **`walletMatch(statement, wallet, wallets)`** pure function → `'same'` (wallet's saved pair equals the file's) · `'unknown'` (wallet has none saved: remembered on save) · `'other'` (wallet has a different pair saved) plus `owner` = the active wallet that has this pair, if any. JJ-44 warns on `'other'`.
3. **`buildBankRows(statement, wallet, data)`** → rows like `ImportRow` (`title`, `amount` positive, `date`, `category`, `on`, `flag`). Flags, first match wins, flagged rows start unticked:
   - `done` "นำเข้าแล้ว": a transaction owned by this wallet has `metadata.statement.line === line.key`. Works across the TH/EN copy and overlapping periods (fingerprint alone misses both).
   - `dup` "อาจบันทึกไว้แล้ว: {title}": same direction, same amount to the satang, within 3 days, owned by this wallet (use `owns`, so `null` rows of the default wallet count): `INCOME`/`EXPENSE` with `CASH_TRANSFER`, `CARD_BILL_PAYMENT`, wallet `TRANSFER` in/out. Each existing transaction can mark only one row.
   - `pay` card bill payment: description names an issuer of a card in the app (CardX/SCB, Krungsri First Choice, ttb, UOB, ... build the list from `cards`). Ticked, saved as `CARD_BILL_PAYMENT` with that `card_id` and `account_id = wallet.id` (same as JJ-41). No card found → unticked, user picks the card in the row editor or saves as expense.
   - `self` own transfer (see question c): counterparty name in the description, without title (`นาย`, `นาง`, `น.ส.`, `นางสาว`, `นส.`, `MR.`, `MRS.`, `MS.`) and trailing `+`, is a prefix of `holderName` or the reverse (at least 6 letters, case-insensitive).
   - none: ticked. `in` → income category guess (`detectCategory` / custom rules like chat), `interest` → income, `out` → `detectExpenseCategory` / `matchCustom` like card `categoryOf`.
4. **`importBankStatement({ statement, walletId, rows })`** in `src/store/data.ts`, same optimistic pattern as `importStatement`, one `message_id` for the batch (chat shows the existing "นำเข้า Statement แล้ว" line):
   - in / interest → `INCOME`, out → `EXPENSE`, both `payment_method: 'CASH_TRANSFER'`, `card_id: null`; `pay` → `CARD_BILL_PAYMENT`. **Always `account_id = walletId`, never `null`, even for the default wallet.** `tx_date` = row date at 12:00 local (like card import; time stays in `metadata`). `metadata.statement = { fp, line: key, at, period: periodTo }`.
   - If the wallet had no saved pair (`'unknown'`), save `statement_bank` + `account_last4` on it in the same save. Never overwrite a different saved pair.
   - Save fails → roll back rows and the wallet patch, error toast like card import.
5. **Balance after import (example, fake):** wallet balance before 2,500.00 with nothing after 30 Nov; statement opening 2,500.00, in 1,000.00, out 750.50, closing 2,749.50; all rows ticked → wallet shows 2,749.50. Untick the 450.50 row → 3,200.00. A `dup` row left unticked whose manual twin already exists → still 2,749.50.
6. **Trap: same money in two wallets.** A transfer from wallet A to wallet B shows as "out" in A's statement and "in" in B's. Importing both as `EXPENSE` + `INCOME` inflates spending and income. Point 3 `self` + `dup` against wallet transfers catches most of it; question c decides what a ticked `self` row becomes.

**Acceptance criteria:**
- [ ] Migration adds the 2 columns with the check; re-runnable; existing rows untouched
- [ ] `walletMatch` tests: same, unknown, other (+ owner found / not found)
- [ ] `buildBankRows` tests per flag, incl. `done` via a TH-copy key matching an EN-copy import, overlapping periods, `dup` against a `null`-account row of the default wallet, one existing row marks only one statement row, `pay` with and without a matching card
- [ ] `importBankStatement` writes `account_id = walletId` on every row, right types/methods, `metadata.statement.line = key`; wallet balance follows example 5 to the satang
- [ ] Unknown wallet gets bank + last4 saved; a different saved pair is never overwritten
- [ ] Wallet totals and monthly summary (`walletsTotal`, `monthFlowAll`) include the imported rows; card balances unchanged except by `pay` rows
- [ ] Failure rolls back rows and wallet patch
- [ ] Demo mode (`src/lib/db.ts`) works; `npm test`, `npm run lint`, `npm run build` pass

**Out of scope (noted):** screens (JJ-44) · editing an imported row's wallet in bulk · auto-adjusting `base_amount` of an existing wallet (question d) · e-wallet top-ups (direct debit to an e-wallet company) saved as wallet transfers: saved as expenses this round.

**Questions to answer first** (shared with JJ-44, see there).

### JJ-44 · Bank statement import screens: from chat (B1–B4) and from wallet detail (B5)

| | |
|---|---|
| Status | **เขียนเตรียมไว้ ยังไม่ทำ · รอ PO สั่งเริ่ม** · after JJ-43, JJ-39 and JJ-37 merge · PO answered a–d (23 Dec) |
| Phase / Priority | Phase 1 · medium |
| Size | L |
| Owner | `feature-dev` sonnet (UI; money logic is in JJ-43) then `tester` |
| Branch | `feat/bank-statement-import-ui` |
| Design | B1–B5 (new row "เปิดนำเข้า Statement บัญชีธนาคาร"), reusing W10 (pick account), W10b (add account), W10c (pick file), W11–W13 (read, review), W2 (wallet detail button). **Not verified by BA, open the canvas first** |
| Depends on | **JJ-43** (`buildBankRows`, `importBankStatement`, `walletMatch`) · **JJ-39** (add-account step reuses `WalletForm`) · **JJ-37** (edits `WalletDetail.tsx` too) |
| Likely files | `src/features/statement-import/attachFeatures.ts`, `AttachSheet.tsx` (+ test), new `BankStatementPage.tsx` (+ test), shared steps split out of `StatementPage.tsx` (`PickStep`, `LoadStep`, row list), `RowEditor.tsx`, `src/features/wallets/WalletDetail.tsx` (+ test), `src/store/ui.ts` (new sheet kind) |

**User story:** As a user I want to import my bank statement from the chat or straight from a wallet, so that I can fill a whole month of a bank account in one go.

**Now:** `ATTACH_FEATURES.bankStatement = false` (`attachFeatures.ts`), so `AttachSheet.tsx:74` shows the disabled "นำเข้า Statement บัญชีธนาคาร" tile ("เร็วๆ นี้"). **There is no "นำเข้า Statement บัญชี" button on wallet detail in `main` today** (`WalletDetail.tsx` has edit/delete in the header and the in/out/transfer buttons at lines 124-130 only), so phase 1 has nothing to hide there. `StatementPage.tsx` (644 lines) is the card flow: steps pick → load → review → done, ‹ = "กลับไปหน้าแชท".

**Findings / suggested fix (from the PO's note; check against the design):**
1. **Turn on:** `ATTACH_FEATURES.bankStatement = true`; the tile becomes a button like "นำเข้า Statement บัตรเครดิต" (B1) and opens the bank import with no wallet. Update the JJ-31 test that asserts it is off.
2. **Path 1, from chat, 4 steps:** pick account (W10, B2) → pick file + password (W10c) → read (W11) → review (W12–W13). ‹ on step 1 goes back to chat. Accounts listed: active wallets of kind `bank` and `save` (assumption: verify which kinds W10 shows). "บัญชีใหม่" (B3) opens add-account (W10b = `WalletForm` from JJ-39, kind preset `bank`); after saving, return to pick file with the new wallet selected.
3. **Path 2, from wallet detail, 3 steps:** add "นำเข้า Statement บัญชี" on `WalletDetail` (W2, placement per design; only for kinds in point 2). Opens the import at pick file with that wallet, skipping pick account (B5).
4. **"เปลี่ยน" on pick file** (both paths, as revised on the design page): changes the account (path 1: back to step 1; path 2: opens the same picker). Keep file and password if already chosen.
5. **After reading:** `walletMatch` = `'other'` → warn before review that the file is another account (show bank + masked last 4), offer to switch to `owner` if there is one or go back. Copy from the design; if the design has none, ask the PO, don't invent.
6. **Review:** same layout as card review (W12–W13): summary (opening, in, out, closing, `balanceChecks` warning), rows with flag labels from JJ-43, tick/untick, `RowEditor` (title, category, amount locked like card import; card picker for `pay` rows). Whole file already imported → banner like card's "นำเข้าไฟล์นี้แล้ว".
7. **After saving (both paths):** go to that wallet's detail (`openWalletDetail(walletId)`) so the new rows show. Toast per design. (Question a may change path 1.)
8. Split shared step components out of `StatementPage.tsx` instead of copying 600 lines; card import behaviour and tests must not change.

**Acceptance criteria:**
- [ ] Attach sheet: bank statement entry enabled, opens path 1; card entry unchanged
- [ ] Path 1 shows 4 steps, ‹ on step 1 returns to chat; new account via W10b comes back to pick file with it selected
- [ ] Path 2 button on wallet detail (bank/save kinds) opens pick file with that wallet, 3 steps
- [ ] "เปลี่ยน" changes the account in both paths
- [ ] Wrong-account file is caught before review (`'other'`)
- [ ] Review shows flags, flagged rows unticked, re-importing the same file or its other-language copy marks every row "นำเข้าแล้ว"
- [ ] Saving lands on the wallet detail with the new rows and the balance from JJ-43 example 5
- [ ] Locked PDF asks for the password; wrong password and cancel behave like card import
- [ ] Card statement import tests still pass; new tests for both paths (React Testing Library, fake statement objects, no real data)
- [ ] `npm test`, `npm run lint`, `npm run build` pass; tried in the browser with one real file per bank (nothing from it in the PR)

**junior can do:** the `AttachSheet.test.tsx` change in point 1 (flip the "off" assertion to "opens the bank import"), and the wallet-detail button test once the button exists.

**Out of scope (noted):** phase 1 stays as is until this ships (menu disabled, no wallet-detail button) · more banks (JJ-42 follow-ups) · bulk-moving rows between wallets · receipts (JJ-04).

**Questions (PO answered 23 Dec 2026: all four as recommended):**
- a. After saving from the chat path, go to the wallet detail (as designed) or back to the chat? **PO answer (= recommended):** wallet detail for both paths, as designed: the user sees the rows and the new balance; the chat still gets the "นำเข้า Statement แล้ว" line.
- b. The "นำเข้า Statement บัญชี" button on wallet detail (W2) is enabled in the design. Must phase 1 hide or disable it like the chat menu? **Finding:** the button doesn't exist on `main`, so nothing to hide now. **PO answer (= recommended):** JJ-44 adds it, so it appears only when the feature ships; no disabled state needed.
- c. A row that looks like a transfer between the user's own accounts (counterparty = account holder): what happens? **PO answer (= recommended):** unticked with a flag like "อาจเป็นการโอนระหว่างบัญชีตัวเอง"; if the user ticks it, the row editor lets them pick the other wallet and it is saved as a wallet transfer (not income/expense). Copy needs PO/design.
- d. Statement closing balance ≠ app balance of that wallet at the period end: show it, fix it, or ignore? **PO answer (= recommended):** show the difference on the review/done step only, no automatic change this round; exception: a wallet just added in this flow (B3) with no rows yet gets `base_amount` = statement opening balance on save, so it ends exactly at the closing balance. Copy needs PO/design.

### JJ-45 · On-demand regression: whole-app Playwright e2e suite + `/regression` skill (tooling)

Split in two so one session never carries the whole app: **JJ-45a** builds the tooling and the first flows, **JJ-45b** adds the remaining flows. Both write `e2e/` and `docs/REGRESSION.md`, so **45b waits for 45a to merge**.

**User story:** As PO I want to run a regression check of the whole app only when I decide to, so I can catch breakage before or after merges without paying for it on every PR.

**Rules (PO):**
1. Regression runs **only when the user types `/regression`**. No agent, skill (`/merge`, `/pm`), hook or CI job starts it on its own. It is not part of the normal flow.
2. **Standing rule:** every new feature (or change to an existing flow) must add or update its flow in `docs/REGRESSION.md` (steps + expected result). The ticket's acceptance criteria must include it. `reviewer` checks this item; the e2e spec itself is added to the suite by whoever builds the feature if it is quick, otherwise `ba` opens a follow-up ticket. Put this rule in `CLAUDE.md` and in the `feature-dev` agent notes.

**Now:** vitest unit tests only (`npm test`, ~1100 tests), run by `.github/workflows/checks.yml` on every PR. Nothing checks real screens/flows end to end. Active feature folders in `src/features/`: `accounts`, `ai`, `auth`, `cards-and-debt`, `categories`, `chat-logger`, `loans`, `monthly-summary`, `qr-slip-scanner`, `statement-import`, `subscriptions`, `wallets` (`financial-health` is a README only, not covered).

**Approach (shared by 45a and 45b):**
1. Playwright (`@playwright/test`, Chromium only, mobile viewport e.g. iPhone 13) against the `vite` dev server via `webServer` in `playwright.config.ts`.
2. Run in **demo mode** (`isDemo` in `src/lib/supabase.ts`: no `VITE_SUPABASE_*` env, localStorage DB `jodjai:demo`). Blank the Supabase vars in `webServer.env` so a dev's `.env` never makes e2e hit real Supabase. Each test starts with clean storage.
3. **No network to anything real.** Block all non-localhost requests with `page.route`. AI is mocked: `aiService.ts` calls `supabase.functions.invoke('ai-parse')` and auth calls `delete-account`; in demo mode check what they do, and where a call would go out, intercept it with a fixed fake response. Mic recording (`useRecorder.ts`) is not driven; AI is tested through its text path and consent sheet only.
4. Locators by Thai UI text / roles (`getByRole`, `getByText`); add `data-testid` only where no stable text exists.
5. `npm run e2e` = `playwright test`. Not part of `npm test`; vitest must not pick up `e2e/`. Do **not** add e2e to `checks.yml`.
6. Fixtures: fake data only (fake names, card numbers, amounts that add up). Statement and slip fixtures are built from existing parser test fixtures, never real files.

---

#### JJ-45a · Tooling, skill, rule, flows R1–R5

| | |
|---|---|
| Status | Ready · PO approved Playwright (23 Dec 69), scope widened to whole app (23 Dec 69) |
| Phase / priority | Tooling · medium |
| Size | M |
| Owner | `feature-dev` sonnet (no money logic, migration, RLS or auth changes; tests only drive the UI) |
| Branch | `test/regression-e2e` |
| Design | none |
| Depends on | nothing |
| Files likely touched | new: `playwright.config.ts`, `e2e/*.spec.ts`, `e2e/fixtures/*`, `docs/REGRESSION.md`, `.claude/skills/regression/SKILL.md` · edit: `package.json` (devDep `@playwright/test`, script `e2e`), `.gitignore` (`test-results/`, `playwright-report/`), vitest config only if needed to exclude `e2e/`, `CLAUDE.md` (regression line + standing rule), `.claude/agents/feature-dev.md` (standing rule, one line) |

**Flows in 45a** (steps + expected result in `docs/REGRESSION.md`):
- R1 app opens, every bottom nav tab renders, no console errors
- R2 chat logger: log an expense and an income, wallet balance updates, undo works
- R3 wallets + accounts: add, edit, pay from it, transfer between wallets (`TransferSheet`), hide/archive; last wallet cannot be deleted (JJ-37)
- R4 categories: add, edit, a logged item uses the category
- R5 auth (demo): login/sign-up screens render, display name edit (`DisplayName`), delete-account sheet needs the confirm tick before the button works (delete call intercepted)

**`/regression` skill:** `.claude/skills/regression/SKILL.md` with frontmatter `disable-model-invocation: true` (user-typed only). Args: none = all; an area (`/regression statement`) = `--grep`; a PR number (`/regression #70`) = run in a temp worktree of that PR branch. Steps: board entry, then `npm test`, `npm run lint`, `npm run build`, then `npx playwright install chromium` if missing, then `npm run e2e`, then report table (flow, pass/fail, 1-line reason) plus path to `playwright-report/`, then board entry done. On failure: read trace/log, explain likely cause, suggest a ticket for `ba`. **Never fixes code, commits or opens PRs.**

**Acceptance criteria:**
- [ ] `npm run e2e` passes locally on main for R1–R5, demo mode, no Supabase env, < ~2 min
- [ ] Any outbound request to a non-localhost host fails the test (route guard), so nothing real is ever called
- [ ] Breaking a flow on purpose (e.g. hide the save button) makes the matching spec fail with a readable message
- [ ] `npm test` unchanged (does not run e2e); `npm run lint` and `npm run build` pass; CI unchanged
- [ ] `/regression` exists, not auto-invoked, supports all / area / PR args, writes board entries, edits no code
- [ ] `docs/REGRESSION.md` lists every flow with steps and expected results, and states the standing rule at the top
- [ ] `CLAUDE.md` has "Regression (`/regression`) runs only when the user types it; agents never start it." and "Every new feature adds or updates its flow in `docs/REGRESSION.md`."
- [ ] No real statement/slip data in fixtures
- [ ] `test-results/`, `playwright-report/` gitignored

**junior can do:** after the dev writes R2 as the pattern, R4 spec with `--ref e2e/chat.spec.ts`.

---

#### JJ-45b · Remaining flows R6–R12

| | |
|---|---|
| Status | Ready after JJ-45a merges |
| Phase / priority | Tooling · medium |
| Size | M |
| Owner | `feature-dev` sonnet · fixed-flow specs can go to junior |
| Branch | `test/regression-e2e-2` |
| Design | none |
| Depends on | JJ-45a (same `e2e/` folder and `docs/REGRESSION.md`) |
| Files likely touched | new: `e2e/*.spec.ts`, `e2e/fixtures/*` · edit: `docs/REGRESSION.md` |

**Flows in 45b:**
- R6 cards & debt: add card, pay card (PaySheet), limit / shared limit display
- R7 loans: add loan, appears in payoff order
- R8 subscriptions: add, shows in monthly summary
- R9 statement import: import a **fake** CardX / Krungsri card statement fixture, rows matched and saved; password-locked flow uses a fake password from the fixture, never a real one. Bank-account statements (JJ-42 to JJ-44) are added by those tickets under the standing rule.
- R10 qr-slip-scanner: feed a **fake** slip image or text through `readSlip`/`parseSlip` path, result sheet (`SlipResult`) shows amount, saves as an expense
- R11 AI (mocked): consent sheet appears first time, accepting then a text entry gets the intercepted fake `ai-parse` response and fills the draft; declining keeps manual entry working; privacy page opens
- R12 monthly summary renders totals for seeded data from R2/R6–R8

**Acceptance criteria:**
- [ ] `npm run e2e` passes locally on main for R1–R12, demo mode, total < ~4 min
- [ ] R11 never sends a real request (route guard from 45a stays on, fake response comes from `page.route`)
- [ ] Fake statement and slip fixtures, no real names, card numbers, merchants or amounts; amounts add up
- [ ] `docs/REGRESSION.md` has all of R6–R12 with steps and expected results
- [ ] `npm test`, `npm run lint`, `npm run build` pass; CI unchanged

**junior can do:** R7, R8 and R12 specs after the pattern exists, `--ref e2e/chat.spec.ts`.

**Out of scope (both):** prod or real Supabase, visual snapshot diffs, other browsers, CI integration, real microphone recording, `financial-health`, running regression automatically on any trigger.

**Questions for PO (non-blocking, defaults chosen):**
1. Standing rule: should the new feature's PR also include the Playwright spec, or only the `docs/REGRESSION.md` flow? Default: doc flow required, spec optional (ticket for `ba` if skipped).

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
