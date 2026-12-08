import type { WorkerRequest, WorkerResponse } from './fractalWorker';

export type WorkerPayload = WorkerRequest extends infer R
  ? R extends WorkerRequest
    ? Omit<R, 'jobId'>
    : never
  : never;

type JobCallbacks = {
  onProgress?: (percent: number) => void;
  onComplete: (res: WorkerResponse) => void;
  onError?: (message: string) => void;
};

/**
 * Manages a dedicated Web Worker with monotonic job IDs so obsolete
 * calculations never overwrite newer results and can be cancelled/restarted cleanly.
 */
export class FractalWorkerClient {
  private worker: Worker | null = null;
  private nextJobId = 1;
  private activeJobId = 0;
  private callbacks = new Map<number, JobCallbacks>();

  private ensureWorker(): Worker {
    if (!this.worker) {
      this.worker = new Worker(new URL('./fractalWorker.ts', import.meta.url), {
        type: 'module',
      });
      this.worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
        const res = event.data;
        const cb = this.callbacks.get(res.jobId);
        if (!cb) return;

        // Ignore stale jobs that were superseded
        if (res.jobId < this.activeJobId) {
          this.callbacks.delete(res.jobId);
          return;
        }

        if (res.type === 'progress') {
          cb.onProgress?.(res.percent);
          return;
        }

        this.callbacks.delete(res.jobId);
        if (res.type === 'error') {
          cb.onError?.(res.message);
        } else {
          cb.onComplete(res);
        }
      };
      this.worker.onerror = (err) => {
        for (const cb of this.callbacks.values()) {
          cb.onError?.(err.message || 'Web Worker runtime error');
        }
        this.callbacks.clear();
      };
    }
    return this.worker;
  }

  public submit(
    payload: WorkerPayload,
    callbacks: JobCallbacks,
  ): number {
    const jobId = this.nextJobId++;
    this.activeJobId = jobId;
    // Clear obsolete callbacks so stale jobs cannot fire
    for (const key of this.callbacks.keys()) {
      if (key < jobId) this.callbacks.delete(key);
    }
    this.callbacks.set(jobId, callbacks);

    const worker = this.ensureWorker();
    worker.postMessage({ ...payload, jobId } as WorkerRequest);
    return jobId;
  }

  public cancelAll(): void {
    this.activeJobId = this.nextJobId++;
    this.callbacks.clear();
  }

  public restart(): void {
    this.terminate();
    this.ensureWorker();
  }

  public terminate(): void {
    this.callbacks.clear();
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
  }
}
