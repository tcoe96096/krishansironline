// Strict HTTPS allowlist for public educational video embeds. No API or video-byte proxy.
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
export type StudyVideoLink={provider:'youtube'|'facebook';url:string;youtubeId:string|null};
export function parseStudyVideoLink(raw:string):StudyVideoLink|null{
 const youtubeId=parseStudyYouTubeId(raw);
 if(youtubeId)return {provider:'youtube',url:'https://www.youtube.com/watch?v='+youtubeId,youtubeId};
 try{
  const u=new URL(raw.trim());
  if(u.protocol!=='https:'||u.username||u.password||u.port||!['facebook.com','www.facebook.com','m.facebook.com'].includes(u.hostname))return null;
  if(!(/^\/(share\/r|share\/v|reel|videos)(\/|$)/.test(u.pathname)||u.pathname==='/watch'))return null;
  if(u.pathname==='/watch'&&!u.searchParams.get('v'))return null;
  u.hostname='www.facebook.com';u.hash='';
  return {provider:'facebook',url:u.href,youtubeId:null};
 }catch{return null;}
}
export const studyYouTubeWatchUrl=(id:string)=>/^[A-Za-z0-9_-]{11}$/.test(id)?'https://www.youtube.com/watch?v='+id:null;
export const studyYouTubeEmbedUrl=(src:string)=>{const id=parseStudyYouTubeId(src);return id?'https://www.youtube-nocookie.com/embed/'+id:null;};
export const studyFacebookEmbedUrl=(src:string)=>{
 const parsed=parseStudyVideoLink(src);
 return parsed?.provider==='facebook'?'https://www.facebook.com/plugins/video.php?href='+encodeURIComponent(parsed.url)+'&show_text=false&width=560':null;
};
// Legacy first-party MP4 only. Never stream from Supabase or arbitrary external storage.
export function approvedLegacyStudyVideo(src:string):string|null{
 try{const u=new URL(src,'https://krishansir.online/');return u.origin==='https://krishansir.online'&&!u.username&&!u.password&&!u.search&&!u.hash&&/\.mp4$/i.test(u.pathname)?u.href:null;}catch{return null;}
}
