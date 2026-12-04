// REVIEW ONLY: standalone fixed-artwork cumulative PDF renderer.
// Server snapshot and independently pinned PNG/font bytes only. No network or storage.
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const hash=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new Uint8Array(bytes))),b=>b.toString(16).padStart(2,'0')).join('');
const clean=v=>String(v??'').trim()||'-';
// Separate server-only rendering purpose. Neither renderer publishes a result.
export function renderFixedLatestFiveDraft(snapshot,design,deps){
 return renderFixedLatestFive(snapshot,design,deps,'draft');
}
export function renderFixedLatestFivePrepared(snapshot,design,deps){
 return renderFixedLatestFive(snapshot,design,deps,'prepared');
}
async function renderFixedLatestFive(snapshot,design,{PDFDocument,latinFont,hindiFont,artwork,artworkSha256,QRCode},purpose){
 const prepared=purpose==='prepared';
 const rows=snapshot.examinations;
 if(!uuid.test(snapshot.attemptId)||!uuid.test(snapshot.studentId)||!Number.isSafeInteger(design.version)||design.version<1||snapshot.templateVersion!==design.version||!Array.isArray(rows)||rows.length<1||rows.length>5||snapshot.examCount!==rows.length)throw Error('Invalid snapshot');
 if(new Set(rows.map(r=>r.attemptId)).size!==rows.length||rows.some(r=>!uuid.test(r.attemptId)||(typeof r.testId!=='string'||!r.testId.trim()||r.testId.length>256||/[\x00-\x1f\x7f]/.test(r.testId))||!Number.isFinite(r.score)||!Number.isFinite(r.totalMarks)||r.totalMarks<=0||r.score<0||r.score>r.totalMarks||!Number.isFinite(Date.parse(r.submittedAt))||typeof(r.testTitle?.hi||r.testTitle?.en)!=='string'))throw Error('Invalid exam');
 if(rows[0].attemptId!==snapshot.attemptId)throw Error('Snapshot anchor mismatch');
 const total=rows.reduce((n,r)=>n+r.totalMarks,0),score=rows.reduce((n,r)=>n+r.score,0);
 if(![snapshot.aggregateTotalMarks,snapshot.aggregateScore,snapshot.aggregatePercentage].every(Number.isFinite)||Math.abs(total-snapshot.aggregateTotalMarks)>1e-6||Math.abs(score-snapshot.aggregateScore)>1e-6||Math.abs(Number((100*score/total).toFixed(1))-snapshot.aggregatePercentage)>1e-6)throw Error('Invalid totals');
 if(!(artwork instanceof Uint8Array)||artwork.length<33||artwork.length>8*1024*1024||!/^[a-f0-9]{64}$/.test(artworkSha256)||await hash(artwork)!==artworkSha256)throw Error('Artwork integrity failure');
 const png=new DataView(artwork.buffer,artwork.byteOffset,artwork.byteLength);
 if(png.getUint32(0)!==0x89504e47||png.getUint32(4)!==0x0d0a1a0a||png.getUint32(16)!==1086||png.getUint32(20)!==1514)throw Error('Unexpected artwork dimensions');
 if(typeof PDFDocument!=='function'||![latinFont,hindiFont].every(f=>f instanceof Uint8Array&&f.length>0&&f.length<2000000))throw Error('Invalid renderer');
 const doc=new PDFDocument({size:'A4',margin:0,font:latinFont,compress:true,info:{Title:prepared?'KSOL cumulative report card':'KSOL cumulative results DRAFT',Author:'KSOL'}});
 const chunks=[];let size=0,pages=1;
 doc.on('pageAdded',()=>pages++);
 const output=new Promise((resolve,reject)=>{
  doc.on('data',c=>{size+=c.length;if(size>10485760){doc.destroy(Error('PDF limit exceeded'));return;}chunks.push(new Uint8Array(c));});
  doc.on('error',reject);
  doc.on('end',()=>{const b=new Uint8Array(size);let off=0;for(const c of chunks){b.set(c,off);off+=c.length;}resolve(b);});
 });output.catch(()=>{});
 try{
  doc.registerFont('Latin',latinFont);doc.registerFont('Hindi',hindiFont);
  const sx=doc.page.width/1056,sy=doc.page.height/1472;
  doc.image(artwork,0,0,{width:doc.page.width,height:doc.page.height});
  // Images come only from the trusted cumulative snapshot, never client input.
  function brandImage(value){
   if(value===null||value===undefined)return null;
   if(typeof value!=='string'||value.length>120000||!/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(value))throw Error('Invalid branding image');
   return value;
  }
  const brand=snapshot.branding;
  if(!brand||typeof brand!=='object'||Array.isArray(brand))throw Error('Missing branding snapshot');
  const leftLogo=brandImage(brand.leftLogo),rightLogo=brandImage(brand.rightLogo);
  const watermark=brandImage(brand.watermark),signature=brandImage(brand.signature);
  function circularLogo(image,cx,cy,r){
   if(!image)return;
   doc.save();
   try{
    doc.circle(cx*sx,cy*sy,(r+2)*sx).fillAndStroke('#ffffff','#eab308');
    doc.circle(cx*sx,cy*sy,r*sx).clip();
    doc.image(image,(cx-r)*sx,(cy-r)*sy,{fit:[2*r*sx,2*r*sy],align:'center',valign:'center'});
   }finally{doc.restore();}
  }
  if(watermark){
   doc.save();
   try{doc.opacity(0.10);doc.image(watermark,248*sx,465*sy,{fit:[560*sx,560*sy],align:'center',valign:'center'});}
   finally{doc.restore();}
  }
  circularLogo(leftLogo,136,108,99);
  circularLogo(rightLogo,970,174,38);
  if(signature){
   doc.save();
   try{doc.rect(820*sx,1239*sy,184*sx,71*sy).fill('#ffffff');
    doc.image(signature,820*sx,1239*sy,{fit:[184*sx,71*sy],align:'center',valign:'center'});}
   finally{doc.restore();}
  }
  const segmenter=new Intl.Segmenter('hi',{granularity:'grapheme'});
  function field(value,x,y,w,size,center=false){
   const s=clean(value);
   if(s.length>300||/[\x00-\x1f\x7f]/u.test(s))throw Error('Invalid field');
   const runs=[];
   for(const {segment} of segmenter.segment(s)){
    const f=/[\u0900-\u097f]/u.test(segment)?'Hindi':'Latin';
    if(runs.at(-1)?.f===f)runs.at(-1).s+=segment;else runs.push({f,s:segment});
   }
   let fs=size*sy;
   const measure=()=>runs.map(r=>doc.font(r.f).fontSize(fs).widthOfString(r.s));
   let widths=measure(),sum=widths.reduce((a,b)=>a+b,0);
   if(sum>w*sx){fs*=w*sx/sum;widths=measure();sum=widths.reduce((a,b)=>a+b,0);}
   if(fs<5)throw Error('Field cannot fit');
   let dx=x*sx+(center?(w*sx-sum)/2:0);
   doc.markContent('Span',{actual:s,lang:runs.some(r=>r.f==='Hindi')?'hi-IN':'en'});
   try{runs.forEach((r,i)=>{doc.font(r.f).fontSize(fs).fillColor('#11134f').text(r.s,dx,y*sy-fs,{lineBreak:false});dx+=widths[i];});}
   finally{doc.endMarkedContent();}
  }
  field(prepared?'REPORT CARD':'DRAFT - NOT ISSUED',840,254,175,19,true);
  field(snapshot.studentName,112,328,250,29);
  field(snapshot.courseLabel||snapshot.classLevel,480,328,225,25);field(snapshot.rollNo,820,328,195,25);
  field(snapshot.phone,106,393,149,23);field(snapshot.email,348,393,245,22);
  field(snapshot.state,675,393,130,24);field(snapshot.district,889,393,125,24);
  field(snapshot.schoolName,112,455,890,25);
  rows.forEach((r,i)=>{const y=602+i*30;field(i+1,35,y,85,20,true);field(r.testTitle.hi||r.testTitle.en,140,y,315,20);field(r.totalMarks,466,y,160,20,true);field(r.score,635,y,190,20,true);field((100*r.score/r.totalMarks).toFixed(1)+'%',835,y,190,20,true);});
  field(rows.length,163,828,175,49);field(score+' / '+total,493,828,180,45);field((100*score/total).toFixed(1)+'%',826,828,190,45);
  field(prepared?'Valid only when released and verified in your account.':'Draft only - not an official issued PDF',243,1215,770,23);
  // The barcode is a reference only; authenticity requires a released version and digest.
  const hex=rows[0].attemptId.replace(/-/g,'').slice(0,16);
  const reference=parseInt(hex.slice(0,8),16).toString().padStart(10,'0')+parseInt(hex.slice(8),16).toString().padStart(10,'0');
  const pairs=reference.match(/\d{2}/g).map(Number);
  const checksum=(105+pairs.reduce((n,p,i)=>n+p*(i+1),0))%103;
  const patterns='BaBbBb BbBaBb BbBbBa AbAbBc AbAcBb AcAbBb AbBbAc AbBcAb AcBbAb BbAbAc BbAcAb BcAbAb AaBbCb AbBaCb AbBbCa AaCbBb AbCaBb AbCbBa BbCbAa BbAaCb BbAbCa BaCbAb BbCaAb CaBaCa CaAbBb CbAaBb CbAbBa CaBbAb CbBaAb CbBbAa BaBaBc BaBcBa BcBaBa AaAcBc AcAaBc AcAcBa AaBcAc AcBaAc AcBcAa BaAcAc BcAaAc BcAcAa AaBaCc AaBcCa AcBaCa AaCaBc AaCcBa AcCaBa CaCaBa BaAcCa BcAaCa BaCaAc BaCcAa BaCaCa CaAaBc CaAcBa CcAaBa CaBaAc CaBcAa CcBaAa CaDaAa BbAdAa DcAaAa AaAbBd AaAdBb AbAaBd AbAdBa AdAaBb AdAbBa AaBbAd AaBdAb AbBaAd AbBdAa AdBaAb AdBbAa BdAbAa BbAaAd DaCaAa BdAaAb AcDaAa AaAbDb AbAaDb AbAbDa AaDbAb AbDaAb AbDbAa DaAbAb DbAaAb DbAbAa BaBaDa BaDaBa DaBaBa AaAaDc AaAcDa AcAaDa AaDaAc AaDcAa DaAaAc DaAcAa AaCaDa AaDaCa CaAaDa DaAaCa BaAdAb BaAbAd BaAbCb BcCaAaB'.split(' ');
  const widths=[105,...pairs,checksum,106].flatMap(n=>Array.from(patterns[n],c=>c.charCodeAt(0)%32));
  const modules=widths.reduce((n,w)=>n+w,0)+20;
  const unit=168*sx/modules;
  let bx=601*sx+10*unit;
  doc.rect(601*sx,1275*sy,168*sx,45*sy).fill('#ffffff');
  widths.forEach((w,i)=>{if(i%2===0)doc.rect(bx,1275*sy,w*unit,45*sy).fill('#000000');bx+=w*unit;});
  field(reference,604,1334,162,12,true);
  // QR opens only the login-protected results page, never encodes student PII.
  const matrix=QRCode?.create('https://krishansir.online/results/',{errorCorrectionLevel:'M'})?.modules;
  if(!matrix||!Number.isInteger(matrix.size)||matrix.size<21||matrix.size>177||matrix.data?.length!==matrix.size*matrix.size)throw Error('QR encoder unavailable');
  const qsize=108*Math.min(sx,sy),cell=qsize/(matrix.size+8),qx=296*sx,qy=1252*sy;
  doc.rect(qx,qy,qsize,qsize).fill('#ffffff');
  for(let r=0;r<matrix.size;r++)for(let c=0;c<matrix.size;c++)if(matrix.data[r*matrix.size+c])doc.rect(qx+(c+4)*cell,qy+(r+4)*cell,cell,cell).fill('#000000');
  field('Private results',446,1309,123,17);
  field('Login required',446,1330,123,15);
  // Real verification requires a separate server-issued version and release check.
  if(pages!==1)throw Error('Report overflow');
  doc.end();const bytes=await output;
  if(pages!==1)throw Error('Report overflow');
  if(new TextDecoder().decode(bytes.subarray(0,5))!=='%PDF-')throw Error('Invalid output');
  return {bytes,sha256:await hash(bytes),templateVersion:design.version,attemptId:snapshot.attemptId};
 }catch(e){doc.destroy();throw e;}
}
