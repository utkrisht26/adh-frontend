import { lazy, Suspense } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { createQueryClient } from './lib/queryClient';
import { Shell } from './app/Shell';
import { Empty, LinkButton, LoadingState } from './components/ui';

const named = <T extends string>(loader: () => Promise<Record<T, React.ComponentType>>, name: T) => lazy(() => loader().then(m => ({ default: m[name] })));
const RunsHome = named(() => import('./surfaces/runs/RunsHome'), 'RunsHome');
const RunPage = named(() => import('./surfaces/runs/RunPage'), 'RunPage');
const NewRun = named(() => import('./surfaces/runs/NewRun'), 'NewRun');
const EditRestart = named(() => import('./surfaces/runs/NewRun'), 'EditRestart');
const Datasets = named(() => import('./surfaces/datasets/Datasets'), 'Datasets');
const CrawlJobs = named(() => import('./surfaces/crawl/CrawlJobs'), 'CrawlJobs');
const CrawlNew = named(() => import('./surfaces/crawl/CrawlNew'), 'CrawlNew');
const CrawlJob = named(() => import('./surfaces/crawl/CrawlJob'), 'CrawlJob');
const Usage = named(() => import('./surfaces/crawl/Usage'), 'Usage');
const Connection = named(() => import('./surfaces/settings/Connection'), 'Connection');

export function AppRoutes() {
  return <Shell><Suspense fallback={<LoadingState />}><Routes>
    <Route path="/" element={<Navigate to="/runs" replace />} />
    <Route path="/runs" element={<RunsHome />} />
    <Route path="/runs/new" element={<NewRun />} />
    <Route path="/runs/:runId" element={<RunPage />} />
    <Route path="/runs/:runId/edit" element={<EditRestart />} />
    <Route path="/discovery/*" element={<Navigate to="/runs/new" replace />} />
    <Route path="/spec" element={<Navigate to="/runs/new" replace />} />
    <Route path="/datasets" element={<Datasets />} />
    <Route path="/curation" element={<Navigate to="/datasets" replace />} />
    <Route path="/crawl" element={<CrawlJobs />} />
    <Route path="/crawl/new" element={<CrawlNew />} />
    <Route path="/crawl/:jobId" element={<CrawlJob />} />
    <Route path="/usage" element={<Usage />} />
    <Route path="/settings" element={<Connection />} />
    <Route path="*" element={<Empty title="Nothing at this address" action={<LinkButton to="/runs" variant="primary">Go to runs</LinkButton>}>The link may be old, or the run was removed.</Empty>} />
  </Routes></Suspense></Shell>;
}

const client = createQueryClient();
export default function App() {
  return <QueryClientProvider client={client}><BrowserRouter><AppRoutes /></BrowserRouter></QueryClientProvider>;
}
