-- ขยายคอลัมน์ให้เก็บลิงก์รูปยาวได้
alter table public.profiles alter column avatar_url type varchar(1000);
alter table public.books alter column cover_url type varchar(1000);
