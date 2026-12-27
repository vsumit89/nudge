import { useParams } from 'react-router-dom';
import { Page } from '../components/Page';
import { RequestDetail } from '../components/RequestDetail';

export function RequestDetailPage() {
  const { id = '' } = useParams();
  return (
    <Page className="gap-8 pt-9">
      <RequestDetail id={id} />
    </Page>
  );
}
