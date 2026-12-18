'use client';

import { useQuery } from '@tanstack/react-query';
import { getOriginReport, getReport } from '@/lib/api/reports';

export function useReport(days: number, enabled = true) {
  return useQuery({ queryKey: ['report', days], queryFn: () => getReport(days), enabled });
}

export function useOriginReport(days: number, enabled = true) {
  return useQuery({ queryKey: ['report-origin', days], queryFn: () => getOriginReport(days), enabled });
}
