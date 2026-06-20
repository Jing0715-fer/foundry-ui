import { createServer } from 'http';
import { Server, Socket } from 'socket.io';

// Mirror of src/lib/types.ts ModelType — kept inline so the mini-service is
// self-contained (it does not import from the main Next.js project).
type ModelType =
  | 'rfd3'
  | 'rfd3na'
  | 'rf3'
  | 'protein_mpnn'
  | 'ligand_mpnn'
  | 'soluble_mpnn';

// ---------------------------------------------------------------------------
// foundry-job-events — mini socket.io service that streams simulated log
// lines for running/queued jobs. Listens on port 3003 (hardcoded, NOT from
// env). The Next.js app connects via the Caddy gateway using:
//     io("/?XTransformPort=3003")
// (see /home/z/my-project/Caddyfile and /examples/websocket).
// ---------------------------------------------------------------------------

const PORT = 3003;

const httpServer = createServer();
const io = new Server(httpServer, {
  // DO NOT change the path — Caddy uses it to forward the request to port 3003.
  path: '/',
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
  pingTimeout: 60000,
  pingInterval: 25000,
});

// ---------------------------------------------------------------------------
// In-memory state
// ---------------------------------------------------------------------------

interface JobState {
  logLines: string[];
  subscribers: Set<Socket>;
  interval: ReturnType<typeof setInterval> | null;
  tick: number;
  modelType: ModelType;
}

const jobs = new Map<string, JobState>();

function getOrCreate(jobId: string, modelType: ModelType): JobState {
  let s = jobs.get(jobId);
  if (!s) {
    s = {
      logLines: [],
      subscribers: new Set(),
      interval: null,
      tick: 0,
      modelType,
    };
    jobs.set(jobId, s);
  } else {
    // update modelType if a fresh value is supplied
    s.modelType = modelType;
  }
  return s;
}

// ---------------------------------------------------------------------------
// Log-line generation
// ---------------------------------------------------------------------------

function timestamp(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ` +
    `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
  );
}

/**
 * Produce a realistic simulated log line for the given model + tick count.
 * - RFD3 / RFD3NA  : diffusion timesteps (1..200)
 * - RF3            : recycling iterations (1..3)
 * - ProteinMPNN    : sequence sampling (T=0.1)
 * - LigandMPNN     : sequence sampling (T=0.2)
 * - SolubleMPNN    : sequence sampling (T=0.1, soluble bias)
 */
function generateLogLine(jobId: string, modelType: ModelType, tick: number): string {
  const ts = timestamp();
  switch (modelType) {
    case 'rfd3':
    case 'rfd3na': {
      const step = ((tick - 1) % 200) + 1;
      const total = 200;
      const losses = [
        `loss=${(2.0 - tick * 0.008 + Math.random() * 0.05).toFixed(3)}`,
        `pLDDT=${(50 + tick * 0.18 + Math.random() * 2).toFixed(1)}`,
        `plddt=${(48 + tick * 0.2).toFixed(1)}`,
        `rmsd=${(4.2 - tick * 0.018 + Math.random() * 0.1).toFixed(2)}A`,
      ];
      const detail = losses[tick % losses.length];
      return `[${ts}] [rfd3] Running timestep ${String(step).padStart(3, '0')}/${total}  ${detail}`;
    }
    case 'rf3': {
      const iter = ((tick - 1) % 3) + 1;
      const total = 3;
      const plddt = (60 + tick * 1.4 + Math.random() * 1.5).toFixed(1);
      const ptm = (0.6 + tick * 0.01 + Math.random() * 0.02).toFixed(3);
      return `[${ts}] [rf3] Recycling iter ${iter}/${total}  pLDDT=${plddt}  pTM=${ptm}`;
    }
    case 'protein_mpnn':
    case 'soluble_mpnn': {
      const total = 8;
      const sample = ((tick - 1) % total) + 1;
      const tag = modelType === 'soluble_mpnn' ? ' [soluble]' : '';
      return `[${ts}] [mpnn${tag}] Sampling sequence ${sample}/${total} (T=0.1)  recover=0.42  score=${(1.2 - sample * 0.04).toFixed(3)}`;
    }
    case 'ligand_mpnn': {
      const total = 8;
      const sample = ((tick - 1) % total) + 1;
      return `[${ts}] [ligandmpnn] Sampling sequence ${sample}/${total} (T=0.2)  recover=0.51  score=${(1.3 - sample * 0.05).toFixed(3)}`;
    }
    default:
      return `[${ts}] [${jobId}] tick ${tick}`;
  }
}

// ---------------------------------------------------------------------------
// Ticker control
// ---------------------------------------------------------------------------

function tickJob(jobId: string, modelType: ModelType): void {
  const state = getOrCreate(jobId, modelType);
  if (state.interval) return; // already ticking
  state.interval = setInterval(() => {
    state.tick += 1;
    const line = generateLogLine(jobId, state.modelType, state.tick);
    state.logLines.push(line);
    // cap logLines at 500 to bound memory
    if (state.logLines.length > 500) {
      state.logLines.splice(0, state.logLines.length - 500);
    }
    for (const sub of state.subscribers) {
      sub.emit('log', line);
    }
  }, 1500);
}

function startJob(jobId: string, modelType: ModelType): void {
  const state = getOrCreate(jobId, modelType);
  if (state.interval) return;
  tickJob(jobId, modelType);
  console.log(`[start] job=${jobId} model=${modelType} (ticking every 1.5s)`);
}

function stopJob(jobId: string): void {
  const state = jobs.get(jobId);
  if (!state) return;
  if (state.interval) {
    clearInterval(state.interval);
    state.interval = null;
    console.log(`[stop] job=${jobId} ticker halted`);
  }
}

// ---------------------------------------------------------------------------
// Connection handling
// ---------------------------------------------------------------------------

io.on('connection', (socket: Socket) => {
  console.log(`[client] connected id=${socket.id}`);

  socket.on('subscribe', (payload: { jobId: string; modelType?: ModelType }) => {
    const { jobId, modelType } = payload ?? {};
    if (!jobId) return;
    const mt: ModelType = modelType ?? 'rfd3';
    const state = getOrCreate(jobId, mt);
    state.subscribers.add(socket);
    // immediately emit any existing history
    socket.emit('history', { jobId, lines: state.logLines });
    console.log(`[subscribe] job=${jobId} client=${socket.id} (subscribers=${state.subscribers.size})`);
  });

  socket.on('unsubscribe', (payload: { jobId: string }) => {
    const { jobId } = payload ?? {};
    if (!jobId) return;
    const state = jobs.get(jobId);
    if (!state) return;
    state.subscribers.delete(socket);
    console.log(`[unsubscribe] job=${jobId} client=${socket.id} (subscribers=${state.subscribers.size})`);
  });

  socket.on('start', (payload: { jobId: string; modelType: ModelType }) => {
    const { jobId, modelType } = payload ?? {};
    if (!jobId || !modelType) return;
    startJob(jobId, modelType);
  });

  socket.on('stop', (payload: { jobId: string }) => {
    const { jobId } = payload ?? {};
    if (!jobId) return;
    stopJob(jobId);
  });

  socket.on('disconnect', () => {
    console.log(`[client] disconnected id=${socket.id}`);
    for (const state of jobs.values()) {
      state.subscribers.delete(socket);
    }
  });

  socket.on('error', (err: unknown) => {
    console.error(`[client] socket error id=${socket.id}:`, err);
  });
});

// ---------------------------------------------------------------------------
// Boot + graceful shutdown
// ---------------------------------------------------------------------------

httpServer.listen(PORT, () => {
  console.log(`[server] listening on :${PORT}`);
});

function shutdown(signal: string): void {
  console.log(`\n[server] ${signal} received, shutting down…`);
  // stop all tickers
  for (const [id, state] of jobs.entries()) {
    if (state.interval) {
      clearInterval(state.interval);
      state.interval = null;
    }
    state.subscribers.clear();
    void id;
  }
  io.close(() => {
    console.log('[server] socket.io closed');
    httpServer.close(() => {
      console.log('[server] http server closed');
      process.exit(0);
    });
  });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
