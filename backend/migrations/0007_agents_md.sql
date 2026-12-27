-- AGENTS.md gets its own column: people write it in the dashboard now, and every run gets it.
alter table repos add column agents_md text not null default '';

-- Keep what was read from the repo, but not the placeholder we showed when there was nothing.
update repos set agents_md = rules->>'agentsMdPreview'
where coalesce(rules->>'agentsMdPreview', '') <> ''
  and rules->>'agentsMdPreview' <> '# ' || name || E'\n\nAdd AGENTS.md to your repo root to guide the agent.';

update repos set rules = rules - 'agentsMdPreview';
