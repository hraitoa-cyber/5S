import type { AreaZone, GradeLetter } from '../shared/types';
import type { AnnualNoteKey, AnnualScoreRow } from '../data/annualSummaries';

/**
 * Computes grade letter from percentage score (0–100) matching the official PDF legend:
 * A: 80–100% (ดีมาก)
 * B: 60–80%  (ดี)
 * C: 40–60%  (ต้องทำเพิ่มระดับขึ้นอีก)
 * D: 20–40%  (ยังไม่ดี)
 * E: 0–20%   (ต้องปรับปรุงแก้ไขมาก)
 */
export function computeGradeFromPct(pct: number): GradeLetter {
  if (pct >= 80) return 'A';
  if (pct >= 60) return 'B';
  if (pct >= 40) return 'C';
  if (pct >= 20) return 'D';
  return 'E';
}

export function computeRowAverage(months: Array<number | null>): {
  avgScore: number | null;
  avgPct: number | null;
  monthCount: number;
} {
  const valid = months.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  if (valid.length === 0) {
    return { avgScore: null, avgPct: null, monthCount: 0 };
  }
  const sum = valid.reduce((a, b) => a + b, 0);
  const avgScore = Math.round((sum / valid.length) * 100) / 100;
  const avgPct = Math.round(((sum / valid.length) * 2) * 10) / 10;
  return { avgScore, avgPct, monthCount: valid.length };
}

export interface AnnualOverviewStats {
  deptCount: number;
  avgScore: number;
  avgPct: number;
  highestRow: AnnualScoreRow | null;
  lowestRow: AnnualScoreRow | null;
  gradeCounts: Record<GradeLetter, number>;
  noteCounts: Record<AnnualNoteKey, number>;
  monthlyAverages: Array<{ monthIndex: number; avgScore: number | null; avgPct: number | null; count: number }>;
}

export function computeAnnualOverview(rows: AnnualScoreRow[]): AnnualOverviewStats {
  const gradeCounts: Record<GradeLetter, number> = { A: 0, B: 0, C: 0, D: 0, E: 0 };
  const noteCounts: Record<AnnualNoteKey, number> = { continuous: 0, improving: 0, low: 0 };

  let highestRow: AnnualScoreRow | null = null;
  let lowestRow: AnnualScoreRow | null = null;
  let totalScoreSum = 0;
  let totalPctSum = 0;

  for (const row of rows) {
    const stats = computeRowAverage(row.months);
    const score = stats.avgScore ?? row.printedAvgScore;
    const pct = stats.avgPct ?? row.printedAvgPct;
    totalScoreSum += score;
    totalPctSum += pct;

    const grade = computeGradeFromPct(row.printedAvgPct);
    gradeCounts[grade] += 1;
    noteCounts[row.noteKey] += 1;

    if (!highestRow || row.printedAvgPct > highestRow.printedAvgPct) highestRow = row;
    if (!lowestRow || row.printedAvgPct < lowestRow.printedAvgPct) lowestRow = row;
  }

  const monthlyAverages = Array.from({ length: 12 }, (_, mIdx) => {
    const vals = rows
      .map((r) => r.months[mIdx])
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
    if (vals.length === 0) {
      return { monthIndex: mIdx, avgScore: null, avgPct: null, count: 0 };
    }
    const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
    return {
      monthIndex: mIdx,
      avgScore: Math.round(mean * 100) / 100,
      avgPct: Math.round(mean * 2 * 10) / 10,
      count: vals.length,
    };
  });

  const deptCount = rows.length;
  return {
    deptCount,
    avgScore: deptCount > 0 ? Math.round((totalScoreSum / deptCount) * 100) / 100 : 0,
    avgPct: deptCount > 0 ? Math.round((totalPctSum / deptCount) * 10) / 10 : 0,
    highestRow,
    lowestRow,
    gradeCounts,
    noteCounts,
    monthlyAverages,
  };
}

export type ComparisonStatus = 'improved' | 'declined' | 'unchanged' | 'new';

export interface YearComparisonRow {
  deptCode: string;
  deptLabel: string;
  zone: AreaZone;
  row2025: AnnualScoreRow | null;
  row2026: AnnualScoreRow | null;
  avg2025: number | null;
  avg2026: number | null;
  pct2025: number | null;
  pct2026: number | null;
  deltaScore: number | null; // 2026 - 2025 (out of 50)
  deltaPct: number | null; // 2026 - 2025 (percentage points)
  status: ComparisonStatus;
}

export function compareAnnualYears(
  rows2025: AnnualScoreRow[],
  rows2026: AnnualScoreRow[]
): YearComparisonRow[] {
  const map2025 = new Map(rows2025.map((r) => [r.deptCode, r]));
  const map2026 = new Map(rows2026.map((r) => [r.deptCode, r]));
  const seen = new Set<string>();
  const result: YearComparisonRow[] = [];

  const pushCode = (code: string) => {
    if (seen.has(code)) return;
    seen.add(code);
    const r25 = map2025.get(code) ?? null;
    const r26 = map2026.get(code) ?? null;
    const avg25 = r25 ? r25.printedAvgScore : null;
    const avg26 = r26 ? r26.printedAvgScore : null;
    const pct25 = r25 ? r25.printedAvgPct : null;
    const pct26 = r26 ? r26.printedAvgPct : null;

    let deltaScore: number | null = null;
    let deltaPct: number | null = null;
    let status: ComparisonStatus = 'new';

    if (avg25 !== null && avg26 !== null && pct25 !== null && pct26 !== null) {
      deltaScore = Math.round((avg26 - avg25) * 100) / 100;
      deltaPct = Math.round((pct26 - pct25) * 10) / 10;
      if (deltaPct > 0) status = 'improved';
      else if (deltaPct < 0) status = 'declined';
      else status = 'unchanged';
    }

    result.push({
      deptCode: code,
      deptLabel: r26?.deptLabel ?? r25?.deptLabel ?? code,
      zone: r26?.zone ?? r25?.zone ?? 'C',
      row2025: r25,
      row2026: r26,
      avg2025: avg25,
      avg2026: avg26,
      pct2025: pct25,
      pct2026: pct26,
      deltaScore,
      deltaPct,
      status,
    });
  };

  for (const r of rows2026) pushCode(r.deptCode);
  for (const r of rows2025) pushCode(r.deptCode);

  return result;
}

export interface YearComparisonSummary {
  matchedCount: number;
  newIn2026Count: number;
  improvedCount: number;
  declinedCount: number;
  unchangedCount: number;
  plantAvgPct2025: number;
  plantAvgPct2026: number;
  plantAvgScore2025: number;
  plantAvgScore2026: number;
  plantDeltaPct: number;
  plantDeltaScore: number;
  topGainers: YearComparisonRow[];
  topDecliners: YearComparisonRow[];
}

export function summarizeComparison(rows: YearComparisonRow[]): YearComparisonSummary {
  const matched = rows.filter((r) => r.deltaPct !== null);
  const newIn2026Count = rows.filter((r) => r.status === 'new').length;
  const improvedCount = matched.filter((r) => r.status === 'improved').length;
  const declinedCount = matched.filter((r) => r.status === 'declined').length;
  const unchangedCount = matched.filter((r) => r.status === 'unchanged').length;

  const list25 = rows.filter((r) => r.pct2025 !== null && r.avg2025 !== null);
  const list26 = rows.filter((r) => r.pct2026 !== null && r.avg2026 !== null);

  const plantAvgPct2025 =
    list25.length > 0 ? Math.round((list25.reduce((s, r) => s + r.pct2025!, 0) / list25.length) * 10) / 10 : 0;
  const plantAvgPct2026 =
    list26.length > 0 ? Math.round((list26.reduce((s, r) => s + r.pct2026!, 0) / list26.length) * 10) / 10 : 0;
  const plantAvgScore2025 =
    list25.length > 0 ? Math.round((list25.reduce((s, r) => s + r.avg2025!, 0) / list25.length) * 100) / 100 : 0;
  const plantAvgScore2026 =
    list26.length > 0 ? Math.round((list26.reduce((s, r) => s + r.avg2026!, 0) / list26.length) * 100) / 100 : 0;

  const sortedByDelta = [...matched].sort((a, b) => (b.deltaPct ?? 0) - (a.deltaPct ?? 0));
  const topGainers = sortedByDelta.filter((r) => (r.deltaPct ?? 0) > 0).slice(0, 6);
  const topDecliners = [...matched]
    .sort((a, b) => (a.deltaPct ?? 0) - (b.deltaPct ?? 0))
    .filter((r) => (r.deltaPct ?? 0) < 0)
    .slice(0, 6);

  return {
    matchedCount: matched.length,
    newIn2026Count,
    improvedCount,
    declinedCount,
    unchangedCount,
    plantAvgPct2025,
    plantAvgPct2026,
    plantAvgScore2025,
    plantAvgScore2026,
    plantDeltaPct: Math.round((plantAvgPct2026 - plantAvgPct2025) * 10) / 10,
    plantDeltaScore: Math.round((plantAvgScore2026 - plantAvgScore2025) * 100) / 100,
    topGainers,
    topDecliners,
  };
}
