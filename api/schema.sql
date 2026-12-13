create schema if not exists extensions;
create extension if not exists vector with schema extensions;
create schema if not exists lens;
revoke all on schema lens from public;
set search_path = lens, extensions, public;

create table if not exists lens.users(
 id uuid primary key default gen_random_uuid(), email text unique not null, password text not null);
create table if not exists lens.sessions(
 token text primary key, owner uuid not null references lens.users on delete cascade, expires timestamptz not null);
create index if not exists session_expiry on lens.sessions(expires);
create table if not exists lens.docs(
 id uuid primary key default gen_random_uuid(), owner uuid not null references lens.users on delete cascade,
 name text not null, created timestamptz not null default now(), unique(owner,name));
create table if not exists lens.chunks(
 id bigint generated always as identity primary key, doc uuid not null references lens.docs on delete cascade,
 page integer not null, body text not null, embedding vector(1536) not null,
 terms tsvector generated always as (to_tsvector('english',body)) stored);
create index if not exists chunks_doc on lens.chunks(doc);
create index if not exists chunks_terms on lens.chunks using gin(terms);

-- Keep both the version check and the swap under the same per-user lock.
create or replace function lens.replace_document(who uuid, filename text, expected uuid, parts jsonb)
returns uuid language plpgsql set search_path = lens,extensions,public as $$
declare next_id uuid;
begin
 perform 1 from lens.users where id=who for update;
 if (select id from lens.docs where owner=who and name=filename for update) is distinct from expected then
   raise exception 'Version changed' using errcode='P0002';
 end if;
 if jsonb_array_length(parts)=0 then raise exception 'No passages'; end if;
 delete from lens.docs where owner=who and id=expected;
 insert into lens.docs(owner,name) values(who,filename) returning id into next_id;
 insert into lens.chunks(doc,page,body,embedding)
 select next_id,(p->>'page')::integer,p->>'body',(p->>'embedding')::vector from jsonb_array_elements(parts) p;
 return next_id;
end $$;

create or replace function lens.retrieve(who uuid, question text, query_embedding vector)
returns table(id uuid,name text,page integer,body text)
language sql stable set search_path = lens,extensions,public as $$
 with scoped as (
 select d.id,d.name,c.page,c.body,c.id as cid,
 c.embedding <=> query_embedding as distance,
 ts_rank_cd(c.terms,websearch_to_tsquery('english',question)) as lexical
 from lens.docs d join lens.chunks c on c.doc=d.id where d.owner=who
 ), ranked as (
 select *, row_number() over(order by distance,cid) as sem,
 row_number() over(order by lexical desc,cid) as lex from scoped
 )
 select id,name,page,body from ranked
 order by (1.0/(60+sem)+case when lexical>0 then 1.0/(60+lex) else 0 end) desc, cid limit 8
$$;
revoke all on all tables in schema lens from public;
revoke execute on all functions in schema lens from public;

-- A shared ceiling limits spend even if visitors create multiple accounts.
create table if not exists lens.daily_usage(
 day date primary key, passages integer not null, questions integer not null);
revoke all on lens.daily_usage from public;
