import { InvoiceList } from './InvoiceList';
import { PaymentCard } from './PaymentCard';
import { PlanCard } from './PlanCard';

export function BillingPage() {
  return (
    <main className="pg-main">
      <h1 className="pg-title">Billing</h1>
      <div className="pg-grid">
        <PlanCard />
        <PaymentCard />
      </div>
      <InvoiceList />
    </main>
  );
}
