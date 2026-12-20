// Source-contract smoke tests only. These are NOT browser, authenticated, or runtime acceptance tests.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source = readFileSync(new URL('../../src/components/StudentMockTestSeries.tsx', import.meta.url), 'utf8');

test('catalogue and legacy queries are scoped to published selected content', () => {
  assert.match(source, /\\.eq\\('is_published',true\\)/);
  assert.match(source, /if\\(!catalogueProgramId\\)seriesQuery=seriesQuery\\.eq\\('class_level',classLevel\\)/);
  assert.match(source, /if\\(catalogueProgramId\\)seriesQuery=seriesQuery\\.eq\\('catalogue_program_id',catalogueProgramId\\)/);
  assert.match(source, /getPublishedTestSummaries\\(catalogueProgramId\\?undefined:classLevel\\)/);
});
test('programme and class changes invalidate stale async results and mask old rows', () => {
  assert.match(source, /current!==requestId\\.current/);
  assert.match(source, /requestId\\.current\\+\\+/);
  assert.match(source, /loadedScope!==scopeKey/);
  assert.match(source, /series\\.class_level===classLevel/);
  assert.match(source, /series\\.catalogue_program_id===catalogueProgramId/);
});
test('API failures expose retry and clear stale data', () => {
  assert.match(source, /setError\\('Mock Test Series/);
  assert.match(source, /setLoadedScope\\(scopeKey\\)/);
  assert.match(source, /finally\\{if\\(current===requestId\\.current\\)setLoading\\(false\\)/);
  assert.match(source, /onClick=\\{\\(\\)=>void load\\(\\)\\}/);
});
test('only selected-scope published test entries can be launched', () => {
  assert.match(source, /catalogueProgramId\\?test\\.catalogue_program_id===catalogueProgramId:test\\.class_level===classLevel/);
  assert.match(source, /availableIds=uniqueSeriesIds\\.filter\\(id=>testById\\.has\\(id\\)\\)/);
  assert.match(source, /availableIds\\.length===0\\?/);
});
test('expired attempts are not presented as resumable', () => {
  assert.match(source, /a\\.status==='in_progress'/);
  assert.match(source, /Number\\.isFinite\\(Date\\.parse\\(a\\.expires_at\\)\\)/);
  assert.match(source, /Date\\.parse\\(a\\.expires_at\\)>now/);
});
test('student-visible progress remains bilingual and accessible', () => {
  assert.match(source, /role="progressbar"/);
  assert.match(source, /aria-valuenow=\\{percent\\}/);
  assert.match(source, /पूर्ण \\/ Completed/);
  assert.match(source, /जारी \\/ In progress/);
});
test('malformed and duplicate series rows are rejected before display', () => {
  assert.match(source, /Array\\.isArray\\(seriesResult\\.data\\)\\?seriesResult\\.data:\\[\\]/);
  assert.match(source, /seenSeriesIds\\.has\\(id\\)/);
});
test('malformed series test IDs cannot inflate progress or create a launch link', () => {
  assert.match(source, /Array\\.isArray\\(s\\.test_ids\\)\\?s\\.test_ids:\\[\\]/);
  assert.match(source, /availableIds\\.length\\?Math\\.round\\(doneIds\\.size\\/availableIds\\.length\\*100\\):0/);
  assert.match(source, /availableIds\\.length===0\\?<p/);
});
