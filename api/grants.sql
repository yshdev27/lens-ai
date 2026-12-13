-- Run as the schema owner after creating a dedicated non-admin login.
grant usage on schema lens,extensions to lens_runtime;
grant select,insert on lens.users to lens_runtime;
grant update(id) on lens.users to lens_runtime;
grant select,insert,delete on lens.sessions,lens.chunks to lens_runtime;
grant select,insert,delete,update(id) on lens.docs to lens_runtime;
grant select,insert,update on lens.daily_usage to lens_runtime;
grant usage on all sequences in schema lens to lens_runtime;
grant execute on all functions in schema lens to lens_runtime;
