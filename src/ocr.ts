type OCRWorker={
  setParameters:(p:Record<string,string>)=>Promise<unknown>,
  recognize:(canvas:HTMLCanvasElement)=>Promise<{data:{text:string,confidence:number}}>,
  terminate:()=>Promise<unknown>
}
type Engine={createWorker:(language:string,mode:number,options:object)=>Promise<OCRWorker>}
declare global { interface Window {Tesseract?:Engine} }
async function getEngine(){
  if(!window.Tesseract)await new Promise<void>((resolve,reject)=>{
    const script=document.createElement('script')
    script.src='/ocr/tesseract.min.js'
    script.onload=()=>resolve()
    script.onerror=reject
    document.head.appendChild(script)
  })
  return window.Tesseract!
}
// Order screenshots have a column of dark quantity circles. Locate them by
// their silhouettes, so scrolling or a missed digit cannot shift later rows.
function orderBadges(ctx:CanvasRenderingContext2D){
  const {width,height}=ctx.canvas
  const left=Math.floor(width*0.84)
  const strip=ctx.getImageData(left,0,width-left,height)
  const badges:{x:number,y:number,size:number}[]=[]
  let start=0,min=width,max=0,area=0
  for(let y=0;y<=height;y++){
    let count=0,x0=width,x1=0
    for(let x=0;x<strip.width&&y<height;x++){
      // The canvas is grayscale. Only count dark pixels, ignoring separators.
      if(strip.data[4*(y*strip.width+x)+1]<120){
        count++
        x0=Math.min(x0,left+x)
        x1=left+x
      }
    }
    if(count>width*0.04){
      if(!area)start=y
      min=Math.min(min,x0)
      max=Math.max(max,x1)
      area+=count
      continue
    }
    if(!area)continue
    const size=max-min+1,h=y-start,density=area/(size*h)
    if(size>width*0.07&&size<width*0.14&&h>size*0.75&&h<size*1.1&&density>0.6&&density<0.9){
      badges.push({x:min,y:Math.round((start+y)/2),size})
    }
    min=width;max=area=0
  }
  const tolerance=width*0.015
  return badges.filter(b=>badges.some(other=>
    other!==b&&Math.abs(b.x-other.x)<tolerance&&Math.abs(b.size-other.size)<tolerance
  ))
}

async function readOrder(canvas:HTMLCanvasElement,badges:ReturnType<typeof orderBadges>,worker:OCRWorker,progress:(n:number)=>void,cancel:AbortSignal){
  const crop=document.createElement('canvas')
  const ctx=crop.getContext('2d',{willReadFrequently:true})!
  const rows:{name:string,price:string}[]=[]
  const left=Math.round(canvas.width*0.19)
  for(const {x,y,size} of badges){
    cancel.throwIfAborted()
    crop.width=x-left
    crop.height=Math.round(size*1.65)
    ctx.fillStyle='white'
    ctx.fillRect(0,0,crop.width,crop.height)
    ctx.drawImage(canvas,-left,Math.round(crop.height/2)-y)
    const {data}=await worker.recognize(crop)
    const text=data.text.trim().replace(/\s+/g,' ')
    const price=text.match(/\s+(\d{1,5}[.,]\s*\d{2})\s*(?:€|EUR)?$/i)
    rows.push({name:price?text.slice(0,price.index):text,price:price?.[1].replace(/\s/g,'')||''})
    progress(Math.round(15+65*rows.length/badges.length))
  }
  // Similar shapes on a normal receipt should not suppress full-page OCR.
  if(!rows.some(row=>row.price))return
  const lines:string[]=[]
  await worker.setParameters({tessedit_pageseg_mode:'10',tessedit_char_whitelist:'0123456789'})
  for(const [i,{x,y,size}] of badges.entries()){
    cancel.throwIfAborted()
    // Invert just the inside of the badge for dark-on-white digit recognition.
    crop.width=Math.round(size*0.7)
    crop.height=Math.round(size*0.6)
    ctx.drawImage(canvas,-x-Math.round((size-crop.width)/2),Math.round(crop.height/2)-y)
    const pixels=ctx.getImageData(0,0,crop.width,crop.height)
    for(let j=0;j<pixels.data.length;j+=4){
      pixels.data.fill(pixels.data[j+1]>150?0:255,j,j+3)
    }
    ctx.putImageData(pixels,0,0)
    const {data}=await worker.recognize(crop)
    const digit=data.text.trim()
    const qty=data.confidence>=60&&/^[1-9]\d{0,2}$/.test(digit)?digit:'?'
    const {name,price}=rows[i]
    lines.push((name||'?')+' '+qty+' × '+(price||'?')+' €')
    progress(Math.round(80+20*(i+1)/badges.length))
  }
  return lines.join('\n')
}

export async function readPhoto(file:File,progress:(n:number)=>void,cancel:AbortSignal){
  const bitmap=await createImageBitmap(file)
  const canvas=document.createElement('canvas')
  const ctx=canvas.getContext('2d')!
  function draw(ratio:number){
    canvas.width=Math.max(1,Math.round(bitmap.width*ratio))
    canvas.height=Math.max(1,Math.round(bitmap.height*ratio))
    ctx.fillStyle='white'
    ctx.fillRect(0,0,canvas.width,canvas.height)
    ctx.filter='grayscale(100%) contrast(135%)'
    ctx.drawImage(bitmap,0,0,canvas.width,canvas.height)
  }
  // Keep screen text close to its native resolution, unlike small receipt print.
  const screenWidth=Math.min(1024,Math.max(900,bitmap.width))
  draw(Math.min(2,screenWidth/bitmap.width,3600/bitmap.height))
  const badges=orderBadges(ctx)
  if(!badges.length)draw(Math.min(2,1750/bitmap.width,3600/bitmap.height))
  bitmap.close()
  cancel.throwIfAborted()
  const ocr=await getEngine()
  const worker=await ocr.createWorker('slv',1,{
    corePath:location.origin+'/ocr/tesseract-core-lstm.wasm.js',workerPath:location.origin+'/ocr/worker.min.js',
    langPath:location.origin+'/ocr',workerBlobURL:false,
    logger:({status,progress:p}:{status:string,progress:number})=>{
      if(!badges.length&&status==='recognizing text')progress(Math.round(15+p*85))
    }
  })
  const stop=()=>{void worker.terminate()}
  try {
    cancel.throwIfAborted()
    cancel.addEventListener('abort',stop)
    if(badges.length){
      await worker.setParameters({tessedit_pageseg_mode:'6'})
      const text=await readOrder(canvas,badges,worker,progress,cancel)
      if(text)return {text,order:true}
    }
    await worker.setParameters({tessedit_pageseg_mode:'6',preserve_interword_spaces:'1'})
    return {text:(await worker.recognize(canvas)).data.text,order:false}
  } finally {cancel.removeEventListener('abort',stop);stop()}
}
