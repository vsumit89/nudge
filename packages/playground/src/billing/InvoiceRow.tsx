export function InvoiceRow({ date, amount }: { date: string; amount: string }) {
  return (
    <div className="pg-inv-row">
      <span>{date}</span>
      <span style={{ display: 'flex', gap: 18 }}>
        <span>{amount}</span>
        <a className="pg-download" href="#download" onClick={(e) => e.preventDefault()}>
          Download
        </a>
      </span>
    </div>
  );
}
