// Additional source-level regression checks. Not a substitute for browser/JWT testing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../../src/components/StudentMockTestSeries.tsx', import.meta.url), 'utf8');

test('missing class and programme fail closed and clear all prior student-derived data', () => {
  assert.ok(source.includes('if(!classLevel&&!catalogueProgramId){setRows([]);setAttempts([]);setTests([])'));
  assert.ok(source.includes('classPending=Boolean(classLevel||catalogueProgramId)&&loadedScope!==scopeKey'));
  assert.ok(source.includes('visibleRows=!classPending?rows.filter(series=>catalogueProgramId?series.catalogue_program_id===catalogueProgramId:series.class_level===classLevel):[]'));
});

test('only validated available published IDs enter the launch URL', () => {
  assert.ok(source.includes('const availableIds=uniqueSeriesIds.filter(id=>testById.has(id))'));
  assert.ok(source.includes('const launchId=activeId||nextId'));
  assert.ok(source.includes('availableIds.length===0?<p'));
  assert.ok(source.includes("encodeURIComponent(launchId||'')"));
});

test('resume eligibility requires a valid future expiry and matching available test', () => {
  assert.ok(source.includes("a.status==='in_progress'&&availableSet.has(a.test_id)"));
  assert.ok(source.includes('Number.isFinite(Date.parse(a.expires_at))'));
  assert.ok(source.includes('Date.parse(a.expires_at)>now'));
  assert.ok(source.includes('activeIds.has(id)&&!doneIds.has(id)'));
});

test('progress is derived from attempts, not client-persisted or hardcoded results', () => {
  assert.ok(source.includes('getMyTestAttempts()'));
  assert.ok(source.includes("a.status==='submitted'&&availableSet.has(a.test_id)"));
  assert.ok(source.includes('doneIds.size/availableIds.length*100'));
  assert.doesNotMatch(source, /localStorage|sessionStorage|correct_answer|answer_key/);
});
