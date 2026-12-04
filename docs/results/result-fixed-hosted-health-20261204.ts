// Synthetic-only hosted verification of the fixed cumulative renderer. No live student reads or publication.
import PDFDocument from 'npm:pdfkit@0.17.2';
import QRCode from 'npm:qrcode@1.5.4';
import {Buffer} from 'node:buffer';
import {renderFixedLatestFiveDraft} from './result-fixed-latest-five-renderer-20261204-CANDIDATE-DO-NOT-DEPLOY.mjs';
const URL='https://raw.githubusercontent.com/tcoe96096/krishansironline/53cf084fe47cc9788bbe6263f29fd967a6b7325f/public/images/ksol-result-report-template-final.png';
const SIZE=1678872;
const BLOB='f69a0b70f9482945112a6f096ff36bd0a2dfd998';
const digest=async(algorithm:string,bytes:Uint8Array)=>Array.from(new Uint8Array(await crypto.subtle.digest(algorithm,new Uint8Array(bytes))),b=>b.toString(16).padStart(2,'0')).join('');
let cached:{artwork:Buffer,artworkSha256:string}|undefined;
async function artworkAsset(){
 if(cached)return cached;
 const res=await fetch(URL,{redirect:'error',credentials:'omit',signal:AbortSignal.timeout(15000)});
 if(!res.ok||!res.body)throw Error('Artwork unavailable');
 const reader=res.body.getReader(),bytes=new Uint8Array(SIZE);let offset=0;
 try{for(;;){const {value,done}=await reader.read();if(done)break;if(offset+value.length>SIZE){await reader.cancel();throw Error('Artwork too large');}bytes.set(value,offset);offset+=value.length;}}
 finally{reader.releaseLock();}
 if(offset!==SIZE||await digest('SHA-1',Buffer.concat([Buffer.from('blob '+SIZE+'\0'),bytes]))!==BLOB)throw Error('Artwork integrity failure');
 cached={artwork:Buffer.from(bytes),artworkSha256:await digest('SHA-256',bytes)};return cached;
}
export async function renderHostedFixedSynthetic(snapshot:{attemptId:string;studentId:string},design:{version:number},verifiedAsset:(key:'latin'|'hindi')=>Promise<Buffer>){
 const examinations=Array.from({length:5},(_,i)=>({attemptId:i===0?snapshot.attemptId:'00000000-0000-0000-0000-'+String(10+i).padStart(12,'0'),testId:'synthetic-test-'+(i+1),testTitle:{en:'Synthetic Exam '+(i+1)},score:8-i,totalMarks:10,submittedAt:new Date(Date.UTC(2026,0,5-i)).toISOString()}));
 const sample={attemptId:snapshot.attemptId,studentId:snapshot.studentId,templateVersion:design.version,studentName:'नमूना Student',courseLabel:'Class 10',rollNo:'SYN-01',schoolName:'Synthetic School',phone:'0000000000',email:'synthetic@example.invalid',state:'Haryana',district:'Sample District',branding:{leftLogo:null,rightLogo:null,watermark:null,signature:null},examinations,examCount:5,aggregateScore:30,aggregateTotalMarks:50,aggregatePercentage:60};
 const asset=await artworkAsset();
 return renderFixedLatestFiveDraft(sample,design,{...asset,PDFDocument,QRCode,latinFont:await verifiedAsset('latin'),hindiFont:await verifiedAsset('hindi')});
}
