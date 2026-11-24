# Smart Event Budgeting, Venue Booking, and Workforce Management System

ระบบจัดการโครงการ งบประมาณ จองสถานที่ และงานนักศึกษา (รายวิชา AIE313)
Next.js + Supabase

## วิธีรันในเครื่อง

```bash
npm install
npm run dev
```

เปิด http://localhost:3000 บัญชีทดลองแสดงอยู่ใต้ฟอร์มล็อกอิน รหัสผ่านขอได้จากผู้จัดทำ

## เมนูตามบทบาท

| บทบาท (users.role) | ใช้ทำอะไร |
|---|---|
| นักศึกษา | จองสถานที่, ยืมอุปกรณ์, การจองของฉัน, ใบลา/ใบเช็คเวลากิจกรรมตามวิชา, โครงการที่ตัวเองอยู่, อัปบิล, เกียรติบัตร |
| อาจารย์ (ผู้สอน) | รับทราบใบคำร้อง หรือขอหลักฐานเพิ่ม, งานที่ตัวเองดูแล |
| เจ้าหน้าที่ (ฝ่ายกิจการนักศึกษา) | ชมรมและงานที่ตัวเองดูแล, รายการจอง, สถานที่, อุปกรณ์ |
| ผู้อนุมัติ | เหมือนเจ้าหน้าที่ + อนุมัติการจองห้อง |
| ผู้ดูแลระบบ (หัวหน้าฝ่าย) | เห็นทุกโครงการและทุกงบ แต่อนุมัติห้องไม่ได้ |

## ฐานข้อมูล (13 ตาราง)

| ส่วน | ตาราง |
|---|---|
| คนและโครงการ | users, projects, project_participants |
| จองห้องและอุปกรณ์ | venues, equipments, venue_equipments, bookings, booking_equipments |
| งบและงานนักศึกษา | expenses, courses, student_requests, certificates, purchase_requests (ยังไม่ได้ใช้) |

กฎที่ฐานข้อมูลบังคับเอง: จองห้องชนกันไม่ได้, ยืมอุปกรณ์เกินจำนวนไม่ได้, ห้องชมรมจองได้เฉพาะโครงการชมรม,
ใบคำร้องต้องส่งถึงอาจารย์ประจำวิชา, นักศึกษาอนุมัติการจองหรือรับทราบใบคำร้องเองไม่ได้

## โครงสร้างไฟล์

```
app/                หน้าเว็บ (1 โฟลเดอร์ = 1 หน้า)
  page.tsx          ล็อกอิน
  home/             หน้าแรกนักศึกษา
  book/ borrow/ my-bookings/      จองสถานที่และอุปกรณ์
  requests/ certificates/          ใบคำร้องและเกียรติบัตร
  projects/ project/               โครงการ หลอดงบ และบิล
  admin/            หลังบ้านฝ่ายกิจการนักศึกษา
components/         ชิ้นส่วนที่ใช้ซ้ำ
lib/db.ts           เชื่อมต่อ Supabase + อัปโหลดไฟล์
lib/session.tsx     ล็อกอิน/ออกจากระบบ
lib/fmt.ts          วันเวลา เงิน บทบาท และรายการตัวเลือก
```

## ดีพลอยบน Render

เว็บนี้เป็นแบบ static (`npm run build` ได้โฟลเดอร์ `out/`) ตั้งค่าไว้แล้วใน `render.yaml`

1. เข้า https://dashboard.render.com แล้วกด **New → Blueprint**
2. เชื่อม GitHub แล้วเลือก repo นี้ Render จะอ่าน `render.yaml` เอง กด **Apply**
3. รอ build เสร็จ จะได้ลิงก์ `https://smart-event-xxxx.onrender.com`
4. ใน Supabase Dashboard → Authentication → URL Configuration ใส่ลิงก์นั้นใน Site URL

ทุกครั้งที่ push ขึ้น branch `main` Render จะ build ใหม่ให้เอง

ค่า `NEXT_PUBLIC_SUPABASE_KEY` เป็น publishable key ที่เปิดเผยได้ ข้อมูลถูกป้องกันด้วย RLS ในฐานข้อมูล
ห้ามใส่ service_role key ในโปรเจกต์นี้

## ความปลอดภัย

- ล็อกอินด้วย Supabase Auth ตาราง `users` ผูกกับบัญชีด้วยคอลัมน์ `auth_id`
- เปิด RLS ทุกตาราง โครงการและงบเห็นเฉพาะคนที่เกี่ยวข้อง
- ไฟล์แนบอยู่ใน bucket `uploads` แบบส่วนตัว เปิดผ่านลิงก์ชั่วคราว 10 นาที
- ก่อนใช้จริง: ลบปุ่มบัญชีทดลอง, เปลี่ยนรหัสผ่านทุกบัญชี, เปิด Leaked password protection
