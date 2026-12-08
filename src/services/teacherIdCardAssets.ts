import {teacherCall} from './teacherManagement';
export type TeacherIdAssets={signature:string|null;stamp:string|null;approved_at:string|null;subjects:string[]};
export type TeacherIdAssetSlot='signature'|'stamp';
const validImage=(v:unknown):v is string|null=>v===null||(typeof v==='string'&&v.length<=350000&&/^data:image\/webp;base64,[A-Za-z0-9+/]+={0,2}$/.test(v));
export async function readTeacherIdAssets():Promise<TeacherIdAssets>{
 const v=await teacherCall<TeacherIdAssets>('teacher_id_card_assets');
 if(!v||!validImage(v.signature)||!validImage(v.stamp)||!Array.isArray(v.subjects)||!v.subjects.every(x=>typeof x==='string')||(v.approved_at!==null&&(typeof v.approved_at!=='string'||!Number.isFinite(Date.parse(v.approved_at)))))throw Error('Invalid card branding response.');
 return v;
}
export async function saveTeacherIdAsset(slot:TeacherIdAssetSlot,file:File|null){
 let data:string|null=null;
 if(file){
  if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>3*1024*1024||file.size===0)throw Error('Choose PNG, JPG or WebP up to 3 MB.');
  const bitmap=await createImageBitmap(file);
  try{
   if(bitmap.width*bitmap.height>16000000)throw Error('Image dimensions are too large.');
   const scale=Math.min(1,700/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement('canvas');
   canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
   const ctx=canvas.getContext('2d');if(!ctx)throw Error('Image conversion unavailable.');
   ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
   data=canvas.toDataURL('image/webp',0.9);
   if(!validImage(data)||data.length>349500)throw Error('Converted image is too large or not supported.');
  }finally{bitmap.close();}
 }
 if(await teacherCall<boolean>('teacher_id_card_set_asset',{p_slot:slot,p_image_data:data})!==true)throw Error('Save was not confirmed.');
}
