import test from 'node:test';
import assert from 'node:assert/strict';
import { ANNUAL_SUMMARY_2568, ANNUAL_SUMMARY_2569 } from '../data/annualSummaries';
import {
  compareAnnualYears,
  computeAnnualOverview,
  computeGradeFromPct,
  computeRowAverage,
  summarizeComparison,
} from './annualAnalytics';

test('all 2568 (2025) rows match printed average score and percentage', () => {
  assert.equal(ANNUAL_SUMMARY_2568.rows.length, 37);
  for (const row of ANNUAL_SUMMARY_2568.rows) {
    const calc = computeRowAverage(row.months);
    assert.equal(calc.monthCount, 7, `${row.deptLabel} should have 7 active months (Jun-Dec)`);
    assert.ok(calc.avgScore !== null && calc.avgPct !== null);
    assert.ok(
      Math.abs(calc.avgScore - row.printedAvgScore) <= 0.02,
      `${row.deptLabel} score mismatch: calc=${calc.avgScore} vs printed=${row.printedAvgScore}`
    );
    assert.ok(
      Math.abs(calc.avgPct - row.printedAvgPct) <= 0.15,
      `${row.deptLabel} pct mismatch: calc=${calc.avgPct} vs printed=${row.printedAvgPct}`
    );
  }
});

test('all 2569 (2026) rows match printed average score and percentage', () => {
  assert.equal(ANNUAL_SUMMARY_2569.rows.length, 40);
  for (const row of ANNUAL_SUMMARY_2569.rows) {
    const calc = computeRowAverage(row.months);
    assert.equal(calc.monthCount, 12, `${row.deptLabel} should have 12 active months (Jan-Dec)`);
    assert.ok(calc.avgScore !== null && calc.avgPct !== null);
    assert.ok(
      Math.abs(calc.avgScore - row.printedAvgScore) <= 0.02,
      `${row.deptLabel} score mismatch: calc=${calc.avgScore} vs printed=${row.printedAvgScore}`
    );
    assert.ok(
      Math.abs(calc.avgPct - row.printedAvgPct) <= 0.15,
      `${row.deptLabel} pct mismatch: calc=${calc.avgPct} vs printed=${row.printedAvgPct}`
    );
  }
});

test('grade thresholds follow official PDF legend (A: 80-100, B: 60-80, C: 40-60, D: 20-40, E: <20)', () => {
  assert.equal(computeGradeFromPct(81.7), 'A');
  assert.equal(computeGradeFromPct(80.0), 'A');
  assert.equal(computeGradeFromPct(77.4), 'B');
  assert.equal(computeGradeFromPct(60.0), 'B');
  assert.equal(computeGradeFromPct(59.9), 'C');
  assert.equal(computeGradeFromPct(40.0), 'C');
  assert.equal(computeGradeFromPct(39.9), 'D');
  assert.equal(computeGradeFromPct(20.0), 'D');
  assert.equal(computeGradeFromPct(19.9), 'E');
});

test('monthly plant averages ignore null (X) months in 2568', () => {
  const overview2568 = computeAnnualOverview(ANNUAL_SUMMARY_2568.rows);
  for (let m = 0; m < 5; m++) {
    assert.equal(overview2568.monthlyAverages[m].avgPct, null);
    assert.equal(overview2568.monthlyAverages[m].count, 0);
  }
  for (let m = 5; m < 12; m++) {
    assert.ok(overview2568.monthlyAverages[m].avgPct !== null);
    assert.equal(overview2568.monthlyAverages[m].count, 37);
  }
  assert.equal(overview2568.highestRow?.deptCode, 'L21');
  assert.equal(overview2568.lowestRow?.deptCode, 'L52');
});

test('year-over-year comparison matches 37 departments and identifies 3 new departments in 2569', () => {
  const compared = compareAnnualYears(ANNUAL_SUMMARY_2568.rows, ANNUAL_SUMMARY_2569.rows);
  const summary = summarizeComparison(compared);

  assert.equal(compared.length, 40);
  assert.equal(summary.matchedCount, 37);
  assert.equal(summary.newIn2026Count, 3);
  assert.equal(summary.improvedCount + summary.declinedCount + summary.unchangedCount, 37);

  const eng = compared.find((r) => r.deptCode === 'L52');
  assert.ok(eng);
  assert.equal(eng.status, 'improved');
  assert.equal(eng.deltaPct, 10.9); // 60.5 - 49.6

  const l01 = compared.find((r) => r.deptCode === 'L01');
  assert.ok(l01);
  assert.equal(l01.status, 'declined');
  assert.equal(l01.deltaPct, -7.1); // 73.6 - 80.7
});
