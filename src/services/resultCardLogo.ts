import {requireSupabase} from '../lib/supabase';
import {publishedResultLogoDefault} from '../data/publishedResultLogoDefault';
export const defaultResultLogo=publishedResultLogoDefault;
const valid=(s:unknown):s is string=>typeof s==='string'&&s.length<=120000&&/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(s);
export async function prepareResultLogo(file:File):Promise<string>{
 if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>5*1024*1024||file.size===0)throw new Error('Choose PNG, JPG or WebP up to 5 MB.');
 const bitmap=await createImageBitmap(file);
 try{
  if(!bitmap.width||!bitmap.height||bitmap.width*bitmap.height>20000000)throw new Error('Image dimensions exceed the limit.');
  const canvas=document.createElement('canvas');canvas.width=canvas.height=320;
  const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Image processing unavailable.');
  ctx.fillStyle='#fff';ctx.fillRect(0,0,320,320);
  const scale=320/Math.max(bitmap.width,bitmap.height);
  const w=bitmap.width*scale,h=bitmap.height*scale;
  ctx.drawImage(bitmap,(320-w)/2,(320-h)/2,w,h);
  for(const quality of [.9,.75,.6,.45]){
   const data=canvas.toDataURL('image/jpeg',quality);if(valid(data))return data;
  }
  throw new Error('Logo is too large after compression.');
 }finally{bitmap.close();}
}
export async function getResultLogo():Promise<string|null>{
 const {data,error}=await requireSupabase().from('result_card_brand_logo').select('image_data').eq('id',1).maybeSingle();
 if(error)throw error;return valid(data?.image_data)?data.image_data:null;
}
export async function saveResultLogo(data:string|null,actor:string):Promise<void>{
 // A published main logo can only be replaced with another valid image.
 if(!valid(data))throw new Error('Choose a replacement logo. The published logo cannot be reset to the old artwork.');
 const {data:row,error}=await requireSupabase().from('result_card_brand_logo').upsert({id:1,image_data:data,updated_by:actor},{onConflict:'id'}).select('image_data').single();
 if(error||row?.image_data!==data)throw new Error('Logo save not confirmed.');
}

export type ResultBrandSlot='right_logo'|'watermark'|'signature'|'academic_signature';
export async function getResultBrandAsset(slot:ResultBrandSlot):Promise<string|null>{
 const {data,error}=await requireSupabase().from('result_card_brand_assets').select('image_data').eq('slot',slot).maybeSingle();
 if(error)throw error;
 return valid(data?.image_data)?data.image_data:null;
}
export async function saveResultBrandAsset(slot:ResultBrandSlot,data:string|null,actor:string):Promise<void>{
 if(slot==='watermark'&&!valid(data))throw new Error('Choose a replacement watermark. The published watermark cannot be reset.');
 if(data!==null&&!valid(data))throw new Error('Invalid branding image.');
 if(!actor)throw new Error('Sign in as super admin.');
 const {data:saved,error}=await requireSupabase().rpc('ksol_save_result_brand_asset',{p_slot:slot,p_image_data:data});
 if(error||saved!==true)throw new Error(error?.message||'Branding image save not confirmed.');
 const published=await getResultBrandAsset(slot);
 if(published!==data)throw new Error('Published image read-back did not match.');
}
