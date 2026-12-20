// Render only the exact already-authorized PDF. No upload, external service or new storage.
export type ScoreCardImageFormat = 'png' | 'jpg';

export async function downloadScoreCardImage(pdf: Blob, format: ScoreCardImageFormat, filename: string, stillAuthorized: () => boolean): Promise<void> {
  const pdfjs = await import('pdfjs-dist');
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  if (!stillAuthorized()) return;
  const task = pdfjs.getDocument({data: new Uint8Array(await pdf.arrayBuffer())});
  let canvas: HTMLCanvasElement | undefined;
  try {
    const doc = await task.promise;
    const scale = 300 / 72;
    // Keep all pages, with no cropped marks. Limit allocation on mobile devices.
    const sizes: {width:number;height:number}[] = [];
    let width = 0, height = 0;
    for (let i=1; i<=doc.numPages; i++) {
      const page = await doc.getPage(i);
      const viewport = page.getViewport({scale});
      const w = Math.round(viewport.width), h = Math.round(viewport.height);
      sizes.push({width:w,height:h});
      width=Math.max(width,w); height+=h;
      if (width*height>16000000 || width>16384 || height>16384) throw Error('Report exceeds HD image size limit; use PDF.');
      if (!stillAuthorized()) return;
    }
    canvas = document.createElement('canvas');
    canvas.width=width; canvas.height=height;
    const context=canvas.getContext('2d',{alpha:false});
    if (!context) throw Error('Image rendering unavailable');
    context.fillStyle='#ffffff';context.fillRect(0,0,width,height);
    let y=0;
    for (let i=1;i<=doc.numPages;i++) {
      if (!stillAuthorized()) return;
      const page=await doc.getPage(i);
      const viewport=page.getViewport({scale});
      const size=sizes[i-1];
      // Separate canvas per page only when necessary, to avoid painting over previous pages.
      const target: HTMLCanvasElement = doc.numPages===1 ? canvas : document.createElement('canvas');
      try {
        if(target!==canvas){target.width=size.width;target.height=size.height;}
        const ctx=target===canvas?context:target.getContext('2d',{alpha:false});
        if(!ctx)throw Error('Image rendering unavailable');
        await page.render({canvas:target,canvasContext:ctx,viewport,background:'#ffffff'}).promise;
        if(target!==canvas)context.drawImage(target,Math.floor((width-size.width)/2),y);
        y+=size.height;
      } finally { if(target!==canvas){target.width=0;target.height=0;}page.cleanup(); }
    }
    if (!stillAuthorized()) return;
    const mime=format==='png'?'image/png':'image/jpeg';
    const image=await new Promise<Blob>((resolve,reject)=>canvas!.toBlob(blob=>blob&&blob.type===mime?resolve(blob):reject(Error('Image encoding failed')),mime,format==='jpg'?0.98:undefined));
    if (!stillAuthorized()) return;
    const url=URL.createObjectURL(image);
    const anchor=document.createElement('a');
    try {anchor.href=url;anchor.download=filename+'.'+format;document.body.appendChild(anchor);anchor.click();}
    finally {anchor.remove();window.setTimeout(()=>URL.revokeObjectURL(url),30000);}
  } finally {
    if(canvas){canvas.width=0;canvas.height=0;}
    await task.destroy();
  }
}
