/* Local, non-destructive video trim editor. Source files are never modified. */
(function () {
  'use strict';
  const icon = name => '<i class="bi bi-' + name + '" aria-hidden="true"></i>';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const button = (id, label, ico) => '<button type="button" id="' + id + '" class="btn btn-sm btn-outline-secondary ib-bulk-btn" title="' + label + '" aria-label="' + label + '">' + icon(ico) + '</button>';
  const hundredths = n => Math.round(Math.max(0,n||0)*100);
  const time = n => { const ms = hundredths(n); return String(Math.floor(ms / 6000)).padStart(2,'0') + ':' + String(Math.floor(ms / 100) % 60).padStart(2,'0') + '.' + String(ms % 100).padStart(2,'0') };
  // Reconcile displayed duration with displayed endpoints, including internal cuts.
  // The source ranges and exact duration used for playback remain unchanged.
  const displaySeconds = rs => rs.reduce((n,r)=>n+hundredths(r.end)-hundredths(r.start),0)/100;
  const displayDuration = rs => displaySeconds(rs).toFixed(2)+'s';
  const displayElapsed = (rs,t) => rs.reduce((n,r)=>n+hundredths(Math.max(r.start,Math.min(r.end,t)))-hundredths(r.start),0)/100;
  // Source scale uses readable, proportional ticks; include the true final time.
  function timelineTicks(total) {
    if(!Number.isFinite(total)||total<=0)return [0];
    const target=total/4, steps=[.01,.02,.05,.1,.2,.25,.5,1,2,5,10,15,30,60,120,300,600,900,1800];
    const step=steps.find(n=>n>=target)||Math.ceil(target/1800)*1800;
    const ticks=[0];
    for(let n=step;n<total-step*.55;n+=step)ticks.push(Number(n.toFixed(3)));
    ticks.push(total);return ticks;
  }
  function tickLabel(seconds,total) {
    if(total<60)return Number((hundredths(seconds)/100).toFixed(2))+'s';
    const cs=hundredths(seconds),n=Math.floor(cs/100), mins=Math.floor(n/60), secs=String(n%60).padStart(2,'0')+(cs%100?'.'+String(cs%100).padStart(2,'0'):'');
    return mins>=60?Math.floor(mins/60)+':'+String(mins%60).padStart(2,'0')+':'+secs:mins+':'+secs;
  }
  function controls(prefix, compact=false, extra='') {
    const transport=(id,label,ico,pressed=false)=>compact
      ? '<button type="button" id="'+id+'" class="btn btn-sm ib-mini-btn" title="'+label+'" aria-label="'+label+'" '+(pressed?'aria-pressed="false"':'')+'>'+icon(ico)+'</button>'
      : button(id,label,ico);
    return '<div class="vs-source-controls">' + transport(prefix+'-play','Play','play-fill') + '<span class="vs-source-time" id="'+prefix+'-time">00:00.00 / 00:00.00</span><input id="'+prefix+'-scrub" class="form-range" type="range" min="0" max="1" step=".01" value="0" aria-label="Seek edited video" '+(compact?'hidden':'')+'>' + transport(prefix+'-mute','Mute','volume-up',true) + '</div>';
  }
  function playback(video, prefix, ranges, onTime = () => {}, initial = null, trimPreview = false) {
    const $ = id => document.getElementById(prefix+'-'+id);
    const play = $('play'), scrub = $('scrub'), mute = $('mute'), label = $('time');
    let frame = 0, dead = false, pending = initial;
    const total = () => ranges().reduce((n,r) => n+r.end-r.start,0);
    function out(t) { let n=0; for(const r of ranges()) { if(t<=r.start) return n; if(t<r.end) return n+t-r.start; n+=r.end-r.start } return n }
    function source(t) { const rs=ranges(); for(const r of rs) { const len=r.end-r.start; if(t<len) return r.start+t; t-=len } return rs.at(-1)?.end || 0 }
    function seek(t) { if(!Number.isFinite(t))return; if(video.readyState>=1) { try { video.currentTime=Math.max(0,Math.min(t,video.duration)); } catch{} } else pending=t; draw(t) }
    function draw(t=video.currentTime) { const len=total(); scrub.max=len; scrub.value=out(t); const rs=ranges();const outside=trimPreview&&!rs.some(r=>t>=r.start-.001&&t<=r.end+.001);label.textContent=trimPreview?time(displayElapsed(rs,t))+' / '+time(displaySeconds(rs))+(outside?' · Outside selection':''):time(out(t))+' / '+time(len); onTime(t); play.disabled=!len || video.error!==null; }
    function state() { play.innerHTML=icon(video.paused?'play-fill':'pause-fill'); play.setAttribute('aria-label',video.paused?'Play':'Pause'); play.title=video.paused?'Play':'Pause'; }
    function tick() {
      if(dead || video.paused) return;
      const t=video.currentTime, rs=ranges(), r=rs.find(r=>t>=r.start-.015 && t<r.end-.015);
      if(!r) { const next=rs.find(r=>r.start>t+.01); if(next) seek(next.start); else { video.pause(); seek(rs.at(-1)?.end || 0); return } }
      draw(); frame=requestAnimationFrame(tick);
    }
    video.addEventListener('loadedmetadata',()=>{ seek(pending ?? ranges()[0]?.start ?? 0); pending=null; });
    video.addEventListener('timeupdate',()=>draw()); video.addEventListener('seeked',()=>draw());
    video.addEventListener('play',()=>{state();cancelAnimationFrame(frame);tick()});
    video.addEventListener('pause',()=>{state();cancelAnimationFrame(frame);draw()});
    video.addEventListener('ended',()=>{state();draw()}); video.addEventListener('error',()=>{play.disabled=true;label.textContent='Video unavailable'});
    play.onclick=()=>{ if(!video.paused){video.pause();return} const rs=ranges(); if(out(video.currentTime)>=total()-.025) seek(rs[0]?.start||0); else if(!rs.some(r=>video.currentTime>=r.start && video.currentTime<r.end)) seek(rs.find(r=>r.start>video.currentTime)?.start||rs[0]?.start||0); video.play().catch(()=>{label.textContent='Unable to play video';state()}) };
    scrub.oninput=()=>seek(source(Number(scrub.value)));
    mute.onclick=()=>{video.muted=!video.muted;mute.innerHTML=icon(video.muted?'volume-mute':'volume-up');mute.title=video.muted?'Unmute':'Mute';mute.setAttribute('aria-label',mute.title);mute.setAttribute('aria-pressed',String(video.muted));if(mute.classList.contains('ib-mini-btn'))mute.classList.toggle('active',video.muted)};
    if(video.readyState>=1)seek(initial??ranges()[0]?.start??0);else draw(initial??0);
    return { seek, refresh:()=>draw(), pause:()=>video.pause(), destroy:()=>{dead=true;cancelAnimationFrame(frame);video.pause()}, current:()=>video.currentTime };
  }
  function open({media,src,ranges,onApply,onClose,studio,initial}) {
    if(document.getElementById('vs-trim-modal'))return;
    const total=media.duration, minimum=Math.min(.2,total), original={start:media.start,end:media.end,cuts:structuredClone(media.cuts||[])};
    let draft=structuredClone(original), selection=null, selectionAnchor=null, history=[], future=[], applied=false, disposed=false, drag=null;
    const modal=document.createElement('div');
    modal.id='vs-trim-modal';modal.className='modal fade ib-modal';modal.tabIndex=-1;modal.setAttribute('aria-labelledby','vs-trim-title');
    modal.innerHTML='<div class="modal-dialog modal-lg modal-dialog-centered modal-dialog-scrollable"><div class="modal-content"><div class="modal-header"><div><h2 class="modal-title" id="vs-trim-title">Trim video</h2><div class="ib-modal-subtitle" id="vs-trim-subtitle">'+(media.name?esc(media.name)+' · ':'')+'Source '+time(total)+'</div></div><button class="btn-close" type="button" data-bs-dismiss="modal" aria-label="Close trim editor"></button></div><div class="modal-body"><div class="vs-trim-player-group"><div class="vs-trim-preview"><video id="vs-trim-video" playsinline preload="metadata"></video></div>'+controls('vs-trim-player',true)+'</div><div class="vs-trim-timeline"><div class="vs-trim-toolbar"><div class="small text-secondary" id="vs-trim-hint">Drag edges to trim. Drag inside to cut.<span class="visually-hidden"> Click to seek. Use Shift and arrow keys on the playhead to select a cut.</span></div><div class="ms-auto d-flex gap-2"><button type="button" id="vs-trim-undo" class="btn btn-sm ib-mini-btn" title="Undo" aria-label="Undo last edit">'+icon('arrow-return-left')+'</button><button type="button" id="vs-trim-redo" class="btn btn-sm ib-mini-btn" title="Redo" aria-label="Redo last edit">'+icon('arrow-return-right')+'</button></div></div><div class="vs-filmstrip" id="vs-filmstrip" aria-label="Source video timeline" aria-describedby="vs-trim-hint"><div class="vs-filmstrip-frames"></div><div id="vs-trim-masks"></div><div id="vs-trim-selection" hidden></div><div id="vs-trim-playhead" role="slider" tabindex="0" aria-label="Source playhead"><span class="tooltip-inner vs-trim-playhead-time" id="vs-trim-playhead-time" aria-hidden="true"></span></div><button type="button" class="vs-film-handle" data-edge="start" role="slider" aria-label="Trim start"></button><button type="button" class="vs-film-handle" data-edge="end" role="slider" aria-label="Trim end"></button></div><div id="vs-trim-scale" class="vs-trim-scale"></div><div class="vs-trim-cut-row" id="vs-trim-cut-row" hidden><span id="vs-trim-cut-label"></span><button type="button" class="btn btn-sm btn-outline-secondary ib-bulk-btn" id="vs-trim-clear">Clear selection</button><button type="button" class="btn btn-sm btn-outline-secondary ib-bulk-btn" id="vs-trim-remove">'+icon('scissors')+' Remove selection</button></div></div><div class="vs-trim-times"><div class="vs-trim-time-field"><label class="ib-form-label" for="vs-trim-start">In</label><div class="vs-trim-time-entry"><input type="number" id="vs-trim-start" class="form-control form-control-sm ib-form-control" min="0" step=".01"><span class="vs-trim-time-unit" aria-hidden="true">s</span><span class="vs-trim-timecode" id="vs-trim-start-time" aria-hidden="true">00:00.00</span></div></div><div class="vs-trim-time-field"><label class="ib-form-label" for="vs-trim-end">Out</label><div class="vs-trim-time-entry"><input type="number" id="vs-trim-end" class="form-control form-control-sm ib-form-control" min="0" step=".01"><span class="vs-trim-time-unit" aria-hidden="true">s</span><span class="vs-trim-timecode" id="vs-trim-end-time" aria-hidden="true">00:00.00</span></div></div></div><div class="small text-danger vs-trim-error" role="alert" id="vs-trim-error" hidden></div><div id="vs-trim-removed" class="vs-trim-removed"></div></div><div class="modal-footer"><span id="vs-trim-saved-note" class="small text-secondary me-auto" hidden>Current trim already applied.</span><button type="button" class="btn btn-sm btn-outline-secondary ib-bulk-btn" data-bs-dismiss="modal">Cancel</button><button type="button" class="btn btn-sm btn-primary" id="vs-trim-apply">Apply</button></div></div></div>';
    document.body.append(modal);
    const $=id=>modal.querySelector('#'+id), bar=$('vs-filmstrip'), video=$('vs-trim-video'), pct=n=>(n/total*100)+'%';
    const preview=video.parentElement;
    const setRatio=(w,h)=>{if(w>0&&h>0)preview.style.setProperty('--vs-trim-ratio',String(w/h))};
    setRatio(media.width,media.height);video.addEventListener('loadedmetadata',()=>setRatio(video.videoWidth,video.videoHeight));
    video.src=src; const getRanges=()=>ranges({...media,...draft}); const kept=()=>getRanges().reduce((n,r)=>n+r.end-r.start,0);
    const valid=()=>draft.end>draft.start && kept()>=minimum-.00001;
    const error=msg=>{$('vs-trim-error').hidden=!msg;$('vs-trim-error').textContent=msg};
    const changed=()=>JSON.stringify(draft)!==JSON.stringify(original);
    const snapshot=()=>structuredClone(draft);
    function position(el,n,min=0,max=total){el.style.left=pct(n);el.setAttribute('aria-valuemin',String(min));el.setAttribute('aria-valuemax',String(max));el.setAttribute('aria-valuenow',String(n));el.setAttribute('aria-valuetext',time(n))}
    function draw(updateInput=true) {
      const rs=getRanges(), masks=$('vs-trim-masks'); let cursor=0; masks.replaceChildren();
      const mask=(a,b)=>{if(b-a<.001)return;const el=document.createElement('div');el.className='vs-film-excluded';el.style.left=pct(a);el.style.width=pct(b-a);masks.append(el)};
      rs.forEach(r=>{mask(cursor,r.start);cursor=r.end});mask(cursor,total);
      rs.forEach(r=>{const outline=document.createElement('div');outline.className='vs-film-kept';outline.style.left=pct(r.start);outline.style.width=pct(r.end-r.start);masks.append(outline)});
      position(bar.querySelector('[data-edge=start]'),draft.start,0,draft.end-minimum);position(bar.querySelector('[data-edge=end]'),draft.end,draft.start+minimum,total);
      const selected=$('vs-trim-selection');selected.hidden=!selection;if(selection){selected.style.left=pct(selection.start);selected.style.width=pct(selection.end-selection.start)}
      $('vs-trim-cut-row').hidden=!selection;$('vs-trim-cut-label').textContent=selection?time(selection.start)+' – '+time(selection.end):'';
      if(updateInput){$('vs-trim-start').value=(hundredths(draft.start)/100).toFixed(2);$('vs-trim-end').value=(hundredths(draft.end)/100).toFixed(2)}
      $('vs-trim-start-time').textContent=time(draft.start);$('vs-trim-end-time').textContent=time(draft.end);
      $('vs-trim-apply').disabled=!valid()||!changed();
      $('vs-trim-apply').title=changed()?'Apply trim changes':'No trim changes to apply';
      $('vs-trim-saved-note').hidden=changed()||(original.start===0&&original.end===total&&!original.cuts.length);$('vs-trim-undo').disabled=!history.length;$('vs-trim-redo').disabled=!future.length;
      const removed=$('vs-trim-removed');removed.replaceChildren();draft.cuts.forEach((c,i)=>{const chip=document.createElement('button');chip.type='button';chip.className='btn btn-sm btn-outline-secondary ib-bulk-btn';chip.innerHTML=icon('arrow-counterclockwise')+' '+time(c.start)+' – '+time(c.end);chip.title='Restore removed range';chip.setAttribute('aria-label','Restore removed range '+time(c.start)+' to '+time(c.end));chip.onclick=()=>{history.push(snapshot());future=[];draft.cuts.splice(i,1);error('');draw()};removed.append(chip)});
      controller?.refresh();
    }
    // The preview shows edited time; the filmstrip and its playhead remain in source time.
    const initialRanges=getRanges();
    const initialPreview=Number.isFinite(initial)&&initialRanges.some(r=>initial>=r.start&&initial<=r.end)?initial:initialRanges[0]?.start||0;
    $('vs-trim-player-time').title='Trimmed preview: elapsed time / total duration';
    let controller=playback(video,'vs-trim-player',getRanges,t=>{
      const head=$('vs-trim-playhead'),readout=$('vs-trim-playhead-time');
      position(head,t);readout.textContent=time(t);head.classList.toggle('is-near-start',t/total<.1);head.classList.toggle('is-near-end',t/total>.9);
    },initialPreview,true);
    const bounds=(edge,t)=>{draft[edge]=Math.max(edge==='start'?0:draft.start+minimum,Math.min(edge==='start'?draft.end-minimum:total,t))};
    const change=(fn)=>{const prev=snapshot();fn();if(!valid()){draft=prev;error('Keep at least '+minimum.toFixed(2)+' seconds of video.');draw();return false}if(JSON.stringify(prev)!==JSON.stringify(draft)){history.push(prev);future=[]}error('');draw();return true};
    const fromX=x=>Math.max(0,Math.min(total,(x-bar.getBoundingClientRect().left)/bar.getBoundingClientRect().width*total));
    bar.addEventListener('pointerdown',e=>{if(e.button!==0)return;e.preventDefault();controller.pause();const edge=e.target.closest('[data-edge]')?.dataset.edge, playhead=e.target.id==='vs-trim-playhead';drag={edge,playhead,anchor:fromX(e.clientX),original:snapshot(),selection:selection?{...selection}:null,x:e.clientX,moved:false};bar.classList.toggle('vs-trim-seeking',true);try {bar.setPointerCapture(e.pointerId)}catch{}if(playhead)controller.seek(drag.anchor);if(edge||playhead)e.target.closest('[data-edge],#vs-trim-playhead')?.focus({preventScroll:true});selectionAnchor=null});
    bar.addEventListener('pointermove',e=>{if(!drag)return;const t=fromX(e.clientX);if(drag.edge){bounds(drag.edge,t);selection=null;controller.seek(draft[drag.edge])}else if(drag.playhead){controller.seek(t)}else if(drag.moved||Math.abs(e.clientX-drag.x)>4){drag.moved=true;selection={start:Math.max(draft.start,Math.min(t,drag.anchor)),end:Math.min(draft.end,Math.max(t,drag.anchor))};if(selection.end-selection.start<=.05)selection=null;controller.seek(Math.max(draft.start,Math.min(draft.end,t)))}draw()});
    function release(cancel){if(!drag)return;const prev=drag.original;if(cancel||!valid()){draft=prev;selection=drag.selection;if(!cancel)error('Keep at least '+minimum.toFixed(2)+' seconds of video.')}else{if(drag.edge&&JSON.stringify(prev)!==JSON.stringify(draft)){history.push(prev);future=[]}if(!drag.edge&&!drag.playhead&&!drag.moved){selection=null;controller.seek(drag.anchor)}error('')}drag=null;bar.classList.toggle('vs-trim-seeking',false);draw()}
    bar.addEventListener('pointerup',()=>release(false));bar.addEventListener('pointercancel',()=>release(true));bar.addEventListener('lostpointercapture',()=>release(true));
    bar.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;const edge=e.target.dataset.edge, head=e.target.id==='vs-trim-playhead';if(!edge&&!head)return;e.preventDefault();const now=edge?draft[edge]:controller.current();const t=e.key==='Home'?0:e.key==='End'?total:now+(e.key==='ArrowLeft'?-1:1)*(e.shiftKey&&edge?1:.1);controller.pause();if(head&&e.shiftKey){if(selectionAnchor===null)selectionAnchor=now;const bounded=Math.max(draft.start,Math.min(draft.end,t));selection={start:Math.max(draft.start,Math.min(selectionAnchor,bounded)),end:Math.min(draft.end,Math.max(selectionAnchor,bounded))};if(selection.end-selection.start<=.05)selection=null;controller.seek(bounded);draw();return}selectionAnchor=null;if(edge){change(()=>bounds(edge,t));controller.seek(draft[edge])}else controller.seek(Math.max(0,Math.min(total,t)))});
    ['start','end'].forEach(edge=>{$('vs-trim-'+edge).max=total;$('vs-trim-'+edge).onchange=e=>{const entered=Number(e.target.value),n=entered>total&&entered<=hundredths(total)/100?total:entered;if(!e.target.value||!Number.isFinite(n)||n<0||n>total||(edge==='start'?n>draft.end-minimum:n<draft.start+minimum)){error('Enter a valid time within the source duration.');draw();return}controller.pause();change(()=>{draft[edge]=n;selection=null});controller.seek(draft[edge])}});
    const focusTimeline=()=>$('vs-trim-playhead').focus({preventScroll:true});
    $('vs-trim-clear').onclick=()=>{selection=null;selectionAnchor=null;error('');draw();focusTimeline()};
    $('vs-trim-remove').onclick=()=>{controller.pause();if(selection&&!getRanges().some(r=>Math.min(r.end,selection.end)>Math.max(r.start,selection.start))){error('This range is already removed.');return}if(selection&&change(()=>draft.cuts.push({id:crypto.randomUUID?.()||String(Date.now()),...selection}))){selection=null;selectionAnchor=null;draw();focusTimeline()}};
    $('vs-trim-undo').onclick=()=>{if(!history.length)return;controller.pause();future.push(snapshot());draft=history.pop();selection=null;selectionAnchor=null;error('');draw();if(!history.length)focusTimeline()};
    $('vs-trim-redo').onclick=()=>{if(!future.length)return;controller.pause();history.push(snapshot());draft=future.pop();selection=null;selectionAnchor=null;error('');draw()};
    const scale=$('vs-trim-scale');timelineTicks(total).forEach((t,i,ticks)=>{const tick=document.createElement('span');tick.textContent=tickLabel(t,total);tick.style.left=pct(t);if(i===0)tick.className='is-first';else if(i===ticks.length-1)tick.className='is-last';scale.append(tick)});
    const frames=bar.querySelector('.vs-filmstrip-frames'), sampler=document.createElement('video');sampler.muted=true;sampler.preload='auto';sampler.playsInline=true;
    const count=8, cells=Array.from({length:count},()=>{const canvas=document.createElement('canvas');canvas.width=144;canvas.height=81;frames.append(canvas);return canvas});let frameIndex=0;
    function next(){if(disposed||frameIndex>=count){sampler.removeAttribute('src');sampler.load();return}try{sampler.currentTime=Math.min(total-.001,total*(frameIndex+.5)/count)}catch{}}
    sampler.onloadeddata=next;sampler.onseeked=()=>{if(disposed||frameIndex>=count)return;const c=cells[frameIndex++], ctx=c.getContext('2d');if(c&&sampler.videoWidth){const w=sampler.videoWidth,h=sampler.videoHeight,s=Math.max(c.width/w,c.height/h);ctx.drawImage(sampler,(c.width-w*s)/2,(c.height-h*s)/2,w*s,h*s)}next()};sampler.src=src;
    const parentFocus=document.activeElement, parentOverflow=document.body.style.overflow, instance=bootstrap.Modal.getOrCreateInstance(modal);
    studio?._focustrap?.deactivate();$('vs-trim-apply').onclick=()=>{if(valid()&&changed()){applied=true;instance.hide()}};
    modal.addEventListener('shown.bs.modal',()=>{document.querySelectorAll('.modal-backdrop').forEach((el,i,list)=>{if(i===list.length-1)el.classList.add('vs-trim-backdrop')});modal.focus({preventScroll:true})},{once:true});
    modal.addEventListener('hide.bs.modal',()=>{controller.destroy();if(modal.contains(document.activeElement))document.activeElement.blur()});
    modal.addEventListener('hidden.bs.modal',()=>{disposed=true;sampler.onloadeddata=sampler.onseeked=null;sampler.removeAttribute('src');sampler.load();video.removeAttribute('src');video.load();instance.dispose();modal.remove();document.body.classList.add('modal-open');document.body.style.overflow=parentOverflow;studio?._focustrap?.activate();if(applied)onApply(draft);onClose?.()},{once:true});
    draw();instance.show();document.querySelector('.modal-backdrop:last-of-type')?.classList.add('vs-trim-backdrop');
  }
  window.VideoTrimEditor={open,controls,playback,time,timelineTicks,tickLabel,displayDuration,displayElapsed};
})();
