'use client';

import { useState } from 'react';
import { ReportView } from '@/components/gestao/report-view';
import { OriginReportView } from '@/components/gestao/origin-report-view';
import { cn } from '@/lib/utils';

const TABS = [
  { key: 'geral', label: 'Visão geral' },
  { key: 'origem', label: 'Por origem' },
] as const;

export default function RelatorioPage() {
  const [tab, setTab] = useState<(typeof TABS)[number]['key']>('geral');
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

      {tab === 'geral' ? <ReportView /> : <OriginReportView />}
    </div>
  );
}
