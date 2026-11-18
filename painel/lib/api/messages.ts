'use client';

import { apiFetch } from './client';
import type { ChatMessage, LeadTemplate, MessagesPage } from '@/lib/types';

/** Histórico do chat. `before` = id da mensagem mais antiga já carregada. */
export function getMessages(leadId: string, before?: number): Promise<MessagesPage> {
  const qs = before ? `?before=${before}` : '';
  return apiFetch<MessagesPage>(`leads/${leadId}/messages${qs}`);
}

/** Texto livre (só dentro da janela de 24h; fora disso a API responde 409). */
export function sendMessage(leadId: string, content: string): Promise<ChatMessage> {
  return apiFetch<ChatMessage>(`leads/${leadId}/messages`, {
    method: 'POST',
    body: JSON.stringify({ content }),
  });
}

/** Envia anexos (imagens, PDF, planilha…) com legenda opcional. Só dentro da janela de 24h. */
export function sendAttachments(leadId: string, files: File[], caption?: string): Promise<ChatMessage> {
  const form = new FormData();
  for (const f of files) form.append('attachments[]', f, f.name);
  if (caption && caption.trim()) form.append('content', caption.trim());
  return apiFetch<ChatMessage>(`leads/${leadId}/attachments`, { method: 'POST', body: form });
}

/** Nota interna (o cliente não vê). */
export function sendNote(leadId: string, content: string): Promise<ChatMessage> {
  return apiFetch<ChatMessage>(`leads/${leadId}/notes`, {
    method: 'POST',
    body: JSON.stringify({ content }),
  });
}

/** Templates aprovados, já preenchidos para o lead. */
export function getTemplates(leadId: string): Promise<LeadTemplate[]> {
  return apiFetch<LeadTemplate[]>(`leads/${leadId}/templates`);
}

/** Envia um template aprovado (funciona fora da janela de 24h). */
export function sendTemplate(leadId: string, step: number): Promise<unknown> {
  return apiFetch(`leads/${leadId}/template`, {
    method: 'POST',
    body: JSON.stringify({ step }),
  });
}

export interface ReengageVariant {
  variant: string;
  label: string;
  template: string;
  /** Corpo do template com {{1}} cliente, {{2}} corretor, {{3}} assunto. */
  body: string;
  /** Variação "mensagem livre": o {{3}} é a frase inteira (campo maior). */
  free?: boolean;
}

/** Catálogo das variações de retomada (rótulo + corpo para o preview). */
export function getReengageVariants(): Promise<ReengageVariant[]> {
  return apiFetch<ReengageVariant[]>('reengage/variants');
}

/** Retomada de contato (fora das 24h): variação de template + assunto digitado. */
export function reengage(leadId: string, subject: string, variant: string): Promise<unknown> {
  return apiFetch(`leads/${leadId}/reengage`, {
    method: 'POST',
    body: JSON.stringify({ subject, variant }),
  });
}
