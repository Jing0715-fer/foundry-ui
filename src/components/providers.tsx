'use client';

import * as React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider as NextThemesProvider } from 'next-themes';
import { PreferencesProvider } from '@/components/preferences-provider';

export function Providers({ children }: { children: React.ReactNode }) {
  const [qc] = React.useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 15_000,
            retry: 1,
            refetchOnWindowFocus: false,
          },
        },
      }),
  );

  return (
    <NextThemesProvider attribute="class" defaultTheme="light" enableSystem={false}>
      <PreferencesProvider>
        <QueryClientProvider client={qc}>{children}</QueryClientProvider>
      </PreferencesProvider>
    </NextThemesProvider>
  );
}
