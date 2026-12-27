-- The real agent: its chat, what each model call cost, what happened in the sandbox,
-- and what a run needs to stop for a question and carry on later.

alter table runs
    add column base_sha text, -- the commit it started from; resuming uses the same one
    add column snapshot bytea, -- its code changes so far, as a git patch
    add column loop_state text, -- the agent loop's own memory; only that loop can read it
    add column question jsonb, -- {"id", "text", "options", "askedAt"}, plus "answer" and "answeredBy" once there is one
    add column cost_known boolean not null default true, -- false when a model call had no price
    add column resumes integer not null default 0, -- times it carried on after the API restarted
    alter column cost_usd type numeric(12, 6); -- one call can cost less than a hundredth of a cent

create table model_calls (
    id bigint generated always as identity primary key,
    run_id text not null references runs (id) on delete cascade,
    model text not null,
    tokens_in integer not null, -- includes tokens_cached
    tokens_cached integer not null,
    tokens_out integer not null, -- includes tokens_reasoning
    tokens_reasoning integer not null,
    price jsonb, -- the price and exchange rate used, so old costs can be explained; null if there was none
    cost numeric(14, 8), -- in the price's own currency
    cost_usd numeric(14, 8),
    duration_ms integer,
    finish_reason text,
    at timestamptz not null default now()
);

create index model_calls_run_id_idx on model_calls (run_id, id);

-- The chat, in one format whichever loop and model wrote it; see app/agent/loop.py.
create table run_messages (
    run_id text not null references runs (id) on delete cascade,
    position integer not null,
    role text not null check (role in ('user', 'ai', 'tool_call', 'tool_result')),
    content jsonb not null,
    model_call_id bigint references model_calls (id) on delete set null,
    at timestamptz not null default now(),
    primary key (run_id, position)
);

create table sandbox_events (
    run_id text not null references runs (id) on delete cascade,
    position integer not null,
    kind text not null,
    call_id text, -- the tool call that caused it, if one did
    detail text not null default '', -- the command, or the file
    exit_code integer,
    output text not null default '',
    truncated boolean not null default false,
    duration_ms integer, -- null while it's still going
    at timestamptz not null default now(),
    primary key (run_id, position)
);
