/* Narrated presentation timeline. Browser speech is live, not a recorded audio asset. */
(() => {
  'use strict';
  const clean = value => String(value ?? '').replace(/\[\/?B\]/gi,'').replace(/\s+/g,' ').trim();
  function narration(slide) {
    const notes=clean(slide.notes);
    if(notes)return notes;
    return [clean(slide.title),...((slide.layout==='title'?[]:slide.bullets)||[]).map(clean)].filter(Boolean).join('. ');
  }
  function chunks(text) {
    const sentences=text.match(/[^.!?]+(?:[.!?]+|$)/g)||[text], out=[];
    for(const sentence of sentences){
      const words=sentence.trim().split(/\s+/).filter(Boolean);
      for(let i=0;i<words.length;i+=30)out.push(words.slice(i,i+30).join(' '));
    }
    return out;
  }
  function buildTimeline(slides) {
    let total=0;const segments=[],starts=[];
    const add=(slide,kind,text,duration)=>{segments.push({slide,kind,text,duration,start:total});total+=duration;};
    slides.forEach((sl,i)=>{
      starts.push(total);
      if(sl.transition&&sl.transition!=='none')add(i,'transition','',.55);
      const parts=chunks(narration(sl)).filter(Boolean);
      if(!parts.length)add(i,'hold','',2);
      else parts.forEach(text=>add(i,'speech',text,Math.max(.9,text.split(/\s+/).length*60/155+.18)));
    });
    return {segments,starts,total};
  }
  function create({slides,engine,utterance,notify=()=>{},now=()=>Date.now(),tickMs=100,timer=setInterval,clear=clearInterval}) {
    const plan=buildTimeline(slides);
    let idx=0,offset=0,mode='ready',rate=1,muted=false,captions=false,error='',active=null,epoch=0,clock=null,last=0,started=false,disposed=false;
    function view(){
      const seg=plan.segments[idx],slide=seg?.slide??0,pos=mode==='ended'?plan.total:(seg?.start||0)+offset;
      return {index:slide,position:pos,total:plan.total,slideElapsed:Math.max(0,pos-(plan.starts[slide]||0)),slideDuration:(plan.starts[slide+1]??plan.total)-(plan.starts[slide]||0),status:mode,rate,muted,captions,caption:seg?.text||'',error,speechAvailable:!!engine&&!!utterance};
    }
    function emit(){if(!disposed)notify(view());}
    function halt(){
      epoch++;if(clock!==null){clear(clock);clock=null;}
      if(active&&engine){try{engine.cancel();}catch(_){}}
      active=null;started=false;
    }
    function fail(msg){halt();mode='error';error=msg;emit();}
    function nextSegment(){
      halt();if(idx+1>=plan.segments.length){mode='ended';offset=plan.segments[idx]?.duration||0;emit();return;}
      idx++;offset=0;emit();if(mode==='playing')start();
    }
    function tick(){
      if(mode!=='playing'||disposed)return;
      const time=now(),elapsed=Math.max(0,(time-last)/1000);last=time;
      const seg=plan.segments[idx];if(!seg)return;
      const speech=seg.kind==='speech'&&!muted;
      if(speech&&!started){if(time-startRequest>8000)fail('Narration did not start. Retry or play muted.');return;}
      // Never advance speech on an estimate; the utterance end event is authoritative.
      offset=Math.min(seg.duration*(speech ? .97 : 1),offset+elapsed*rate);
      if(!speech&&offset>=seg.duration){nextSegment();return;}
      emit();
    }
    let startRequest=0;
    function start(){
      if(disposed||mode!=='playing')return;
      const seg=plan.segments[idx];if(!seg){mode='ended';emit();return;}
      const speech=seg.kind==='speech'&&!muted;
      if(speech&&(!engine||!utterance)){fail('Audio is unavailable in this browser. Play muted or try another browser.');return;}
      const token=++epoch;started=!speech;last=startRequest=now();
      clock=timer(tick,tickMs);
      if(speech){
        try{
          // Seeking and rate changes resume at the nearest word of the estimated segment.
          const text=seg.text,approx=Math.floor(text.length*offset/seg.duration);
          let cut=approx?text.lastIndexOf(' ',approx):0;cut=Math.max(0,cut);
          const u=utterance(text.slice(cut).trim()||text);active=u;u.rate=rate;
          u.onstart=()=>{if(token!==epoch||disposed)return;started=true;last=now();if(mode==='paused')engine.pause();emit();};
          u.onboundary=e=>{if(token!==epoch||disposed||mode!=='playing'||!Number.isFinite(e.charIndex))return;offset=Math.max(offset,Math.min(seg.duration*.97,seg.duration*(cut+e.charIndex)/Math.max(1,text.length)));emit();};
          u.onend=()=>{if(token!==epoch||disposed)return;active=null;nextSegment();};
          u.onerror=()=>{if(token!==epoch||disposed)return;fail('Narration could not play. Retry or play muted.');};
          if(engine.paused)engine.resume();
          engine.speak(u);
        }catch(_){fail('Narration could not play. Retry or play muted.');}
      }
      emit();
    }
    function play(){
      if(disposed||mode==='playing')return;
      if(mode==='ended'){idx=0;offset=0;}
      error='';mode='playing';last=now();
      if(active&&engine){
        try{engine.resume();if(!started)startRequest=now();if(clock===null)clock=timer(tick,tickMs);emit();return;}catch(_){halt();}
      }
      start();
    }
    function pause(){
      if(mode!=='playing'||disposed)return;
      mode='paused';if(clock!==null){clear(clock);clock=null;}
      if(active&&engine){try{engine.pause();}catch(_){halt();}}
      emit();
    }
    function goTo(position,keepPlaying=mode==='playing'){
      if(disposed||!plan.segments.length)return;
      halt();error='';
      const pos=Math.max(0,Math.min(plan.total,Number(position)||0));
      if(pos>=plan.total){idx=plan.segments.length-1;offset=plan.segments[idx].duration;mode='ended';emit();return;}
      idx=plan.segments.findIndex(s=>pos<s.start+s.duration);
      if(idx<0)idx=0;
      offset=pos-plan.segments[idx].start;mode=keepPlaying?'playing':'paused';emit();if(keepPlaying)start();
    }
    function nav(delta){const v=view(),dest=Math.max(0,Math.min(slides.length-1,v.index+delta));if(dest!==v.index)goTo(plan.starts[dest]);}
    function changeRate(value){const r=Number(value);if(![.75,1,1.25,1.5,2].includes(r)||r===rate)return;const p=view().position;rate=r;if(mode==='playing'||(mode==='paused'&&active))goTo(p);else emit();}
    function toggleMute(){const p=view().position;muted=!muted;if(mode==='playing'||(mode==='paused'&&active)||mode==='error')goTo(p,mode==='playing');else emit();}
    return {view,play,pause,toggle:()=>mode==='playing'?pause():play(),nav,seek:goTo,changeRate,toggleMute,toggleCaptions(){captions=!captions;emit();},dispose(){halt();disposed=true;},plan};
  }
  globalThis.SlidePlayback={buildTimeline,create,narration};
})();
