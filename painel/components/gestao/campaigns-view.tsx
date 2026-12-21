'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, Check, Clock, Image as ImageIcon, Megaphone, MessageSquare, Plus, RefreshCw, Send, Trash2, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  useCampaigns,
  useCampaignMutations,
  useCampaignRecipients,
  useCampaignShells,
  useCampaignTemplates,
  useTemplateMutations,
} from '@/hooks/use-campaigns';
import { useStages } from '@/hooks/use-pipeline';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { previewAudience, type CampaignShell } from '@/lib/api/campaigns';
import { getLeadCampaigns } from '@/lib/api/leads';
import { ApiError } from '@/lib/api/client';
import {
  CAMPAIGN_STATUS_LABELS,
  SOURCE_LABELS,
  TEMPERATURES,
  TEMPERATURE_LABELS,
  type CampaignFilters,
  type CampaignRecipient,
  type CampaignStatus,
  type CampaignTemplate,
  type Campaign,
  type Source,
} from '@/lib/types';
import { TEMP_DOT } from '@/lib/temperature';
import { formatDateTime } from '@/lib/utils';
import { cn } from '@/lib/utils';

const SOURCES: Source[] = ['META_ADS', 'INSTAGRAM', 'SITE', 'WHATSAPP_DIRETO', 'MANUAL', 'BASE_ANTIGA'];
const msg = (e: unknown) => (e instanceof ApiError ? e.message : 'Não foi possível concluir');
const statusVariant = (s: CampaignStatus) =>
  s === 'CANCELADA' ? 'alert' : s === 'CONCLUIDA' || s === 'ENVIANDO' ? 'accent' : 'outline';

/** Extrai {{tokens}} do texto, na ordem — vira paramSources do template. */
function tokensFrom(text: string): string[] {
  return Array.from(text.matchAll(/\{\{\s*([a-z_]+)\s*\}\}/gi)).map((m) => `{{${m[1]}}}`);
}

export function CampaignsView() {
  const [error, setError] = useState<string | null>(null);
  const [composing, setComposing] = useState(false);
  const [detail, setDetail] = useState<Campaign | null>(null);
  const campaigns = useCampaigns();
  const { cancel, remove } = useCampaignMutations();

  return (
    <div className="space-y-8">
      {error && (
        <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>
      )}

      {/* Campanhas */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-display text-lg font-medium tracking-tight">Campanhas</h3>
            <p className="text-sm text-muted-foreground">Disparo em massa de um template aprovado para um público de leads.</p>
          </div>
          <Button onClick={() => setComposing(true)}>
            <Plus className="size-4" /> Nova campanha
          </Button>
        </div>

        {campaigns.isLoading ? (
          <p className="text-sm text-muted-foreground">Carregando…</p>
        ) : (campaigns.data ?? []).length === 0 ? (
          <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            Nenhuma campanha ainda.
          </p>
        ) : (
          <ul className="space-y-2">
            {campaigns.data!.map((c) => {
              const pct = c.total ? Math.round((c.sent / c.total) * 100) : 0;
              return (
                <li key={c.id} className="rounded-lg border border-border bg-card p-3 shadow-card">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="flex items-center gap-2 font-medium">
                        <Megaphone className="size-4 text-muted-foreground" />
                        {c.name}
                        <Badge variant={statusVariant(c.status)}>{CAMPAIGN_STATUS_LABELS[c.status]}</Badge>
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {c.templateName} · {c.sent}/{c.total} enviados{c.failed ? ` · ${c.failed} falhas` : ''}
                        {c.scheduledFor ? ` · agendada p/ ${formatDateTime(c.scheduledFor)}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Button variant="outline" size="sm" onClick={() => setDetail(c)}>
                        <Users className="size-4" /> Ver leads
                      </Button>
                      {(c.status === 'ENVIANDO' || c.status === 'AGENDADA') && (
                        <Button variant="ghost" size="sm" onClick={() => cancel.mutate(c.id, { onError: (e) => setError(msg(e)) })}>
                          Cancelar
                        </Button>
                      )}
                      {(c.status === 'CONCLUIDA' || c.status === 'CANCELADA' || c.status === 'RASCUNHO') && (
                        <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-destructive" title="Excluir"
                          onClick={() => confirm(`Excluir a campanha "${c.name}"?`) && remove.mutate(c.id, { onError: (e) => setError(msg(e)) })}>
                          <Trash2 className="size-4" />
                        </Button>
                      )}
                    </div>
                  </div>
                  {c.total > 0 && (
                    <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-muted">
                      <span className="block h-full rounded-full bg-accent/50" style={{ width: `${pct}%` }} />
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <TemplatesManager onError={setError} />

      {composing && <CampaignComposer onClose={() => setComposing(false)} onError={setError} />}
      {detail && <CampaignDetail campaign={detail} onClose={() => setDetail(null)} />}
    </div>
  );
}

/* --------------------------- Detalhe da campanha --------------------------- */

const RECIPIENT_STATUS: Record<CampaignRecipient['status'], { label: string; cls: string }> = {
  PENDENTE: { label: 'Na fila', cls: 'text-muted-foreground' },
  PROCESSANDO: { label: 'Enviando', cls: 'text-muted-foreground' },
  ENVIADO: { label: 'Enviado', cls: 'text-foreground' },
  FALHOU: { label: 'Falhou', cls: 'text-destructive' },
};

function CampaignDetail({ campaign, onClose }: { campaign: Campaign; onClose: () => void }) {
  const { data: recipients = [], isLoading } = useCampaignRecipients(campaign.id);
  const responded = recipients.filter((r) => r.responded).length;

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Megaphone className="size-4 text-muted-foreground" /> {campaign.name}
          </DialogTitle>
        </DialogHeader>

        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span>{campaign.templateName}</span>
          <span>{campaign.sent}/{campaign.total} enviados</span>
          {campaign.failed > 0 && <span className="text-destructive">{campaign.failed} falhas</span>}
          <span className="text-accent">{responded} responderam</span>
        </div>

        <div className="max-h-[55vh] overflow-y-auto rounded-lg border border-border">
          {isLoading ? (
            <p className="p-4 text-center text-sm text-muted-foreground">Carregando…</p>
          ) : recipients.length === 0 ? (
            <p className="p-4 text-center text-sm text-muted-foreground">Sem destinatários.</p>
          ) : (
            <ul className="divide-y divide-border">
              {recipients.map((r) => {
                const st = RECIPIENT_STATUS[r.status];
                return (
                  <li key={r.leadId} className="flex items-center justify-between gap-3 px-3 py-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-foreground">{r.leadName}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {r.brokerName ?? 'Sem corretor'}
                        {r.error ? ` · ${r.error}` : ''}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {r.responded ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-accent/15 px-2 py-0.5 text-xs font-medium text-accent">
                          <Check className="size-3" /> Respondeu
                        </span>
                      ) : (
                        <span className={cn('text-xs font-medium', st.cls)}>{st.label}</span>
                      )}
                      <Link
                        href={`/kanban?lead=${r.leadId}`}
                        title="Abrir conversa"
                        className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                      >
                        <MessageSquare className="size-4" />
                      </Link>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/* --------------------------- Templates --------------------------- */

function TemplatesManager({ onError }: { onError: (m: string | null) => void }) {
  const { data: templates = [], isLoading } = useCampaignTemplates();
  const { create, update, remove, sync } = useTemplateMutations();
  const [name, setName] = useState('');
  const [preview, setPreview] = useState('');
  const [syncMsg, setSyncMsg] = useState<string | null>(null);

  function add(e: React.FormEvent) {
    e.preventDefault();
    onError(null);
    create.mutate(
      { name: name.trim(), preview: preview.trim(), paramSources: tokensFrom(preview) },
      { onSuccess: () => { setName(''); setPreview(''); }, onError: (er) => onError(msg(er)) },
    );
  }

  function runSync() {
    onError(null);
    setSyncMsg(null);
    sync.mutate(undefined, {
      onSuccess: (r) => setSyncMsg(`${r.total} aprovado(s) na Meta · ${r.imported} novo(s), ${r.updated} atualizado(s).`),
      onError: (er) => onError(msg(er)),
    });
  }

  return (
    <section className="space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-lg font-medium tracking-tight">Templates aprovados</h3>
          <p className="text-sm text-muted-foreground">
            Sincronize com a Meta para trazer os templates aprovados automaticamente — ou cadastre manualmente. Variáveis: <code className="text-xs">{'{{lead_first_name}}'}</code>, <code className="text-xs">{'{{broker_first_name}}'}</code>, <code className="text-xs">{'{{lead_interest}}'}</code>.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={runSync} disabled={sync.isPending} className="shrink-0">
          <RefreshCw className={cn('size-4', sync.isPending && 'animate-spin')} />
          {sync.isPending ? 'Sincronizando…' : 'Sincronizar com a Meta'}
        </Button>
      </div>

      {syncMsg && <p className="text-xs font-medium text-accent">{syncMsg}</p>}

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Carregando…</p>
      ) : (
        <ul className="space-y-2">
          {templates.map((t) => (
            <li key={t.id} className={cn('rounded-lg border border-border bg-card p-3 shadow-card', !t.active && 'opacity-60')}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="flex items-center gap-2 font-mono text-sm">
                    {t.name}
                    {t.headerFormat && (
                      <Badge variant={t.headerMediaUrl ? 'outline' : 'alert'} className="gap-1 font-sans">
                        <ImageIcon className="size-3" /> {t.headerFormat === 'IMAGE' ? 'imagem' : t.headerFormat.toLowerCase()}
                      </Badge>
                    )}
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">{t.preview}</p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <Button variant="ghost" size="sm" onClick={() => update.mutate({ id: t.id, patch: { active: !t.active } }, { onError: (e) => onError(msg(e)) })}>
                    {t.active ? 'Ativo' : 'Inativo'}
                  </Button>
                  <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-destructive" title="Excluir"
                    onClick={() => confirm(`Excluir o template "${t.name}"?`) && remove.mutate(t.id, { onError: (e) => onError(msg(e)) })}>
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              </div>
              {t.headerFormat && <HeaderMediaEditor template={t} onError={onError} />}
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={add} className="space-y-2 rounded-lg border border-border bg-muted/30 p-3">
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nome do template (ex.: norden_lancamento)" maxLength={80} />
        <textarea
          value={preview}
          onChange={(e) => setPreview(e.target.value)}
          rows={2}
          placeholder="Texto do template, ex.: Olá {{lead_first_name}}, temos um lançamento em Jurerê…"
          className="w-full resize-none rounded-md border border-input bg-card px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        <div className="flex justify-end">
          <Button type="submit" size="sm" disabled={!name.trim() || !preview.trim() || create.isPending}>
            <Plus className="size-4" /> Adicionar template
          </Button>
        </div>
      </form>
    </section>
  );
}

/** Configura a URL pública da mídia do cabeçalho de um template (ex.: imagem do Aura). */
function HeaderMediaEditor({ template, onError }: { template: CampaignTemplate; onError: (m: string | null) => void }) {
  const { update } = useTemplateMutations();
  const [url, setUrl] = useState(template.headerMediaUrl ?? '');
  const [editing, setEditing] = useState(!template.headerMediaUrl);

  function save() {
    onError(null);
    update.mutate(
      { id: template.id, patch: { headerMediaUrl: url.trim() } },
      { onSuccess: () => setEditing(false), onError: (e) => onError(msg(e)) },
    );
  }

  if (!editing && template.headerMediaUrl) {
    return (
      <div className="mt-2 flex items-center gap-3 rounded-md border border-border bg-muted/30 p-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={template.headerMediaUrl} alt="Cabeçalho" className="size-12 shrink-0 rounded object-cover" />
        <p className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{template.headerMediaUrl}</p>
        <Button variant="ghost" size="sm" onClick={() => setEditing(true)}>Trocar</Button>
      </div>
    );
  }

  return (
    <div className="mt-2 space-y-2 rounded-md border border-border bg-muted/30 p-2">
      {!template.headerMediaUrl && (
        <p className="flex items-center gap-1.5 text-xs font-medium text-destructive">
          <AlertTriangle className="size-3.5" /> Falta a imagem do cabeçalho — sem ela a campanha não pode ser disparada.
        </p>
      )}
      <div className="flex items-center gap-2">
        <Input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://materiais.nordenimoveis.com.br/aura/aura-fachada.jpg"
          className="h-9 text-sm"
        />
        <Button size="sm" onClick={save} disabled={!url.trim() || update.isPending} className="shrink-0">Salvar</Button>
        {template.headerMediaUrl && (
          <Button variant="ghost" size="sm" onClick={() => { setUrl(template.headerMediaUrl ?? ''); setEditing(false); }} className="shrink-0">
            Cancelar
          </Button>
        )}
      </div>
      <p className="text-xs text-muted-foreground">URL pública (acessível sem login) da imagem que vai no topo do template.</p>
    </div>
  );
}

/* --------------------------- Composer --------------------------- */

function CampaignComposer({ onClose, onError }: { onClose: () => void; onError: (m: string | null) => void }) {
  const { data: templates = [] } = useCampaignTemplates();
  const activeTemplates = templates.filter((t) => t.active);
  const shells = useCampaignShells().data ?? [];
  const stages = useStages().data ?? [];
  const { create, launch } = useCampaignMutations();

  const [mode, setMode] = useState<'personalizada' | 'pronto'>('personalizada');
  const [name, setName] = useState('');
  const [templateId, setTemplateId] = useState('');
  // Modo personalizado:
  const [shellName, setShellName] = useState('norden_campanha_cta');
  const [message, setMessage] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [temps, setTemps] = useState<string[]>([]);
  const [stageKeys, setStageKeys] = useState<string[]>([]);
  const [sources, setSources] = useState<string[]>([]);
  const [campaignNames, setCampaignNames] = useState<string[]>([]);
  const [includeOld, setIncludeOld] = useState(false);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [limitStr, setLimitStr] = useState('');
  const [order, setOrder] = useState<'oldest' | 'newest'>('oldest');
  const [skipSent, setSkipSent] = useState(false);
  const [when, setWhen] = useState<'agora' | 'agendar'>('agora');
  const [scheduledFor, setScheduledFor] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const { data: leadCampaigns = [] } = useQuery({ queryKey: ['lead-campaigns'], queryFn: getLeadCampaigns });

  const filters: CampaignFilters = useMemo(() => {
    const templateName = mode === 'personalizada' ? shellName : activeTemplates.find((t) => t.id === templateId)?.name;
    const lim = Number(limitStr);
    return {
      temperatures: temps,
      stages: stageKeys,
      sources,
      campaigns: campaignNames,
      includeOld,
      convertedFrom: fromDate || undefined,
      convertedTo: toDate || undefined,
      skipTemplateName: skipSent && templateName ? templateName : undefined,
      limit: Number.isFinite(lim) && lim > 0 ? lim : undefined,
      order,
    };
  }, [temps, stageKeys, sources, campaignNames, includeOld, fromDate, toDate, skipSent, limitStr, order, mode, shellName, templateId, activeTemplates]);
  const debFilters = useDebouncedValue(filters, 400);
  const audience = useQuery({ queryKey: ['audience', debFilters], queryFn: () => previewAudience(debFilters) });
  const template = activeTemplates.find((t) => t.id === templateId);
  const shell = shells.find((s) => s.name === shellName);
  const anyShellAvailable = shells.some((s) => s.available);

  const toggle = (arr: string[], v: string, set: (a: string[]) => void) =>
    set(arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);

  async function submit() {
    onError(null);
    if (!name.trim()) return;
    setSubmitting(true);
    try {
      const payload =
        mode === 'personalizada'
          ? { name: name.trim(), templateId: shell?.templateId ?? '', filters, message: message.trim(), imageUrl: imageUrl.trim() || undefined }
          : { name: name.trim(), templateId, filters };
      const campaign = await create.mutateAsync(payload);
      const iso = when === 'agendar' && scheduledFor ? new Date(scheduledFor).toISOString() : null;
      await launch.mutateAsync({ id: campaign.id, scheduledFor: iso });
      onClose();
    } catch (e) {
      onError(msg(e));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Nova campanha</DialogTitle>
        </DialogHeader>

        <div className="max-h-[70vh] space-y-4 overflow-y-auto pr-1">
          {/* Tipo de campanha */}
          <div className="flex gap-2 text-sm">
            <button type="button" onClick={() => setMode('personalizada')} className={cn('flex-1 rounded-md border px-3 py-2', mode === 'personalizada' ? 'border-accent/50 bg-accent/[0.08] font-medium' : 'border-border text-muted-foreground')}>
              Mensagem personalizada
            </button>
            <button type="button" onClick={() => setMode('pronto')} className={cn('flex-1 rounded-md border px-3 py-2', mode === 'pronto' ? 'border-accent/50 bg-accent/[0.08] font-medium' : 'border-border text-muted-foreground')}>
              Template pronto
            </button>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="c-name">Nome da campanha</Label>
            <Input id="c-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="ex.: SKY · Lançamento" />
          </div>

          {mode === 'personalizada' ? (
            <PersonalizedFields
              shells={shells}
              shellName={shellName}
              setShellName={setShellName}
              message={message}
              setMessage={setMessage}
              imageUrl={imageUrl}
              setImageUrl={setImageUrl}
              anyShellAvailable={anyShellAvailable}
            />
          ) : (
            <div className="space-y-1.5">
              <Label htmlFor="c-tpl">Template</Label>
              <select
                id="c-tpl"
                value={templateId}
                onChange={(e) => setTemplateId(e.target.value)}
                className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="">Escolha um template…</option>
                {activeTemplates.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
              {activeTemplates.length === 0 && (
                <p className="text-xs text-muted-foreground">Nenhum template ativo — cadastre um em “Templates aprovados”.</p>
              )}
              {template && (
                <div className="overflow-hidden rounded-md bg-muted/50">
                  {template.headerMediaUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={template.headerMediaUrl} alt="Cabeçalho do template" className="max-h-40 w-full object-cover" />
                  )}
                  <p className="p-2.5 text-sm">{template.preview}</p>
                </div>
              )}
              {template?.headerFormat && !template.headerMediaUrl && (
                <p className="flex items-center gap-1.5 text-xs font-medium text-destructive">
                  <AlertTriangle className="size-3.5" /> Este template tem cabeçalho de imagem, mas nenhuma imagem foi configurada. Defina em “Templates aprovados” antes de disparar.
                </p>
              )}
            </div>
          )}

          {/* Público */}
          <div className="space-y-2">
            <Label>Público</Label>
            <FilterChips label="Temperatura" values={TEMPERATURES} selected={temps} onToggle={(v) => toggle(temps, v, setTemps)} labelOf={(v) => TEMPERATURE_LABELS[v as keyof typeof TEMPERATURE_LABELS]} dotOf={(v) => TEMP_DOT[v as keyof typeof TEMP_DOT]} />
            <FilterChips label="Etapa" values={stages.map((s) => s.key)} selected={stageKeys} onToggle={(v) => toggle(stageKeys, v, setStageKeys)} labelOf={(v) => stages.find((s) => s.key === v)?.label ?? v} />
            <FilterChips label="Origem" values={SOURCES} selected={sources} onToggle={(v) => toggle(sources, v, setSources)} labelOf={(v) => SOURCE_LABELS[v as Source]} />
            {leadCampaigns.length > 0 && (
              <FilterChips
                label="Campanha / origem"
                values={leadCampaigns.map((c) => c.campaign)}
                selected={campaignNames}
                onToggle={(v) => toggle(campaignNames, v, setCampaignNames)}
                labelOf={(v) => {
                  const n = leadCampaigns.find((c) => c.campaign === v)?.total;
                  return n != null ? `${v} (${n})` : v;
                }}
              />
            )}
            <label className="flex items-center gap-2 pt-1 text-sm">
              <input type="checkbox" checked={includeOld} onChange={(e) => setIncludeOld(e.target.checked)} className="size-4" />
              Incluir Base Antiga
            </label>

            {/* Período de entrada */}
            <div className="flex flex-wrap items-end gap-3 pt-1">
              <div>
                <Label className="text-xs text-muted-foreground">Entraram de</Label>
                <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="mt-1 block h-9 rounded-md border border-input bg-card px-2.5 text-sm" />
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">até</Label>
                <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="mt-1 block h-9 rounded-md border border-input bg-card px-2.5 text-sm" />
              </div>
              {(fromDate || toDate) && (
                <button type="button" onClick={() => { setFromDate(''); setToDate(''); }} className="h-9 text-xs text-muted-foreground underline-offset-2 hover:underline">limpar datas</button>
              )}
            </div>

            {/* Lote: teto + ordem + pular enviados */}
            <div className="flex flex-wrap items-end gap-3 pt-1">
              <div>
                <Label className="text-xs text-muted-foreground">Enviar no máximo</Label>
                <input type="number" min={1} inputMode="numeric" placeholder="todos" value={limitStr} onChange={(e) => setLimitStr(e.target.value)} className="mt-1 block h-9 w-28 rounded-md border border-input bg-card px-2.5 text-sm" />
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">Começar pelos</Label>
                <select value={order} onChange={(e) => setOrder(e.target.value as 'oldest' | 'newest')} className="mt-1 block h-9 rounded-md border border-input bg-card px-2.5 text-sm">
                  <option value="oldest">mais antigos</option>
                  <option value="newest">mais novos</option>
                </select>
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={skipSent} onChange={(e) => setSkipSent(e.target.checked)} className="size-4" />
              Pular quem já recebeu (ou está na fila d)este modelo
            </label>

            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-md border border-border bg-muted/40 px-3 py-2 text-sm">
              <Users className="size-4 text-muted-foreground" />
              <span><span className="font-medium">{audience.data?.count ?? '—'}</span> leads no público</span>
              {filters.limit != null && (audience.data?.count ?? 0) > filters.limit && (
                <span className="text-muted-foreground">· enviará para <span className="font-medium text-foreground">{filters.limit}</span> (lote)</span>
              )}
              {audience.isFetching && <span className="text-xs text-muted-foreground">atualizando…</span>}
            </div>
          </div>

          {/* Quando */}
          <div className="space-y-2">
            <Label>Envio</Label>
            <div className="flex gap-2 text-sm">
              <button type="button" onClick={() => setWhen('agora')} className={cn('flex-1 rounded-md border px-3 py-2', when === 'agora' ? 'border-accent/50 bg-accent/[0.08]' : 'border-border')}>
                <Send className="mr-1 inline size-4" /> Enviar agora
              </button>
              <button type="button" onClick={() => setWhen('agendar')} className={cn('flex-1 rounded-md border px-3 py-2', when === 'agendar' ? 'border-accent/50 bg-accent/[0.08]' : 'border-border')}>
                <Clock className="mr-1 inline size-4" /> Agendar
              </button>
            </div>
            {when === 'agendar' && (
              <input
                type="datetime-local"
                value={scheduledFor}
                onChange={(e) => setScheduledFor(e.target.value)}
                className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            )}
            <p className="text-xs text-muted-foreground">
              Só templates aprovados; o público é congelado agora. O envio respeita o horário comercial.
            </p>
          </div>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button
            onClick={submit}
            disabled={
              submitting ||
              !name.trim() ||
              (audience.data?.count ?? 0) === 0 ||
              (mode === 'personalizada'
                ? !shell?.available || !shell?.templateId || !message.trim() || (shell?.image && !imageUrl.trim())
                : !templateId || Boolean(template?.headerFormat && !template.headerMediaUrl))
            }
          >
            {submitting ? 'Criando…' : when === 'agendar' ? 'Agendar campanha' : 'Enviar campanha'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Campos do modo "mensagem personalizada": botões + mensagem + imagem + preview. */
function PersonalizedFields({
  shells,
  shellName,
  setShellName,
  message,
  setMessage,
  imageUrl,
  setImageUrl,
  anyShellAvailable,
}: {
  shells: CampaignShell[];
  shellName: string;
  setShellName: (n: string) => void;
  message: string;
  setMessage: (m: string) => void;
  imageUrl: string;
  setImageUrl: (u: string) => void;
  anyShellAvailable: boolean;
}) {
  const shell = shells.find((s) => s.name === shellName);

  if (shells.length > 0 && !anyShellAvailable) {
    return (
      <div className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
        <p className="flex items-center gap-1.5 font-medium">
          <AlertTriangle className="size-4" /> Modelos de campanha personalizada ainda não disponíveis.
        </p>
        <p className="mt-1 text-xs text-destructive/90">
          É preciso aprovar os modelos na Meta e clicar em “Sincronizar com a Meta” aqui embaixo. Enquanto isso, use “Template pronto”.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Botões */}
      <div className="space-y-1.5">
        <Label>Botões</Label>
        <div className="flex flex-col gap-1.5">
          {shells.map((s) => (
            <button
              key={s.name}
              type="button"
              disabled={!s.available}
              onClick={() => setShellName(s.name)}
              className={cn(
                'rounded-md border px-3 py-2 text-left text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50',
                shellName === s.name ? 'border-accent/50 bg-accent/[0.08] font-medium' : 'border-border hover:bg-muted',
              )}
            >
              {s.label}
              {!s.available && <span className="ml-2 text-xs text-muted-foreground">(não aprovado)</span>}
            </button>
          ))}
        </div>
      </div>

      {/* Mensagem */}
      <div className="space-y-1.5">
        <Label htmlFor="c-msg">Mensagem</Label>
        <textarea
          id="c-msg"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          rows={3}
          maxLength={600}
          placeholder="Escreva a mensagem do empreendimento, ex.: Acaba de ser lançado o SKY, na Agronômica — alto padrão com vista para a baía. Posso te enviar o material completo?"
          className="w-full resize-none rounded-md border border-input bg-card px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        <p className="text-right text-[11px] text-muted-foreground">{message.length}/600</p>
      </div>

      {/* Imagem — só nos modelos COM imagem. */}
      {shell?.image && (
        <div className="space-y-1.5">
          <Label htmlFor="c-img">Imagem (URL pública)</Label>
          <Input
            id="c-img"
            value={imageUrl}
            onChange={(e) => setImageUrl(e.target.value)}
            placeholder="https://materiais.nordenimoveis.com.br/sky/img/aerea.jpg"
          />
        </div>
      )}

      {/* Preview estilo WhatsApp */}
      <div className="space-y-1.5">
        <Label>Prévia</Label>
        <div className="overflow-hidden rounded-lg border border-border bg-muted/40">
          {imageUrl.trim() && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={imageUrl.trim()} alt="Imagem da campanha" className="max-h-44 w-full object-cover" />
          )}
          <div className="p-3">
            <p className="whitespace-pre-line text-sm text-foreground">
              {`Olá, [cliente]! ${message.trim() || 'sua mensagem aqui…'}\n\nNorden Imóveis · Jurerê Internacional e região`}
            </p>
            {shell && shell.buttons.length > 0 && (
              <div className="mt-2 flex flex-col gap-1 border-t border-border pt-2">
                {shell.buttons.map((b) => (
                  <span key={b} className="text-center text-sm font-medium text-accent">{b}</span>
                ))}
              </div>
            )}
          </div>
        </div>
        <p className="text-[11px] text-muted-foreground">
          [cliente] vira o primeiro nome de cada lead no envio. Os botões já estão aprovados no modelo.
        </p>
      </div>
    </div>
  );
}

function FilterChips({
  label,
  values,
  selected,
  onToggle,
  labelOf,
  dotOf,
}: {
  label: string;
  values: string[];
  selected: string[];
  onToggle: (v: string) => void;
  labelOf: (v: string) => string;
  dotOf?: (v: string) => string;
}) {
  return (
    <div>
      <p className="mb-1 text-xs text-muted-foreground">{label}</p>
      <div className="flex flex-wrap gap-1.5">
        {values.map((v) => {
          const active = selected.includes(v);
          return (
            <button
              key={v}
              type="button"
              onClick={() => onToggle(v)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors',
                active ? 'border-foreground/20 bg-foreground/[0.06] text-foreground' : 'border-border text-muted-foreground hover:bg-muted',
              )}
            >
              {dotOf && <span className={cn('size-2 rounded-full', dotOf(v))} />}
              {labelOf(v)}
            </button>
          );
        })}
      </div>
    </div>
  );
}
