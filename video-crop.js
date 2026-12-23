/* Non-destructive, per-scene framing. One aspect ratio for the complete video. */
(function(root) {
  'use strict';
  const ASPECTS = ['16:9','4:3','1:1','9:16'];
  const ASPECT = a => ASPECTS.includes(a) ? a : '16:9';
  const ratio = a => { const [w,h]=ASPECT(a).split(':').map(Number);return w/h };
  const clamp = (v,min,max,fallback) => Number.isFinite(Number(v)) ? Math.max(min,Math.min(max,Number(v))) : fallback;
  function normalize(c) {
    if(c?.mode!=='fill')return {mode:'fit',zoom:1,x:.5,y:.5};
    return {mode:'fill',zoom:clamp(c.zoom,1,3,1),x:clamp(c.x,0,1,.5),y:clamp(c.y,0,1,.5)};
  }
  function geometry(sourceRatio, aspect, crop) {
    const r=ratio(aspect), sr=Number.isFinite(sourceRatio)&&sourceRatio>0?sourceRatio:r, c=normalize(crop);
    const scale=(c.mode==='fill'?Math.max(r/sr,1):Math.min(r/sr,1))*c.zoom;
    const w=sr*scale/r,h=scale;
    return {width:w,height:h,left:(1-w)*(w>1?c.x:.5),top:(1-h)*(h>1?c.y:.5)};
  }
  function apply(media, aspect, crop, sr) {
    if(!media)return;
    const update=()=>{
      const natural=media.tagName==='VIDEO'?media.videoWidth/media.videoHeight:media.naturalWidth/media.naturalHeight;
      const g=geometry(Number.isFinite(natural)&&natural>0?natural:sr,aspect,crop);
      Object.assign(media.style,{position:'absolute',width:(g.width*100)+'%',height:(g.height*100)+'%',left:(g.left*100)+'%',top:(g.top*100)+'%',objectFit:'fill',maxWidth:'none',maxHeight:'none'});
    };
    update();media.addEventListener(media.tagName==='VIDEO'?'loadedmetadata':'load',update,{once:true});
  }
  const custom=c=>normalize(c).mode==='fill';
  const identical=(a,b)=>JSON.stringify(normalize(a))===JSON.stringify(normalize(b));
  const api={ASPECTS,ASPECT,ratio,normalize,geometry,apply,custom,identical};
  if(typeof module!=='undefined'&&module.exports){module.exports=api;return}
  const icon=n=>'<i class="bi bi-'+n+'" aria-hidden="true"></i>';
  function open({media,src,scene,aspect,studio,onApply,restoreFocus}) {
    if(document.getElementById('vs-crop-modal'))return;
    const format=ASPECT(aspect), outputRatio=ratio(format), original=normalize(scene.crop);
    let draft={...original}, sourceRatio=media.width/media.height||outputRatio, applied=false, drag=null;
    const modal=document.createElement('div');modal.id='vs-crop-modal';modal.className='modal fade ib-modal';modal.tabIndex=-1;modal.setAttribute('aria-labelledby','vs-crop-title');
    modal.innerHTML='<div class="modal-dialog modal-lg modal-dialog-centered modal-dialog-scrollable"><div class="modal-content"><div class="modal-header"><h2 class="modal-title" id="vs-crop-title">Crop scene</h2><button class="btn-close" type="button" data-bs-dismiss="modal" aria-label="Close crop editor"></button></div><div class="modal-body"><div class="vs-crop-toolbar"><div class="ib-scope-nav nav" role="group" aria-label="Framing"><button type="button" class="nav-link" data-crop-mode="fit" title="Keep the entire frame visible">Fit</button><button type="button" class="nav-link" data-crop-mode="fill" title="Fill the output frame">Fill</button></div><span class="small text-secondary">'+format+'</span><button type="button" id="vs-crop-reset" class="btn btn-sm btn-outline-secondary ib-bulk-btn">'+icon('arrow-counterclockwise')+' Reset</button></div><div class="vs-crop-canvas"><div id="vs-crop-output" style="--vs-frame-ratio:'+outputRatio+'" tabindex="0" role="group" aria-label="Output crop frame. Use arrow keys to reposition when Fill is selected."><div class="vs-crop-guide" aria-hidden="true"></div></div></div><div class="vs-crop-controls"><div id="vs-crop-adjustments" hidden><label class="ib-form-label mb-0" for="vs-crop-zoom">Zoom</label><input id="vs-crop-zoom" class="form-range" type="range" min="1" max="3" step=".05" value="1"><span id="vs-crop-zoom-label" class="small text-secondary"></span></div><div class="small text-secondary" id="vs-crop-hint">Fit keeps the entire source visible; Fill removes empty borders.</div><details id="vs-crop-position" hidden><summary>Precise position</summary><div class="vs-crop-position-fields"><div><label class="ib-form-label" for="vs-crop-x">Horizontal</label><input id="vs-crop-x" class="form-range" type="range" min="0" max="100" value="50"></div><div><label class="ib-form-label" for="vs-crop-y">Vertical</label><input id="vs-crop-y" class="form-range" type="range" min="0" max="100" value="50"></div></div></details></div><div id="vs-crop-error" class="small text-danger" role="alert" hidden>Could not load the source frame.</div></div><div class="modal-footer"><button type="button" class="btn btn-sm btn-outline-secondary ib-bulk-btn" data-bs-dismiss="modal">Cancel</button><button type="button" class="btn btn-sm btn-primary" id="vs-crop-apply" disabled>Apply</button></div></div></div>';
    document.body.append(modal);const $=id=>modal.querySelector('#'+id), output=$('vs-crop-output');
    const preview=document.createElement(media.type==='video'?'video':'img');
    if(media.type==='video'){preview.muted=true;preview.playsInline=true;preview.preload='auto'}else preview.alt='Scene frame';
    output.prepend(preview);
    let lastFill=original.mode==='fill'?{...original}:normalize({mode:'fill'});
    let failed=false, loaded=false, shown=false;
    function draw() {
      const c=normalize(draft), g=geometry(sourceRatio,format,c);
      Object.assign(preview.style,{position:'absolute',width:g.width*100+'%',height:g.height*100+'%',left:g.left*100+'%',top:g.top*100+'%',objectFit:'fill'});
      modal.querySelectorAll('[data-crop-mode]').forEach(b=>{b.classList.toggle('active',b.dataset.cropMode===c.mode);b.setAttribute('aria-pressed',String(b.dataset.cropMode===c.mode))});
      $('vs-crop-adjustments').hidden=c.mode!=='fill';$('vs-crop-position').hidden=c.mode!=='fill';$('vs-crop-hint').textContent=c.mode==='fill'?'Drag to reposition the source. The outlined frame is the final crop.':'Fit keeps the entire source visible; Fill removes empty borders.';output.classList.toggle('is-pannable',c.mode==='fill');
      $('vs-crop-zoom').value=c.zoom;$('vs-crop-zoom-label').textContent=c.zoom.toFixed(2)+'×';$('vs-crop-x').value=c.x*100;$('vs-crop-y').value=c.y*100;
      $('vs-crop-x').disabled=g.width<=1.00001;$('vs-crop-y').disabled=g.height<=1.00001;
      $('vs-crop-reset').disabled=identical(c,null);$('vs-crop-apply').disabled=failed||!loaded||!shown||identical(c,original);
    }
    function ready(el){const w=media.type==='video'?el.videoWidth:el.naturalWidth,h=media.type==='video'?el.videoHeight:el.naturalHeight;if(w&&h)sourceRatio=w/h;if(media.type==='video'){const target=Math.max(0,Math.min(el.duration-.001,scene.sourceStart||0));const frameReady=()=>{if(el.readyState>=2&&!el.seeking&&Math.abs(el.currentTime-target)<.1){loaded=true;draw()}};el.addEventListener('loadeddata',frameReady);el.addEventListener('seeked',frameReady);try{el.currentTime=target}catch{}frameReady()}else loaded=true;draw()}
    [preview].forEach(el=>{el.addEventListener(media.type==='video'?'loadedmetadata':'load',()=>ready(el),{once:true});el.addEventListener('error',()=>{failed=true;$('vs-crop-error').hidden=false;draw()},{once:true});el.src=src});
    modal.querySelectorAll('[data-crop-mode]').forEach(b=>b.onclick=()=>{if(draft.mode==='fill')lastFill={...draft};draft=b.dataset.cropMode==='fill'?{...lastFill}:normalize(null);draw()});
    $('vs-crop-reset').onclick=()=>{draft=normalize(null);lastFill=normalize({mode:'fill'});draw()};
    $('vs-crop-zoom').oninput=e=>{draft.zoom=Number(e.target.value);draw()};$('vs-crop-x').oninput=e=>{draft.x=Number(e.target.value)/100;draw()};$('vs-crop-y').oninput=e=>{draft.y=Number(e.target.value)/100;draw()};
    output.addEventListener('pointerdown',e=>{if(e.button!==0||draft.mode!=='fill')return; e.preventDefault();output.focus({preventScroll:true});const g=geometry(sourceRatio,format,draft);drag={x:e.clientX,y:e.clientY,startX:draft.x,startY:draft.y,overflowX:(g.width-1)*output.clientWidth,overflowY:(g.height-1)*output.clientHeight};try{output.setPointerCapture(e.pointerId)}catch{}});
    output.addEventListener('pointermove',e=>{if(!drag)return;if(drag.overflowX>0)draft.x=clamp(drag.startX-(e.clientX-drag.x)/drag.overflowX,0,1,.5);if(drag.overflowY>0)draft.y=clamp(drag.startY-(e.clientY-drag.y)/drag.overflowY,0,1,.5);draw()});
    ['pointerup','pointercancel','lostpointercapture'].forEach(type=>output.addEventListener(type,()=>{drag=null}));
    output.addEventListener('keydown',e=>{if(draft.mode!=='fill'||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();if(e.key==='ArrowLeft'||e.key==='ArrowRight')draft.x=clamp(draft.x+(e.key==='ArrowLeft'?.025:-.025),0,1,.5);else draft.y=clamp(draft.y+(e.key==='ArrowUp'?.025:-.025),0,1,.5);draw()});
    const previousOverflow=document.body.style.overflow, instance=bootstrap.Modal.getOrCreateInstance(modal);
    studio?._focustrap?.deactivate();$('vs-crop-apply').onclick=()=>{if(!$('vs-crop-apply').disabled){applied=true;instance.hide()}};
    modal.addEventListener('hide.bs.modal',()=>{if(modal.contains(document.activeElement))document.activeElement.blur()});
    modal.addEventListener('hidden.bs.modal',()=>{[preview].forEach(el=>{el.removeAttribute('src');if(el.tagName==='VIDEO')el.load()});instance.dispose();modal.remove();document.body.classList.add('modal-open');document.body.style.overflow=previousOverflow;studio?._focustrap?.activate();if(applied)onApply(normalize(draft));requestAnimationFrame(()=>restoreFocus?.())},{once:true});
    modal.addEventListener('shown.bs.modal',()=>{shown=true;draw()},{once:true});draw();instance.show();[...document.querySelectorAll('.modal-backdrop')].at(-1)?.classList.add('vs-trim-backdrop');
  }
  root.VideoCropEditor={...api,open};
})(typeof window!=='undefined'?window:globalThis);
