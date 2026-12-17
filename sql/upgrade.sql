-- รันต่อจาก schema.sql หนึ่งครั้ง
alter table public.profiles add column avatar_url varchar(300);
alter table public.books add column cover_url varchar(300);

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('images','images',true,2097152,array['image/jpeg','image/png','image/webp']);

create policy img_upload on storage.objects for insert to authenticated with check (
  bucket_id='images' and (
    ((storage.foldername(name))[1]='avatars' and (storage.foldername(name))[2]=auth.uid()::text)
    or ((storage.foldername(name))[1]='covers' and public.is_admin())));

create function public.update_profile(p_name text, p_avatar text) returns void
language sql security definer set search_path = public as
$$ update profiles set full_name=p_name, avatar_url=coalesce(p_avatar, avatar_url) where id=auth.uid() $$;

create function public.set_cover(p_book bigint, p_url text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'เฉพาะผู้ดูแลระบบ'; end if;
  update books set cover_url=p_url where id=p_book;
end $$;
