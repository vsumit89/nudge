-- Organizations, who belongs to them, and pending invites.

create table orgs (
    id uuid primary key default gen_random_uuid(),
    name text not null,
    has_sample_data boolean not null default false,
    -- Requests are numbered #1, #2, ... within an org.
    next_request_number integer not null default 1,
    slack_channel text not null default '',
    notify_pr_ready boolean not null default true,
    notify_needs_human boolean not null default true,
    notify_every_run boolean not null default false,
    monthly_limit_usd numeric(10, 2) not null default 200 check (monthly_limit_usd >= 0),
    pause_at_limit boolean not null default true,
    default_worker_provider text not null default 'simulated',
    created_by uuid references users (id) on delete set null,
    created_at timestamptz not null default now()
);

-- Many-to-many: a person can belong to several orgs.
create table memberships (
    org_id uuid not null references orgs (id) on delete cascade,
    user_id uuid not null references users (id) on delete cascade,
    role text not null check (role in ('Requester', 'Reviewer', 'Admin')),
    created_at timestamptz not null default now(),
    primary key (org_id, user_id)
);

create index memberships_user_id_idx on memberships (user_id);

-- Deleted once accepted: the membership is the record from then on.
create table invites (
    id uuid primary key default gen_random_uuid(),
    org_id uuid not null references orgs (id) on delete cascade,
    email text not null check (email = lower(email)),
    role text not null check (role in ('Requester', 'Reviewer', 'Admin')),
    invited_by uuid references users (id) on delete set null,
    created_at timestamptz not null default now(),
    unique (org_id, email)
);

create index invites_email_idx on invites (email);

-- Which org this browser is looking at. Null falls back to the first one joined.
alter table sessions add column active_org_id uuid references orgs (id) on delete set null;
