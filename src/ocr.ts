type OCRWorker={
  setParameters:(p:Record<string,string>)=>Promise<unknown>,
  recognize:(canvas:HTMLCanvasElement)=>Promise<{data:{text:string}}>,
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
export async function readPhoto(file:File,progress:(n:number)=>void,cancel:AbortSignal){
  const bitmap=await createImageBitmap(file)
  const canvas=document.createElement('canvas')
  const ratio=Math.min(2,1750/bitmap.width,3600/bitmap.height)
  canvas.width=Math.round(bitmap.width*ratio)
  canvas.height=Math.round(bitmap.height*ratio)
  const ctx=canvas.getContext('2d')!
  ctx.fillStyle='white'
  ctx.fillRect(0,0,canvas.width,canvas.height)
  ctx.filter='grayscale(100%) contrast(135%)'
  ctx.drawImage(bitmap,0,0,canvas.width,canvas.height)
  bitmap.close()
  const ocr=await getEngine()
  const worker=await ocr.createWorker('slv',1,{
    corePath:location.origin+'/ocr/tesseract-core-lstm.wasm.js',workerPath:location.origin+'/ocr/worker.min.js',
    langPath:location.origin+'/ocr',workerBlobURL:false,
    logger:({status,progress:p}:{status:string,progress:number})=>{
      if(status==='recognizing text')progress(Math.round(15+p*85))
    }
  })
  const stop=()=>{void worker.terminate()}
  try {
    cancel.throwIfAborted()
    cancel.addEventListener('abort',stop)
    await worker.setParameters({tessedit_pageseg_mode:'6',preserve_interword_spaces:'1'})
    return (await worker.recognize(canvas)).data.text
  } finally {cancel.removeEventListener('abort',stop);stop()}
}
