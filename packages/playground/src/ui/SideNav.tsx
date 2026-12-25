const PAGES = ['Overview', 'Projects', 'Team', 'Billing', 'Settings'];

export function SideNav({ current }: { current: string }) {
  return (
    <nav className="pg-side" aria-label="App navigation">
      <div className="pg-brand">Acme</div>
      {PAGES.map((page) => (
        <span className={page === current ? 'pg-nav-item active' : 'pg-nav-item'} key={page}>
          {page}
        </span>
      ))}
    </nav>
  );
}
