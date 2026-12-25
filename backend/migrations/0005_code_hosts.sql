-- What each person can push to on GitHub (or another code host), as of their
-- last "Connect". It belongs to the person, not the org: teammates never see
-- it. An org only gets the repos someone picks from their own list.
create table code_host_access (
    user_id uuid not null references users (id) on delete cascade,
    host text not null, -- 'github'; see app/code_hosts
    connection_id text not null, -- the host's own id for the grant; a GitHub App installation id
    account text not null, -- the user or organization that granted access
    repos jsonb not null, -- [{"name": "acme/web", "private": true, "defaultBranch": "main"}]
    updated_at timestamptz not null default now(),
    primary key (user_id, host, connection_id)
);

-- Null until the repo is connected for real. Replaces installation_id, which was never filled in.
alter table repos
    drop column installation_id,
    add column code_host text,
    add column connection_id text,
    add constraint repos_connection_complete check ((code_host is null) = (connection_id is null));
