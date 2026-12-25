import { Button } from '../ui/Button';

export function PaymentCard() {
  return (
    <section className="pg-card" style={{ flex: '1 1 220px' }}>
      <span className="pg-label">Payment method</span>
      <span style={{ fontSize: 17, fontWeight: 500 }}>Visa ending 4242</span>
      <Button style={{ alignSelf: 'flex-start' }}>Update</Button>
    </section>
  );
}
