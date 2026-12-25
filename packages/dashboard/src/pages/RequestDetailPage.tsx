import { Link, useParams } from 'react-router-dom';
import { RequestDetail } from '../components/RequestDetail';

export function RequestDetailPage() {
  const { id = '' } = useParams();
  return (
    <main className="mx-auto max-w-[1280px] px-8 py-6 pb-14 max-md:px-4">
      <Link to="/" className="mb-3 inline-block text-[13px] text-muted-foreground underline underline-offset-2">
        All requests
      </Link>
      <RequestDetail id={id} />
    </main>
  );
}
