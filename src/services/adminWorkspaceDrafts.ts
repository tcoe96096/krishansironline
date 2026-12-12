import {requireSupabase} from '../lib/supabase';
export type AdminDraftWorkspace='academic'|'current_affairs_notes'|'current_affairs_gk';
export async function saveAdminWorkspaceDraft(workspace:AdminDraftWorkspace,payload:Record<string,unknown>){
 const db=requireSupabase();const {data,error}=await db.auth.getUser();if(error||!data.user)throw new Error('Authorized admin session required.');
 const {data:saved,error:writeError}=await db.from('admin_workspace_drafts').upsert({owner_id:data.user.id,workspace,payload,updated_at:new Date().toISOString()},{onConflict:'owner_id,workspace'}).select('updated_at').single();
 if(writeError||!saved)throw new Error(writeError?.message||'Cloud draft was not confirmed.');
 return saved.updated_at as string;
}
export async function loadAdminWorkspaceDraft(workspace:AdminDraftWorkspace){
 const db=requireSupabase();const {data,error}=await db.auth.getUser();if(error||!data.user)throw new Error('Authorized admin session required.');
 const {data:draft,error:readError}=await db.from('admin_workspace_drafts').select('payload,updated_at').eq('owner_id',data.user.id).eq('workspace',workspace).maybeSingle();
 if(readError)throw new Error(readError.message);
 return draft as {payload:Record<string,unknown>;updated_at:string}|null;
}
