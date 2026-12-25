-- Whether the running site has source labels, as the extension last saw it.
-- Null until someone opens Nudge there. Replaces ticking the setup step by hand.
alter table repos
    add column source_labels jsonb; -- {"found": true, "page": "staging.acme.app/billing", "checkedAt": "..."}
