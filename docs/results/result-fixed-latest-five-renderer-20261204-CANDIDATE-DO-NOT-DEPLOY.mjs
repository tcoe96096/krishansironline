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
async function renderFixedLatestFive(snapshot,design,{PDFDocument,latinFont,hindiFont,artwork,artworkSha256,QRCode,verificationUrl},purpose){
 if(verificationUrl!==undefined&&(!/^https:\/\/krishansir\.online\/verify-result\/#([a-f0-9]{64})$/.test(verificationUrl)||purpose!=='prepared'))throw Error('Invalid public verification credential');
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
  const leftLogo=brandImage(brand.leftLogo),rightLogo=brandImage(brand.rightLogo)??leftLogo;
  const watermark=brandImage(brand.watermark),signature=brandImage(brand.signature),academicSignature=brandImage(brand.academicSignature);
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
   // Opaque replacement panel removes the raster's built-in portrait. Rebuild
   // the fixed student labels and separators before rendering live data.
   const rect=(x,y,w,h,fill)=>doc.rect(x*sx,y*sy,w*sx,h*sy).fill(fill);
   const label=(value,x,y,size,color)=>doc.font('Latin').fontSize(size*sy).fillColor(color).text(value,x*sx,(y-size)*sy,{lineBreak:false});
   const line=(x,y,x2,y2,color,width)=>doc.moveTo(x*sx,y*sy).lineTo(x2*sx,y2*sy).lineWidth(width*sx).strokeColor(color).stroke();
   const rounded=(x,y,w,h,r,fill)=>doc.roundedRect(x*sx,y*sy,w*sx,h*sy,r*sx).fill(fill);
   doc.save();
   try{
    rect(385,201,410,19,'#ffffff');
    rect(20,216,1015,325,'#ffffff');
    doc.save();try{doc.opacity(0.10);doc.image(watermark,350*sx,214*sy,{fit:[360*sx,325*sy],align:'center',valign:'center'});}finally{doc.restore();}
    for(const y of [343,408,471])line(28,y,1028,y,'#a1b9df',1.6);
    for(const [x,y,z] of [[375,289,331],[715,289,331],[262,356,397],[596,356,397],[814,356,397]])line(x,y,x,z,'#53627c',1.3);
    for(const [y,title] of [[226,'STUDENT DETAILS'],[482,'EXAM RESULTS']]){
     rounded(28,y,340,40,16,'#07558e');
     doc.moveTo(340*sx,y*sy).lineTo(374*sx,y*sy).lineTo(357*sx,(y+40)*sy).lineTo(324*sx,(y+40)*sy).closePath().fill('#ffbb25');
     label(title,49,y+28,25,'#ffffff');
    }
    doc.roundedRect(823*sx,229*sy,207*sx,35*sy,17*sx).lineWidth(1.5*sx).fillAndStroke('#fff7d7','#eda83d');
    const tiles=[
     [39,283,'M8 9a10 10 0 1 0 20 0a10 10 0 1 0-20 0 M3 35v-5a15 15 0 0 1 30 0v5Z'],
     [401,283,'M0 11L18 2 36 11 18 20Z M8 18v10q10 8 20 0V18Z'],
     [744,283,'M0 4h36v29H0Z M5 9h10v10H5Z M19 10h12v3H19Z M19 17h12v3H19Z M5 24h26v3H5Z'],
     [39,350,'M5 1l9 9-5 7q5 8 13 12l7-5 9 9-5 7Q4 34 0 7Z'],
     [282,350,'M0 4h38v28H0Z M0 4l19 16L38 4'],
     [613,350,'M18 0a15 15 0 0 1 15 15c0 10-15 24-15 24S3 25 3 15A15 15 0 0 1 18 0Z M18 8a7 7 0 1 0 0 14 7 7 0 1 0 0-14Z'],
     [830,350,'M18 0a15 15 0 0 1 15 15c0 10-15 24-15 24S3 25 3 15A15 15 0 0 1 18 0Z M18 8a7 7 0 1 0 0 14 7 7 0 1 0 0-14Z'],
     [39,414,'M0 15L18 2 36 15H30V36H6V15Z M15 24h6v12h-6Z']
    ];
    for(const [x,y,path] of tiles){
     rounded(x,y,55,50,15,'#eef0fa');
     doc.save();try{doc.translate((x+10)*sx,(y+7)*sy).scale(sx,sy).path(path).fill('#152858','even-odd');}finally{doc.restore();}
    }
    for(const [x,y,title] of [[112,296,'STUDENT NAME'],[480,296,'CLASS / COURSE / EXAM'],[820,296,'ROLL NUMBER'],[106,366,'MOBILE'],[348,366,'EMAIL'],[675,366,'STATE'],[889,366,'DISTRICT'],[112,429,'SCHOOL']])label(title,x,y,17,'#11134f');
   }finally{doc.restore();}
  }
  circularLogo(leftLogo,136,108,99);
  circularLogo(rightLogo,970,174,38);
  // The raster contained duplicate signatures. Mask each independent slot, then
  // draw only the administrator-published signature for that role.
  function signatureSlot(image,x,w){
   doc.save();
   try{
    doc.rect(x*sx,1239*sy,w*sx,75*sy).fill('#ffffff');
    if(image)doc.image(image,x*sx,1239*sy,{fit:[w*sx,70*sy],align:'center',valign:'center'});
    doc.moveTo(x*sx,1312*sy).lineTo((x+w)*sx,1312*sy).lineWidth(1*sx).strokeColor('#526078').stroke();
   }finally{doc.restore();}
  }
  signatureSlot(academicSignature,50,194);
  signatureSlot(signature,819,194);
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
  field(prepared?(verificationUrl?'Valid only when released and verified.':'Valid only when released and verified in your account.'):'Draft only - not an official issued PDF',243,1215,770,23);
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
  // Public credential is optional and must be bound to this exact issued artifact by the trusted server.
  const matrix=QRCode?.create(verificationUrl??'https://krishansir.online/results/',{errorCorrectionLevel:'M'})?.modules;
  if(!matrix||!Number.isInteger(matrix.size)||matrix.size<21||matrix.size>177||matrix.data?.length!==matrix.size*matrix.size)throw Error('QR encoder unavailable');
  // Public URLs contain a long unique token. Give the QR a larger square in
  // its existing footer slot, preserve a four-module white quiet zone, and
  // embed a lossless integer-module PNG to avoid PDF viewer raster seams.
  if(verificationUrl){
   const qsize=126*Math.min(sx,sy),qx=287*sx,qy=1242*sy;
   const qr=await QRCode.toDataURL(verificationUrl,{errorCorrectionLevel:'M',margin:4,scale:12,color:{dark:'#000000ff',light:'#ffffffff'}});
   if(typeof qr!=='string'||!qr.startsWith('data:image/png;base64,'))throw Error('QR image unavailable');
   doc.image(qr,qx,qy,{width:qsize,height:qsize});
   // Digital PDF readers can also open the same verification URL directly.
   doc.link(qx,qy,qsize,qsize,verificationUrl);
  }else{
   const qsize=108*Math.min(sx,sy),cell=qsize/(matrix.size+8),qx=296*sx,qy=1252*sy;
   doc.rect(qx,qy,qsize,qsize).fill('#ffffff');
   for(let r=0;r<matrix.size;r++)for(let c=0;c<matrix.size;c++)if(matrix.data[r*matrix.size+c])doc.rect(qx+(c+4)*cell,qy+(r+4)*cell,cell,cell).fill('#000000');
  }
  field(verificationUrl?'Scan to verify':'Private results',446,1309,123,17);
  field(verificationUrl?'No login needed':'Login required',446,1330,123,15);
  // Real verification requires a separate server-issued version and release check.
  if(pages!==1)throw Error('Report overflow');
  doc.end();const bytes=await output;
  if(pages!==1)throw Error('Report overflow');
  if(new TextDecoder().decode(bytes.subarray(0,5))!=='%PDF-')throw Error('Invalid output');
  return {bytes,sha256:await hash(bytes),templateVersion:design.version,attemptId:snapshot.attemptId};
 }catch(e){doc.destroy();throw e;}
}
