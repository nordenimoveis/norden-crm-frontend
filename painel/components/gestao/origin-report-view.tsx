'use client';

import { useMemo, useState } from 'react';
import { useOriginReport } from '@/hooks/use-report';
import { SOURCE_LABELS, type OriginReport } from '@/lib/types';
import { cn } from '@/lib/utils';

const PERIODS: { label: string; days: number }[] = [
  { label: '90 dias', days: 90 },
  { label: '12 meses', days: 365 },
  { label: 'Tudo', days: 3650 },
];

/** Paleta categórica (tons médios que funcionam no claro e no escuro). */
const PALETTE = [
  '#2563eb', '#16a34a', '#d97706', '#9333ea', '#dc2626', '#0891b2',
  '#db2777', '#65a30d', '#4f46e5', '#ea580c', '#0d9488', '#7c3aed',
];

/** Cores reconhecíveis para origens comuns; o resto vem da paleta. */
const KNOWN: Record<string, string> = {
  'facebook ads': '#1877f2',
  facebook: '#1877f2',
  'meta ads': '#1877f2',
  instagram: '#c13584',
  site: '#0891b2',
  google: '#ea4335',
  'google ads': '#ea4335',
  indicação: '#16a34a',
  indicacao: '#16a34a',
  whatsapp: '#25d366',
  'whatsapp direto': '#25d366',
  olx: '#6e0ad6',
  zap: '#ff6600',
  'zap imóveis': '#ff6600',
  'viva real': '#f97316',
};

/** Rótulo amigável: se a origem for uma source do CRM, usa o label; senão o texto cru. */
function originLabel(origin: string): string {
  return (SOURCE_LABELS as Record<string, string>)[origin] ?? origin;
}

function fmtBRL(v: number): string {
  if (v >= 1_000_000) return `R$ ${(v / 1_000_000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mi`;
  if (v >= 1_000) return `R$ ${(v / 1_000).toLocaleString('pt-BR', { maximumFractionDigits: 0 })} mil`;
  return `R$ ${v.toLocaleString('pt-BR')}`;
}

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
function fmtMonth(ym: string): string {
  const [y, m] = ym.split('-');
  const idx = Number(m) - 1;
  return `${MESES[idx] ?? m}/${y?.slice(2) ?? ''}`;
}

export function OriginReportView() {
  const [days, setDays] = useState(365);
  const { data, isLoading, isError } = useOriginReport(days);

  // Mapa origem → cor, estável pela ordem (origens maiores primeiro, como vem do backend).
  const colors = useMemo(() => {
    const map = new Map<string, string>();
    let next = 0;
    for (const o of data?.byOrigin ?? []) {
      const key = o.origin.toLowerCase().trim();
      const known = KNOWN[key];
      map.set(o.origin, known ?? PALETTE[next++ % PALETTE.length]!);
    }
    return map;
  }, [data]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-muted-foreground">Período:</span>
        {PERIODS.map((p) => (
          <button
            key={p.days}
            type="button"
            onClick={() => setDays(p.days)}
            className={cn(
              'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
              days === p.days ? 'border-foreground/20 bg-foreground/[0.06] text-foreground' : 'border-border text-muted-foreground hover:bg-muted',
            )}
          >
            {p.label}
          </button>
        ))}
        <span className="ml-1 text-xs text-muted-foreground">por data de conversão · inclui a base do Imobzi</span>
      </div>

      {isError && <p className="text-sm text-destructive">Não foi possível carregar o relatório.</p>}
      {isLoading && <p className="text-sm text-muted-foreground">Carregando…</p>}

      {data && data.totals.leads === 0 && (
        <p className="rounded-lg border border-border bg-card p-4 text-sm text-muted-foreground shadow-card">
          Nenhum lead no período. Depois de rodar a atualização do Imobzi na VPS, os dados aparecem aqui.
        </p>
      )}

      {data && data.totals.leads > 0 && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label="Leads no período" value={data.totals.leads.toLocaleString('pt-BR')} />
            <Stat label="Origens distintas" value={String(data.totals.origins)} />
            <Stat label="Com negócio" value={data.totals.withDeal.toLocaleString('pt-BR')} />
            <Stat label="Valor em negócios" value={fmtBRL(data.totals.totalValue)} accent />
          </div>

          <Section title="Leads por origem">
            <OriginBars data={data} colors={colors} />
          </Section>

          <Section title="Entradas por mês">
            <MonthlyStacked data={data} colors={colors} />
          </Section>

          {data.byEmpreendimento.length > 0 && (
            <Section title="Imóveis / empreendimentos mais procurados">
              <EmpreendimentoTable rows={data.byEmpreendimento} />
            </Section>
          )}
        </>
      )}
    </div>
  );
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="rounded-lg border border-border bg-card p-3 shadow-card">
      <p className={cn('font-display text-2xl font-medium tabular-nums', accent && 'text-accent')}>{value}</p>
      <p className="mt-0.5 text-xs text-muted-foreground">{label}</p>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</h3>
      {children}
    </section>
  );
}

function OriginBars({ data, colors }: { data: OriginReport; colors: Map<string, string> }) {
  const total = data.totals.leads || 1;
  const max = Math.max(...data.byOrigin.map((o) => o.total), 1);
  return (
    <ul className="space-y-2">
      {data.byOrigin.map((o) => {
        const color = colors.get(o.origin) ?? '#64748b';
        const pct = Math.round((o.total / total) * 100);
        return (
          <li key={o.origin} className="flex items-center gap-3">
            <span className="flex w-40 shrink-0 items-center gap-2 truncate text-sm">
              <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: color }} />
              <span className="truncate" title={originLabel(o.origin)}>{originLabel(o.origin)}</span>
            </span>
            <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-muted">
              <span className="block h-full rounded-full" style={{ width: `${(o.total / max) * 100}%`, backgroundColor: color }} />
            </span>
            <span className="w-28 shrink-0 text-right text-xs text-muted-foreground">
              <span className="tabular-nums text-foreground">{o.total.toLocaleString('pt-BR')}</span>
              <span className="tabular-nums"> · {pct}%</span>
              {o.value > 0 && <span className="block tabular-nums">{fmtBRL(o.value)}</span>}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function MonthlyStacked({ data, colors }: { data: OriginReport; colors: Map<string, string> }) {
  // Pivot: mês → { origem → total }.
  const months = useMemo(() => {
    const byMonth = new Map<string, Map<string, number>>();
    for (const row of data.monthly) {
      if (!byMonth.has(row.month)) byMonth.set(row.month, new Map());
      byMonth.get(row.month)!.set(row.origin, row.total);
    }
    return [...byMonth.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([month, origins]) => ({
        month,
        total: [...origins.values()].reduce((s, v) => s + v, 0),
        origins,
      }));
  }, [data]);

  if (months.length === 0) return <p className="text-sm text-muted-foreground">Sem dados.</p>;
  const max = Math.max(...months.map((m) => m.total), 1);
  // Ordem das origens para empilhar de forma consistente (maiores embaixo).
  const order = data.byOrigin.map((o) => o.origin);

  return (
    <div className="space-y-3">
      <div className="flex items-end gap-1.5 overflow-x-auto pb-1" style={{ height: 180 }}>
        {months.map((m) => (
          <div key={m.month} className="flex min-w-[28px] flex-1 flex-col items-center gap-1">
            <div className="flex w-full flex-col-reverse items-stretch" style={{ height: 150 }}>
              {order.map((origin) => {
                const v = m.origins.get(origin) ?? 0;
                if (v === 0) return null;
                return (
                  <div
                    key={origin}
                    title={`${fmtMonth(m.month)} · ${originLabel(origin)}: ${v}`}
                    style={{ height: `${(v / max) * 100}%`, backgroundColor: colors.get(origin) ?? '#64748b' }}
                    className="w-full first:rounded-t"
                  />
                );
              })}
            </div>
            <span className="whitespace-nowrap text-[10px] text-muted-foreground">{fmtMonth(m.month)}</span>
          </div>
        ))}
      </div>
      <Legend data={data} colors={colors} />
    </div>
  );
}

function Legend({ data, colors }: { data: OriginReport; colors: Map<string, string> }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1">
      {data.byOrigin.map((o) => (
        <span key={o.origin} className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <span className="size-2 rounded-full" style={{ backgroundColor: colors.get(o.origin) ?? '#64748b' }} />
          {originLabel(o.origin)}
        </span>
      ))}
    </div>
  );
}

function EmpreendimentoTable({ rows }: { rows: OriginReport['byEmpreendimento'] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
            <th className="py-2 pr-3 font-medium">Imóvel / empreendimento</th>
            <th className="py-2 pr-3 text-right font-medium">Leads</th>
            <th className="py-2 text-right font-medium">Em negócios</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((e) => (
            <tr key={e.name} className="border-b border-border/60">
              <td className="py-2 pr-3">{e.name}</td>
              <td className="py-2 pr-3 text-right tabular-nums">{e.total.toLocaleString('pt-BR')}</td>
              <td className="py-2 text-right tabular-nums text-muted-foreground">{e.value > 0 ? fmtBRL(e.value) : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
