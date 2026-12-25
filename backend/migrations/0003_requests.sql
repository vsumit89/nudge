-- Repos, UI-fix requests, their notes, and the runs that work on them.
-- Nested documents the app always reads and writes whole are jsonb, in the
-- shapes defined by packages/shared/src/api-types.ts.

create table repos (
    id uuid primary key default gen_random_uuid(),
    org_id uuid not null references orgs (id) on delete cascade,
    name text not null, -- 'acme/web'
    url_patterns text[] not null default '{}',
    default_branch text not null default 'main',
    installation_id bigint,
    setup_steps jsonb not null,
    rules jsonb not null,
    tokens jsonb not null default '[]',
    tokens_source jsonb,
    created_at timestamptz not null default now()
);

create unique index repos_org_name_idx on repos (org_id, lower(name));

create table requests (
    id text primary key, -- 'req_...'
    org_id uuid not null references orgs (id) on delete cascade,
    repo_id uuid not null references repos (id) on delete cascade,
    number integer not null,
    title text not null,
    -- The name is kept separately so history survives the account's removal.
    created_by uuid references users (id) on delete set null,
    created_by_name text not null,
    page_url text not null,
    page_path text not null,
    build_sha text not null,
    viewport jsonb,
    screenshot_key text,
    annotated_screenshot_key text,
    -- Same as the latest run's status. Only app/run_states.py decides what may follow what.
    status text not null,
    triage jsonb,
    branch text,
    pr_number integer,
    pr_url text,
    preview_url text,
    merged_without_edits boolean,
    merged_by_name text,
    files_summary text,
    idempotency_key text,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    unique (org_id, number),
    unique (org_id, idempotency_key)
);

create index requests_repo_id_idx on requests (repo_id);

create table notes (
    id uuid primary key default gen_random_uuid(),
    request_id text not null references requests (id) on delete cascade,
    position integer not null,
    kind text not null check (kind in ('element', 'box', 'edit', 'followup')),
    text text not null,
    source text,
    tag text,
    component text,
    payload jsonb,
    created_at timestamptz not null default now(),
    unique (request_id, position)
);

create table runs (
    id text primary key, -- 'run_...'
    request_id text not null references requests (id) on delete cascade,
    number integer not null, -- 1 for the first run of a request, then 2, ...
    status text not null,
    provider text not null,
    model text not null,
    steps jsonb not null default '[]',
    diff_files jsonb not null default '[]',
    checks jsonb not null default '[]',
    summary text,
    error text,
    tokens_in integer not null default 0,
    tokens_out integer not null default 0,
    cost_usd numeric(10, 4) not null default 0,
    elapsed_sec integer not null default 0,
    triggered_by_name text,
    created_at timestamptz not null default now(),
    started_at timestamptz,
    finished_at timestamptz,
    unique (request_id, number)
);

create table run_events (
    id bigint generated always as identity primary key, -- doubles as the SSE event id
    run_id text not null references runs (id) on delete cascade,
    type text not null,
    data jsonb not null default '{}',
    at timestamptz not null default now()
);

create index run_events_run_id_idx on run_events (run_id, id);

create table uploads (
    key text primary key,
    org_id uuid not null references orgs (id) on delete cascade,
    content_type text not null,
    bytes bytea, -- null until the browser has uploaded it
    created_at timestamptz not null default now()
);
