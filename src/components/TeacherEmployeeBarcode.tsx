import React from 'react';
import {encodeTeacherEmployeeBarcode} from '../lib/teacherEmployeeBarcode';
export function TeacherEmployeeBarcode({employeeId}:{employeeId:string}){
 const encoded=encodeTeacherEmployeeBarcode(employeeId);
 if(!encoded)return null;
 return <div className="mt-3 rounded-lg border border-slate-200 bg-white px-2 py-2" aria-label="Employee identification barcode">
  <svg xmlns="http://www.w3.org/2000/svg" viewBox={`0 0 ${encoded.width} 52`} role="img" aria-label={'Code 128 employee ID '+employeeId} className="mx-auto block h-auto w-full max-w-[350px]" shapeRendering="crispEdges">
   <rect width={encoded.width} height={52} fill="#fff"/>
   {encoded.bars.map((bar,i)=><rect key={i} x={bar.x} y={3} width={bar.width} height={46} fill="#000"/>)}
  </svg>
  <p className="mt-1 text-center font-mono text-[10px] font-semibold tracking-wide text-slate-800">{employeeId}</p>
  <p className="mt-0.5 text-center text-[9px] text-slate-500">Employee reference · Code 128</p>
 </div>;
}
