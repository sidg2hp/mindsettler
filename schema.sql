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
