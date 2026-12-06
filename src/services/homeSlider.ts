export type HomeSlide={id:string;image:string;title:string;href:string;enabled:boolean};
export type HomeSliderSettings={slides:HomeSlide[];autoPlay:boolean;seconds:number;autoTests:boolean;autoMaterials:boolean;autoNotices:boolean};
export const HOME_SLIDER_DEFAULT:HomeSliderSettings={slides:[],autoPlay:true,seconds:5,autoTests:false,autoMaterials:false,autoNotices:false};
export const MAX_HOME_SLIDES=9;
export const isSlideImage=(v:unknown):v is string=>typeof v==='string'&&v.length<=180000&&/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(v);
export function safeSlideHref(v:unknown):string{
  if(typeof v!=='string'||v.length>1000)return '';
  try{const u=new URL(v,'https://krishansir.online');return u.origin==='https://krishansir.online'&&/^\/(classes|online-tests|study-materials|all-exams|current-affairs|about|support|contact|results)(\/|$)/.test(u.pathname)?u.pathname+u.search+u.hash:'';}catch{return '';}
}
export function readHomeSlider(raw:unknown):HomeSliderSettings{
  try{const v=typeof raw==='string'?JSON.parse(raw):raw;if(!v||typeof v!=='object')return HOME_SLIDER_DEFAULT;
  const slides:HomeSlide[]=Array.isArray(v.slides)?v.slides.slice(0,MAX_HOME_SLIDES).filter((s:any)=>s&&typeof s.id==='string'&&isSlideImage(s.image)).map((s:any)=>({id:s.id.slice(0,80),image:s.image,title:String(s.title||'').slice(0,150),href:safeSlideHref(s.href),enabled:s.enabled!==false})):[];
  return {slides,autoPlay:v.autoPlay!==false,seconds:Math.min(15,Math.max(3,Number(v.seconds)||5)),autoTests:v.autoTests===true,autoMaterials:v.autoMaterials===true,autoNotices:v.autoNotices===true};}catch{return HOME_SLIDER_DEFAULT;}
}
export async function prepareHomeSlide(file:File):Promise<string>{
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)||!file.size||file.size>10*1024*1024)throw Error('Choose JPG, PNG or WebP up to 10 MB.');
  const bitmap=await createImageBitmap(file);
  try{if(!bitmap.width||!bitmap.height||bitmap.width*bitmap.height>24000000)throw Error('Image dimensions too large.');
    const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');if(!ctx)throw Error('Image processing unavailable.');
    for(const max of [1280,1080,900,720]){const scale=Math.min(1,max/Math.max(bitmap.width,bitmap.height));canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
      for(const q of [.85,.72,.58,.45]){const data=canvas.toDataURL('image/jpeg',q);if(isSlideImage(data))return data;}
    }throw Error('Could not compress this image. Try a smaller image.');
  }finally{bitmap.close();}
}
