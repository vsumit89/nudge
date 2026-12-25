import { BillingPage } from './billing/BillingPage';
import { SideNav } from './ui/SideNav';

export function App() {
  return (
    <div className="pg-shell">
      <SideNav current="Billing" />
      <BillingPage />
    </div>
  );
}
