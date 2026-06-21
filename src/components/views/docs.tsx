'use client';

import * as React from 'react';
import { BookOpen, ExternalLink, FileCode2, Terminal, Copy, Check } from 'lucide-react';
import { FOUNDRY_CLI_REFERENCE, MODELS, RFD3_EXAMPLES, RF3_EXAMPLES } from '@/lib/foundry-data';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { SectionTitle, ModelIcon } from '@/components/shared/ui';
import { useAppStore } from '@/lib/store';
import { toast } from 'sonner';

/** A CLI command card with a copy-to-clipboard button. */
function CliCommandCard({ command, description }: { command: string; description: string }) {
  const [copied, setCopied] = React.useState(false);

  const handleCopy = React.useCallback(async () => {
    try {
      await navigator.clipboard?.writeText(command);
      setCopied(true);
      toast.success('Command copied to clipboard');
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error('Could not copy to clipboard');
    }
  }, [command]);

  return (
    <Card className="depth-shadow-17r hover-glow-24r transition-all hover:border-primary/30">
      <CardContent className="p-3">
        <div className="group relative">
          <pre className="scrollbar-thin-16e overflow-x-auto rounded-md bg-muted/40 p-2.5 pr-10 font-mono text-xs">
            <span className="text-primary">$</span> {command}
          </pre>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleCopy}
            className="btn-press-16e absolute right-1 top-1 h-7 w-7 p-0 opacity-70 transition-opacity hover:opacity-100"
            title="Copy command"
            aria-label={`Copy command: ${command}`}
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-emerald-500" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
          </Button>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">{description}</p>
      </CardContent>
    </Card>
  );
}

export function DocsView() {
  return (
    <div className="space-y-6">
      <Card className="gradient-border-17r ambient-glow-17r overflow-hidden border-none bg-gradient-to-br from-chart-3/90 to-primary/90 text-primary-foreground noise-overlay-16e">
        <CardContent className="relative p-6">
          <div className="grid-pattern-16e pointer-events-none absolute inset-0 opacity-30" />
          <div className="relative">
            <Badge className="mb-2 border-white/20 bg-white/15 text-primary-foreground">
              <BookOpen className="mr-1 h-3 w-3" /> Documentation
            </Badge>
            <h2 className="shimmer-accent-17r gradient-text-16e text-xl font-semibold text-white">
              Foundry CLI &amp; input specs
            </h2>
            <p className="mt-1 max-w-2xl text-sm text-primary-foreground/85">
              Reference for the commands this UI drives. The official documentation lives at{' '}
              <a
                href="https://rosettacommons.github.io/foundry/"
                target="_blank"
                rel="noopener noreferrer"
                className="underline hover:text-white"
              >
                rosettacommons.github.io/foundry
              </a>
              .
            </p>
          </div>
        </CardContent>
      </Card>

      <hr className="section-divider-21r" aria-hidden="true" />

      <Tabs defaultValue="cli">
        <TabsList>
          <TabsTrigger value="cli"><Terminal className="mr-1.5 h-3.5 w-3.5" />CLI reference</TabsTrigger>
          <TabsTrigger value="models"><FileCode2 className="mr-1.5 h-3.5 w-3.5" />Models</TabsTrigger>
          <TabsTrigger value="examples"><BookOpen className="mr-1.5 h-3.5 w-3.5" />Examples</TabsTrigger>
          <TabsTrigger value="install">Install</TabsTrigger>
        </TabsList>

        {/* CLI reference */}
        <TabsContent value="cli" className="space-y-3">
          <SectionTitle
            title="CLI commands"
            subtitle="Hydra-style overrides use `key=value` (no `--`)."
          />
          <div className="space-y-2">
            {FOUNDRY_CLI_REFERENCE.map((c) => (
              <CliCommandCard key={c.command} command={c.command} description={c.description} />
            ))}
          </div>
        </TabsContent>

        {/* Models */}
        <TabsContent value="models" className="space-y-3">
          <SectionTitle title="Models" subtitle="Papers, features, and CLI entrypoints." />
          <div className="space-y-3">
            {MODELS.map((m) => (
              <Card key={m.type}>
                <CardHeader>
                  <div className="flex items-center gap-3">
                    <div className="icon-badge-24r flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      <ModelIcon name={m.icon} className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <CardTitle className="flex flex-wrap items-center gap-2 text-sm">
                        {m.name}
                        <Badge variant="outline" className="text-[10px]">{m.cliCommand}</Badge>
                      </CardTitle>
                      <CardDescription>{m.tagline}</CardDescription>
                    </div>
                    <a href={m.paperUrl} target="_blank" rel="noopener noreferrer">
                      <Button variant="outline" size="sm" className="gap-1.5 text-xs">
                        <ExternalLink className="h-3 w-3" /> Paper
                      </Button>
                    </a>
                  </div>
                </CardHeader>
                <CardContent>
                  <p className="text-xs text-muted-foreground">{m.description}</p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {m.features.map((f) => (
                      <Badge key={f} variant="secondary" className="text-[10px]">{f}</Badge>
                    ))}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        {/* Examples */}
        <TabsContent value="examples" className="space-y-3">
          <SectionTitle title="Example inputs" subtitle="Pre-built inputs you can load directly into the designers." />
          <div className="grid gap-3 md:grid-cols-2">
            {RFD3_EXAMPLES.map((ex) => (
              <ExampleCard
                key={ex.id}
                title={ex.name}
                description={ex.description}
                tag="RFD3"
                contig={ex.contigHint}
                onOpen={() => useAppStore.getState().setActiveView('rfd3')}
              />
            ))}
            {RF3_EXAMPLES.map((ex) => (
              <ExampleCard
                key={ex.id}
                title={ex.name}
                description={ex.description}
                tag="RF3"
                contig={ex.hasMsa ? 'with MSA' : 'no MSA'}
                onOpen={() => useAppStore.getState().setActiveView('rf3')}
              />
            ))}
          </div>
        </TabsContent>

        {/* Install */}
        <TabsContent value="install" className="space-y-3">
          <SectionTitle title="Installation" subtitle="Install Foundry and download model weights." />
          <Card>
            <CardContent className="space-y-3 p-4">
              <div>
                <div className="mb-1 text-[11px] uppercase tracking-wider text-muted-foreground">1. Install Foundry</div>
                <pre className="gradient-border-24r overflow-x-auto rounded-md bg-muted/40 p-2.5 font-mono text-xs">
                  pip install "rc-foundry[all]"
                </pre>
              </div>
              <div>
                <div className="mb-1 text-[11px] uppercase tracking-wider text-muted-foreground">
                  2. Download base model weights
                </div>
                <pre className="gradient-border-24r overflow-x-auto rounded-md bg-muted/40 p-2.5 font-mono text-xs">
                  foundry install base-models --checkpoint-dir ~/.foundry/checkpoints
                </pre>
              </div>
              <div>
                <div className="mb-1 text-[11px] uppercase tracking-wider text-muted-foreground">
                  3. List available / installed
                </div>
                <pre className="gradient-border-24r overflow-x-auto rounded-md bg-muted/40 p-2.5 font-mono text-xs">
{`foundry list-available
foundry list-installed`}
                </pre>
              </div>
              <div className="help-callout-21r rounded-md border border-dashed bg-muted/20 p-3 text-xs text-muted-foreground">
                <strong className="text-foreground">Note:</strong> This UI simulates CLI execution. In a real deployment,
                these endpoints would shell out to <code className="font-mono code-chip-21r">foundry</code>, <code className="font-mono code-chip-21r">rfd3</code>,{' '}
                <code className="font-mono code-chip-21r">rf3</code>, and <code className="font-mono code-chip-21r">mpnn</code>.
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function ExampleCard({
  title,
  description,
  tag,
  contig,
  onOpen,
}: {
  title: string;
  description: string;
  tag: string;
  contig: string;
  onOpen: () => void;
}) {
  return (
    <Card className="hover-glow-24r">
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="text-sm">{title}</CardTitle>
          <Badge variant="outline" className="text-[10px]">{tag}</Badge>
        </div>
        <CardDescription className="text-[11px]">{contig}</CardDescription>
      </CardHeader>
      <CardContent>
        <p className="text-xs text-muted-foreground">{description}</p>
        <Button variant="outline" size="sm" className="mt-3 text-xs" onClick={onOpen}>
          Open in designer
        </Button>
      </CardContent>
    </Card>
  );
}
