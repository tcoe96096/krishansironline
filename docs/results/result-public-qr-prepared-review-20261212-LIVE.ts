// Staged scoped admin preview and approval endpoint; review gate is initially closed.
import {createPreparedAdminHandler} from './result-automatic-preparation-admin-edge-CANDIDATE-DO-NOT-DEPLOY.mjs';
const env=(name:string)=>Deno.env.get(name)||'';
const REVIEW_DISABLED=false;
Deno.serve(createPreparedAdminHandler({
 enabled:!REVIEW_DISABLED && env('KSOL_RESULT_CARD_FUNCTIONS_ENABLED')==='true' && env('SUPABASE_URL').replace(/\/+$/,'')==='https://vsqwlkqqsxcehvdsdbna.supabase.co',
 // The dispatcher retains the original approval for legacy PDFs and binds QR artifacts atomically.
 qrAwareApproval:true,
 supabaseUrl:env('SUPABASE_URL'),anonKey:env('SUPABASE_ANON_KEY'),serviceKey:env('SUPABASE_SERVICE_ROLE_KEY')
}));