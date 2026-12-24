-- รันหนึ่งครั้ง: กำหนดคืนอัตโนมัติ 7 วันนับจากวันยืม
alter table public.loans add column due_at timestamptz;
update public.loans set due_at = borrowed_at + interval '7 days' where due_at is null;
alter table public.loans alter column due_at set not null;
alter table public.loans alter column due_at set default (now() + interval '7 days');

-- ตัวอย่างสำหรับสาธิต "เกินกำหนด" (ไม่บังคับ): ย้อนวันของรายการที่ยังไม่คืนหนึ่งรายการ
-- update public.loans set borrowed_at = now() - interval '10 days', due_at = now() - interval '3 days'
-- where id = (select min(id) from public.loans where returned_at is null);
