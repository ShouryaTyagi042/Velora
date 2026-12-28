import { getJSON, sendJSON } from './client';

export type JobStatus = 'running' | 'done' | 'failed' | 'canceled';
export type Job = {
  id: string;
  kind: string;
  status: JobStatus;
  done: number;
  total: number;
  startedAt: string;
  finishedAt?: string;
  error?: string;
};

export const startScan = () => sendJSON<{ jobId: string; started: boolean }>('POST', '/api/scan');
export const getJob = (id: string) => getJSON<Job>(`/api/jobs/${encodeURIComponent(id)}`);
