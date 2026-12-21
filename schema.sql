create extension if not exists vector;
create role portal nologin nobypassrls;
create function ctx(text) returns text stable language sql as $$select current_setting('portal.'||$1,true)$$;
create table entries(
  space text default ctx('space'),campus text default ctx('campus'),
  student text default ctx('actor'), id bigint generated always as identity,
  mood text, goal text, note text, primary key(space,campus,student,id));
alter table entries enable row level security;
create policy student_entries on entries to portal using
(space=ctx('space') and campus=ctx('campus') and ctx('role')='student' and student=ctx('actor'));
grant select,insert,delete on entries to portal;
create table resources(
 space text default ctx('space'), campus text default ctx('campus'),
 topic text, version int, title text, body text, source text,
 audience text default 'students', language text default 'en',
 effective date default current_date, expires date,
 stage text check(stage in ('draft','review','published','retired')),
 primary key(space,campus,topic,version));
alter table resources enable row level security;
create policy read_resources on resources for select to portal using
(space=ctx('space') and campus=ctx('campus') and (ctx('role')='admin' or
(stage='published' and effective<=current_date and (expires is null or expires>current_date))));
create policy edit_resources on resources for all to portal using
(space=ctx('space') and campus=ctx('campus') and ctx('role')='admin');
grant select,insert,update,delete on resources to portal;
-- Each slot represents a unique 30-minute interval with one assigned counsellor.
create table appointments(
 space text default ctx('space'), campus text default ctx('campus'),
 student text default ctx('actor'), id uuid, slot integer check(slot between 0 and 7),
 recipient text generated always as (case when slot<4 then 'Mira' else 'Ravi' end) stored,
 shared text, cancelled boolean default false, followup boolean default false,
 created_at timestamptz default now(), calendar text default 'pending', attempts int default 0,
 primary key(space,campus,student,id));
create unique index occupied on appointments(space,campus,slot) where not cancelled;
alter table appointments enable row level security;
create policy bookings on appointments to portal using (
 space=ctx('space') and campus=ctx('campus') and
 ((ctx('role')='student' and student=ctx('actor')) or
 (ctx('role')='counsellor' and recipient=ctx('actor') and not cancelled)));
grant select,insert,update,delete on appointments to portal;
create table blocked(space text default ctx('space'),campus text default ctx('campus'),slot integer,
primary key(space,campus,slot));
alter table blocked enable row level security;
create policy schedules on blocked to portal using (
 space=ctx('space') and campus=ctx('campus') and
 ctx('role')='counsellor' and ctx('actor')=case when slot<4 then 'Mira' else 'Ravi' end);
grant select,insert,delete on blocked to portal;
create function busy() returns table(slot integer) language sql security definer set search_path=pg_catalog,public as $$
 select slot from public.appointments where space=public.ctx('space') and campus=public.ctx('campus') and not cancelled
 union select slot from public.blocked where space=public.ctx('space') and campus=public.ctx('campus')
$$;
create function statistics() returns table(bookings bigint,cancellations bigint) language sql security definer set search_path=pg_catalog,public as $$
select count(*),count(*) filter(where cancelled) from public.appointments where
 space=public.ctx('space') and campus=public.ctx('campus') and public.ctx('role')='admin'
 having count(distinct student)>=5
$$;
