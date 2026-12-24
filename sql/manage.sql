-- รันหนึ่งครั้ง: ระบบแก้ไข/ลบหนังสือสำหรับผู้ดูแล
alter table public.books add column deleted_at timestamptz;

create function public.update_book(p_book bigint, p_title text, p_author text, p_category text) returns void
language plpgsql security definer set search_path = public as $$
declare st text;
begin
  if not public.is_admin() then raise exception 'เฉพาะผู้ดูแลระบบ'; end if;
  p_title := btrim(p_title); p_author := btrim(p_author);
  if p_title = '' or length(p_title) > 200 or p_author = '' or length(p_author) > 100
    or p_category not in ('นิยาย','การ์ตูน','ความรู้','เทคโนโลยี','อื่นๆ') then
    raise exception 'ข้อมูลไม่ถูกต้อง'; end if;
  select status into st from books where id = p_book and deleted_at is null for update;
  if not found then raise exception 'ไม่พบหนังสือ'; end if;
  if st = 'borrowed' then raise exception 'หนังสือถูกยืมอยู่ แก้ไขไม่ได้'; end if;
  update books set title = p_title, author = p_author, category = p_category where id = p_book;
end $$;

create function public.delete_book(p_book bigint) returns void
language plpgsql security definer set search_path = public as $$
declare st text;
begin
  if not public.is_admin() then raise exception 'เฉพาะผู้ดูแลระบบ'; end if;
  select status into st from books where id = p_book and deleted_at is null for update;
  if not found then raise exception 'ไม่พบหนังสือ'; end if;
  if st = 'borrowed' then raise exception 'หนังสือถูกยืมอยู่ ลบไม่ได้'; end if;
  update books set deleted_at = now() where id = p_book;
end $$;

-- ห้ามยืมหนังสือที่ถูกลบแล้ว
create or replace function public.borrow_book(p_book bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'กรุณาเข้าสู่ระบบ'; end if;
  update books set status='borrowed' where id=p_book and status='available' and deleted_at is null;
  if not found then raise exception 'หนังสือเล่มนี้ถูกยืมแล้ว'; end if;
  insert into loans(user_id, book_id) values (auth.uid(), p_book);
end $$;
