-- Users and their sign-in sessions.

create table users (
    id uuid primary key default gen_random_uuid(),
    -- Google's permanent id for the person ("sub" claim). We match on this,
    -- not on email, because a Google account's email can change.
    google_sub text not null unique,
    email text not null,
    name text not null default '',
    avatar_url text,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create index users_email_idx on users (lower(email));

create table sessions (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references users (id) on delete cascade,
    -- SHA-256 of the cookie value. We never store the token itself, so a
    -- leaked database can't be turned into working sessions.
    token_hash bytea not null unique,
    created_at timestamptz not null default now(),
    expires_at timestamptz not null,
    last_seen_at timestamptz not null default now(),
    user_agent text
);

create index sessions_user_id_idx on sessions (user_id);
