/**
 * Tipos do domínio, espelhando docs/api.md.
 * Fonte da verdade continua sendo a API; aqui só descrevemos o contrato.
 */

export type Role = 'DONO' | 'ADMIN' | 'CORRETOR';

export const MANAGER_ROLES: Role[] = ['DONO', 'ADMIN'];
export function isManager(role?: Role | null): boolean {
  return !!role && MANAGER_ROLES.includes(role);
}

export type Stage =
  | 'NOVO_LEAD'
  | 'AGUARDANDO_RESPOSTA'
  | 'EM_ATENDIMENTO'
  | 'VISITA_AGENDADA'
  | 'PROPOSTA'
  | 'NEGOCIO_FECHADO'
  | 'LEAD_FRIO';

/** Ordem das colunas do Kanban. */
export const STAGES: Stage[] = [
  'NOVO_LEAD',
  'AGUARDANDO_RESPOSTA',
  'EM_ATENDIMENTO',
  'VISITA_AGENDADA',
  'PROPOSTA',
  'NEGOCIO_FECHADO',
  'LEAD_FRIO',
];

export const STAGE_LABELS: Record<Stage, string> = {
  NOVO_LEAD: 'Novo Lead',
  AGUARDANDO_RESPOSTA: 'Aguardando Resposta',
  EM_ATENDIMENTO: 'Em Atendimento',
  VISITA_AGENDADA: 'Visita Agendada',
  PROPOSTA: 'Proposta',
  NEGOCIO_FECHADO: 'Negócio Fechado',
  LEAD_FRIO: 'Lead Frio',
};

export type Temperature = 'NAO_AVALIADO' | 'FRIO' | 'MORNO' | 'QUENTE';

export const TEMPERATURES: Temperature[] = ['NAO_AVALIADO', 'FRIO', 'MORNO', 'QUENTE'];

export const TEMPERATURE_LABELS: Record<Temperature, string> = {
  NAO_AVALIADO: 'Não avaliado',
  FRIO: 'Frio',
  MORNO: 'Morno',
  QUENTE: 'Quente',
};

export type Source =
  | 'META_ADS'
  | 'INSTAGRAM'
  | 'SITE'
  | 'WHATSAPP_DIRETO'
  | 'BASE_ANTIGA'
  | 'MANUAL';

export const SOURCE_LABELS: Record<Source, string> = {
  META_ADS: 'Meta Ads',
  INSTAGRAM: 'Instagram',
  SITE: 'Site',
  WHATSAPP_DIRETO: 'WhatsApp direto',
  BASE_ANTIGA: 'Base Antiga',
  MANUAL: 'Manual',
};

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  active?: boolean;
  inRotation?: boolean;
  lastAssignedAt?: string | null;
  chatwootAgentId?: number | null;
  chatwootConfigured?: boolean;
}

export interface CampaignTemplate {
  id: string;
  name: string;
  language: string;
  category: string;
  preview: string;
  paramSources: string[];
  /** 'IMAGE' | 'VIDEO' | 'DOCUMENT' se o template tem cabeçalho de mídia; null se não. */
  headerFormat: string | null;
  /** URL pública fixa da mídia do cabeçalho (configurada pelo gestor). */
  headerMediaUrl: string | null;
  active: boolean;
}

export type CampaignStatus = 'RASCUNHO' | 'AGENDADA' | 'ENVIANDO' | 'CONCLUIDA' | 'CANCELADA';

export interface Campaign {
  id: string;
  name: string;
  templateName: string;
  templatePreview: string;
  headerFormat: string | null;
  headerMediaUrl: string | null;
  status: CampaignStatus;
  scheduledFor: string | null;
  total: number;
  sent: number;
  failed: number;
  createdAt: string;
  pending?: number;
}

export interface CampaignRecipient {
  leadId: string;
  leadName: string;
  leadPhone: string | null;
  brokerName: string | null;
  status: 'PENDENTE' | 'PROCESSANDO' | 'ENVIADO' | 'FALHOU';
  error: string | null;
  sentAt: string | null;
  responded: boolean;
}

export interface CampaignFilters {
  stages?: string[];
  temperatures?: string[];
  sources?: string[];
  campaigns?: string[];
  brokerId?: string | null;
  includeOld?: boolean;
  /** Período de entrada (data 'YYYY-MM-DD'). */
  convertedFrom?: string;
  convertedTo?: string;
  /** Pular quem já recebeu/está na fila deste modelo. */
  skipTemplateName?: string;
  /** Teto de destinatários (lote menor). */
  limit?: number;
  /** Ordem ao aplicar o teto. */
  order?: 'oldest' | 'newest';
}

/** Campanha de origem do Meta Ads, com a contagem de leads. */
export interface LeadCampaign {
  campaign: string;
  total: number;
}

/** Empreendimento/produto de interesse, com a contagem de leads. */
export interface LeadInterest {
  interest: string;
  total: number;
}

export type ActivityType = 'LIGACAO' | 'WHATSAPP' | 'REUNIAO' | 'VISITA' | 'TAREFA' | 'PRAZO' | 'EMAIL';

/** Atividade da agenda do corretor, vinculada a um negócio (lead). */
export interface Activity {
  id: string;
  leadId: string;
  leadName?: string;
  type: ActivityType;
  subject: string;
  notes: string | null;
  dueAt: string | null;
  durationMin: number | null;
  done: boolean;
  doneAt: string | null;
  brokerId: string | null;
  brokerName?: string | null;
  createdAt: string;
}

/** Item unificado da agenda (atividade manual OU ligação da régua). */
export interface AgendaItem {
  source: 'activity' | 'task';
  id: string;
  leadId: string;
  leadName: string;
  type: ActivityType;
  subject: string;
  dueAt: string | null;
  done: boolean;
  doneAt: string | null;
  outcome: string | null;
  automatic: boolean;
  brokerName: string | null;
}

/** Empreendimento do catálogo (vocabulário gerenciável). */
export interface Product {
  id: string;
  name: string;
  aliases: string[];
  active: boolean;
  position: number;
}

export const CAMPAIGN_STATUS_LABELS: Record<CampaignStatus, string> = {
  RASCUNHO: 'Rascunho',
  AGENDADA: 'Agendada',
  ENVIANDO: 'Enviando',
  CONCLUIDA: 'Concluída',
  CANCELADA: 'Cancelada',
};

export interface ReportSummary {
  periodDays: number;
  byStage: { stage: string; total: number }[];
  bySource: { source: string; total: number }[];
  byBroker: { brokerId: string; broker: string; total: number; responded: number; closed: number }[];
  byTemperature: { temperature: Temperature; total: number }[];
  cadence: { status: string; total: number }[];
}

/** Relatório por origem (inclui a Base Antiga do Imobzi). */
export interface OriginReport {
  periodDays: number;
  totals: { leads: number; origins: number; withDeal: number; totalValue: number };
  byOrigin: { origin: string; total: number; withDeal: number; value: number; lastAt: string | null }[];
  monthly: { month: string; origin: string; total: number }[];
  byEmpreendimento: { name: string; total: number; value: number }[];
}

export interface LeadSummary {
  id: string;
  name: string;
  /** Chave da etapa no funil (definida em pipeline_stages). */
  stage: string;
  temperature: Temperature;
  source: Source;
  brokerId: string | null;
  brokerName?: string | null;
  phone?: string | null;
  interest?: string | null;
  email?: string | null;
  tags: string[];
  campaign?: string | null;
  /** Campanha que a última resposta está respondendo (caixa por campanha). */
  lastCampaignId?: string | null;
  lastCampaignName?: string | null;
  inFunnel?: boolean;
  /** Estado de triagem na caixa "Responderam". */
  inboxStatus?: 'NOVO' | 'ACOMPANHANDO' | 'SEM_INTERESSE' | 'QUALIFICADO' | null;
  notes?: string | null;
  hasConversation?: boolean;
  lastInboundAt?: string | null;
  lastReadAt?: string | null;
  aiSummary?: string | null;
  aiSuggestedTemperature?: Temperature | null;
  aiUpdatedAt?: string | null;
  lostReasonId?: string | null;
  lostAt?: string | null;
  /** Data de conversão/entrada (ex.: created_at do Imobzi). Cai para createdAt quando vazia. */
  convertedAt?: string | null;
  /** Valor do negócio associado (em reais), quando vindo de um negócio do Imobzi. */
  dealValue?: number | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface CadenceStep {
  step: number;
  status: string;
  scheduledFor: string | null;
  sentAt: string | null;
  lastError: string | null;
}

export interface TimelineEvent {
  id: string;
  type: string;
  payload: Record<string, unknown>;
  createdAt: string;
}

export interface LeadDetail {
  lead: LeadSummary;
  cadence: CadenceStep[];
  events: TimelineEvent[];
}

/** Etiqueta que marca a base antiga do Imobzi (fora do Kanban por padrão). */
export const BASE_ANTIGA_TAG = 'Base Antiga';

export interface Broker {
  id: string;
  name: string;
}

/** Papéis de sistema das etapas (carregam comportamento; chave fixa). */
export type StageRole = 'NEW' | 'AWAITING' | 'ACTIVE' | 'WON' | 'COLD' | 'LOST' | null;

export interface PipelineStage {
  id: string;
  key: string;
  label: string;
  position: number;
  systemRole: StageRole;
  isSystem: boolean;
}

export interface LossReason {
  id: string;
  label: string;
  position: number;
  active: boolean;
}

export type MessageDirection = 'in' | 'out' | 'system';

export interface ChatAttachment {
  id: number;
  type?: string | null;
  url?: string | null;
  thumb?: string | null;
}

export interface ChatMessage {
  id: number;
  direction: MessageDirection;
  private: boolean;
  text: string;
  at: string;
  senderName?: string | null;
  status?: string | null;
  attachments?: ChatAttachment[];
}

export interface MessagesPage {
  messages: ChatMessage[];
  canSendFreeText: boolean;
  windowExpiresAt: string | null;
}

export interface QuickReply {
  id: string;
  shortcut: string;
  title: string;
  body: string;
  global: boolean;
}

export interface LeadTemplate {
  step: number;
  name: string;
  preview: string;
}

export type TaskStatus = 'PENDENTE' | 'FEITA' | 'SEM_RESPOSTA' | 'CANCELADA';

/** Tarefa do corretor (hoje: ligação sugerida pela régua quando o cliente não responde). */
export interface LeadTask {
  id: string;
  leadId: string;
  leadName: string;
  leadPhone: string | null;
  leadInterest: string | null;
  brokerId: string | null;
  brokerName: string | null;
  type: string;
  status: TaskStatus;
  title: string;
  dueAt: string;
  note: string | null;
  doneAt: string | null;
  createdAt: string;
}
