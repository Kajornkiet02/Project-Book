-- รันหลังจากสร้างผู้ใช้ 3 คนใน Authentication > Users แล้ว
update public.profiles set role='admin', full_name='ผู้ดูแลระบบ' where email='admin@example.com';
update public.profiles set full_name='สมชาย ใจดี' where email='member1@example.com';
update public.profiles set full_name='สมหญิง รักเรียน' where email='member2@example.com';

insert into public.books(title, author) values
 ('พื้นฐานการเขียนโปรแกรม','อาจารย์ตัวอย่าง ก'),
 ('ระบบฐานข้อมูลเบื้องต้น','อาจารย์ตัวอย่าง ข'),
 ('การออกแบบ UX/UI','อาจารย์ตัวอย่าง ค');

-- ประวัติตัวอย่าง 3 รายการ (คืนแล้ว)
insert into public.loans(user_id, book_id, borrowed_at, returned_at)
select p.id, b.id, now()-interval '7 days', now()-interval '2 days'
from public.books b
join public.profiles p on p.email = case when b.title like 'ระบบ%' then 'member2@example.com' else 'member1@example.com' end;
