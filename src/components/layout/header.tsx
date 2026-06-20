'use client';

import * as React from 'react';
import { Bell, Github, Search, Sparkles, Terminal } from 'lucide-react';
import { useAppStore, type AppView } from '@/lib/store';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

const VIEW_TITLES: Record<AppView, { title: string; subtitle: string }> = {
  overview: { title: 'Overview', subtitle: 'Foundry dashboard & quick stats' },
  models: { title: 'Checkpoints', subtitle: 'Install and manage model weights' },
  rfd3: { title: 'RFD3 Designer', subtitle: 'De novo protein & nucleic-acid design with RFdiffusion3' },
  rf3: { title: 'RF3 Folder', subtitle: 'All-atom structure prediction with RosettaFold3' },
  mpnn: { title: 'MPNN Inverse Folder', subtitle: 'Fixed-backbone sequence design (Protein/Ligand/SolubleMPNN)' },
  jobs: { title: 'Jobs', subtitle: 'Queue, history & live logs' },
  docs: { title: 'Docs & Examples', subtitle: 'CLI reference, tutorials & example inputs' },
  settings: { title: 'Settings', subtitle: 'Environment variables & checkpoint paths' },
};

export function Header() {
  const activeView = useAppStore((s) => s.activeView);
  const info = VIEW_TITLES[activeView];
  const [time, setTime] = React.useState<string>('');

  React.useEffect(() => {
    const tick = () => setTime(new Date().toLocaleTimeString());
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  return (
    <header className="sticky top-0 z-20 border-b bg-background/85 backdrop-blur-md">
      <div className="flex items-center gap-3 px-4 py-3 lg:px-6">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h1 className="truncate text-lg font-semibold tracking-tight sm:text-xl">{info.title}</h1>
            <Badge variant="outline" className="hidden gap-1 sm:inline-flex">
              <Terminal className="h-3 w-3" />
              CLI
            </Badge>
          </div>
          <p className="truncate text-xs text-muted-foreground sm:text-sm">{info.subtitle}</p>
        </div>

        <div className="hidden items-center gap-2 md:flex">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search models, jobs, docs…"
              className="h-9 w-56 pl-8 text-sm"
              aria-label="Search"
            />
          </div>
          <Button variant="ghost" size="icon" aria-label="Notifications" className="relative">
            <Bell className="h-4 w-4" />
            <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-primary" />
          </Button>
          <a
            href="https://github.com/RosettaCommons/foundry"
            target="_blank"
            rel="noopener noreferrer"
            className="hidden lg:block"
          >
            <Button variant="outline" size="sm" className="gap-2">
              <Github className="h-3.5 w-3.5" />
              Repo
            </Button>
          </a>
        </div>

        <div className="hidden items-center gap-2 rounded-md border bg-muted/40 px-2.5 py-1 text-xs text-muted-foreground lg:flex">
          <Sparkles className="h-3 w-3 text-primary" />
          <span className="font-mono">{time}</span>
        </div>
      </div>
    </header>
  );
}
