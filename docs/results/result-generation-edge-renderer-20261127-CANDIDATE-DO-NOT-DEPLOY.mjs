// Review-only portable renderer. No filesystem, subprocess, secrets, or network.
// Inject the pinned PDFKit browser/standalone build and vetted font buffers.
// Draft only. Supabase Edge compatibility, glyph shaping and CPU limits are unverified.
import {renderResultDocument} from './result-generation-html-20261127-CANDIDATE-DO-NOT-DEPLOY.ts';
const MAX=10485760;
export async function renderEdgeResultDraft(snapshot,design,{PDFDocument,latinFont,hindiFont,logo,portrait,purpose='preview'}){
  // Reuse the validated report input contract before rendering any content.
  renderResultDocument(snapshot,design);
  if(typeof PDFDocument!=='function'||![latinFont,hindiFont].every(x=>x instanceof Uint8Array&&x.length>0&&x.length<2_000_000))throw new Error('Invalid PDF engine or fonts');
  if(purpose!=='preview'&&purpose!=='prepared')throw new Error('Invalid document purpose');
  const start=performance.now();
  const doc=new PDFDocument({size:'A4',pdfVersion:'1.7',margin:42,autoFirstPage:true,font:latinFont,compress:true,info:{Title:purpose==='prepared'?'KSOL Examination Report Card':'KSOL Result Draft',Author:'KSOL'}});
  const chunks=[];let size=0,pages=1;
  doc.on('pageAdded',()=>pages++);
  const output=new Promise((resolve,reject)=>{
    doc.on('data',chunk=>{size+=chunk.length;if(size>MAX){doc.destroy(new Error('PDF limit exceeded'));return;}chunks.push(new Uint8Array(chunk));});
    doc.on('error',reject);
    doc.on('end',()=>{const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}resolve(bytes);});
  });
  // Attach rejection handler immediately, including when a layout guard fails.
  output.catch(()=>{});
  try{
    doc.registerFont('Latin',latinFont);doc.registerFont('Hindi',hindiFont);
    const clean=v=>String(v??'').trim();
    const segmenter=new Intl.Segmenter('hi',{granularity:'grapheme'});
    function runs(value){
      const out=[];
      for(const {segment} of segmenter.segment(value)){
        const hindi=/[\u0900-\u097f]/u.test(segment);
        const font=hindi?'Hindi':'Latin';
        if(hindi?!/^[\u0900-\u097f\u200c\u200d]+$/u.test(segment):!/^[\x20-\x7e\u00a0\u2010-\u2015\u2018-\u201f\u2022\u2026\u2212]+$/u.test(segment))throw new Error('Unsupported draft text');
        if(out.at(-1)?.font===font)out.at(-1).text+=segment;
        else out.push({font,text:segment});
      }
      return out;
    }
    function measure(text,size){
      return runs(text).map(run=>({...run,width:doc.font(run.font).fontSize(size).widthOfString(run.text)}));
    }
    function wrap(value,size,width){
      const lines=[];let line='';
      for(const word of value.split(/ +/u)){
        const next=line?line+' '+word:word;
        const w=measure(next,size).reduce((n,r)=>n+r.width,0);
        if(w<=width){line=next;continue;}
        if(!line)throw new Error('Draft word exceeds layout width');
        lines.push(measure(line,size));line=word;
        if(measure(word,size).reduce((n,r)=>n+r.width,0)>width)throw new Error('Draft word exceeds layout width');
      }
      if(line)lines.push(measure(line,size));
      return lines;
    }
    function draw(lines,x,y,width,size,color,align='left'){
      const step=size*1.6;
      if(y+lines.length*step>doc.page.height-55)throw new Error('Draft layout overflow');
      for(const row of lines){
        const total=row.reduce((n,r)=>n+r.width,0);
        let dx=x+(align==='center'?(width-total)/2:0);
        // Group a complete logical line, rather than splitting its ActualText
        // by visual font runs. Preserve shaping and logical reading order.
        doc.markContent('Span',{actual:row.map(run=>run.text).join(''),lang:row.some(run=>run.font==='Hindi')?'hi-IN':'en'});
        try{
          for(const run of row){
            doc.font(run.font).fontSize(size).fillColor(color).text(run.text,dx,y,{lineBreak:false});
            dx+=run.width;
          }
        }finally{doc.endMarkedContent();}
        y+=step;
      }
      return lines.length*step;
    }
    // Original KSOL red/navy reference: single-exam report, only trusted values.
    if(design.theme==='modern'){
      const navy='#082b62',red='#b90828',ink='#172033',pale='#eef4fa';
      const L=36,R=doc.page.width-36,W=R-L;
      const opacity=(design.options.watermarkOpacity??6)/100;
      const label=(value,x,y,w,size=10,color=ink,align='left')=>draw(wrap(clean(value)||'-',size,w),x,y,w,size,color,align);
      const box=(x,y,w,h,fill,stroke=navy)=>{doc.roundedRect(x,y,w,h,5).fillAndStroke(fill,stroke);};
      const band=(value,x,y,w,h,fill)=>{doc.rect(x,y,w,h).fill(fill);label(value,x+5,y+6,w-10,11,'#ffffff','center');};
      doc.lineWidth(1.1).strokeColor(navy).roundedRect(15,15,doc.page.width-30,doc.page.height-30,6).stroke();
      doc.lineWidth(0.6).strokeColor(navy).roundedRect(20,20,doc.page.width-40,doc.page.height-40,4).stroke();
      doc.moveTo(21,21).lineTo(182,21).lineTo(21,75).closePath().fill(navy);
      doc.moveTo(21,75).lineTo(182,21).lineTo(208,21).lineTo(21,88).closePath().fill(red);
      doc.moveTo(doc.page.width-21,21).lineTo(doc.page.width-182,21).lineTo(doc.page.width-21,75).closePath().fill(navy);
      doc.moveTo(doc.page.width-21,75).lineTo(doc.page.width-182,21).lineTo(doc.page.width-208,21).lineTo(doc.page.width-21,88).closePath().fill(red);
      if(design.options.showLogo!==false&&logo){
        if(!(logo instanceof Uint8Array)||logo.length<33||logo.length>4*1024*1024)throw new Error('Invalid logo');
        doc.image(logo,doc.page.width/2-27,30,{fit:[54,54],align:'center',valign:'center'});
      }
      label(design.options.brandTitle||'KRISHAN SIR ONLINE LEARNING',L,92,W,18,navy,'center');
      doc.strokeColor(red).lineWidth(2).moveTo(L+20,123).lineTo(R-20,123).stroke();
      band('Result Report Card / परीक्षा अंकपत्र',L+44,137,W-88,30,navy);
      label(design.options.tagline||'Examination Report Card',L,176,W,10,red,'center');
      box(L,201,W,154,'#ffffff');
      if(opacity>0&&design.options.showPortrait!==false&&portrait){
        if(!(portrait instanceof Uint8Array)||portrait.length<33||portrait.length>4*1024*1024)throw Error('Invalid portrait asset');
        doc.save();
        try{doc.fillOpacity(opacity);doc.image(portrait,doc.page.width/2-112,216,{fit:[224,246],align:'center',valign:'center'});}
        finally{doc.restore();}
      }
      const half=(W-16)/2;
      const fields=[['Student / विद्यार्थी',snapshot.studentName],['Roll No. / रोल नंबर',snapshot.rollNo],['Class / कक्षा',snapshot.classLevel],['Test / परीक्षा',snapshot.testTitle.hi||snapshot.testTitle.en],...(design.options.showInstitution===false?[]:[['School / विद्यालय',snapshot.schoolName||'-']]),['Submitted (UTC)',new Date(snapshot.submittedAt).toISOString()]];
      let bottom=211;
      for(let i=0;i<fields.length;i++){
        const col=i%2,row=Math.floor(i/2),x=L+8+col*half,y=211+row*45;
        label(fields[i][0],x,y,half-12,8,navy);
        const h=label(fields[i][1],x,y+14,half-12,10,ink);
        if(h>30)throw Error('Report field exceeds allocated space');
        bottom=Math.max(bottom,y+14+h);
      }
      if(bottom>350)throw Error('Report identity overflow');
      // A watermark is intentionally typographic until the original portrait asset
      // is separately available and authorized; never use student photographs here.
      if(opacity>0&&(!portrait||design.options.showPortrait===false)){doc.save();try{doc.fillOpacity(opacity).font('Latin').fontSize(68).fillColor(navy);doc.rotate(-24,{origin:[doc.page.width/2,430]}).text('KSOL',doc.page.width/2-90,400,{lineBreak:false});}finally{doc.restore();}}
      const widths=[W*.42,W*.19,W*.19,W*.20];const captions=['Subject / विषय','Max Marks','Obtained','Percentage'];
      let x=L;
      for(let i=0;i<widths.length;i++){band(captions[i],x,371,widths[i],34,i===0?navy:red);x+=widths[i];}
      const vals=[snapshot.subject,String(snapshot.totalMarks),String(snapshot.score),String(snapshot.percentage)+'%'];x=L;
      for(let i=0;i<widths.length;i++){doc.rect(x,405,widths[i],68).strokeColor(navy).lineWidth(.6).stroke();const h=label(vals[i],x+6,422,widths[i]-12,11,ink,i===0?'left':'center');if(h>47)throw Error('Report subject overflow');x+=widths[i];}
      const metrics=[['Total Marks',snapshot.score+' / '+snapshot.totalMarks],['Percentage',snapshot.percentage+'%']];
      if(design.options.showMetrics!==false&&Number.isSafeInteger(snapshot.correctCount)&&snapshot.correctCount>=0)metrics.push(['Correct answers',String(snapshot.correctCount)]);
      const mw=(W-(metrics.length-1)*8)/metrics.length;
      metrics.forEach(([k,v],i)=>{const mx=L+i*(mw+8);box(mx,490,mw,58,pale);label(k,mx+4,499,mw-8,9,navy,'center');label(v,mx+4,517,mw-8,15,red,'center');});
      box(L,565,W,70,'#ffffff');band('Result Information',L,565,145,28,red);
      label('Single examination result. Grade, rank and attendance are not available from this record.',L+8,598,W-16,9,ink);
      label(design.options.footerNote||'',L,646,W,9,ink,'center');
      label('Attempt: '+snapshot.attemptId+' / Template v'+design.version,L,675,W,8,navy,'center');
      label(purpose==='prepared'?'Valid only when released in the KSOL student portal.':'Generation preview - not an approved or released official PDF.',L,695,W,9,red,'center');
      band('krishansir.online',L,735,W,30,navy);
    }else{
    const left=48,right=doc.page.width-48,width=right-left;
    const accent=design.theme==='classic'?'#785322':design.theme==='modern'?'#164e80':'#334155';
    const opacity=(design.options.watermarkOpacity??6)/100;
    if(opacity>0){
      const cx=doc.page.width/2,cy=doc.page.height/2;
      doc.save();
      try{doc.fillOpacity(opacity).fillColor(accent).font('Latin').fontSize(72);
        const w=doc.widthOfString('KSOL');
        doc.rotate(-25,{origin:[cx,cy]}).text('KSOL',cx-w/2,cy-36,{lineBreak:false});
      }finally{doc.restore();}
    }
    doc.lineWidth(1.2).strokeColor(accent).roundedRect(32,32,doc.page.width-64,doc.page.height-64,8).stroke();
    let y=48;
    function line(value,fontSize,color,align='left'){
      value=clean(value);
      if(!value)return;
      y+=draw(wrap(value,fontSize,width),left,y,width,fontSize,color,align)+7;
    }
    if(design.options.showLogo!==false&&logo){
      if(!(logo instanceof Uint8Array)||logo.length<33||logo.length>4*1024*1024)throw new Error('Invalid logo');
      doc.image(logo,doc.page.width/2-20,y,{fit:[40,40],align:'center',valign:'center'});
      y+=46;
    }
    line(design.options.brandTitle||'KRISHAN SIR ONLINE LEARNING',19,accent,'center');
    line('परीक्षा अंकपत्र',18,accent,'center');
    line(purpose==='prepared'?'Examination Report Card':'Examination Report Card - DRAFT',13,accent,'center');
    line(design.options.tagline,10,'#334155','center');
    y+=7;
    for(const [hi,en,value] of [
      ['विद्यार्थी','Student',snapshot.studentName],['रोल नंबर','Roll number',snapshot.rollNo],
      ['कक्षा','Class',snapshot.classLevel],...(design.options.showInstitution===false?[]:[['विद्यालय','School',snapshot.schoolName]]),
      ['परीक्षा','Test',snapshot.testTitle.hi||snapshot.testTitle.en],['विषय','Subject',snapshot.subject],
      ['अंक','Score',snapshot.score+' / '+snapshot.totalMarks],['प्रतिशत','Percentage',snapshot.percentage+'%'],
      ...(design.options.showMetrics!==false&&Number.isSafeInteger(snapshot.correctCount)&&snapshot.correctCount>=0?[['सही उत्तर','Correct answers',snapshot.correctCount]]:[])
    ]){
      const v=clean(value)||'-';
      doc.markContent('Span',{actual:hi,lang:'hi-IN'});
      try{doc.font('Hindi').fontSize(10).fillColor(accent).text(hi,left,y,{width:122,lineBreak:false});}
      finally{doc.endMarkedContent();}
      doc.font('Latin').fontSize(8).fillColor('#334155').text(en,left,y+14,{width:122,lineBreak:false});
      const rows=wrap(v,12,width-145);
      const h=rows.length*12*1.6;
      const rowHeight=Math.max(30,h+10);
      if(y+rowHeight>doc.page.height-90)throw new Error('Draft layout overflow');
      draw(rows,left+145,y,width-145,12,'#172033');
      y+=rowHeight;
    }
    line('Submitted UTC: '+new Date(snapshot.submittedAt).toISOString(),9,'#334155');
    line('Attempt: '+snapshot.attemptId+' / Template v'+design.version,8,'#334155');
    line(design.options.footerNote,9,'#334155');
    line(purpose==='prepared'?'Valid only when released in the KSOL student portal.':'Generation preview - not an approved or released official PDF.',9,'#334155','center');
    }
    if(pages!==1)throw new Error('Draft must fit on one page');
    doc.end();
    const bytes=await output;
    if(bytes.length<8||new TextDecoder().decode(bytes.subarray(0,5))!=='%PDF-')throw new Error('Invalid PDF bytes');
    const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
    return {bytes,sha256:Array.from(digest,x=>x.toString(16).padStart(2,'0')).join(''),templateVersion:design.version,attemptId:snapshot.attemptId,elapsedMs:performance.now()-start};
  }catch(error){doc.destroy();throw error;}
}
