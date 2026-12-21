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
