import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router-dom';
import { api } from '../../lib/api';
import { ErrorState, LoadingState, PageHeader } from '../../components/ui';
import { SpecBuilder } from '../jobspec/SpecBuilder';

export function NewRun() {
  return <SpecBuilder />;
}

/** Loads a finished run's saved spec into the editor so it can be changed and started as a new run. */
export function EditRestart() {
  const { runId = '' } = useParams();
  const spec = useQuery({ queryKey: ['run-spec', runId], queryFn: () => api.getRunSpec(runId), retry: false });
  if (spec.isPending) return <LoadingState label="Loading the saved spec" rows={6} />;
  if (spec.isError || !spec.data) return <div className="stack"><PageHeader title="Edit and run again" back={{ to: `/runs/${runId}`, label: 'Back to run' }} /><ErrorState title="Couldn’t load this run’s spec" error={spec.error} retry={() => void spec.refetch()} /></div>;
  return <SpecBuilder initialSpec={spec.data} sourceRunId={runId} />;
}
