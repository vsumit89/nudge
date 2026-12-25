import { InvoiceRow } from './InvoiceRow';

const INVOICES = [
  { date: 'Dec 1, 2026', amount: '$240.00' },
  { date: 'Nov 1, 2026', amount: '$240.00' },
  { date: 'Oct 1, 2026', amount: '$216.00' },
];

export function InvoiceList() {
  return (
    <section className="pg-card">
      <span style={{ fontSize: 17, fontWeight: 600 }}>Invoices</span>
      <div>
        {INVOICES.map((invoice) => (
          <InvoiceRow key={invoice.date} {...invoice} />
        ))}
      </div>
    </section>
  );
}
