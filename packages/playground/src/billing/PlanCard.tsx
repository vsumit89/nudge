import { Button } from '../ui/Button';

export function PlanCard() {
  return (
    <section className="pg-card" style={{ flex: '2 1 340px' }}>
      <span className="pg-label">Current plan</span>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 34, fontWeight: 600 }}>Team</span>
        <span className="pg-price">$12 / seat / month</span>
      </div>
      <span style={{ fontSize: 15, color: 'var(--pg-muted)' }}>Renews on Feb 1. Includes SSO and audit logs.</span>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginTop: 4 }}>
        <Button variant="solid">Upgrade plan</Button>
        <Button>Manage seats</Button>
      </div>
    </section>
  );
}
