'use client';

import { useState } from 'react';
import { ImportView } from '@/components/gestao/import-view';
import { AssignOwnersView } from '@/components/gestao/assign-owners-view';
import { cn } from '@/lib/utils';

const TABS = [
  { key: 'contatos', label: 'Importar contatos' },
  { key: 'donos', label: 'Atribuir donos (Imobzi)' },
] as const;

export default function ImportarPage() {
  const [tab, setTab] = useState<(typeof TABS)[number]['key']>('contatos');
  return (
    <div className="space-y-5">
      <div className="inline-flex rounded-lg border border-border bg-card p-0.5 shadow-card">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={cn(
              'rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
              tab === t.key ? 'bg-foreground/[0.06] text-foreground' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'contatos' ? <ImportView /> : <AssignOwnersView />}
    </div>
  );
}
