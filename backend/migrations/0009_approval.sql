-- A Requester's run waits until a Reviewer or Admin approves it.
alter table runs add column approved_by_name text;
