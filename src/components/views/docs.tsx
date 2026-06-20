'use client';

import * as React from 'react';
import { BookOpen, ExternalLink, FileCode2, Terminal } from 'lucide-react';
import { FOUNDRY_CLI_REFERENCE, MODELS, RFD3_EXAMPLES, RF3_EXAMPLES } from '@/lib/foundry-data';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { SectionTitle, ModelIcon } from '@/components/shared/ui';
import { useAppStore } from '@/lib/store';

export function DocsView() {
  return (
    <div className="space-y-6">
      <Card className="overflow-hidden border-none bg-gradient-to-br from-chart-3/90 to-primary/90 text-primary-foreground">
        <CardContent className="p-6">
          <Badge className="mb-2 border-white/20 bg-white/15 text-primary-foreground">
            <BookOpen className="mr-1 h-3 w-3" /> Documentation
          </Badge>
          <h2 className="text-xl font-semibold">Foundry CLI &amp; input specs</h2>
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
        </CardContent>
      </Card>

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
              <Card key={c.command}>
                <CardContent className="p-3">
                  <pre className="overflow-x-auto rounded-md bg-muted/40 p-2.5 font-mono text-xs">
                    <span className="text-primary">$</span> {c.command}
                  </pre>
                  <p className="mt-2 text-xs text-muted-foreground">{c.description}</p>
                </CardContent>
              </Card>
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
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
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
                <pre className="overflow-x-auto rounded-md bg-muted/40 p-2.5 font-mono text-xs">
                  pip install "rc-foundry[all]"
                </pre>
              </div>
              <div>
                <div className="mb-1 text-[11px] uppercase tracking-wider text-muted-foreground">
                  2. Download base model weights
                </div>
                <pre className="overflow-x-auto rounded-md bg-muted/40 p-2.5 font-mono text-xs">
                  foundry install base-models --checkpoint-dir ~/.foundry/checkpoints
                </pre>
              </div>
              <div>
                <div className="mb-1 text-[11px] uppercase tracking-wider text-muted-foreground">
                  3. List available / installed
                </div>
                <pre className="overflow-x-auto rounded-md bg-muted/40 p-2.5 font-mono text-xs">
{`foundry list-available
foundry list-installed`}
                </pre>
              </div>
              <div className="rounded-md border border-dashed bg-muted/20 p-3 text-xs text-muted-foreground">
                <strong className="text-foreground">Note:</strong> This UI simulates CLI execution. In a real deployment,
                these endpoints would shell out to <code className="font-mono">foundry</code>, <code className="font-mono">rfd3</code>,{' '}
                <code className="font-mono">rf3</code>, and <code className="font-mono">mpnn</code>.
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
    <Card>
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
