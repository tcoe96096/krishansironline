import React,{useEffect,useRef,useState} from 'react';

/** Paint the authorized PDF into inert canvases; no native PDF viewer,
 * annotation layer, form controls, scripts, or editor toolbar are exposed. */
export function ReadOnlyScoreCardPreview({src,title}:{src:string;title:string}){
  const host=useRef<HTMLDivElement>(null);
  const [status,setStatus]=useState<'loading'|'ready'|'error'>('loading');
  useEffect(()=>{
    const root=host.current;
    if(!root)return;
    let live=true;
    const abort=new AbortController();
    let dispose:(()=>Promise<unknown>)|undefined;
    const clear=()=>{for(const node of Array.from(root.querySelectorAll('canvas'))){node.width=0;node.height=0;}root.replaceChildren();};
    clear();setStatus('loading');
    void(async()=>{
      try{
        const [pdfjs,worker,response]=await Promise.all([import('pdfjs-dist'),import('pdfjs-dist/build/pdf.worker.min.mjs?url'),fetch(src,{signal:abort.signal})]);
        if(!live)return;
        if(!response.ok)throw Error('Preview unavailable');
        pdfjs.GlobalWorkerOptions.workerSrc=worker.default;
        const bytes=new Uint8Array(await response.arrayBuffer());
        if(!live)return;
        const task=pdfjs.getDocument({data:bytes,isEvalSupported:false});
        dispose=()=>task.destroy();
        const doc=await task.promise;
        let pixels=0;
        if(doc.numPages<1||doc.numPages>20)throw Error('Preview page limit');
        for(let i=1;i<=doc.numPages;i++){
          if(!live)return;
          const page=await doc.getPage(i);
          if(!live)return;
          const base=page.getViewport({scale:1});
          const scale=Math.min(2.5,1600/base.width,2200/base.height);
          const viewport=page.getViewport({scale});
          const canvas=document.createElement('canvas');
          canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
          pixels+=canvas.width*canvas.height;
          if(pixels>20000000)throw Error('Preview size limit');
          canvas.className='block h-auto w-full bg-white';
          canvas.setAttribute('role','img');
          canvas.setAttribute('aria-label',title+' · '+i+'/'+doc.numPages);
          const context=canvas.getContext('2d',{alpha:false});
          if(!context)throw Error('Preview unavailable');
          root.appendChild(canvas);
          await page.render({canvas,canvasContext:context,viewport,background:'#ffffff'}).promise;
          if(!live)return;
          page.cleanup();
        }
        if(live)setStatus('ready');
      }catch{if(live){clear();setStatus('error');}}
      finally{if(live&&dispose){const release=dispose;dispose=undefined;await release().catch(()=>{});}}
    })();
    return()=>{live=false;abort.abort();if(dispose){const release=dispose;dispose=undefined;void release().catch(()=>{});}clear();};
  },[src,title]);
  return <div className="min-w-0 overflow-hidden rounded-lg border border-slate-200 bg-white" aria-label={title}>
    {status==='loading'&&<p role="status" className="p-3 text-xs text-slate-600">Preparing preview / प्रीव्यू तैयार हो रहा है</p>}
    {status==='error'&&<p role="alert" className="p-3 text-sm text-slate-600">Preview unavailable. Use the download option below. / प्रीव्यू उपलब्ध नहीं है। नीचे डाउनलोड करें।</p>}
    <div ref={host} className="space-y-2" hidden={status!=='ready'} />
  </div>;
}
