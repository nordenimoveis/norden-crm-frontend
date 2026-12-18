'use client';

import { useCallback, useMemo, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, ArrowUpDown, Building2, CircleCheck, Plus, Search, Users as UsersIcon } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { LeadPanel } from '@/components/lead-panel/lead-panel';
import { CreateDealDialog } from '@/components/leads/create-deal-dialog';
import { Button } from '@/components/ui/button';
import { useLeads } from '@/hooks/use-leads';
import { useBrokers } from '@/hooks/use-brokers';
import { useStages } from '@/hooks/use-pipeline';
import { useSession } from '@/components/session-provider';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { getLeadCampaigns } from '@/lib/api/leads';
import {
  SOURCE_LABELS,
  TEMPERATURES,
  TEMPERATURE_LABELS,
  isManager,
  type LeadSummary,
  type Source,
  type Temperature,
} from '@/lib/types';
import { TEMP_DOT } from '@/lib/temperature';
import { cn } from '@/lib/utils';

const SOURCES: Source[] = ['META_ADS', 'INSTAGRAM', 'SITE', 'WHATSAPP_DIRETO', 'MANUAL', 'BASE_ANTIGA'];
const TAGS = ['Proprietário', 'Base Antiga', 'Atendimento Humano', 'Lead Frio / Standby'];
const LIMIT = 500;

type SortKey = 'name' | 'interest' | 'date' | 'origin' | 'stage' | 'broker';

export function LeadsView() {
  const user = useSession();
  const manager = isManager(user.role);

  const [rawSearch, setRawSearch] = useState('');
  const search = useDebouncedValue(rawSearch, 300);
  const [source, setSource] = useState('');
  const [campaign, setCampaign] = useState('');
  const [tag, setTag] = useState('');
  const [imovel, setImovel] = useState('');
  const [temperature, setTemperature] = useState<Temperature | null>(null);
  const [brokerId, setBrokerId] = useState('');

  // Ordenação (cabeçalhos clicáveis). Padrão: data de entrada, mais recente primeiro.
  const [sortKey, setSortKey] = useState<SortKey>('date');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const toggleSort = useCallback(
    (key: SortKey) => {
      if (key === sortKey) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
      else {
        setSortKey(key);
        setSortDir(key === 'date' ? 'desc' : 'asc');
      }
    },
    [sortKey],
  );

  const filters = useMemo(
    () => ({
      q: search || undefined,
      source: source || undefined,
      campaign: campaign || undefined,
      tag: tag || undefined,
      temperature,
      brokerId: manager ? brokerId || undefined : undefined,
      includeOld: true, // a tela de Leads mostra tudo, inclusive a Base Antiga
      limit: LIMIT,
    }),
    [search, source, campaign, tag, temperature, brokerId, manager],
  );

  const { data: leads = [], isLoading } = useLeads(filters);
  const brokers = useBrokers(manager).data ?? [];
  const stages = useStages().data ?? [];
  const stageLabel = useCallback((key: string) => stages.find((s) => s.key === key)?.label ?? key, [stages]);
  const { data: campaigns = [] } = useQuery({ queryKey: ['lead-campaigns'], queryFn: getLeadCampaigns });

  // Lista de imóveis/empreendimentos distintos (filtro cliente, sobre o que veio).
  const imoveis = useMemo(() => {
    const set = new Set<string>();
    for (const l of leads) if (l.interest?.trim()) set.add(l.interest.trim());
    return [...set].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [leads]);

  const origin = useCallback((l: LeadSummary) => (l.campaign?.trim() || SOURCE_LABELS[l.source]), []);

  // Filtro por imóvel (cliente) + ordenação.
  const rows = useMemo(() => {
    const filtered = imovel ? leads.filter((l) => (l.interest ?? '').trim() === imovel) : leads;
    const val = (l: LeadSummary): string | number => {
      switch (sortKey) {
        case 'name': return l.name.toLowerCase();
        case 'interest': return (l.interest ?? '').toLowerCase();
        case 'date': return Date.parse(l.convertedAt ?? l.createdAt ?? '') || 0;
        case 'origin': return origin(l).toLowerCase();
        case 'stage': return stageLabel(l.stage).toLowerCase();
        case 'broker': return (l.brokerName ?? '').toLowerCase();
      }
    };
    const arr = [...filtered];
    arr.sort((a, b) => {
      const va = val(a);
      const vb = val(b);
      const c = typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb), 'pt-BR');
      return sortDir === 'asc' ? c : -c;
    });
    return arr;
  }, [leads, imovel, sortKey, sortDir, origin, stageLabel]);

  // Painel do lead via ?lead=<id>
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const openLeadId = params.get('lead');
  const openLead = useCallback((id: string) => router.push(`${pathname}?lead=${id}`, { scroll: false }), [router, pathname]);
  const closeLead = useCallback(() => router.push(pathname, { scroll: false }), [router, pathname]);
  const [dealLead, setDealLead] = useState<{ id: string; name: string } | null>(null);

  const hasFilters = Boolean(search || source || campaign || tag || imovel || temperature || brokerId);
  function clearAll() {
    setRawSearch('');
    setSource('');
    setCampaign('');
    setTag('');
    setImovel('');
    setTemperature(null);
    setBrokerId('');
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
      <div className="mb-4">
        <h1 className="font-display text-2xl font-medium tracking-tight">Leads</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Toda a base, incluindo os contatos importados do Imobzi. Clique num cabeçalho para ordenar.
        </p>
      </div>

      {/* Filtros */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={rawSearch} onChange={(e) => setRawSearch(e.target.value)} placeholder="Buscar por nome, telefone, e-mail…" className="pl-9" />
        </div>

        <Select value={source} onChange={setSource} label="Todas as origens">
          {SOURCES.map((s) => (
            <option key={s} value={s}>{SOURCE_LABELS[s]}</option>
          ))}
        </Select>

        {imoveis.length > 0 && (
          <Select value={imovel} onChange={setImovel} label="Todos os imóveis">
            {imoveis.map((i) => (
              <option key={i} value={i}>{i}</option>
            ))}
          </Select>
        )}

        <Select value={tag} onChange={setTag} label="Todas as etiquetas">
          {TAGS.map((t) => (
            <option key={t} value={t}>{t}</option>
          ))}
        </Select>

        {campaigns.length > 0 && (
          <Select value={campaign} onChange={setCampaign} label="Campanha / origem (todas)">
            {campaigns.map((c) => (
              <option key={c.campaign} value={c.campaign}>{c.campaign} ({c.total})</option>
            ))}
          </Select>
        )}

        {manager && brokers.length > 0 && (
          <Select value={brokerId} onChange={setBrokerId} label="Todos os corretores">
            {brokers.map((b) => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </Select>
        )}
      </div>

      {/* Temperatura (chips) */}
      <div className="mt-2 flex flex-wrap items-center gap-1">
        {TEMPERATURES.map((t) => {
          const active = temperature === t;
          return (
            <button
              key={t}
              type="button"
              onClick={() => setTemperature(active ? null : t)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors',
                active ? 'border-foreground/20 bg-foreground/[0.06] text-foreground' : 'border-border text-muted-foreground hover:bg-muted',
              )}
            >
              <span className={cn('size-2 rounded-full', TEMP_DOT[t])} />
              {TEMPERATURE_LABELS[t]}
            </button>
          );
        })}
        {hasFilters && (
          <button type="button" onClick={clearAll} className="ml-1 rounded-full px-2.5 py-1 text-xs font-medium text-muted-foreground underline-offset-2 hover:text-foreground hover:underline">
            Limpar filtros
          </button>
        )}
      </div>

      {/* Contagem */}
      <div className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">
        <UsersIcon className="size-4" />
        {isLoading ? 'Carregando…' : <span><span className="font-medium text-foreground">{rows.length}</span> {rows.length === 1 ? 'lead' : 'leads'}{leads.length >= LIMIT ? '+ (refine os filtros para ver mais)' : ''}</span>}
      </div>

      {/* Tabela enxuta (7 colunas). Telefone vai embaixo do nome; origem = campanha
          quando houver, senão a origem do CRM. Cabeçalhos ordenam ao clicar. */}
      <div className="mt-2 overflow-x-auto rounded-xl border border-border">
        <table className="w-full min-w-[52rem] table-fixed text-sm">
          <colgroup>
            <col className="w-[22%]" />{/* Nome + telefone */}
            <col className="w-[18%]" />{/* Imóvel */}
            <col className="w-[12%]" />{/* Entrou em */}
            <col className="w-[15%]" />{/* Origem */}
            <col className="w-[13%]" />{/* Etapa */}
            <col className="w-[12%]" />{/* Corretor */}
            <col className="w-[8%]" />{/* Funil */}
          </colgroup>
          <thead>
            <tr className="border-b border-border bg-muted/30 text-left text-xs uppercase tracking-wide text-muted-foreground">
              <SortTh label="Nome" k="name" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} />
              <SortTh label="Imóvel" k="interest" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} />
              <SortTh label="Entrou em" k="date" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} />
              <SortTh label="Origem" k="origin" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} />
              <SortTh label="Etapa" k="stage" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} />
              <SortTh label="Corretor" k="broker" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} />
              <th className="px-2 py-2 text-center font-medium">Funil</th>
            </tr>
          </thead>
          <tbody>
            {!isLoading && rows.length === 0 && (
              <tr><td colSpan={7} className="px-3 py-8 text-center text-muted-foreground">Nenhum lead com esses filtros.</td></tr>
            )}
            {rows.map((l) => (
              <tr
                key={l.id}
                onClick={() => openLead(l.id)}
                className="cursor-pointer border-b border-border/60 transition-colors last:border-0 hover:bg-muted/40"
              >
                <td className="px-3 py-2">
                  <span className="flex items-center gap-1.5 font-medium text-foreground">
                    <span className={cn('size-2 shrink-0 rounded-full', TEMP_DOT[l.temperature])} title={TEMPERATURE_LABELS[l.temperature]} />
                    <span className="truncate">{l.name}</span>
                  </span>
                  {l.phone && <span className="ml-3.5 block truncate text-xs tabular-nums text-muted-foreground">{l.phone}</span>}
                </td>
                <td className="truncate px-3 py-2">
                  {l.interest ? (
                    <span className="flex items-center gap-1.5" title={l.interest}>
                      <Building2 className="size-3.5 shrink-0 text-muted-foreground/60" />
                      <span className="truncate text-foreground/80">{l.interest}</span>
                    </span>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </td>
                <td className="truncate px-3 py-2 tabular-nums text-muted-foreground">{fmtDate(l.convertedAt ?? l.createdAt)}</td>
                <td className="px-3 py-2"><Badge variant="outline" className="max-w-full truncate">{origin(l)}</Badge></td>
                <td className="truncate px-3 py-2 text-muted-foreground">{stageLabel(l.stage)}</td>
                <td className="truncate px-3 py-2 text-muted-foreground">{l.brokerName ?? '—'}</td>
                <td className="px-2 py-2 text-center">
                  {l.inFunnel ? (
                    <span className="inline-flex text-accent" title="Já é um negócio (no funil)">
                      <CircleCheck className="size-5" />
                    </span>
                  ) : (
                    <Button
                      size="icon"
                      variant="outline"
                      className="size-8 rounded-full"
                      onClick={(e) => { e.stopPropagation(); setDealLead({ id: l.id, name: l.name }); }}
                      title="Criar negócio (entra no funil)"
                      aria-label="Criar negócio"
                    >
                      <Plus className="size-4" />
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {dealLead && (
        <CreateDealDialog
          open={dealLead !== null}
          onOpenChange={(v) => !v && setDealLead(null)}
          leadId={dealLead.id}
          leadName={dealLead.name}
          onDone={() => setDealLead(null)}
        />
      )}

      <LeadPanel leadId={openLeadId} onClose={closeLead} />
    </div>
  );
}

/** Cabeçalho clicável com indicador de ordenação. */
function SortTh({
  label,
  k,
  sortKey,
  sortDir,
  onSort,
}: {
  label: string;
  k: SortKey;
  sortKey: SortKey;
  sortDir: 'asc' | 'desc';
  onSort: (k: SortKey) => void;
}) {
  const active = sortKey === k;
  const Icon = !active ? ArrowUpDown : sortDir === 'asc' ? ArrowUp : ArrowDown;
  return (
    <th className="px-3 py-2 font-medium">
      <button
        type="button"
        onClick={() => onSort(k)}
        className={cn('inline-flex items-center gap-1 transition-colors hover:text-foreground', active && 'text-foreground')}
      >
        {label}
        <Icon className={cn('size-3', active ? 'text-foreground' : 'text-muted-foreground/40')} />
      </button>
    </th>
  );
}

/** Data curta pt-BR (dd/mm/aaaa); vazia vira travessão. */
function fmtDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

/** Select simples e estiloso (origem, imóvel, etiqueta, campanha, corretor). */
function Select({ value, onChange, label, children }: { value: string; onChange: (v: string) => void; label: string; children: React.ReactNode }) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={cn(
        'h-9 max-w-[14rem] rounded-md border bg-card px-2.5 text-sm text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        value ? 'border-accent/40' : 'border-input',
      )}
    >
      <option value="">{label}</option>
      {children}
    </select>
  );
}
