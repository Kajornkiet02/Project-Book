# ระบบยืมคืนหนังสือบนอุปกรณ์เคลื่อนที่

## ความต้องการของระบบ
- สมาชิก: สมัคร เข้าสู่ระบบ ดูหนังสือและสถานะ ยืม คืน ดูประวัติ
- ผู้ดูแล: เข้าสู่ระบบ ดูสมาชิก เพิ่มหนังสือ ดูหนังสือที่ถูกยืม

## ER Diagram
```mermaid
erDiagram
  profiles ||--o{ loans : borrows
  books ||--o{ loans : "is borrowed in"
  profiles { uuid id PK
    varchar100 full_name
    varchar120 email
    varchar10 role
    varchar1000 avatar_url }
  books { bigint id PK
    varchar200 title
    varchar100 author
    varchar10 status
    varchar1000 cover_url
    varchar30 category
    timestamptz deleted_at }
  loans { bigint id PK
    uuid user_id FK
    bigint book_id FK
    timestamptz borrowed_at
    timestamptz returned_at
    timestamptz due_at }
```
profiles.id อ้างอิง auth.users.id (FK) ของ Supabase

## ติดตั้ง
1. สร้างโปรเจกต์ที่ supabase.com แล้วรัน `sql/schema.sql` ใน SQL Editor
2. Authentication: ปิด Confirm email (ใช้เพื่อการทดสอบ)
3. Authentication > Users > Add user (เลือก Auto Confirm) สร้าง admin@example.com, member1@example.com, member2@example.com และตั้งรหัสผ่านเอง
4. รัน `sql/upgrade.sql` `sql/image-link.sql` แล้วรัน `sql/seed.sql` และ `sql/books30.sql` หนึ่งครั้ง
5. รัน `sql/manage.sql` และ `sql/due-date.sql` และ `sql/covers.sql`
6. ใส่ Project URL และ publishable key ใน `js/config.js`
6. ทดสอบในเครื่อง: `python -m http.server 8000` แล้วเปิด http://localhost:8000

## Deploy บน GitHub Pages
1. สร้าง repository แบบ Public แล้วอัปโหลดไฟล์ทั้งหมด (index.html อยู่ชั้นบนสุด)
2. Settings > Pages > Deploy from a branch > main / (root)
3. เปิด URL ที่ได้บนมือถือ

## บันทึกการทดสอบ (กรอกตามผลจริง)
| กรณีทดสอบ | ผลที่คาดหวัง | ผลจริง |
|---|---|---|
| สมัครโดยกรอกไม่ครบ | แจ้งให้กรอกให้ครบ | |
| เข้าสู่ระบบรหัสผิด | แจ้งไม่สำเร็จ | |
| แสดงรายการหนังสือ | ครบทุกเล่มพร้อมสถานะ | |
| ยืมเล่มที่ว่าง | สถานะเป็นถูกยืม | |
| สองเครื่องยืมเล่มเดียวกัน | เครื่องที่สองถูกปฏิเสธ | |
| คืนหนังสือ | สถานะเป็นว่าง มีวันคืนในประวัติ | |
| สมาชิกเข้าหน้าผู้ดูแล | ถูกปฏิเสธ | |
| ผู้ดูแลเพิ่มหนังสือ | แสดงในรายการ | |
| แก้ไขชื่อหนังสือที่ว่าง | ชื่อใหม่แสดงทันที | |
| แก้ไขหรือลบหนังสือที่ถูกยืม | ปุ่มกดไม่ได้ และฐานข้อมูลปฏิเสธ | |
| ลบหนังสือที่ว่าง | หายจากรายการ ประวัติเดิมยังอยู่ | |
| ค้นหาด้วยคำบางส่วน เช่น ฐาน | แสดงเฉพาะเล่มที่ตรง | |
| ยืมหนังสือ | กำหนดคืนเป็นอีก 7 วัน | |
| มีรายการเกินกำหนด | หน้าหลักแสดงแถบแจ้งเตือนสีแดง | |

## บันทึกข้อผิดพลาด
| ข้อผิดพลาด | ประเภท | สาเหตุ | วิธีแก้ | ผลทดสอบซ้ำ |
|---|---|---|---|---|
| | Compile-time (Syntax) / Runtime / Logic | | | |
