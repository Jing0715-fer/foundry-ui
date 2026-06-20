'use client';

import * as React from 'react';
import { Check, FileCog, FolderTree, Save, Terminal } from 'lucide-react';
import { useAppStore } from '@/lib/store';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { SectionTitle, Stat } from '@/components/shared/ui';
import { toast } from 'sonner';

export function SettingsView() {
  const { checkpointDir, setCheckpointDir } = useAppStore();
  const [dir, setDir] = React.useState(checkpointDir);
  const [envVars, setEnvVars] = React.useState({
    FOUNDRY_CHECKPOINT_DIRS: '~/.foundry/checkpoints',
    HBPLUS_PATH: '/usr/local/bin/hbplus',
    PDB_MIRROR: '/data/pdb',
    CCD_PATH: '/data/ccd',
  });
  const [useGpu, setUseGpu] = React.useState(true);
  const [dumpTraj, setDumpTraj] = React.useState(false);
  const [earlyStop, setEarlyStop] = React.useState(true);

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Checkpoint dir" value={<span className="font-mono text-xs">{dir}</span>} icon={FolderTree} />
        <Stat label="Env vars" value={Object.keys(envVars).length} icon={FileCog} />
        <Stat label="Device" value={useGpu ? 'CUDA' : 'CPU'} icon={Terminal} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Checkpoint directory</CardTitle>
          <CardDescription>
            Where Foundry looks for downloaded weights. Mirrors <code className="font-mono">--checkpoint-dir</code> and{' '}
            <code className="font-mono">$FOUNDRY_CHECKPOINT_DIRS</code>.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex gap-2">
            <Input value={dir} onChange={(e) => setDir(e.target.value)} className="font-mono text-sm" />
            <Button
              onClick={() => {
                setCheckpointDir(dir);
                toast.success('Checkpoint directory updated', { description: dir });
              }}
            >
              <Save className="mr-1.5 h-3.5 w-3.5" /> Save
            </Button>
          </div>
          <div className="flex flex-wrap gap-2">
            {['~/.foundry/checkpoints', '/data/ckpts', '/mnt/gpu/foundry'].map((p) => (
              <Button
                key={p}
                variant="outline"
                size="sm"
                className="h-7 font-mono text-[11px]"
                onClick={() => setDir(p)}
              >
                {p}
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Environment variables</CardTitle>
          <CardDescription>These map to <code className="font-mono">foundry/.env</code> in the CLI.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {Object.entries(envVars).map(([k, v]) => (
            <div key={k} className="grid items-center gap-2 sm:grid-cols-[260px_1fr]">
              <Label className="font-mono text-xs">{k}</Label>
              <Input
                value={v}
                onChange={(e) => setEnvVars((s) => ({ ...s, [k]: e.target.value }))}
                className="font-mono text-xs"
              />
            </div>
          ))}
          <Button
            variant="outline"
            size="sm"
            onClick={() => toast.success('Environment saved (simulated)')}
          >
            <Check className="mr-1.5 h-3.5 w-3.5" /> Save env
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Inference defaults</CardTitle>
          <CardDescription>Applied to new jobs unless overridden in the designer.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <ToggleRow
            label="Use GPU (CUDA)"
            description="Off falls back to CPU. Apple Silicon uses MPS automatically."
            checked={useGpu}
            onChange={setUseGpu}
          />
          <ToggleRow
            label="Dump trajectories (RFD3)"
            description="Save trajectory structures for debugging & GIFs. Large files."
            checked={dumpTraj}
            onChange={setDumpTraj}
          />
          <ToggleRow
            label="RF3 early stopping"
            description="Stop early if pLDDT below threshold to save compute."
            checked={earlyStop}
            onChange={setEarlyStop}
          />
        </CardContent>
      </Card>

      <Card className="border-dashed bg-muted/30">
        <CardContent className="p-4 text-xs text-muted-foreground">
          <Badge variant="outline" className="mb-2">Simulation notice</Badge>
          <p>
            This UI mirrors the Foundry CLI surface but executes jobs in a simulated runtime. Wire these settings to a
            real Foundry installation by replacing the API handlers in <code className="font-mono">/api/jobs/[id]/run</code>{' '}
            with <code className="font-mono">child_process.execFile('rfd3', [...])</code> (or the relevant model CLI).
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

function ToggleRow({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div>
        <div className="text-sm font-medium">{label}</div>
        <div className="text-xs text-muted-foreground">{description}</div>
      </div>
      <Switch checked={checked} onCheckedChange={onChange} />
    </div>
  );
}
