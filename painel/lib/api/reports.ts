'use client';

import { apiFetch } from './client';
import type { OriginReport, ReportSummary } from '@/lib/types';

export function getReport(days: number): Promise<ReportSummary> {
  return apiFetch<ReportSummary>(`reports/summary?days=${days}`);
}

export function getOriginReport(days: number): Promise<OriginReport> {
  return apiFetch<OriginReport>(`reports/by-origin?days=${days}`);
}
