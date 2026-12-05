import React from 'react';

// Replace the old portrait embedded in the approved raster template with a
// clean vector student-details band. Coordinates match its existing viewBox.
// The new portrait is the only visible watermark and sits behind live values.
const labels=[
 [112,296,'STUDENT NAME'],[480,296,'CLASS / COURSE / EXAM'],[820,296,'ROLL NUMBER'],
 [106,366,'MOBILE'],[348,366,'EMAIL'],[675,366,'STATE'],[889,366,'DISTRICT'],[112,429,'SCHOOL'],
] as const;
const tiles=[
 [39,283,'M8 9a10 10 0 1 0 20 0a10 10 0 1 0-20 0 M3 35v-5a15 15 0 0 1 30 0v5Z'],
 [401,283,'M0 11L18 2 36 11 18 20Z M8 18v10q10 8 20 0V18Z'],
 [744,283,'M0 4h36v29H0Z M5 9h10v10H5Z M19 10h12v3H19Z M19 17h12v3H19Z M5 24h26v3H5Z'],
 [39,350,'M5 1l9 9-5 7q5 8 13 12l7-5 9 9-5 7Q4 34 0 7Z'],
 [282,350,'M0 4h38v28H0Z M0 4l19 16L38 4'],
 [613,350,'M18 0a15 15 0 0 1 15 15c0 10-15 24-15 24S3 25 3 15A15 15 0 0 1 18 0Z M18 8a7 7 0 1 0 0 14 7 7 0 1 0 0-14Z'],
 [830,350,'M18 0a15 15 0 0 1 15 15c0 10-15 24-15 24S3 25 3 15A15 15 0 0 1 18 0Z M18 8a7 7 0 1 0 0 14 7 7 0 1 0 0-14Z'],
 [39,414,'M0 15L18 2 36 15H30V36H6V15Z M15 24h6v12h-6Z'],
] as const;
export function ResultWatermarkLayer({watermark}:{watermark:string|null}){
 if(!watermark)return null;
 return <g aria-hidden="true" pointerEvents="none">
   <rect x="385" y="201" width="410" height="19" fill="#fff"/>
   <rect x="20" y="216" width="1015" height="325" fill="#fff"/>
   <image href={watermark} x="350" y="214" width="360" height="325" opacity="0.10" preserveAspectRatio="xMidYMid meet" data-result-watermark="true"/>
   {[343,408,471].map(y=><path key={y} d={'M28 '+y+' H1028'} stroke="#a1b9df" strokeWidth="1.6"/>)}
   {[[375,289,331],[715,289,331],[262,356,397],[596,356,397],[814,356,397]].map(([x,y,z])=><path key={x} d={'M'+x+' '+y+' V'+z} stroke="#53627c" strokeWidth="1.3"/>)}
   {[[226,'STUDENT DETAILS'],[482,'EXAM RESULTS']].map(([y,label])=><g key={label}>
    <rect x="28" y={Number(y)} width="340" height="40" rx="16" fill="#07558e"/>
    <path d={'M340 '+Number(y)+' H374 L357 '+(Number(y)+40)+' H324 Z'} fill="#ffbb25"/>
    <text x="49" y={Number(y)+28} fill="#fff" fontSize="25" fontWeight="800" fontFamily="Arial,sans-serif">{label}</text>
   </g>)}
   <rect x="823" y="229" width="207" height="35" rx="17" fill="#fff7d7" stroke="#eda83d" strokeWidth="1.5"/>
   {tiles.map(([x,y,d])=><g key={x+':'+y}><rect x={x} y={y} width="55" height="50" rx="15" fill="#eef0fa"/><path transform={'translate('+(x+10)+' '+(y+7)+')'} d={d} fill="#152858" fillRule="evenodd"/></g>)}
   {labels.map(([x,y,label])=><text key={label} x={x} y={y} fill="#11134f" fontSize="17" fontWeight="800" fontFamily="Arial,sans-serif">{label}</text>)}
 </g>;
}
