import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router-dom';
import { api } from '../../lib/api';
import { FailedPage, LoadingPage } from '../../app/Page';
import { SpecBuilder } from '../jobspec/SpecBuilder';

export function NewRun() {
  return <SpecBuilder />;
}

/** Loads a finished run's saved spec into the editor so it can be changed and started as a new run. */
export function EditRestart() {
  const { runId = '' } = useParams();
  const spec = useQuery({ queryKey: ['run-spec', runId], queryFn: () => api.getRunSpec(runId), retry: false });
  const crumbs = [{ label: 'Runs', to: '/runs' }, { label: 'Edit and run again' }];
  if (spec.isPending) return <LoadingPage crumbs={crumbs} />;
  if (!spec.data) return <FailedPage title="Couldn’t load this run’s plan" gone="The line ends here" error={spec.error} retry={() => void spec.refetch()} crumbs={crumbs} back={{ label: 'Back to the run', to: `/runs/${runId}` }} />;
  return <SpecBuilder initialSpec={spec.data} sourceRunId={runId} />;
}
