'use client';

import { useCallback, useMemo, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Building2, Search, Users as UsersIcon } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { LeadPanel } from '@/components/lead-panel/lead-panel';
import { CreateDealDialog } from '@/components/leads/create-deal-dialog';
import { Button } from '@/components/ui/button';
import { Briefcase } from 'lucide-react';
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
  type Source,
  type Temperature,
} from '@/lib/types';
import { TEMP_DOT } from '@/lib/temperature';
import { cn } from '@/lib/utils';

const SOURCES: Source[] = ['META_ADS', 'INSTAGRAM', 'SITE', 'WHATSAPP_DIRETO', 'MANUAL', 'BASE_ANTIGA'];
const TAGS = ['Proprietário', 'Base Antiga', 'Atendimento Humano', 'Lead Frio / Standby'];
const LIMIT = 500;

export function LeadsView() {
  const user = useSession();
  const manager = isManager(user.role);

  const [rawSearch, setRawSearch] = useState('');
  const search = useDebouncedValue(rawSearch, 300);
  const [source, setSource] = useState('');
  const [campaign, setCampaign] = useState('');
  const [tag, setTag] = useState('');
  const [temperature, setTemperature] = useState<Temperature | null>(null);
  const [brokerId, setBrokerId] = useState('');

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
  // Ordena pela data de entrada (conversão do Imobzi ou criação), mais recente primeiro.
  const sorted = useMemo(
    () =>
      [...leads].sort((a, b) => {
        const ta = Date.parse(a.convertedAt ?? a.createdAt ?? '') || 0;
        const tb = Date.parse(b.convertedAt ?? b.createdAt ?? '') || 0;
        return tb - ta;
      }),
    [leads],
  );
  const brokers = useBrokers(manager).data ?? [];
  const stages = useStages().data ?? [];
  const stageLabel = (key: string) => stages.find((s) => s.key === key)?.label ?? key;
  const { data: campaigns = [] } = useQuery({ queryKey: ['lead-campaigns'], queryFn: getLeadCampaigns });

  // Painel do lead via ?lead=<id>
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const openLeadId = params.get('lead');
  const openLead = useCallback((id: string) => router.push(`${pathname}?lead=${id}`, { scroll: false }), [router, pathname]);
  const closeLead = useCallback(() => router.push(pathname, { scroll: false }), [router, pathname]);
  const [dealLead, setDealLead] = useState<{ id: string; name: string } | null>(null);

  const hasFilters = Boolean(search || source || campaign || tag || temperature || brokerId);
  function clearAll() {
    setRawSearch('');
    setSource('');
    setCampaign('');
    setTag('');
    setTemperature(null);
    setBrokerId('');
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
      <div className="mb-4">
        <h1 className="font-display text-2xl font-medium tracking-tight">Leads</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Toda a base, incluindo os contatos importados do Imobzi. Filtre para separar as informações.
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
        {isLoading ? 'Carregando…' : <span><span className="font-medium text-foreground">{leads.length}</span> {leads.length === 1 ? 'lead' : 'leads'}{leads.length >= LIMIT ? '+ (refine os filtros para ver mais)' : ''}</span>}
      </div>

      {/* Tabela — table-fixed garante que nunca estoure a largura do cartão
          (as colunas dividem a largura disponível e o conteúdo trunca). No
          mobile, o min-w força a rolagem horizontal. */}
      <div className="mt-2 overflow-x-auto rounded-xl border border-border">
        <table className="w-full min-w-[62rem] table-fixed text-sm">
          <colgroup>
            <col className="w-[15%]" />{/* Nome */}
            <col className="w-[16%]" />{/* Imóvel */}
            <col className="w-[10%]" />{/* Entrou em */}
            <col className="w-[11%]" />{/* Telefone */}
            <col className="w-[9%]" />{/* Origem */}
            <col className="w-[12%]" />{/* Campanha */}
            <col className="w-[10%]" />{/* Etapa */}
            <col className="w-[9%]" />{/* Corretor */}
            <col className="w-[8%]" />{/* Funil */}
          </colgroup>
          <thead>
            <tr className="border-b border-border bg-muted/30 text-left text-xs uppercase tracking-wide text-muted-foreground">
              <th className="px-3 py-2 font-medium">Nome</th>
              <th className="px-3 py-2 font-medium">Imóvel</th>
              <th className="px-3 py-2 font-medium">Entrou em</th>
              <th className="px-3 py-2 font-medium">Telefone</th>
              <th className="px-3 py-2 font-medium">Origem</th>
              <th className="px-3 py-2 font-medium">Campanha</th>
              <th className="px-3 py-2 font-medium">Etapa</th>
              <th className="px-3 py-2 font-medium">Corretor</th>
              <th className="px-3 py-2 font-medium">Funil</th>
            </tr>
          </thead>
          <tbody>
            {!isLoading && sorted.length === 0 && (
              <tr><td colSpan={9} className="px-3 py-8 text-center text-muted-foreground">Nenhum lead com esses filtros.</td></tr>
            )}
            {sorted.map((l) => (
              <tr
                key={l.id}
                onClick={() => openLead(l.id)}
                className="cursor-pointer border-b border-border/60 transition-colors last:border-0 hover:bg-muted/40"
              >
                <td className="px-3 py-2 font-medium text-foreground">
                  <span className="flex items-center gap-1.5">
                    <span className={cn('size-2 shrink-0 rounded-full', TEMP_DOT[l.temperature])} title={TEMPERATURE_LABELS[l.temperature]} />
                    <span className="truncate">{l.name}</span>
                  </span>
                </td>
                <td className="truncate px-3 py-2 text-muted-foreground">
                  {l.interest ? (
                    <span className="flex items-center gap-1.5" title={l.interest}>
                      <Building2 className="size-3.5 shrink-0 text-muted-foreground/60" />
                      <span className="truncate text-foreground/80">{l.interest}</span>
                    </span>
                  ) : (
                    '—'
                  )}
                </td>
                <td className="truncate px-3 py-2 tabular-nums text-muted-foreground">{fmtDate(l.convertedAt ?? l.createdAt)}</td>
                <td className="truncate px-3 py-2 tabular-nums text-muted-foreground">{l.phone ?? '—'}</td>
                <td className="px-3 py-2"><Badge variant="outline">{SOURCE_LABELS[l.source]}</Badge></td>
                <td className="truncate px-3 py-2 text-muted-foreground">{l.campaign ?? '—'}</td>
                <td className="truncate px-3 py-2 text-muted-foreground">{stageLabel(l.stage)}</td>
                <td className="truncate px-3 py-2 text-muted-foreground">{l.brokerName ?? '—'}</td>
                <td className="overflow-hidden px-2 py-2">
                  {l.inFunnel ? (
                    <Badge variant="outline">no funil</Badge>
                  ) : (
                    <Button
                      size="sm"
                      variant="outline"
                      className="whitespace-nowrap"
                      onClick={(e) => { e.stopPropagation(); setDealLead({ id: l.id, name: l.name }); }}
                      title="Transformar em negócio (entra no funil)"
                    >
                      <Briefcase className="size-4" /> Criar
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

/** Data curta pt-BR (dd/mm/aaaa); vazia vira travessão. */
function fmtDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

/** Select simples e estiloso (origem, etiqueta, campanha, corretor). */
function Select({ value, onChange, label, children }: { value: string; onChange: (v: string) => void; label: string; children: React.ReactNode }) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={cn(
        'h-9 rounded-md border bg-card px-2.5 text-sm text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        value ? 'border-accent/40' : 'border-input',
      )}
    >
      <option value="">{label}</option>
      {children}
    </select>
  );
}
