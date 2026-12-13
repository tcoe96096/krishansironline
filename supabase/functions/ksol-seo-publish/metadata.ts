export type SeoMetadata = { title: string; description: string };
export function validateMetadata(input: unknown): SeoMetadata {
  if (!input || typeof input !== "object") throw new Error("Invalid metadata");
  const {title,description}=input as Record<string,unknown>;
  if(typeof title!=="string"||typeof description!=="string"||!title.trim()||!description.trim()||title.length>200||description.length>500||/[\u0000-\u001f\u007f]/.test(title+description)) throw new Error("Invalid title or description");
  return {title:title.trim(),description:description.trim()};
}
const escapeHtml=(s:string)=>s.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");
export function updateHomepageMetadata(source:string,input:unknown):string {
  const {title,description}=validateMetadata(input);
  const heads=[...source.matchAll(/<head\b[^>]*>[\s\S]*?<\/head>/gi)];
  if(heads.length!==1)throw new Error("Unexpected HTML head");
  let head=heads[0][0];
  function replaceOne(pattern:RegExp,replacement:string){
    const matches=[...head.matchAll(pattern)];
    if(matches.length!==1)throw new Error("Expected exactly one metadata field");
    head=head.replace(pattern,()=>replacement);
  }
  replaceOne(/<title>[^<]*<\/title>/gi,"<title>"+escapeHtml(title)+"</title>");
  replaceOne(/<meta name="description" content="[^"]*"\s*\/>/gi,'<meta name="description" content="'+escapeHtml(description)+'" />');
  replaceOne(/<meta property="og:title" content="[^"]*"\s*\/>/gi,'<meta property="og:title" content="'+escapeHtml(title)+'" />');
  replaceOne(/<meta property="og:description" content="[^"]*"\s*\/>/gi,'<meta property="og:description" content="'+escapeHtml(description)+'" />');
  return source.replace(heads[0][0],()=>head);
}
