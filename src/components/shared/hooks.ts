'use client';

import * as React from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { jobsApi, checkpointsApi, type CreateJobInput } from '@/lib/api';
import type { Job, ModelType } from '@/lib/types';
import { useAppStore } from '@/lib/store';
import { toast } from 'sonner';

export function useJobs() {
  const refreshTick = useAppStore((s) => s.refreshTick);
  return useQuery<Job[]>({
    queryKey: ['jobs', refreshTick],
    queryFn: jobsApi.list,
    refetchInterval: (q) => {
      // Poll while any job is running
      const data = q.state.data;
      return data && data.some((j) => j.status === 'running' || j.status === 'queued') ? 1500 : false;
    },
  });
}

export function useCheckpoints() {
  const refreshTick = useAppStore((s) => s.refreshTick);
  return useQuery({
    queryKey: ['checkpoints', refreshTick],
    queryFn: checkpointsApi.list,
  });
}

export function useCreateAndRunJob() {
  const qc = useQueryClient();
  const setActiveView = useAppStore((s) => s.setActiveView);
  const setPendingJobId = useAppStore((s) => s.setPendingJobId);
  const bumpRefresh = useAppStore((s) => s.bumpRefresh);

  return useMutation({
    mutationFn: async (input: CreateJobInput) => {
      const created = await jobsApi.create(input);
      await jobsApi.run(created.id);
      return created;
    },
    onSuccess: (job) => {
      qc.invalidateQueries({ queryKey: ['jobs'] });
      bumpRefresh();
      setPendingJobId(job.id);
      setActiveView('jobs');
      toast.success(`Job started: ${job.title}`, {
        description: `${job.modelType} · ${job.outDir}`,
      });
    },
    onError: (err: Error) => {
      toast.error('Failed to start job', { description: err.message });
    },
  });
}

export function useJobPolling(jobId: string | null, enabled: boolean) {
  return useQuery<{ logs: string }>({
    queryKey: ['job-logs', jobId],
    queryFn: () => jobsApi.logs(jobId!),
    enabled: !!jobId && enabled,
    refetchInterval: enabled ? 800 : false,
  });
}
