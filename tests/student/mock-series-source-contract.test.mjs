// Source-contract smoke tests only. These are NOT browser, authenticated, or runtime acceptance tests.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source = readFileSync(new URL('../../src/components/StudentMockTestSeries.tsx', import.meta.url), 'utf8');
const has = (fragment) => assert.ok(source.includes(fragment), `Expected source to include: ${fragment}`);

test('catalogue and legacy queries are scoped to published selected content', () => {
  has(".eq('is_published',true)");
  has("if(!catalogueProgramId)seriesQuery=seriesQuery.eq('class_level',classLevel)");
  has("if(catalogueProgramId)seriesQuery=seriesQuery.eq('catalogue_program_id',catalogueProgramId)");
  has("getPublishedTestSummaries(catalogueProgramId?undefined:classLevel)");
});
test('programme and class changes invalidate stale async results and mask old rows', () => {
  has("current!==requestId.current");
  has("requestId.current++");
  has("loadedScope!==scopeKey");
  has("series.class_level===classLevel");
  has("series.catalogue_program_id===catalogueProgramId");
});
test('API failures expose retry and clear stale data', () => {
  has("setError('Mock Test Series");
  has("setLoadedScope(scopeKey)");
  has("finally{if(current===requestId.current)setLoading(false)");
  has("onClick={()=>void load()}");
});
test('only selected-scope published test entries can be launched', () => {
  has("catalogueProgramId?test.catalogue_program_id===catalogueProgramId:test.class_level===classLevel");
  has("availableIds=uniqueSeriesIds.filter(id=>testById.has(id))");
  has("availableIds.length===0?");
});
test('expired attempts are not presented as resumable', () => {
  has("a.status==='in_progress'");
  has("Number.isFinite(Date.parse(a.expires_at))");
  has("Date.parse(a.expires_at)>now");
});
test('student-visible progress remains bilingual and accessible', () => {
  has('role="progressbar"');
  has("aria-valuenow={percent}");
  has("पूर्ण / Completed");
  has("जारी / In progress");
});
test('malformed and duplicate series rows are rejected before display', () => {
  has("Array.isArray(seriesResult.data)?seriesResult.data:[]");
  has("seenSeriesIds.has(id)");
});
test('malformed series test IDs cannot inflate progress or create a launch link', () => {
  has("Array.isArray(s.test_ids)?s.test_ids:[]");
  has("availableIds.length?Math.round(doneIds.size/availableIds.length*100):0");
  has("availableIds.length===0?<p");
});
