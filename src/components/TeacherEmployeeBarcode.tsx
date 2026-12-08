import React from 'react';
import QRCode from 'qrcode';
import {encodeTeacherEmployeeBarcode} from '../lib/teacherEmployeeBarcode';
export function TeacherEmployeeBarcode({employeeId,compact=false}:{employeeId:string;compact?:boolean}){
 const encoded=encodeTeacherEmployeeBarcode(employeeId);
 if(!encoded)return null;
 return <div className={compact?"flex h-full min-w-0 flex-col items-center justify-center bg-white":"mt-3 rounded-lg border border-slate-200 bg-white px-2 py-2"} aria-label="Employee identification barcode">
  <svg xmlns="http://www.w3.org/2000/svg" viewBox={`0 0 ${encoded.width} 46`} role="img" aria-label={'Code 128 employee ID '+employeeId} className={compact?"block min-h-0 w-full flex-1":"mx-auto block h-auto w-full max-w-[350px]"} preserveAspectRatio="none" shapeRendering="crispEdges">
   <rect width={encoded.width} height={46} fill="#fff"/>
   {encoded.bars.map((bar,i)=><rect key={i} x={bar.x} y={2} width={bar.width} height={42} fill="#000"/>)}
  </svg>
  <p className="text-center font-mono font-semibold tracking-wide text-slate-800" style={{fontSize:compact?'1.9cqw':'10px'}}>{employeeId}</p>
  {!compact&&<p className="mt-0.5 text-center text-[9px] text-slate-500">Employee reference · Code 128</p>}
 </div>;
}
// Synchronous, local vector QR with four-module quiet zone. No remote requests.
export function TeacherEmployeeQRCode({employeeId}:{employeeId:string}){
 if(!encodeTeacherEmployeeBarcode(employeeId))return null;
 const {modules}=QRCode.create('https://krishansir.online/teacher/?verify='+encodeURIComponent(employeeId),{errorCorrectionLevel:'M'});
 const size=modules.size+8;
 let d='';
 for(let r=0;r<modules.size;r++)for(let c=0;c<modules.size;c++)if(modules.get(r,c))d+=`M${c+4} ${r+4}h1v1h-1z`;
 return <div className="min-w-0 text-center" aria-label="Square employee ID QR code">
  <svg xmlns="http://www.w3.org/2000/svg" viewBox={`0 0 ${size} ${size}`} role="img" aria-label={'QR employee ID '+employeeId} className="mx-auto block aspect-square w-full bg-white" shapeRendering="crispEdges"><rect width={size} height={size} fill="#fff"/><path d={d} fill="#000"/></svg>
  <p className="font-semibold leading-tight text-slate-600" style={{fontSize:'1.8cqw'}}>Secure verification QR</p>
 </div>;
}
