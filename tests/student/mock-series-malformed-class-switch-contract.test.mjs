// Static malformed-payload and programme-switch guard checks; not a browser or RLS test.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../../src/components/StudentMockTestSeries.tsx',import.meta.url),'utf8');

test('malformed API collections fail closed without crashing the dashboard',()=>{
 assert.ok(source.includes('Array.isArray(seriesResult.data)?seriesResult.data:[]'));
 assert.ok(source.includes('Array.isArray(history)?history:[]'));
 assert.ok(source.includes('Array.isArray(publishedTests)?publishedTests:[]'));
 assert.ok(source.includes('Array.isArray(s.test_ids)?s.test_ids:[]'));
 assert.ok(source.includes("typeof id==='string'"));
});
test('programme and class switches suppress old catalogue and attempts before new response',()=>{
 assert.ok(source.includes('if(!classLevel&&!catalogueProgramId){setRows([]);setAttempts([]);setTests([])'));
 assert.ok(source.includes('setLoadedScope(undefined);setRows([]);setAttempts([]);setTests([])'));
 assert.ok(source.includes('const classPending=Boolean(classLevel||catalogueProgramId)&&loadedScope!==scopeKey'));
 assert.ok(source.includes('const visibleRows=!classPending?rows.filter(series=>catalogueProgramId?series.catalogue_program_id===catalogueProgramId:series.class_level===classLevel):[]'));
 assert.ok(source.includes('if(current!==requestId.current)return'));
});
test('no link is offered for empty published test intersection',()=>{
 assert.ok(source.includes('const availableIds=uniqueSeriesIds.filter(id=>testById.has(id))'));
 assert.ok(source.includes('availableIds.length===0?'));
 assert.ok(source.includes("encodeURIComponent(launchId||'')"));
});
