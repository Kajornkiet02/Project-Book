create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name varchar(100) not null,
  email varchar(120) not null,
  role varchar(10) not null default 'member' check (role in ('member','admin'))
);
create table public.books (
  id bigint generated always as identity primary key,
  title varchar(200) not null,
  author varchar(100) not null,
  status varchar(10) not null default 'available' check (status in ('available','borrowed'))
);
create table public.loans (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id),
  book_id bigint not null references public.books(id),
  borrowed_at timestamptz not null default now(),
  returned_at timestamptz
);
create unique index one_open_loan on public.loans(book_id) where returned_at is null;

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles(id, full_name, email)
  values (new.id, left(coalesce(new.raw_user_meta_data->>'full_name', new.email),100), new.email);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create function public.is_admin() returns boolean
language sql stable security definer set search_path = public as
$$ select exists(select 1 from profiles where id = auth.uid() and role = 'admin') $$;

create function public.borrow_book(p_book bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'กรุณาเข้าสู่ระบบ'; end if;
  update books set status='borrowed' where id=p_book and status='available';
  if not found then raise exception 'หนังสือเล่มนี้ถูกยืมแล้ว'; end if;
  insert into loans(user_id, book_id) values (auth.uid(), p_book);
end $$;

create function public.return_book(p_loan bigint) returns void
language plpgsql security definer set search_path = public as $$
declare b bigint;
begin
  update loans set returned_at=now()
   where id=p_loan and user_id=auth.uid() and returned_at is null returning book_id into b;
  if b is null then raise exception 'ไม่พบรายการยืมนี้'; end if;
  update books set status='available' where id=b;
end $$;

alter table public.profiles enable row level security;
alter table public.books enable row level security;
alter table public.loans enable row level security;
create policy p_read on public.profiles for select to authenticated using (id=auth.uid() or public.is_admin());
create policy b_read on public.books for select to authenticated using (true);
create policy b_add on public.books for insert to authenticated with check (public.is_admin() and status='available');
create policy l_read on public.loans for select to authenticated using (user_id=auth.uid() or public.is_admin());

grant select on public.profiles, public.books, public.loans to authenticated;
grant insert on public.books to authenticated;
