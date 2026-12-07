// A small dependency-free DOCX writer for reviewed plain text only.
import type {MaterialReview} from './teacherMaterialReviewModel';
const encoder=new TextEncoder();
const xml=(s:string)=>Array.from(s).filter(c=>{const n=c.codePointAt(0)!;return n===9||n===10||n===13||(n>=32&&n<=0xd7ff)||(n>=0xe000&&n<=0xfffd)||(n>=0x10000&&n<=0x10ffff);}).join('').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
const crc=(bytes:Uint8Array)=>{let n=0xffffffff;for(const b of bytes){n^=b;for(let i=0;i<8;i++)n=(n>>>1)^((n&1)?0xedb88320:0);}return (n^0xffffffff)>>>0;};
function zip(entries:Record<string,string>):Uint8Array<ArrayBuffer>{
 const files=Object.entries(entries).map(([name,value])=>({name:encoder.encode(name),data:encoder.encode(value),offset:0,crc:0}));
 const locals=files.reduce((n,f)=>n+30+f.name.length+f.data.length,0),central=files.reduce((n,f)=>n+46+f.name.length,0);
 const bytes=new Uint8Array(locals+central+22),view=new DataView(bytes.buffer);
 let p=0;const u16=(off:number,n:number)=>view.setUint16(off,n,true),u32=(off:number,n:number)=>view.setUint32(off,n,true);
 for(const f of files){f.offset=p;f.crc=crc(f.data);u32(p,0x04034b50);u16(p+4,20);u16(p+10,0);u16(p+12,33);u32(p+14,f.crc);u32(p+18,f.data.length);u32(p+22,f.data.length);u16(p+26,f.name.length);bytes.set(f.name,p+30);bytes.set(f.data,p+30+f.name.length);p+=30+f.name.length+f.data.length;}
 for(const f of files){u32(p,0x02014b50);u16(p+4,20);u16(p+6,20);u16(p+14,33);u32(p+16,f.crc);u32(p+20,f.data.length);u32(p+24,f.data.length);u16(p+28,f.name.length);u32(p+42,f.offset);bytes.set(f.name,p+46);p+=46+f.name.length;}
 u32(p,0x06054b50);u16(p+8,files.length);u16(p+10,files.length);u32(p+12,central);u32(p+16,locals);
 return bytes;
}
export function reviewedMaterialDocx(row:MaterialReview):Uint8Array<ArrayBuffer>{
 if(row.status!=='approved')throw new Error('Editorial approval required.');
 if(!row.notes.trim())throw new Error('The reviewed copy has no study notes.');
 const p=(s:string,bold=false)=>'<w:p><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Noto Sans Devanagari" w:eastAsia="Noto Sans Devanagari"/>'+(bold?'<w:b/><w:bCs/><w:sz w:val="32"/><w:szCs w:val="32"/>':'<w:sz w:val="24"/><w:szCs w:val="24"/>')+'</w:rPr><w:t xml:space="preserve">'+xml(s)+'</w:t></w:r></w:p>';
 const body=p(row.title,true)+p('Class '+row.class_level+' | '+row.subject+' | '+row.chapter)+row.notes.replace(/\r\n?/g,'\n').split('\n').map(line=>p(line)).join('');
 return zip({
 '[Content_Types].xml':'<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
 '_rels/.rels':'<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
 'word/document.xml':'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+body+'<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="900" w:right="900" w:bottom="900" w:left="900"/></w:sectPr></w:body></w:document>'
 });
}
