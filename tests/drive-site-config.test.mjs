// Run the real public configuration service against a synthetic, published-only client.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {stripTypeScriptTypes} from 'node:module';
import {readFileSync} from 'node:fs';

const service=readFileSync(new URL('../src/services/siteConfigService.ts',import.meta.url),'utf8');
const source=stripTypeScriptTypes(service
  .replace("import { requireSupabase } from '../lib/supabase';","const requireSupabase=()=>client;")
  .replace("import { readPublicBrandSnapshot } from './publicBrandSnapshot';","const readPublicBrandSnapshot=async()=>null;")
  .replaceAll('import.meta.env.','env.')
  .replaceAll('Date.now()','clock.now')
  .replaceAll('localStorage.','storage.'));
let index=0;
async function fixture(){
  const prelude="export const clock={now:90000},client={},storage=new Map(); storage.getItem=storage.get;storage.setItem=storage.set;storage.removeItem=storage.delete;const env={BASE_URL:'/'};\n";
  const api=await import('data:text/javascript;base64,'+Buffer.from(prelude+source).toString('base64')+'#'+(++index));
  const state={row:{id:'published',version_number:3,published_at:'2026-12-15',config:{
    header:{title:'KSOL'},sections:{notices:true},palette:'blue',visualEditor:{customPages:['page']},
    hero:{sliderConfig:'fixture-slider',htetMissionPoster:'poster'}
  }},calls:[],failure:false};
  api.client.from=table=>{
    assert.equal(table,'site_config_versions');
    return {select(fields){return {eq(name,value){
      assert.deepEqual([name,value],['status','published']);
      return {async maybeSingle(){
        state.calls.push(fields);
        if(state.failure)return {error:new Error('request denied')};
        if(!state.row)return {data:null};
        const {config,...marker}=state.row;
        if(fields==='id,version_number,published_at')return {data:marker};
        if(fields==='id,version_number,published_at,config')return {data:state.row};
        assert.equal(fields,'id,version_number,published_at,header:config->header,sections:config->sections,palette:config->palette,visualEditor:config->visualEditor');
        const {header,sections,palette,visualEditor}=config;
        return {data:{...marker,header,sections,palette,visualEditor}};
      }};
    }}}};
  };
  return {api,state,load:api.getPublishedWebsiteConfig};
}

test('layout requests share a single small read and leave the full cache untouched',async()=>{
  const {api,state,load}=await fixture();
  const [a,b]=await Promise.all([load('layout'),load('layout')]);
  assert.deepEqual(a,{...state.row.config,hero:{}});
  assert.equal(a,b);assert.equal(state.calls.length,1);
  assert.equal(api.storage.size,0);
  assert.equal((await load('full')).hero.sliderConfig,'fixture-slider');
  assert.equal((await load('layout')).hero.htetMissionPoster,'poster');
  assert.equal(api.storage.size,1);assert.equal(state.calls.length,2);
});
test('layout polling reads a marker and discards withdrawn content',async()=>{
  const {api,state,load}=await fixture();
  await load('layout'); api.clock.now+=120000;
  await load('layout');
  assert.equal(state.calls.at(-1),'id,version_number,published_at');
  state.row=null;api.clock.now+=120000;
  assert.equal(await load('layout'),null);
  assert.equal(await load(),null);
  assert.equal(api.storage.size,0);
});
test('new published version refreshes the layout and then the actual home posters',async()=>{
  const {api,state,load}=await fixture();
  await load();
  state.row={...state.row,version_number:4,config:{...state.row.config,header:{title:'New'},hero:{sliderConfig:'updated'}}};
  api.clock.now+=120000;
  assert.equal((await load('layout')).header.title,'New');
  assert.ok(state.calls.at(-1).includes('header:config->header'));
  assert.equal((await load()).hero.sliderConfig,'updated');
});
test('failed request does not cache or retry a full image download',async()=>{
  const {api,state,load}=await fixture();
  state.failure=true;
  await assert.rejects(load('layout'),/request denied/);
  assert.equal(state.calls.length,1);assert.equal(api.storage.size,0);
  state.failure=false;
  assert.equal((await load('layout')).header.title,'KSOL');
});
test('unexpected JSON values do not become usable layout settings',async()=>{
  const {state,load}=await fixture();
  state.row.config={header:{title:'Valid',invalid:5},sections:{test:false,no:'true'},palette:[],visualEditor:'invalid'};
  assert.deepEqual(await load('layout'),{hero:{},header:{title:'Valid'},sections:{test:false},palette:'',visualEditor:undefined});
});
test('home and exam routes retain full content when the page changes',()=>{
  const app=readFileSync(new URL('../src/App.tsx',import.meta.url),'utf8');
  assert.match(app,/needsHero=activePage==='home'\|\|activePage==='exams'/);
  assert.match(app,/getPublishedWebsiteConfig\(needsHero\?'full':'layout'\)/);
  assert.match(app,/\[isLiveAdminPage,needsHero\]/);
});
