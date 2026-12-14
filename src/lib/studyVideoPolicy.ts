// Shared allowlist for public educational YouTube links. No API or video-byte proxy.
export function parseStudyYouTubeId(raw:string):string|null{
 try{
  const u=new URL(raw.trim());
  if(u.protocol!=='https:'||u.username||u.password||u.port)return null;
  let id='';
  if(u.hostname==='youtu.be'&&/^\/[\w-]{11}\/?$/.test(u.pathname))id=u.pathname.split('/')[1];
  else if(['youtube.com','www.youtube.com','m.youtube.com','www.youtube-nocookie.com'].includes(u.hostname)){
   if(u.pathname==='/watch'&&u.hostname!=='www.youtube-nocookie.com')id=u.searchParams.get('v')||'';
   else if(/^\/(embed|shorts|live)\/[\w-]{11}\/?$/.test(u.pathname))id=u.pathname.split('/')[2];
  }
  return /^[A-Za-z0-9_-]{11}$/.test(id)?id:null;
 }catch{return null;}
}

export const studyYouTubeWatchUrl=(id:string)=>/^[A-Za-z0-9_-]{11}$/.test(id)?'https://www.youtube.com/watch?v='+id:null;
export const studyYouTubeEmbedUrl=(src:string)=>{const id=parseStudyYouTubeId(src);return id?'https://www.youtube-nocookie.com/embed/'+id:null;};
// Legacy first-party MP4 only. Never stream from Supabase or arbitrary external storage.
export function approvedLegacyStudyVideo(src:string):string|null{
 try{const u=new URL(src,'https://krishansir.online/');return u.origin==='https://krishansir.online'&&!u.username&&!u.password&&!u.search&&!u.hash&&/\.mp4$/i.test(u.pathname)?u.href:null;}catch{return null;}
}
