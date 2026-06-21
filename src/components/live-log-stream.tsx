'use client';

import * as React from 'react';
import { io, type Socket } from 'socket.io-client';
import {
  ArrowDownToLine,
  Loader2,
  Pause,
  Play,
  Trash2,
  WifiOff,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import type { ModelType } from '@/lib/types';

const MAX_LOG_LINES = 500;

interface LiveLogStreamProps {
  jobId: string;
  modelType: ModelType;
  /** Existing log text from the job record — used as the seed backlog. */
  initialLogs?: string;
}

/**
 * `<LiveLogStream>` — connects to the foundry-job-events socket.io service
 * (mini-services/job-events, port 3003 via the Caddy gateway) and renders
 * simulated live log lines for running/queued jobs.
 *
 * Connection uses the gateway convention `io("/?XTransformPort=3003")` —
 * the client NEVER talks to port 3003 directly. Caddy (see /Caddyfile)
 * forwards any request with `?XTransformPort=3003` to localhost:3003.
 */
export function LiveLogStream({ jobId, modelType, initialLogs = '' }: LiveLogStreamProps) {
  const seedLines = React.useMemo<string[]>(
    () => (initialLogs ? initialLogs.split('\n').filter((l) => l.length > 0) : []),
    [initialLogs],
  );

  const [logs, setLogs] = React.useState<string[]>(seedLines);
  const [connected, setConnected] = React.useState(false);
  const [reconnecting, setReconnecting] = React.useState(false);
  const [autoScroll, setAutoScroll] = React.useState(true);
  const [atBottom, setAtBottom] = React.useState(true);

  const scrollRef = React.useRef<HTMLDivElement | null>(null);
  const socketRef = React.useRef<Socket | null>(null);
  // True when the user is near the bottom of the scroll area (within ~32px).
  // The ref mirrors `atBottom` state for use in non-render contexts (effects
  // and event handlers) without triggering re-renders on every scroll tick.
  const atBottomRef = React.useRef(true);

  // Reset logs when jobId changes (e.g., user switches selected job).
  React.useEffect(() => {
    setLogs(seedLines);
    atBottomRef.current = true;
    setAtBottom(true);
  }, [jobId, seedLines]);

  // Socket lifecycle — re-establish when jobId/modelType changes.
  React.useEffect(() => {
    const socket = io('/?XTransformPort=3003', {
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      timeout: 10000,
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      setConnected(true);
      setReconnecting(false);
      socket.emit('subscribe', { jobId, modelType });
      socket.emit('start', { jobId, modelType });
    });

    socket.on('disconnect', () => {
      setConnected(false);
    });

    socket.on('reconnect_attempt', () => setReconnecting(true));
    socket.on('reconnect_error', () => setReconnecting(true));
    socket.on('reconnect', () => setReconnecting(false));
    socket.on('reconnect_failed', () => {
      setReconnecting(false);
      setConnected(false);
    });

    socket.on('history', (payload: { jobId: string; lines: string[] } | undefined) => {
      if (!payload || payload.jobId !== jobId) return;
      const incoming = Array.isArray(payload.lines) ? payload.lines : [];
      setLogs((prev) => {
        const existing = new Set(prev);
        const merged = [...prev];
        for (const line of incoming) {
          if (!existing.has(line)) {
            merged.push(line);
            existing.add(line);
          }
        }
        return merged.length > MAX_LOG_LINES
          ? merged.slice(merged.length - MAX_LOG_LINES)
          : merged;
      });
    });

    socket.on('log', (line: unknown) => {
      if (typeof line !== 'string') return;
      setLogs((prev) => {
        const next = [...prev, line];
        return next.length > MAX_LOG_LINES
          ? next.slice(next.length - MAX_LOG_LINES)
          : next;
      });
    });

    return () => {
      try {
        socket.emit('unsubscribe', { jobId });
        socket.emit('stop', { jobId });
      } catch {
        /* noop */
      }
      socket.removeAllListeners();
      socket.disconnect();
      socketRef.current = null;
      setConnected(false);
      setReconnecting(false);
    };
  }, [jobId, modelType]);

  // Auto-scroll to bottom when new logs arrive (unless the user scrolled up
  // or paused auto-scroll explicitly).
  React.useEffect(() => {
    if (!autoScroll) return;
    const el = scrollRef.current;
    if (!el) return;
    if (atBottomRef.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, [logs, autoScroll]);

  const handleScroll = React.useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const next = distanceFromBottom < 32;
    atBottomRef.current = next;
    setAtBottom((prev) => (prev === next ? prev : next));
  }, []);

  const handleClear = React.useCallback(() => {
    setLogs([]);
  }, []);

  const handleCopy = React.useCallback(() => {
    void navigator.clipboard?.writeText(logs.join('\n'));
  }, [logs]);

  const handleJumpToBottom = React.useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
    atBottomRef.current = true;
    setAtBottom(true);
    setAutoScroll(true);
  }, []);

  const statusLabel = reconnecting
    ? 'reconnecting…'
    : connected
      ? 'live'
      : 'disconnected';

  return (
    <Card>
      <CardContent className="p-0">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span className="font-mono">$ {modelType} design</span>
            <Badge
              variant="outline"
              className={cn(
                'gap-1.5',
                connected
                  ? 'border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400'
                  : 'border-muted-foreground/20 bg-muted text-muted-foreground',
              )}
              aria-label={`Stream status: ${statusLabel}`}
            >
              {connected ? (
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-500 opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-red-500" />
                </span>
              ) : reconnecting ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <WifiOff className="h-3 w-3" />
              )}
              {statusLabel}
            </Badge>
          </div>

          <div className="flex flex-wrap items-center gap-1">
            <Badge variant="secondary" className="text-[10px] tabular-nums">
              {logs.length} line{logs.length === 1 ? '' : 's'}
              {logs.length >= MAX_LOG_LINES && ' (cap)'}
            </Badge>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 text-xs"
              onClick={() => setAutoScroll((v) => !v)}
              aria-pressed={autoScroll}
              title={autoScroll ? 'Pause auto-scroll' : 'Resume auto-scroll'}
            >
              {autoScroll ? (
                <>
                  <Pause className="mr-1 h-3 w-3" /> Pause
                </>
              ) : (
                <>
                  <Play className="mr-1 h-3 w-3" /> Resume
                </>
              )}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 text-xs"
              onClick={handleCopy}
              title="Copy logs to clipboard"
            >
              <ArrowDownToLine className="mr-1 h-3 w-3" /> Copy
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 text-xs"
              onClick={handleClear}
              title="Clear displayed logs"
            >
              <Trash2 className="mr-1 h-3 w-3" /> Clear
            </Button>
          </div>
        </div>

        {/* Scrollable log view */}
        <div className="relative">
          <div
            ref={scrollRef}
            onScroll={handleScroll}
            className="scanlines relative h-[420px] overflow-auto bg-muted/30"
          >
            <pre className="relative whitespace-pre-wrap p-4 font-mono text-xs leading-relaxed text-foreground/90">
              {logs.length === 0
                ? '(no logs yet — waiting for stream…)'
                : logs.join('\n')}
            </pre>
          </div>

          {/* Floating "jump to bottom" button when paused / scrolled up */}
          {(!autoScroll || !atBottom) && logs.length > 0 && (
            <Button
              size="sm"
              variant="secondary"
              className="absolute bottom-3 right-3 z-10 h-7 gap-1 shadow-md"
              onClick={handleJumpToBottom}
            >
              <ArrowDownToLine className="h-3 w-3" /> Jump to bottom
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

export default LiveLogStream;
