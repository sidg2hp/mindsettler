\getenv pass RUNTIME_PASSWORD
create role demo login noinherit nobypassrls password :'pass';
grant portal to demo;
