export const HOME_POSTER_PLACEMENTS=[{id:'poster',label:'Main Poster Slider / मुख्य पोस्टर'},{id:'ppt',label:'PPT Viewer / अध्ययन सामग्री'},{id:'news',label:'News Viewer / समाचार'},{id:'video',label:'Video Viewer / वीडियो'}] as const;
export type HomePosterPlacement=typeof HOME_POSTER_PLACEMENTS[number]['id'];
export type HomeSlide={id:string;image:string;title:string;href:string;enabled:boolean;placement?:HomePosterPlacement};
export const normalizePosterPlacement=(value:unknown):HomePosterPlacement=>value==='ppt'||value==='news'||value==='video'?value:'poster';
export function homePosterFor(raw:unknown,placement:HomePosterPlacement):HomeSlide|undefined{
  return readHomeSlider(raw).slides.find(s=>s.enabled&&normalizePosterPlacement(s.placement)===placement);
}
export type HomeSliderSettings={slides:HomeSlide[];autoPlay:boolean;seconds:number;autoTests:boolean;autoMaterials:boolean;autoNotices:boolean};
export const HOME_SLIDER_DEFAULT:HomeSliderSettings={slides:[],autoPlay:true,seconds:5,autoTests:false,autoMaterials:false,autoNotices:false};
export const MAX_HOME_SLIDES=9;
export const MAX_HOME_IMAGE_BYTES=25*1024*1024;
export const MAX_HOME_IMAGE_PIXELS=64_000_000;
export const isSlideImage=(v:unknown):v is string=>typeof v==='string'&&v.length<=180000&&/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(v);
export function safeSlideHref(v:unknown):string{
  if(typeof v!=='string'||v.length>1000)return '';
  if(v==='/practice/tgt-sst-2023/index.html')return v;
  try{const u=new URL(v,'https://krishansir.online');return u.origin==='https://krishansir.online'&&/^\/(classes|online-tests|study-materials|all-exams|current-affairs|about|support|contact|results)(\/|$)/.test(u.pathname)?u.pathname+u.search+u.hash:'';}catch{return '';}
}
export function readHomeSlider(raw:unknown):HomeSliderSettings{
  try{const v=typeof raw==='string'?JSON.parse(raw):raw;if(!v||typeof v!=='object')return HOME_SLIDER_DEFAULT;
  const slides:HomeSlide[]=Array.isArray(v.slides)?v.slides.slice(0,MAX_HOME_SLIDES).filter((s:any)=>s&&typeof s.id==='string'&&isSlideImage(s.image)).map((s:any)=>({id:s.id.slice(0,80),image:s.image,title:String(s.title||'').slice(0,150),href:safeSlideHref(s.href),enabled:s.enabled!==false,placement:normalizePosterPlacement(s.placement)})):[];
  return {slides,autoPlay:v.autoPlay!==false,seconds:Math.min(15,Math.max(3,Number(v.seconds)||5)),autoTests:v.autoTests===true,autoMaterials:v.autoMaterials===true,autoNotices:v.autoNotices===true};}catch{return HOME_SLIDER_DEFAULT;}
}
export async function prepareHomeSlide(file:File):Promise<string>{
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)||!file.size||file.size>MAX_HOME_IMAGE_BYTES)throw Error('Choose JPG, PNG or WebP up to 25 MB. All aspect ratios are accepted.');
  const bitmap=await createImageBitmap(file);
  try{if(!bitmap.width||!bitmap.height||bitmap.width*bitmap.height>MAX_HOME_IMAGE_PIXELS)throw Error('This image exceeds the 64 megapixel safety limit. Please resize it before uploading.');
    const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');if(!ctx)throw Error('Image processing unavailable.');
    for(const max of [1920,1600,1280,1080,900,720,540,360]){const scale=Math.min(1,max/Math.max(bitmap.width,bitmap.height));canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
      for(const q of [.85,.72,.58,.45]){const data=canvas.toDataURL('image/jpeg',q);if(isSlideImage(data))return data;}
    }throw Error('Could not compress this image. Try a smaller image.');
  }finally{bitmap.close();}
}
