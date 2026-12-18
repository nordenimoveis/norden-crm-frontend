'use client';

import { apiFetch } from './client';
import type { LeadCampaign, LeadDetail, LeadInterest, LeadSummary, Temperature } from '@/lib/types';

/** Campanhas de origem do Meta Ads, com contagem de leads (listas por campanha). */
export function getLeadCampaigns(): Promise<LeadCampaign[]> {
  return apiFetch<LeadCampaign[]>('lead-campaigns');
}

/** Empreendimentos/produtos distintos (de leads.interest) com contagem, para o filtro. */
export function getLeadInterests(): Promise<LeadInterest[]> {
  return apiFetch<LeadInterest[]>('leads/interests');
}

/** Contador da caixa "Responderam" (base antiga que respondeu, aguardando triagem). */
export function getInboxCount(): Promise<{ count: number }> {
  return apiFetch<{ count: number }>('leads/inbox-count');
}

export interface RespondedCampaign {
  campaignId: string | null;
  campaignName: string | null;
  total: number;
  unread: number;
}

/** Seletor da caixa "Responderam": campanhas com leads que responderam (+ "Sem campanha"). */
export function getRespondedCampaigns(): Promise<RespondedCampaign[]> {
  return apiFetch<RespondedCampaign[]>('leads/responded-campaigns');
}

/** "Trazer para o funil": tira o lead da Base Antiga e atribui corretor (roleta). */
export function promoteLead(id: string): Promise<LeadSummary> {
  return apiFetch<LeadSummary>(`leads/${id}/promote`, { method: 'POST', body: JSON.stringify({}) });
}

/** "Criar negócio": traz o lead para o funil (coluna Novo Lead), mantendo o dono. */
export function createDeal(id: string, startCadence = false): Promise<LeadSummary> {
  return apiFetch<LeadSummary>(`leads/${id}/create-deal`, { method: 'POST', body: JSON.stringify({ startCadence }) });
}

/** "Sem interesse": descarta da caixa marcando como Perdido com motivo. */
export function discardLead(id: string, lossReasonId: string): Promise<LeadSummary> {
  return apiFetch<LeadSummary>(`leads/${id}/discard`, { method: 'POST', body: JSON.stringify({ lossReasonId }) });
}

/** "Acompanhando": sai de Novos sem desfecho. */
export function followLead(id: string): Promise<LeadSummary> {
  return apiFetch<LeadSummary>(`leads/${id}/follow`, { method: 'POST', body: JSON.stringify({}) });
}

export type InboxStatus = 'NOVO' | 'ACOMPANHANDO' | 'SEM_INTERESSE' | 'QUALIFICADO';

/** Resumo por estado de triagem dentro do filtro de campanha atual. */
export function getInboxStatusSummary(f: { respondingCampaignId?: string | null; respondingCampaign?: 'none' | null }): Promise<Record<InboxStatus, number>> {
  const p = new URLSearchParams();
  if (f.respondingCampaignId) p.set('respondingCampaignId', f.respondingCampaignId);
  if (f.respondingCampaign) p.set('respondingCampaign', f.respondingCampaign);
  const s = p.toString();
  return apiFetch<Record<InboxStatus, number>>(`leads/inbox-status-summary${s ? `?${s}` : ''}`);
}

/** Marca a conversa como lida (controle persistente de não lido). */
export function markLeadRead(id: string): Promise<{ ok: boolean }> {
  return apiFetch<{ ok: boolean }>(`leads/${id}/read`, { method: 'POST', body: JSON.stringify({}) });
}

export interface LeadFilters {
  q?: string;
  temperature?: Temperature | null;
  brokerId?: string | null;
  source?: string | null;
  /** Campanha de origem do Meta Ads. */
  campaign?: string | null;
  /** Etiqueta (ex.: "Proprietário", "Base Antiga"). */
  tag?: string | null;
  /** Empreendimento/produto de interesse. */
  interest?: string | null;
  /** Motivo de perda (na etapa Perdido). */
  lossReasonId?: string | null;
  /** Só leads que já responderam. */
  responded?: boolean;
  /** Filtra pela campanha que a resposta está respondendo (caixa por campanha). */
  respondingCampaignId?: string | null;
  /** 'none' = respostas diretas (sem campanha). */
  respondingCampaign?: 'none' | null;
  /** Estado de triagem na caixa "Responderam". */
  inboxStatus?: InboxStatus | null;
  /** Inclui a Base Antiga (fora do Kanban por padrão). */
  includeOld?: boolean;
  limit?: number;
}

/** Monta a query string dos filtros de /leads (só o que estiver preenchido). */
export function buildLeadQuery(f: LeadFilters): string {
  const p = new URLSearchParams();
  if (f.q?.trim()) p.set('q', f.q.trim());
  if (f.temperature) p.set('temperature', f.temperature);
  if (f.brokerId) p.set('brokerId', f.brokerId);
  if (f.source) p.set('source', f.source);
  if (f.campaign) p.set('campaign', f.campaign);
  if (f.tag) p.set('tag', f.tag);
  if (f.interest) p.set('interest', f.interest);
  if (f.lossReasonId) p.set('lossReasonId', f.lossReasonId);
  if (f.responded) p.set('responded', 'true');
  if (f.respondingCampaignId) p.set('respondingCampaignId', f.respondingCampaignId);
  if (f.respondingCampaign) p.set('respondingCampaign', f.respondingCampaign);
  if (f.inboxStatus) p.set('inboxStatus', f.inboxStatus);
  if (f.includeOld) p.set('includeOld', 'true');
  if (f.limit) p.set('limit', String(f.limit));
  const s = p.toString();
  return s ? `?${s}` : '';
}

export function getLeads(f: LeadFilters): Promise<LeadSummary[]> {
  return apiFetch<LeadSummary[]>(`leads${buildLeadQuery(f)}`);
}

/** Campos aceitos na edição rápida do lead (PATCH /leads/:id). */
export interface LeadPatch {
  /** Chave da etapa de destino. */
  stage?: string;
  temperature?: Temperature;
  name?: string;
  email?: string;
  interest?: string;
  notes?: string;
  tags?: string[];
  /** Obrigatório ao mover para a etapa de papel LOST (Perdido). */
  lossReasonId?: string | null;
}

export function patchLead(id: string, patch: LeadPatch): Promise<LeadSummary> {
  return apiFetch<LeadSummary>(`leads/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
}

/** Detalhe do lead: dados + régua (cadence) + linha do tempo (events). */
export function getLeadDetail(id: string): Promise<LeadDetail> {
  return apiFetch<LeadDetail>(`leads/${id}`);
}

/** Transferência para outro corretor (só gestores). */
export function transferLead(id: string, brokerId: string): Promise<LeadSummary> {
  return apiFetch<LeadSummary>(`leads/${id}/transfer`, {
    method: 'POST',
    body: JSON.stringify({ brokerId }),
  });
}

/** Aplica a temperatura sugerida pela IA. */
export function acceptAiTemperature(id: string): Promise<LeadSummary> {
  return apiFetch<LeadSummary>(`leads/${id}/accept-ai-temperature`, { method: 'POST' });
}

/** Campos do cadastro manual de um lead (POST /leads). */
export interface NewLead {
  name: string;
  phone?: string;
  email?: string;
  interest?: string;
  notes?: string;
  /** Só gestores; sem isso o lead entra pela roleta. */
  brokerId?: string;
  /** Inicia a régua de boas-vindas (por padrão, não). */
  startCadence?: boolean;
}

export function createLead(input: NewLead): Promise<{ lead: LeadSummary; duplicate: boolean }> {
  return apiFetch(`leads`, { method: 'POST', body: JSON.stringify(input) });
}

/** Uma linha da importação em massa da base antiga. */
export interface ImportRow {
  name: string;
  phone?: string;
  email?: string;
  interest?: string;
  notes?: string;
}

/** Resumo devolvido por POST /leads/import. */
export interface ImportResult {
  total: number;
  created: number;
  duplicate: number;
  errors: { row: number; name: string; message: string }[];
}

/** Importa a base antiga em massa (grava como "Base Antiga", sem roleta/cadência). */
export function importLeads(rows: ImportRow[]): Promise<ImportResult> {
  return apiFetch<ImportResult>(`leads/import`, {
    method: 'POST',
    body: JSON.stringify({ rows }),
  });
}

/** Resumo devolvido por POST /leads/assign-owners (atribuição por "Gerenciado por" do Imobzi). */
export interface AssignOwnersResult {
  manager: string | null;
  brokerName: string | null;
  unmatchedManager: boolean;
  rows: number;
  withEmail: number;
  blankEmail: number;
  matched: number;
  matchedByName: number;
  ambiguousName: number;
  notFound: number;
  alreadySame: number;
  divergent: number;
  assigned: number;
  nameSuggestions: { leadId: string; oldName: string; newName: string }[];
  namesApplied: number;
}

/** Atribui donos a partir da exportação "Gerenciado por" do Imobzi (casando por e-mail). */
export function assignOwnersCsv(
  csv: string,
  opts: { dryRun?: boolean; overwrite?: boolean; applyNames?: boolean } = {},
): Promise<AssignOwnersResult> {
  return apiFetch<AssignOwnersResult>(`leads/assign-owners`, {
    method: 'POST',
    body: JSON.stringify({ csv, dryRun: opts.dryRun, overwrite: opts.overwrite, applyNames: opts.applyNames }),
  });
}
