-- Costs stay in the currency the model's host charges in. Nothing is converted.
alter table runs rename column cost_usd to cost;
alter table runs add column currency text; -- null until a model call with a known price
update runs set currency = 'USD' where cost > 0;

alter table model_calls drop column cost_usd; -- the currency is in price

-- The limit only counts spending in its own currency.
alter table orgs rename column monthly_limit_usd to monthly_limit;
alter table orgs add column budget_currency text not null default 'USD' check (budget_currency in ('USD', 'INR'));
