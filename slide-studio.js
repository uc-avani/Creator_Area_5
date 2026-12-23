/* Presentation studio — prototype content generation, real editable per-lesson drafts. */
(() => {
  'use strict';
  const THEMES = {
    office: {name:'Office', accent:'2563EB', bg:'FFFFFF', ink:'1E293B', bullet:'334155'},
    ucertify: {name:'uCertify', accent:'B91C1C', bg:'FFFFFF', ink:'1F2937', bullet:'374151'},
    nature: {name:'Nature', accent:'15803D', bg:'F0FDF4', ink:'14532D', bullet:'14532D'},
    gallery: {name:'Gallery', accent:'7C3AED', bg:'F5F3FF', ink:'312E81', bullet:'312E81'}
  };
  const LAYOUTS = {right:'Text and image',left:'Image and text',text:'Text only',title:'Title and image'};
  const TRANSITIONS = {none:'None',fade:'Fade',slide:'Slide',concave:'Concave',convex:'Convex',zoom:'Zoom'};
  const ANIMATIONS = {none:'None','fade-up':'Fade Up','fade-out':'Fade Out','fade-down':'Fade Down','fade-left':'Fade Left','fade-right':'Fade Right','semi-fade-out':'Semi Fade Out',shrink:'Shrink','fade-in-out':'Fade In Then Out',grow:'Grow',strike:'Strike','hl-red':'Highlight Red','hl-green':'Highlight Green','hl-blue':'Highlight Blue','hl-curr-red':'Highlight Current Red','hl-curr-green':'Highlight Current Green','hl-curr-blue':'Highlight Current Blue',fade:'Fade',slide:'Fly in',zoom:'Zoom'};
  const esc = v => String(v ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const bold = v => esc(v).replace(/\[B\]([\s\S]*?)\[\/B\]/gi,'<strong>$1</strong>');
  const plain = v => String(v??'').replace(/\[\/?B\]/gi,'');
  const clone = v => JSON.parse(JSON.stringify(v));
  const uid = () => globalThis.crypto?.randomUUID?.() || Math.random().toString(36).slice(2)+Date.now();
  const urlSafe = v => /^(https?:\/\/|data:image\/(?:png|jpeg);base64,)/i.test(v||'') ? String(v) : '';
  const shortening = (s,n=70) => plain(s).length>n?plain(s).slice(0,n-1)+'…':plain(s);
  const delay = ms => new Promise(resolve=>setTimeout(resolve,ms));
  function newSlide(fields={}) {
    return {id:uid(),title:'Untitled slide',bullets:[''],notes:'',topic:'',image_url:'',prompt:'',generatedPrompt:'',sample:false,altText:'',decorative:false,layout:'right',transition:'none',animations:{title:'none',bullets:'none',image:'none'},...fields};
  }
  function parseScript(text, topic='') {
    let parsed;
    try {parsed=JSON.parse(text);}catch(e){throw new Error('Invalid JSON: '+e.message);}
    const rows=Array.isArray(parsed)?parsed:parsed?.slides;
    if(!Array.isArray(rows)||!rows.length||rows.length>100)throw new Error('Use a JSON array containing 1–100 slides.');
    const str=(val,field,index,optional=true)=>{
      if(val==null&&optional)return '';
      if(typeof val!=='string')throw new Error('Slide '+(index+1)+': '+field+' must be text.');
      return val;
    };
    return rows.map((row,i)=>{
      if(!row||typeof row!=='object'||Array.isArray(row))throw new Error('Slide '+(i+1)+' must be a JSON object.');
      const title=str(row.title,'title',i,false);
      if(!title.trim())throw new Error('Slide '+(i+1)+' needs a title.');
      const bullets=row.bullets??[];
      if(!Array.isArray(bullets)||bullets.some(b=>typeof b!=='string'))throw new Error('Slide '+(i+1)+': bullets must be an array of text strings.');
      const image=str(row.image_url,'image_url',i);
      if(image&&!/^https?:\/\//i.test(image)&&!/^data:image\/(png|jpeg);base64,/i.test(image))throw new Error('Slide '+(i+1)+': image_url must be an HTTP or HTTPS image URL, or an embedded PNG/JPEG.');
      return newSlide({title,bullets,notes:str(row.notes??row.narration,'notes',i),topic:str(row.topic,'topic',i)||topic,image_url:image,prompt:str(row.prompt,'prompt',i),altText:str(row.altText??row.alt_text,'alt text',i),decorative:row.decorative===true,layout:LAYOUTS[row.layout]?row.layout:'right',transition:TRANSITIONS[row.transition]?row.transition:'none',animations:Object.fromEntries(['title','bullets','image'].map(k=>[k,ANIMATIONS[row.animations?.[k]]?row.animations[k]:'none']))});
    });
  }
  function scriptJSON(slides) {
    return JSON.stringify(slides.map(({title,bullets,notes,topic,image_url,prompt,altText,decorative,layout,transition,animations})=>({title,bullets,notes,topic,...(image_url?{image_url}:{}),...(prompt?{prompt}:{}),...(altText?{altText}:{}),...(decorative?{decorative:true}:{}),layout,transition,animations})),null,2);
  }
  const sourceGuide = '<details><summary>Script formatting guide</summary><ul class="mb-1 mt-2 ps-3"><li>Use <code>"image_url": "https://example.com/image.jpg"</code> to add an image.</li><li>Wrap bold text in <code>[B]Your text[/B]</code>.</li><li>Keep the complete entry in valid JSON (double quotes and a slide array).</li></ul></details>';
  const mini = (theme,hasImage=true) => '<div class="ss-mini ss-theme-'+theme+'"><span class="ss-mini-title"></span><span class="ss-mini-line ss-mini-line-1"></span><span class="ss-mini-line ss-mini-line-2"></span><span class="ss-mini-line ss-mini-line-3"></span>'+(hasImage?'<span class="ss-mini-image"></span>':'')+'</div>';
  const thumbPreview=(slide,theme)=>'<div class="ss-mini ss-theme-'+theme+' ss-mini-live"><div class="ss-mini-live-title">'+bold(slide.title||'Untitled')+'</div><div class="ss-mini-live-body">'+(slide.layout!=='title'?'<ul>'+slide.bullets.slice(0,4).map(b=>'<li>'+bold(b)+'</li>').join('')+'</ul>':'')+(slide.layout!=='text'?(urlSafe(slide.image_url)?'<img alt="" src="'+esc(slide.image_url)+'">':'<span class="ss-mini-live-placeholder"></span>'):'')+'</div></div>';
  const ico = name => '<i class="bi bi-'+name+'" aria-hidden="true"></i>';
  const empty = (icon, title, detail) => '<div class="p-3 border rounded bg-light text-secondary text-center small">'+ico(icon)+'<div class="fw-semibold text-dark my-1">'+esc(title)+'</div>'+esc(detail)+'</div>';
  function mount(options) {
    const $=id=>document.getElementById(id), host=$('slide-studio');
    if(!host||host.dataset.mounted)return;
    host.dataset.mounted='true';
    const q=(selector,root=host)=>Array.from(root.querySelectorAll(selector));
    const hide=(id,yes)=>$(id)?.classList.toggle('d-none',yes);
    const text=(id,v)=>{if($(id))$(id).textContent=v;};
    const disable=(id,yes)=>{if($(id))$(id).disabled=!!yes;};
    const toast=options.toast||(()=>{});
    const states=new Map();
    let state, modalScope=[], pendingConfirm, speaking=false;
    let player=null,playerState=null,playerSlide=-1,playerMotionStatic=false,playerAnimations=[],seeking=false,scriptModalQueued=false;
    const storageKey=key=>'creator.slideStudio.v3.'+key;
    const getSlide=()=>state?.slides[state.index];
    const running=(s=state)=>s?.job?.status==='running';
    const scriptBusy=()=>running()&&state.job.kind==='script';
    const hasJob=()=>running();
    function getLesson() {
      const outline=$('curriculumSidebarAccordion');
      const all=outline?q('.chapter-accordion-item',outline):[];
      const title=options.getLessonTitle?.()||'Introduction';
      const strip=t=>t.replace(/^\s*\d+(?:\.\d+)*[.\s]*/, '').trim();
      const chapter=all.find(c=>c.querySelector('.clean-accordion-btn.active-chapter'))
        ||all.find(c=>strip(c.querySelector('.chapter-title')?.textContent||'')===title)||all[0];
      const key=chapter?.dataset.chapterNum||title;
      const topics=chapter?q('.sidebar-lesson-item',chapter).map(el=>{
        const id=el.dataset.lessonId;
        const title=(el.querySelector('.subtopic-text')?.textContent||el.querySelector('.lesson-title')?.textContent||'').trim().replace(/\s+/g,' ');
        return {id,title:strip(title)};
      }).filter(t=>t.id&&t.title):[];
      return {key,title:chapter?strip(chapter.querySelector('.chapter-title')?.textContent||title):title,topics};
    }
    function fresh(info) {
      return {...info,selected:[],theme:'office',method:'ai',manual:'',slides:[],index:0,tab:'script',scriptMode:'structured',jsonDraft:null,notesOpen:false,imageDetailsOpen:true,animationTarget:'bullets',animationMore:false,lastTool:'script',accessibilityEnabled:false,imagePropertiesOpen:false,job:null,dirty:false,resource:null};
    }
    function load(info) {
      const base=fresh(info);
      try{
        const saved=JSON.parse(localStorage.getItem(storageKey(info.key))||'null');
        if(saved?.slides&&Array.isArray(saved.slides)){
          Object.assign(base,saved,info,{job:null,dirty:false,tab:'script',scriptMode:'structured',jsonDraft:null,notesOpen:false,imageDetailsOpen:true,animationTarget:'bullets',animationMore:false,lastTool:'script',imagePropertiesOpen:false});
          delete base.audit;
          if(base.resource?.slides?.length)migrateLegacyResource(base);
          base.selected=(base.selected||[]).filter(id=>info.topics.some(t=>t.id===id));
          base.index=Math.max(0,Math.min(base.index,base.slides.length-1));
        }
      }catch(e){console.warn('Slide draft unavailable',e);}
      return base;
    }
    function sync() {
      const info=getLesson();
      if(state?.key===info.key){
        // The outline can be renamed or edited while the draft remains open.
        state.title=info.title;state.topics=info.topics;state.selected=state.selected.filter(id=>info.topics.some(t=>t.id===id));
        return;
      }
      stopNotes();closePlayer(false);
      if(!states.has(info.key))states.set(info.key,load(info));
      state=states.get(info.key);render();
    }
    function mark(s=state){s.dirty=true;}
    function persist(s=state,notify=true) {
      try {const {job,dirty,jsonDraft,...value}=s;localStorage.setItem(storageKey(s.key),JSON.stringify(value));s.dirty=false;if(notify)toast('Draft saved on this browser.');return true;}
      catch(e){if(notify)toast('Unable to save locally. Export the presentation to keep a copy.');return false;}
    }
    function themeTiles() {
      return Object.entries(THEMES).map(([id,t])=>'<button type="button" class="ss-theme-tile '+(state.theme===id?'active':'')+'" data-ss-theme="'+id+'" aria-pressed="'+(state.theme===id)+'">'+mini(id)+'<span class="text-truncate">'+esc(t.name)+'</span></button>').join('');
    }
    function renderScope(inModal=false) {
      const selected=inModal?modalScope:state.selected;
      const prefix=inModal?'ss-modal-':'ss-';
      const menu=$(prefix+'objectives-menu');
      const all=state.topics.length>0&&state.topics.every(t=>selected.includes(t.id));
      menu.innerHTML=state.topics.length?'<li><label class="dropdown-item d-flex align-items-center gap-2 mb-0"><input type="checkbox" class="form-check-input flex-shrink-0 m-0" data-ss-select-all="'+(inModal?'modal':'setup')+'" '+(all?'checked':'')+'><span>Select all</span></label></li><li><hr class="dropdown-divider"></li>'+state.topics.map(t=>'<li><label class="dropdown-item d-flex align-items-start gap-2 mb-0 '+(selected.includes(t.id)?'active':'')+'"><input type="checkbox" class="form-check-input flex-shrink-0 mt-0" data-ss-objective="'+esc(t.id)+'" data-ss-scope="'+(inModal?'modal':'setup')+'" '+(selected.includes(t.id)?'checked':'')+'><span>'+esc(t.id+' '+t.title)+'</span></label></li>').join(''):'<li><span class="dropdown-item-text text-secondary small">No subsections in this lesson</span></li>';
      const master=menu.querySelector('[data-ss-select-all]');if(master)master.indeterminate=selected.length>0&&!all;
      text(prefix+'objectives-trigger',selected.length?selected.length+' objective'+(selected.length===1?'':'s')+' selected':'Select objectives');
      const chosen=state.topics.filter(t=>selected.includes(t.id));
      hide(prefix+'objective-chips',!chosen.length);
      $(prefix+'objective-chips').innerHTML=chosen.map(t=>'<span class="ib-tag-chip ib-tag-neutral"><span class="text-truncate" title="'+esc(t.id+' '+t.title)+'">'+esc(t.id+' '+t.title)+'</span><button type="button" class="ib-tag-remove" data-ss-remove-objective="'+esc(t.id)+'" data-ss-scope="'+(inModal?'modal':'setup')+'" aria-label="Remove '+esc(t.title)+'">'+ico('x')+'</button></span>').join('');
      if(!inModal)disable('ss-start',scriptBusy()||(state.method==='ai'&&!selected.length));
    }
    function renderSetup() {
      $('ss-setup-themes').innerHTML=themeTiles();renderScope();
      q('[data-ss-method]').forEach(b=>{const active=b.dataset.ssMethod===state.method;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));});
      hide('ss-setup-manual',state.method!=='manual');
      $('ss-setup-json').value=state.manual;
      $('ss-start').innerHTML=ico(state.method==='ai'?'magic':'check2')+' '+(state.method==='ai'?'Generate Script':'Create Slides');
      disable('ss-start',scriptBusy()||(state.method==='ai'&&!state.selected.length));
      q('#ss-setup input,#ss-setup textarea,#ss-setup button').forEach(el=>{if(el.id!=='ss-start')el.disabled=scriptBusy();});
    }
    function renderThumbs() {
      text('ss-slide-count','('+state.slides.length+')');
      $('ss-thumbnail-list').innerHTML=state.slides.map((s,i)=>'<div class="ss-thumbnail '+(i===state.index?'active':'')+'" data-ss-thumb="'+esc(s.id)+'" draggable="'+(!running())+'"><div class="ss-thumbnail-heading"><span class="small text-secondary">'+(i+1)+'</span><div class="dropdown"><button type="button" class="btn btn-sm btn-link text-secondary ib-row-menu-trigger" data-bs-toggle="dropdown" data-bs-boundary="viewport" aria-expanded="false" aria-label="Slide '+(i+1)+' actions" '+(running()?'disabled':'')+'>'+ico('three-dots-vertical')+'</button><ul class="dropdown-menu ib-context-menu"><li><button type="button" class="dropdown-item" data-ss-slide-action="duplicate" data-ss-id="'+s.id+'">'+ico('copy')+' Duplicate</button></li><li><button type="button" class="dropdown-item" data-ss-slide-action="up" data-ss-id="'+s.id+'" '+(i===0?'disabled':'')+'>'+ico('arrow-up')+' Move up</button></li><li><button type="button" class="dropdown-item" data-ss-slide-action="down" data-ss-id="'+s.id+'" '+(i===state.slides.length-1?'disabled':'')+'>'+ico('arrow-down')+' Move down</button></li><li><hr class="dropdown-divider"></li><li><button type="button" class="dropdown-item text-danger" data-ss-slide-action="delete" data-ss-id="'+s.id+'" '+(state.slides.length===1?'disabled':'')+'>'+ico('trash3')+' Delete</button></li></ul></div></div><button type="button" class="ss-thumbnail-select" data-ss-select-slide="'+i+'" aria-current="'+(i===state.index?'true':'false')+'" aria-label="Slide '+(i+1)+': '+esc(plain(s.title))+'">'+thumbPreview(s,state.theme)+'<span class="ss-thumbnail-title" title="'+esc(plain(s.title))+'">'+esc(plain(s.title)||'Untitled slide')+'</span></button></div>').join('');
    }
    function imageHtml(s,editable) {
      const src=urlSafe(s.image_url);
      if(src)return '<img src="'+esc(src)+'" alt="'+esc(s.decorative?'':s.altText||'')+'" '+(editable?'data-ss-image-select="true" tabindex="0" role="button" aria-label="Edit slide image"':'')+'>';
      return editable?'<button type="button" class="ss-image-placeholder" data-ss-image-select="true">'+ico('image')+'<span>Add image</span></button>':'';
    }
    function fitCanvas(el){
      const width=el.clientWidth;if(!width)return;
      const fit=(node,initial,min)=>{
        if(!node||!node.clientHeight)return;
        let size=initial;node.style.fontSize=size+'cqw';
        while(node.scrollHeight>node.clientHeight+1&&size>min){size=Math.max(min,size-.15);node.style.fontSize=size+'cqw';}
      };
      fit(el.querySelector('.ss-slide-title'),4.65,2.3);
      fit(el.querySelector('.ss-bullets'),2.8,1.35);
      const title=el.querySelector('.ss-slide-title'),list=el.querySelector('.ss-bullets');
      const overflow=[title,list].some(n=>n&&n.scrollHeight>n.clientHeight+2);
      if(el.id==='ss-canvas')hide('ss-overflow-warning',!overflow);
    }
    function draw(slide,el,editable=false,animate=false) {
      const canEdit=editable&&!scriptBusy();
      const attr=field=>canEdit?' contenteditable="true" spellcheck="false" data-ss-content="'+field+'" role="textbox" aria-label="'+(field==='title'?'Slide title':'Key point')+'"':'';
      el.className='ss-slide-canvas ss-theme-'+state.theme;
      const showImage=slide.layout!=='text'&&(editable||slide.image_url);
      const showBullets=slide.layout!=='title';
      el.innerHTML='<div class="ss-slide-title" data-ss-element="title"'+attr('title')+'>'+bold(slide.title||'Untitled slide')+'</div><div class="ss-slide-content layout-'+(slide.layout==='left'?'image-left':slide.layout==='title'?'title-only':'default')+'">'+(showBullets?'<ul class="ss-bullets" data-ss-element="bullets">'+(slide.bullets.length?slide.bullets:['']).map((b,i)=>'<li data-ss-bullet="'+i+'"'+attr('bullet')+'>'+bold(b)+'</li>').join('')+'</ul>':'')+(showImage?'<div class="ss-image-frame" data-ss-element="image">'+imageHtml(slide,editable)+'</div>':'')+'</div>';
      if(animate){
        if((animate===true||animate==='transition')&&slide.transition!=='none')el.classList.add('ss-effect-'+slide.transition);
        Object.entries(slide.animations||{}).forEach(([key,effect])=>{if((animate===true||animate===key)&&effect!=='none')el.querySelector('[data-ss-element="'+key+'"]')?.classList.add('ss-effect-'+effect);});
      }
      if(editable)markAnimationTarget();
      fitCanvas(el);requestAnimationFrame(()=>fitCanvas(el));
      q('img',el).forEach(img=>img.addEventListener('error',()=>{const parent=img.parentElement;img.remove();parent.innerHTML=editable?'<button class="ss-image-placeholder" type="button" data-ss-image-select="true">'+ico('image')+' Image unavailable</button>':'<span class="small">Image unavailable</span>';}));
    }
    function renderCanvas(animate=false) {
      const s=getSlide();if(!s)return;
      draw(s,$('ss-canvas'),true,animate);
      $('ss-notes').value=s.notes||'';renderNotes();
      text('ss-counter','Slide '+(state.index+1)+' of '+state.slides.length);
      disable('ss-previous',state.index===0);disable('ss-next',state.index===state.slides.length-1);
      disable('ss-notes',scriptBusy());disable('ss-play-notes',!s.notes.trim()||!('speechSynthesis' in window));
    }
    function scriptPanel(s) {
      const jsonMode=state.scriptMode==='json';
      return '<div class="d-flex justify-content-between align-items-center gap-2 flex-wrap mb-3"><span class="ib-list-heading">Script</span><div class="nav ib-scope-nav gap-1" role="group" aria-label="Script mode"><button type="button" class="nav-link '+(!jsonMode?'active':'')+'" data-ss-script-mode="structured" aria-pressed="'+(!jsonMode)+'">Structured</button><button type="button" class="nav-link '+(jsonMode?'active':'')+'" data-ss-script-mode="json" aria-pressed="'+jsonMode+'">JSON</button></div></div>'+
      (jsonMode?'<label class="ib-form-label" for="ss-json-editor">Full presentation script</label><textarea id="ss-json-editor" class="form-control ib-form-control font-monospace" rows="12" spellcheck="false">'+esc(state.jsonDraft??scriptJSON(state.slides))+'</textarea><div class="ss-format-guide mt-2">'+sourceGuide+'</div><div id="ss-json-error" class="small text-danger mt-2" role="alert"></div><button type="button" class="btn btn-sm btn-primary mt-2" id="ss-apply-json">Apply script</button>':
      '<label class="ib-form-label" for="ss-field-title">Title</label><input type="text" id="ss-field-title" data-ss-field="title" class="form-control ib-form-control mb-3" value="'+esc(s.title)+'"><label class="ib-form-label" for="ss-field-bullets">Key points</label><textarea id="ss-field-bullets" data-ss-field="bullets" class="form-control ib-form-control mb-1" rows="7" placeholder="One point per line">'+esc(s.bullets.join('\n'))+'</textarea><div class="small text-secondary mb-3">One point per line.</div>'+'<div class="ss-form-section"><span class="ib-form-label d-block">Objective</span><span class="ib-tag-chip ib-tag-neutral text-break">'+esc(s.topic||'No objective assigned')+'</span></div>');
    }
    // Only image-enabled layouts participate. Existing images and custom prompts
    // are preserved; stale AI images are explicitly confirmed before replacement.
    function imagePlan(s){
      const eligible=s.slides.filter(sl=>sl.layout!=='text');
      const stale=sl=>!!sl.image_url&&sl.sample&&sl.generatedPrompt!==sl.prompt;
      const pending=eligible.filter(sl=>!sl.image_url||stale(sl));
      const missing=pending.filter(sl=>!sl.prompt.trim());
      const allMissing=eligible.filter(sl=>!sl.prompt.trim());
      const ready=eligible.length-pending.length;
      return {eligible,pending,missing,allMissing,ready,stale};
    }
    function imageStatus(sl){
      const job=state.job;
      if(sl.layout==='text')return 'Text only';
      if(job?.kind==='images'&&job.remaining?.includes(sl.id)){
        if(job.status==='error'&&job.failedId===sl.id)return 'Failed';
        if(job.status==='running')return job.currentId===sl.id?'Generating':'Queued';
      }
      return sl.image_url?(sl.sample&&sl.generatedPrompt!==sl.prompt?'Needs update':'Created'):sl.prompt.trim()?'Prompt ready':'Not created';
    }
    function imageFeedback(sl){
      const status=imageStatus(sl);
      // The thumbnail distinguishes empty/created images; only actionable or
      // temporary exceptions need a cue in the row.
      const cue=status==='Generating'
        ? '<span class="spinner-border spinner-border-sm text-primary" aria-hidden="true"></span>'
        :status==='Failed'?'<i class="bi bi-exclamation-circle text-danger" aria-hidden="true"></i>'
        :status==='Needs update'?'<i class="bi bi-exclamation-circle text-warning" aria-hidden="true"></i>':'';
      const label=status==='Generating'?'Generating image':status==='Failed'?'Image generation failed':status==='Needs update'?'Image needs update':'';
      return '<span data-ss-image-feedback="'+esc(sl.id)+'" class="ss-image-feedback" '+(cue?'title="'+esc(label)+'"':'hidden')+'>'+cue+(label?'<span class="visually-hidden">'+esc(label)+'</span>':'')+'</span>';
    }
    function imageThumb(sl){
      return urlSafe(sl.image_url)&&sl.layout!=='text'?'<img alt="" src="'+esc(sl.image_url)+'">':ico('image');
    }
    function imageActions(s){
      const plan=imagePlan(s),isBusy=running(s);
      const mode=plan.missing.length?'prompts':plan.pending.length?'images':'';
      const batchBusy=isBusy&&s.job.kind==='images'&&s.job.total>1;
      const promptBusy=isBusy&&s.job.kind==='prompts';
      const label=promptBusy?'Generating prompts…':batchBusy?'Generating images…':mode==='prompts'?'Generate prompts':'Generate all ('+plan.pending.length+')';
      // A single fixed-slot primary action, with less frequent operations in the shared menu.
      return '<div class="ss-image-toolbar"><div class="ss-image-toolbar-heading"><span class="ib-list-heading">Images</span><span class="small text-secondary" id="ss-image-summary">'+(plan.eligible.length?plan.ready+' of '+plan.eligible.length+' ready':'No image-enabled slides')+'</span></div><div class="d-flex align-items-center gap-1 flex-shrink-0"><button id="ss-image-primary" type="button" data-ss-image-primary="'+mode+'" class="btn btn-sm btn-primary '+(!mode&&!batchBusy&&!promptBusy?'d-none':'')+'" '+(isBusy?'disabled':'')+'>'+esc(label)+'</button><div class="dropdown"><button type="button" class="btn btn-sm btn-link text-secondary ib-row-menu-trigger" data-bs-toggle="dropdown" aria-expanded="false" aria-label="All image actions" '+(isBusy||!plan.eligible.length?'disabled':'')+'>'+ico('three-dots-vertical')+'</button><ul class="dropdown-menu dropdown-menu-end ib-context-menu"><li class="'+(plan.allMissing.length>plan.missing.length?'':'d-none')+'"><button type="button" id="ss-generate-missing-prompts" class="dropdown-item" '+(!plan.allMissing.length?'disabled':'')+'>'+ico('magic')+' Generate missing prompts</button></li><li><button type="button" id="ss-regenerate-prompts" class="dropdown-item" '+(!plan.eligible.some(sl=>sl.prompt.trim())?'disabled':'')+'>'+ico('arrow-clockwise')+' Regenerate prompts</button></li><li><button type="button" id="ss-regenerate-all-images" class="dropdown-item" '+(plan.allMissing.length||!plan.eligible.some(sl=>sl.image_url)?'disabled':'')+'>'+ico('images')+' Regenerate all images</button></li></ul></div></div></div>';
    }
    function imageDetails(s){
      const locked=running()&&(state.job.kind==='prompts'&&state.job.ids.includes(s.id)||state.job.kind==='images'&&state.job.ids.includes(s.id));
      const isGenerating=state.job?.kind==='images'&&running()&&state.job.currentId===s.id;
      const currentLabel=s.image_url?'Regenerate':'Generate';
      if(s.layout==='text')return '<div class="ss-image-details" id="ss-image-details"><div class="small text-secondary">This slide contains text only.</div></div>';
      const preview=urlSafe(s.image_url)?'<img class="ss-image-preview" src="'+esc(s.image_url)+'" alt="'+esc(s.decorative?'':(s.altText||plain(s.title)||'Slide image preview'))+'">':'';
      return '<div class="ss-image-details" id="ss-image-details">'+preview+'<label class="ib-form-label" for="ss-image-prompt">Visual prompt</label><textarea id="ss-image-prompt" class="form-control ib-form-control" data-ss-field="prompt" rows="3" placeholder="Describe the image" '+(locked?'disabled':'')+'>'+esc(s.prompt)+'</textarea>'+
      '<div class="d-flex align-items-center justify-content-between flex-wrap gap-2 mt-2"><div class="dropdown"><button type="button" class="btn btn-sm btn-outline-secondary ib-bulk-btn dropdown-toggle" id="ss-image-source" data-bs-toggle="dropdown" aria-expanded="false" '+(locked?'disabled':'')+'>'+(s.image_url?'Replace image':'Add image')+'</button><ul class="dropdown-menu ib-context-menu"><li><button type="button" class="dropdown-item" id="ss-open-upload">'+ico('upload')+' Upload image</button></li><li><button type="button" class="dropdown-item" id="ss-open-image-url">'+ico('link-45deg')+' From URL</button></li>'+'</ul></div>'+(s.image_url?'<div class="dropdown"><button type="button" class="btn btn-sm btn-link text-secondary ib-row-menu-trigger" data-bs-toggle="dropdown" aria-expanded="false" aria-label="Image actions" '+(locked?'disabled':'')+'>'+ico('three-dots-vertical')+'</button><ul class="dropdown-menu ib-context-menu"><li><button type="button" class="dropdown-item text-danger" id="ss-remove-image">'+ico('trash3')+' Remove image</button></li></ul></div>':'')+'<button id="ss-generate-image" type="button" class="btn btn-sm btn-outline-secondary ib-bulk-btn" '+(!s.prompt.trim()||running()?'disabled':'')+'>'+(isGenerating?'<span class="spinner-border spinner-border-sm" aria-hidden="true"></span> Generating':ico('magic')+' '+currentLabel)+'</button></div>'+
      (s.image_url?'<div class="ss-form-section"><button type="button" class="btn btn-sm btn-link text-body text-decoration-none p-0" id="ss-image-properties" aria-expanded="'+state.imagePropertiesOpen+'" aria-controls="ss-image-properties-body" '+(locked?'disabled':'')+'>Image properties '+ico(state.imagePropertiesOpen?'chevron-up':'chevron-down')+'</button><div id="ss-image-properties-body" class="mt-2 '+(state.imagePropertiesOpen?'':'d-none')+'"><label class="ib-form-label" for="ss-alt-text">Alternative text</label><textarea id="ss-alt-text" data-ss-field="altText" class="form-control ib-form-control" rows="2" '+(s.decorative||locked?'disabled':'')+' placeholder="Describe the image">'+esc(s.altText)+'</textarea><div class="form-check mt-2"><input type="checkbox" id="ss-decorative" class="form-check-input" '+(s.decorative?'checked':'')+' '+(locked?'disabled':'')+'><label for="ss-decorative" class="form-check-label">Decorative image</label></div></div></div>':'')+'</div>';
    }
    function imagePanel(s){
      return '<div id="ss-image-toolbar">'+imageActions(state)+'</div><div id="ss-image-job" class="d-none"></div><div class="ss-image-list">'+state.slides.map((sl,i)=>{
        const selected=i===state.index,expanded=selected&&state.imageDetailsOpen!==false;
        return '<div class="ss-image-row '+(selected?'active':'')+'"><button type="button" class="ss-image-row-trigger" data-ss-image-row="'+i+'" aria-expanded="'+expanded+'"'+(expanded?' aria-controls="ss-image-details"':'')+'><span class="ss-image-row-thumb" data-ss-image-thumbnail="'+esc(sl.id)+'">'+imageThumb(sl)+'</span><span class="ss-image-row-label text-truncate" title="'+esc(plain(sl.title))+'">'+(i+1)+'. '+esc(plain(sl.title)||'Untitled slide')+'</span>'+imageFeedback(sl)+ico(expanded?'chevron-up':'chevron-down')+'</button>'+(expanded?imageDetails(sl):'')+'</div>';
      }).join('')+'</div>';
    }
    function refreshImagePanelStatus(){
      if(state.tab!=='images'||!$('ss-image-toolbar'))return;
      $('ss-image-toolbar').innerHTML=imageActions(state);
      state.slides.forEach(sl=>{
        const feedback=q('[data-ss-image-feedback]').find(el=>el.dataset.ssImageFeedback===sl.id);
        if(feedback)feedback.outerHTML=imageFeedback(sl);
        const thumb=q('[data-ss-image-thumbnail]').find(el=>el.dataset.ssImageThumbnail===sl.id);
        if(thumb)thumb.innerHTML=imageThumb(sl);
      });
      const slide=getSlide(),btn=$('ss-generate-image');if(btn){
        const generating=state.job?.kind==='images'&&running()&&state.job.currentId===slide.id;
        btn.disabled=!slide.prompt.trim()||running();
        btn.innerHTML=generating?'<span class="spinner-border spinner-border-sm" aria-hidden="true"></span> Generating':ico('magic')+' '+(slide.image_url?'Regenerate':'Generate');
      }
      renderProgress();
    }
    const commonAnimations=['none','fade-up','fade-out','fade-left','fade-right','grow','shrink','strike','hl-blue'];
    const targetLabels={title:'Title',bullets:'Key points',image:'Image'};
    function motionArt(kind,effect,target,live=false){
      const frame=(x,y,w,h,opacity=1)=>'<g opacity="'+opacity+'"><rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="2" fill="white" stroke="#94a3b8"/><path d="M'+(x+5)+' '+(y+7)+'h'+(w*.7)+' M'+(x+5)+' '+(y+14)+'h'+(w*.35)+' M'+(x+5)+' '+(y+19)+'h'+(w*.35)+'" stroke="#64748b" stroke-width="2" stroke-linecap="round"/><rect x="'+(x+w*.56)+'" y="'+(y+13)+'" width="'+(w*.34)+'" height="'+(h*.43)+'" rx="1" fill="#bfdbfe"/></g>';
      const arrow=(x,y,dx,dy)=>'<path d="M'+x+' '+y+'l'+dx+' '+dy+'" stroke="#2563eb" stroke-width="2" marker-end="url(#arr-'+kind+'-'+effect+'-'+(live?'l':'s')+')" stroke-linecap="round"/>';
      const defs='<defs><marker id="arr-'+kind+'-'+effect+'-'+(live?'l':'s')+'" markerWidth="5" markerHeight="5" refX="4" refY="2.5" orient="auto"><path d="M0 0L5 2.5 0 5" fill="#2563eb"/></marker></defs>';
      let art='';
      if(kind==='transition'){
        if(live)art='<g class="ss-live-graphic">'+frame(20,12,80,45)+'</g>';
        else if(effect==='fade')art=frame(12,10,76,43,.27)+frame(32,20,76,43);
        else if(effect==='slide')art=frame(8,12,67,38,.28)+frame(44,21,67,38)+arrow(12,60,24,0);
        else if(effect==='zoom')art=frame(12,6,96,54,.28)+frame(35,19,50,29)+arrow(34,18,-14,-8)+arrow(85,48,14,8);
        else if(effect==='concave'||effect==='convex'){const inner=effect==='concave';art='<path d="'+(inner?'M13 11L60 23 107 11V58L60 46 13 58Z':'M13 23L60 10 107 23V46L60 59 13 46Z')+'" fill="white" stroke="#94a3b8"/><path d="M60 '+(inner?'23V46':'10V59')+'" stroke="#2563eb" stroke-width="2"/><path d="M23 31l27 '+(inner?'5':'-5')+' M23 39l27 '+(inner?'5':'-5')+' M70 34l25 '+(inner?'-5':'5')+'" stroke="#94a3b8" stroke-width="2"/>';}
        else art=frame(20,12,80,45);
      }else{
        const graphic=(opacity=1)=>'<g opacity="'+opacity+'">'+(target==='image'?'<rect x="38" y="15" width="44" height="36" rx="3" fill="#dbeafe" stroke="#94a3b8"/><circle cx="69" cy="25" r="4" fill="#64748b"/><path d="M41 47l13-14 9 9 7-6 9 11" fill="#64748b"/>':target==='title'?'<text x="60" y="45" text-anchor="middle" font-size="31" font-weight="600" fill="#334155">Aa</text>':'<g fill="#334155"><circle cx="32" cy="22" r="3"/><circle cx="32" cy="33" r="3"/><circle cx="32" cy="44" r="3"/><rect x="41" y="19" width="48" height="5" rx="2"/><rect x="41" y="30" width="41" height="5" rx="2"/><rect x="41" y="41" width="34" height="5" rx="2"/></g>')+'</g>';
        const highlight=effect.startsWith('hl-'),current=effect.startsWith('hl-curr-')&&target==='bullets';
        const color=effect.endsWith('red')?'#fee2e2':effect.endsWith('green')?'#dcfce7':'#dbeafe';
        const body=(highlight?'<rect class="ss-highlight-graphic" x="24" y="13" width="72" height="'+(current?15:39)+'" rx="3" fill="'+color+'"/>':'')+graphic(live?1:effect.includes('fade-out')?.42:1)+(effect==='strike'?'<path class="ss-strike-graphic" d="'+(target==='bullets'?'M28 22H92 M28 33H85 M28 44H79':'M28 33H92')+'" stroke="#334155" stroke-width="2"/>':'');
        art=live?'<g class="ss-live-graphic">'+body+'</g>':body;
        if(!live){
          if(effect==='fade-up')art+=arrow(102,47,0,-25);
          if(effect==='fade-down')art+=arrow(102,19,0,25);
          if(effect==='fade-left')art+=arrow(100,56,-24,0);
          if(effect==='fade-right'||effect==='slide')art+=arrow(20,56,24,0);
          if(effect==='grow'||effect==='zoom')art+=arrow(87,18,14,-9)+arrow(33,48,-14,9);
          if(effect==='shrink')art+=arrow(101,9,-14,9)+arrow(19,57,14,-9);
          if(effect==='fade'||effect==='fade-in-out'||effect==='fade-out'||effect==='semi-fade-out')art+='<path d="M13 13V53 M107 13V53" stroke="#94a3b8" stroke-dasharray="3 3"/>';
        }
      }
      return '<svg viewBox="0 0 120 66" aria-hidden="true" focusable="false">'+defs+art+'</svg>';
    }
    function motionTile(kind,effect,name,current,target){
      const active=effect===current;
      return '<button type="button" class="ss-motion-tile '+(active?'active':'')+'" data-ss-motion="'+kind+'" data-ss-effect="'+effect+'" aria-pressed="'+active+'" aria-label="'+esc(name)+'"><span class="ss-motion-preview"><span class="ss-motion-story">'+motionArt(kind,effect,target)+'</span><span class="ss-motion-live">'+motionArt(kind,effect,target,true)+'</span></span><span class="ss-motion-label">'+esc(name)+'</span></button>';
    }
    function motionPanel(s,kind){
      const isTransition=kind==='transition',target=state.animationTarget;
      const current=isTransition?s.transition:s.animations?.[target]||'none';
      const gallery=entries=>'<div class="ss-motion-grid">'+entries.map(([effect,name])=>motionTile(kind,effect,name,current,target)).join('')+'</div>';
      const more=state.animationMore||!commonAnimations.includes(current);
      return '<div class="d-flex align-items-center justify-content-between gap-2 mb-2"><span class="ib-list-heading">'+(isTransition?'Transition':'Animation')+'</span><button type="button" id="ss-preview-motion" class="btn btn-sm btn-outline-secondary ib-bulk-btn" aria-label="Replay preview" title="Replay preview">'+ico('arrow-counterclockwise')+'</button></div>'+
      (isTransition?gallery(Object.entries(TRANSITIONS))+'<button type="button" id="ss-apply-transitions" class="btn btn-sm btn-outline-secondary ib-bulk-btn mt-3" '+(state.slides.length<2?'disabled':'')+'>Apply to all</button><p class="small text-secondary mt-3 mb-0">Concave and Convex export as Fade.</p>':
      '<div class="nav ib-scope-nav gap-1 flex-wrap mb-3" role="group" aria-label="Animate element">'+Object.entries(targetLabels).map(([k,label])=>'<button type="button" class="nav-link '+(k===target?'active':'')+'" data-ss-animation-target="'+k+'" aria-pressed="'+(k===target)+'" '+((k==='image'&&s.layout==='text'||k==='bullets'&&s.layout==='title')?'disabled':'')+'>'+label+'</button>').join('')+'</div>'+gallery(Object.entries(ANIMATIONS).filter(([key])=>commonAnimations.includes(key)))+
      '<button type="button" class="btn btn-sm btn-link text-decoration-none px-0 mt-2" id="ss-more-effects" aria-expanded="'+more+'" aria-controls="ss-extra-effects">'+(more?'Fewer effects':'More effects')+' '+ico(more?'chevron-up':'chevron-down')+'</button><div id="ss-extra-effects" class="'+(more?'':'d-none')+'">'+gallery(Object.entries(ANIMATIONS).filter(([key])=>!commonAnimations.includes(key)))+'</div><p class="small text-secondary mt-3 mb-0">Element animations are available in presentation preview, not PPTX export.</p>');
    }
    function markAnimationTarget(){
      q('#ss-canvas [data-ss-element]').forEach(el=>el.classList.toggle('ss-animation-selected',state.tab==='animations'&&el.dataset.ssElement===state.animationTarget));
    }
    function selectAnimationTarget(target){
      if(!targetLabels[target]||state.animationTarget===target)return;
      state.animationTarget=target;state.animationMore=false;renderInspector();markAnimationTarget();
    }
    let previewTimer;
    function previewMotion(kind){
      clearTimeout(previewTimer);
      const canvas=$('ss-canvas'),s=getSlide();if(!s)return;
      draw(s,canvas,true,kind);
      previewTimer=setTimeout(()=>{[canvas,...q('[data-ss-element]',canvas)].forEach(el=>Array.from(el.classList).filter(c=>c.startsWith('ss-effect-')).forEach(c=>el.classList.remove(c)));},1200);
    }
    function renderNotes(){
      hide('ss-notes-body',!state.notesOpen);
      const b=$('ss-notes-toggle');b.setAttribute('aria-expanded',String(state.notesOpen));b.innerHTML='Speaker notes '+ico(state.notesOpen?'chevron-up':'chevron-down');
    }
    function renderInspector() {
      const s=getSlide();if(!s)return;
      const p=$('ss-inspector'), tab=state.tab;
      p.setAttribute('aria-label',tab[0].toUpperCase()+tab.slice(1)+' settings');
      if(tab==='script')p.innerHTML=scriptPanel(s);
      else if(tab==='images')p.innerHTML=imagePanel(s);
      else if(tab==='design')p.innerHTML='<div class="ib-list-heading mb-3">Theme</div><div class="ss-theme-grid">'+themeTiles()+'</div>';
      else if(tab==='transitions')p.innerHTML=motionPanel(s,'transition');
      else if(tab==='animations'){
        if(state.animationTarget==='image'&&s.layout==='text'||state.animationTarget==='bullets'&&s.layout==='title')state.animationTarget='title';
        p.innerHTML=motionPanel(s,'animation');
      }else{state.tab='script';p.innerHTML=scriptPanel(s);}
      markAnimationTarget();
      if(scriptBusy())q('button,input,textarea',p).forEach(el=>el.disabled=true);
      if(running()&&tab==='design')q('[data-ss-theme]',p).forEach(el=>el.disabled=true);
      if(running())disable('ss-apply-json',true);
      renderProgress();
    }
    function renderHeader(){
      text('ss-deck-title',state.title);
      if($('ss-save-status'))text('ss-save-status',state.jsonDraft!==null?'Unapplied JSON changes':state.dirty?'Unsaved changes':'Draft saved');
      $('ss-accessibility').checked=!!state.accessibilityEnabled;
      q('[data-ss-tab]').forEach(btn=>{const active=btn.dataset.ssTab===state.tab;btn.classList.toggle('active',active);btn.setAttribute('aria-selected',String(active));});
      ['ss-add-slide','ss-reset','ss-change-scope','ss-regenerate-script','ss-save'].forEach(id=>disable(id,running()));
      disable('ss-export',running()||!state.slides.length||state.jsonDraft!==null);
      disable('ss-present',!state.slides.length||running()||state.jsonDraft!==null);
      disable('ss-add-resources',running()||state.jsonDraft!==null);
      disable('ss-accessibility',false);
    }
    function jobPercent(j){
      if(j.kind==='images')return Math.round(100*(j.total-j.remaining.length)/Math.max(1,j.total));
      return Math.round(100*j.step/Math.max(1,j.steps.length));
    }
    function stepMarkup(j){
      const labels=j.kind==='script'&&Array.isArray(j.labels)?j.labels:j.steps;
      return labels.map((name,i)=>'<li class="'+(i<j.step?'is-done':i===j.step?(j.status==='error'?'is-error':'is-current'):'')+'" '+(i===j.step&&j.status==='running'?'aria-current="step"':'')+'>'+ico(i<j.step?'check-circle-fill':i===j.step?(j.status==='error'?'x-circle-fill':'arrow-repeat'):'circle')+'<span>'+esc(name)+'</span></li>').join('');
    }
    function jobLabel(j){
      if(j.status==='error')return j.title+' failed';
      if(j.kind==='images')return j.total===1?'Generating image…':'Creating images · '+(j.total-j.remaining.length)+' of '+j.total;
      return j.labels[j.step]+'…';
    }
    const pwStops=[0,20,25,33,40,50,60,67,75,80,100];
    function pwClass(pct){
      const n=Math.max(0,Math.min(100,Number(pct)||0));
      let best=0;for(const s of pwStops)if(Math.abs(s-n)<Math.abs(best-n))best=s;
      return 'ib-pw-'+best;
    }
    function progressBar(j,pct){
      return '<div class="ib-step-progress" role="progressbar" aria-label="'+esc(j.title)+'" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+pct+'"><div class="ib-step-progress-bar '+pwClass(pct)+' '+(j.status==='error'?'bg-danger':'progress-bar-striped progress-bar-animated')+'"></div></div>';
    }
    function syncScriptModal(j){
      const el=$('ss-script-modal');if(!el)return;
      const target=j?.kind==='script'&&$('reader-slides-pane')?.classList.contains('active')&&!$('lessonReadingPreviewContainer')?.classList.contains('d-none');
      const modal=bootstrap.Modal.getOrCreateInstance(el);
      if(!target){if(el.classList.contains('show'))modal.hide();return;}
      const pct=jobPercent(j),failed=j.status==='error';
      text('ss-script-title',failed?'Script generation failed':'Generating script');
      text('ss-script-detail',j.labels[j.step]);
      text('ss-script-percent',pct+'%');$('ss-script-track').setAttribute('aria-valuenow',String(pct));
      $('ss-script-bar').className='ib-step-progress-bar '+pwClass(pct)+' '+(failed?'bg-danger':'progress-bar-striped progress-bar-animated');
      $('ss-script-steps').innerHTML=stepMarkup(j);
      hide('ss-script-error',!failed);text('ss-script-error',j.error||'');hide('ss-script-error-actions',!failed);
      if(el.classList.contains('show'))return;
      const confirm=$('ss-confirm-modal');
      if(confirm?.getAttribute('aria-modal')==='true'){
        if(!scriptModalQueued){scriptModalQueued=true;confirm.addEventListener('hidden.bs.modal',()=>{scriptModalQueued=false;syncScriptModal(state?.job);},{once:true});}
      }else modal.show();
    }
    function renderProgress(){
      if(!state)return;
      const j=state.job,inline=!!j&&j.kind!=='script'&&state.tab==='images'&&!!$('ss-image-job');
      syncScriptModal(j);
      const single=inline&&j.kind==='images'&&j.total===1;
      const detailVisible=single&&state.imageDetailsOpen!==false&&j.ids.includes(getSlide()?.id);
      const pct=j?jobPercent(j):0;
      hide('ss-progress',!j||inline||j.kind==='script');
      const local=$('ss-image-job');
      if(local){
        // For an individual image use its button and row instead of an extra progress bar.
        const show=inline&&(!detailVisible||j.status==='error');
        local.classList.toggle('d-none',!show);
        if(show)local.innerHTML='<div class="ss-inline-job" role="status"><div class="d-flex align-items-center justify-content-between gap-2 small"><span class="fw-semibold">'+esc(jobLabel(j))+'</span>'+(j.status==='running'&&j.kind!=='images'?'<span>'+pct+'%</span>':'')+'</div>'+(!single?progressBar(j,pct):'')+(j.kind==='prompts'&&j.status==='running'?'<ol class="ib-step-list is-horizontal is-three-step">'+stepMarkup(j)+'</ol>':'')+(j.status==='error'?'<div class="d-flex flex-wrap justify-content-between gap-2 align-items-center"><span class="small text-danger">'+esc(j.error)+'</span><button class="btn btn-sm btn-outline-secondary ib-bulk-btn" type="button" data-ss-retry>'+ico('arrow-clockwise')+' Retry</button></div>':'')+'</div>';
        else local.innerHTML='';
      }
      if(!j||inline||j.kind==='script')return;
      text('ss-job-title',jobLabel(j));text('ss-job-detail',j.status==='error'?'Existing work is kept.':j.title);
      hide('ss-job-detail',j.kind!=='script'&&j.status!=='error');
      text('ss-job-percent',pct+'%');
      text('ss-job-eta',j.status==='running'&&j.kind==='script'?'About '+Math.max(1,Math.ceil((j.steps.length-j.step)*.45))+' sec left':'');
      $('ss-job-track').setAttribute('aria-valuenow',String(pct));
      $('ss-job-bar').className='ib-step-progress-bar '+pwClass(pct)+' '+(j.status==='error'?'bg-danger':'progress-bar-striped progress-bar-animated');
      const steps=$('ss-job-steps');steps.innerHTML=j.kind==='script'?stepMarkup(j):'';steps.classList.toggle('d-none',j.kind!=='script');
      hide('ss-job-error',j.status!=='error');text('ss-job-error-text',j.error||'');
    }
    function render(){
      if(!state)return;
      const previewing=!!player&&playerState===state;
      hide('ss-player',!previewing);hide('ss-editor',!state.slides.length||previewing);hide('ss-setup',!!state.slides.length||previewing);
      if(state.slides.length){state.index=Math.max(0,Math.min(state.index,state.slides.length-1));renderThumbs();renderCanvas();renderInspector();renderHeader();}
      else renderSetup();
      renderProgress();
    }
    function renderJobFinished(s){
      if(state!==s)return;
      const active=document.activeElement;
      const id=active?.id;
      const sel=(active&&typeof active.selectionStart==='number')?[active.selectionStart,active.selectionEnd]:null;
      render();
      if(id&&$(id)&&!$(id).disabled){$(id).focus({preventScroll:true});if(sel)try{$(id).setSelectionRange(...sel);}catch(_){}}
    }
    async function run(s,kind,title,steps,labels,work,ids=[]){
      if(running(s))return;
      const job={kind,title,steps,labels,step:0,status:'running',ids:[...ids],error:'',retry:()=>run(s,kind,title,steps,labels,work,ids)};
      s.job=job;
      if(s===state)render();
      try{
        for(let i=0;i<steps.length;i++){
          if(s.job!==job)return;
          job.step=i;if(s===state)renderProgress();
          await delay(kind==='script'?450:240);
        }
        if(s.job!==job)return;
        await work();if(s.job!==job)return;s.job=null;renderJobFinished(s);
      }catch(e){if(s.job!==job)return;job.status='error';job.error=e.message||'Try again.';renderJobFinished(s);}
    }
    function outlineSlides(s) {
      const topics=s.topics.filter(t=>s.selected.includes(t.id));
      if(!topics.length)throw new Error('Select at least one objective.');
      const rows=Array.from(document.querySelectorAll('#questionFeedList .question-item-row[data-type="card"]'));
      return topics.map(t=>{
        const source=[...new Set(rows.filter(r=>r.dataset.lesson===t.id&&r.dataset.itemType!=='audiobook').map(r=>r.querySelector('.question-stem-text')?.textContent?.trim().replace(/\s+/g,' ')).filter(Boolean))];
        // This prototype has actual reading text only for the initial Introduction section.
        const lessonText=s.key==='1'&&t.id==='1.1'&&s.title==='Introduction'?options.getLessonText?.()||[]:[];
        const bullets=lessonText.length?['Python is a high-level, general-purpose programming language.','Clear syntax makes Python easy to read.','Use Python to build applications, automate tasks and analyze data.','Run source code with a Python interpreter.']:source.length?source.slice(0,4):['Review '+t.title+' in the lesson.','Identify the key concepts and add supporting examples.'];
        return newSlide({title:t.title,topic:t.id+' '+t.title,bullets,notes:lessonText.length?lessonText.join(' '):bullets.join(' '),layout:'right'});
      });
    }
    function generateScript(s){
      if(s===state){const trigger=$('ss-objectives-trigger');if(trigger)bootstrap.Dropdown.getInstance(trigger)?.hide();}
      return run(s,'script','Generating script',['Read','Plan','Script','Check','Save'],['Reading lesson objectives','Planning slides','Writing draft script','Checking script','Preparing presentation'],()=>{
        s.slides=outlineSlides(s);s.index=0;s.imageDetailsOpen=true;s.imagePropertiesOpen=false;s.tab='script';s.scriptMode='structured';s.jsonDraft=null;mark(s);
        if(state===s)collapseOutlineOnce();
      });
    }
    function applyManual(setup=false){
      const id=setup?'ss-setup-json':'ss-json-editor',error=setup?'ss-setup-error':'ss-json-error';
      try{
        const slides=parseScript($(id).value,'');
        if(setup&&state.selected.length){const selected=state.topics.filter(t=>state.selected.includes(t.id));slides.forEach((slide,i)=>{if(!slide.topic){const t=selected[Math.min(i,selected.length-1)];if(t)slide.topic=t.id+' '+t.title;}});}
        const target=state;
        const apply=()=>{
          target.slides=slides;target.index=0;target.imageDetailsOpen=true;target.imagePropertiesOpen=false;target.tab='script';target.scriptMode='structured';target.jsonDraft=null;mark(target);render();
          if(setup)collapseOutlineOnce();
        };
        if(!setup&&target.slides.length)confirmAction('Apply JSON script?','This replaces the current presentation content with the JSON script.','Apply',apply);
        else apply();
        text(error,'');
      }catch(e){text(error,e.message);}
    }
    function createPrompt(s){return 'Create a clear educational diagram for "'+plain(s.title)+'". Focus on '+s.bullets.map(plain).filter(Boolean).slice(0,3).map(x=>shortening(x,110)).join('; ')+'. Use readable labels and a simple composition.';}
    function generatePrompts(s,replace=false,scope=null){
      const plan=imagePlan(s),ids=scope||(replace?plan.eligible:plan.missing).map(sl=>sl.id);
      if(!ids.length)return;
      return run(s,'prompts','Generating prompts',['Read','Prompt','Check'],['Reading slides','Writing image prompts','Checking prompts'],()=>{
        s.slides.filter(sl=>ids.includes(sl.id)&&sl.layout!=='text').forEach(sl=>{if(replace||!sl.prompt.trim())sl.prompt=createPrompt(sl);});mark(s);
      },ids);
    }
    function createSample(slide) {
      const canvas=document.createElement('canvas');canvas.width=960;canvas.height=540;
      const ctx=canvas.getContext('2d');
      ctx.fillStyle='#f8fafc';ctx.fillRect(0,0,960,540);
      ctx.fillStyle='#1e293b';ctx.font='600 27px Arial';ctx.fillText(shortening(slide.title,55),36,50);
      ctx.font='16px Arial';ctx.fillStyle='#64748b';ctx.fillText('Sample diagram · prototype',36,79);
      const bullets=slide.bullets.filter(b=>b.trim()).slice(0,3);
      const labels=bullets.length?bullets:[slide.title];
      const w=(888-(labels.length-1)*16)/labels.length;
      labels.forEach((b,i)=>{
        const x=36+i*(w+16);
        ctx.fillStyle='#e8f0fe';ctx.fillRect(x,130,w,280);
        ctx.fillStyle='#1d4ed8';ctx.font='bold 22px Arial';ctx.fillText(String(i+1),x+18,165);
        ctx.fillStyle='#1e293b';ctx.font='20px Arial';
        const words=plain(b).split(/\s+/);let line='',y=203;
        for(const word of words){if(ctx.measureText(line+' '+word).width>w-39&&line){ctx.fillText(line,x+18,y);y+=28;line=word;if(y>367)break;}else line+=(line?' ':'')+word;}
        if(y<=367)ctx.fillText(line,x+18,y);
      });
      ctx.fillStyle='#64748b';ctx.font='14px Arial';ctx.fillText(shortening(slide.prompt,115),36,510);
      return canvas.toDataURL('image/png');
    }
    async function generateImages(s,ids,previous=null){
      if(running(s))return;
      const remaining=[...new Set(ids)].filter(id=>s.slides.some(sl=>sl.id===id&&sl.layout!=='text'));
      if(!remaining.length){if(previous&&s.job===previous){s.job=null;renderJobFinished(s);}return;}
      if(s.slides.some(sl=>remaining.includes(sl.id)&&!sl.prompt.trim())){toast('Generate the missing prompts first.');return;}
      const job={kind:'images',title:'Generating images',steps:[],labels:[],step:0,status:'running',ids:[...remaining],remaining:[...remaining],total:(previous?previous.total-previous.remaining.length:0)+remaining.length,currentId:remaining[0],failedId:null,error:''};
      job.retry=()=>generateImages(s,job.remaining,job);
      s.job=job;if(s===state)render();
      try{
        for(const id of remaining){
          if(s.job!==job)return;
          const sl=s.slides.find(x=>x.id===id);
          if(!sl||sl.layout==='text')throw new Error('The slide layout changed. Review the remaining images and retry.');
          job.currentId=id;if(s===state){refreshImagePanelStatus();renderProgress();}
          await delay(420);
          if(s.job!==job)return;
          const image=createSample(sl); // Keep old image until a replacement succeeds.
          sl.image_url=image;sl.generatedPrompt=sl.prompt;sl.sample=true;sl.decorative=false;sl.altText='';
          job.remaining=job.remaining.filter(x=>x!==id);mark(s);
          if(s===state){
            const thumbnail=q('[data-ss-thumb]').find(el=>el.dataset.ssThumb===sl.id)?.querySelector('.ss-mini');
            if(thumbnail)thumbnail.outerHTML=thumbPreview(sl,s.theme);
            if(sl===getSlide()){
              const frame=$('ss-canvas').querySelector('.ss-image-frame');if(frame)frame.innerHTML=imageHtml(sl,!scriptBusy());
            }
            refreshImagePanelStatus();renderProgress();
          }
        }
        s.job=null;renderJobFinished(s);
      }catch(e){if(s.job!==job)return;job.status='error';job.failedId=job.currentId;job.error=e.message||'Unable to generate image. Try again.';renderJobFinished(s);}
    }
    function startImageBatch(s,replaceAll=false){
      const plan=imagePlan(s),targets=replaceAll?plan.eligible:plan.pending;
      if(!targets.length)return;
      if(targets.some(sl=>!sl.prompt.trim())){toast('Generate the missing prompts first.');return;}
      const ids=targets.map(sl=>sl.id);
      const existing=targets.filter(sl=>sl.image_url).length;
      if(existing)confirmAction('Regenerate images?','Replace '+existing+' existing image'+(existing===1?'':'s')+'? Current images are kept until replacements succeed.','Regenerate',()=>generateImages(s,ids));
      else return generateImages(s,ids);
    }
    function confirmAction(title,message,label,action,danger=false){
      text('ss-confirm-title',title);text('ss-confirm-message',message);text('ss-confirm-action',label);
      $('ss-confirm-action').className='btn '+(danger?'btn-danger':'btn-primary');pendingConfirm=action;
      bootstrap.Modal.getOrCreateInstance($('ss-confirm-modal')).show();
    }
    function editObjectives(){
      modalScope=[...state.selected];renderScope(true);bootstrap.Modal.getOrCreateInstance($('ss-scope-modal')).show();
    }
    function collapseOutlineOnce(){
      if(!$('sidebarFullCard')?.classList.contains('d-none'))$('ibCollapseSidebarBtn')?.click();
      requestAnimationFrame(()=>{const scroll=$('lessonReadingPreviewContainer')?.querySelector(':scope > .card-body');if(scroll)scroll.scrollTop=0;host.scrollIntoView({block:'start',behavior:'instant'});});
    }
    function selectSlide(index){
      if(!state.slides.length)return;
      stopNotes();state.imageDetailsOpen=true;state.imagePropertiesOpen=false;state.index=Math.max(0,Math.min(index,state.slides.length-1));renderThumbs();renderCanvas();renderInspector();renderHeader();
    }
    function stopNotes(){
      const previous=speaking;speaking=false;if(previous&&'speechSynthesis' in window)speechSynthesis.cancel();
      if($('ss-play-notes')){const b=$('ss-play-notes');b.innerHTML=ico('volume-up');b.title='Play speaker notes';b.setAttribute('aria-label',b.title);}
    }
    function playNotes(){
      if(speaking){stopNotes();return;}
      if(!('speechSynthesis' in window)||!getSlide()?.notes.trim())return;
      const utterance=new SpeechSynthesisUtterance(plain(getSlide().notes));speaking=true;
      const b=$('ss-play-notes');b.innerHTML=ico('stop-fill');b.title='Stop speaker notes';b.setAttribute('aria-label',b.title);
      utterance.onend=()=>{if(speaking===utterance)stopNotes();};utterance.onerror=utterance.onend;speaking=utterance;speechSynthesis.speak(utterance);
    }
    const fmtTime=value=>{const x=Math.max(0,Math.floor(value||0));return Math.floor(x/60)+':'+String(x%60).padStart(2,'0');};
    function playerButton(id,icon,label,pressed){
      const b=$(id);if(!b)return;
      if(b.dataset.icon!==icon){b.innerHTML=ico(icon);b.dataset.icon=icon;}
      b.title=label;b.setAttribute('aria-label',label);
      if(pressed!==undefined)b.setAttribute('aria-pressed',String(pressed));
    }
    function syncPlayerMotion(v){
      const canvas=$('ss-present-canvas'),slide=playerState.slides[v.index];
      const idle=v.status==='ready'||(v.status==='paused'&&v.slideElapsed===0);
      if(playerSlide!==v.index||playerMotionStatic!==idle){
        playerSlide=v.index;playerMotionStatic=idle;draw(slide,canvas,false,!idle);
        const transition=slide.transition&&slide.transition!=='none'?.55:0;
        const speech=Math.max(.1,v.slideDuration-transition);
        playerAnimations=canvas.getAnimations?.({subtree:true})||[];
        for(const animation of playerAnimations){
          const target=animation.effect?.target;
          const type=target?.closest?.('[data-ss-element]')?.dataset.ssElement;
          const offset=type==='title'?transition:type==='bullets'?transition+Math.min(2,speech*.18):type==='image'?transition+Math.min(4,speech*.45):0;
          try{animation.effect.updateTiming({delay:offset*1000});animation.pause();}catch(_){}
        }
      }
      // Keep the static slide readable before Play; during playback and pause the
      // animation clock follows the narration timeline, including seek and speed.
      const ms=v.slideElapsed*1000;
      for(const animation of playerAnimations){try{animation.currentTime=ms;}catch(_){}}
    }
    function renderPlayer(v){
      if(!playerState||!$('ss-player'))return;
      syncPlayerMotion(v);
      const play=v.status==='playing';
      text('ss-present-counter','Slide '+(v.index+1)+' of '+playerState.slides.length);
      text('ss-player-time',fmtTime(v.position)+' / '+fmtTime(v.total));
      const seek=$('ss-player-seek');seek.max=String(Math.max(.1,v.total));if(!seeking)seek.value=String(v.position);
      seek.setAttribute('aria-valuetext',fmtTime(v.position)+' of approximately '+fmtTime(v.total));
      playerButton('ss-player-play',play?'pause-fill':v.status==='ended'?'arrow-clockwise':'play-fill',play?'Pause narration':v.status==='ended'?'Replay presentation':v.status==='error'?'Retry narration':'Play narration');
      playerButton('ss-player-mute',v.muted?'volume-mute':'volume-up',v.muted?'Unmute narration':'Mute narration',v.muted);
      playerButton('ss-player-cc','badge-cc',v.captions?'Hide captions':'Show captions',v.captions);
      disable('ss-present-prev',v.index===0);disable('ss-present-next',v.index===playerState.slides.length-1);
      text('ss-player-speed',v.rate+'x');q('[data-ss-rate]').forEach(b=>b.classList.toggle('active',Number(b.dataset.ssRate)===v.rate));
      hide('ss-player-caption',!v.captions||!v.caption);text('ss-player-caption',v.caption);
      const activeSlide=playerState.slides[v.index];
      const prepActive=!!activeSlide?.narrationDirty;
      hide('ss-player-audio-status',!prepActive);
      if(prepActive)text('ss-player-audio-status-text','Updating narration audio for Slide '+(v.index+1)+'…');
      const message=v.error||(!v.speechAvailable&&!v.muted?'Audio is unavailable in this browser. Play muted for a visual preview.':'');
      hide('ss-player-error',!message);if($('ss-player-error').textContent!==message)text('ss-player-error',message);
    }
    const resourceKey=destination=>'creator.slideResources.v1.'+destination;
    function resources(destination){
      try{const result=JSON.parse(localStorage.getItem(resourceKey(destination))||'{}');return result&&typeof result==='object'&&!Array.isArray(result)?result:{};}
      catch(_){return {};}
    }
    function migrateLegacyResource(s){
      try{
        const file=resources('course');if(file[s.key])return;
        const legacy=s.resource;
        file[s.key]={id:legacy.id||uid(),lessonKey:s.key,title:s.title,updatedAt:new Date(legacy.date||Date.now()).toISOString(),theme:legacy.theme||s.theme,accessibilityEnabled:!!legacy.accessibilityEnabled,slides:clone(legacy.slides),narration:legacy.slides.map(sl=>({slideId:sl.id,script:window.SlidePlayback.narration(sl)})),audioMode:'browser-speech'};
        localStorage.setItem(resourceKey('course'),JSON.stringify(file));
      }catch(_){/* Keep the legacy draft copy if migration cannot write. */}
    }
    function updateResourceMenu(){
      const entry=resources('course')[playerState?.key];
      const btn=$('ss-add-resources');
      if(!btn)return;
      btn.innerHTML=ico(entry?'check2-circle':'folder-plus')+' <span>'+(entry?'Update in Resources':'Add to Resources')+'</span>';
      btn.title=entry?'Update existing presentation in Resources':'Save presentation to Resources';
    }
    function saveResource(destination){
      if(!playerState||destination!=='course')return;
      const target=playerState,file=resources('course'),previous=file[target.key];
      const label='Resources';
      const snapshot={id:previous?.id||uid(),lessonKey:target.key,title:target.title,updatedAt:new Date().toISOString(),theme:target.theme,accessibilityEnabled:!!target.accessibilityEnabled,slides:clone(target.slides),narration:target.slides.map(sl=>({slideId:sl.id,script:window.SlidePlayback.narration(sl),audioStatus:sl.narrationDirty?'preparing':'ready'})),audioMode:'browser-speech'};
      try{file[target.key]=snapshot;localStorage.setItem(resourceKey('course'),JSON.stringify(file));updateResourceMenu();const message=(previous?'Updated in ':'Added to ')+label;toast('Presentation '+message.toLowerCase()+' on this browser.');text('ss-resource-result','');}
      catch(_){const message='Unable to save to '+label+'. Download PPTX to keep a copy.';toast(message);text('ss-resource-result',message);}
    }
    const audioPrepTimers=new Map();
    function scheduleSlideAudioPrep(targetState,slide){
      if(!slide)return;
      slide.narrationDirty=true;
      const key=slide.id;
      if(audioPrepTimers.has(key))clearTimeout(audioPrepTimers.get(key));
      audioPrepTimers.set(key,setTimeout(()=>{
        slide.narrationDirty=false;
        audioPrepTimers.delete(key);
        if(player&&playerState===targetState)renderPlayer(player.view());
      },900));
    }
    function openPlayer(){
      if(!state?.slides.length||running()||state.jsonDraft!==null)return;
      if(!window.SlidePlayback){toast('Presentation playback is unavailable.');return;}
      stopNotes();closePlayer(false);
      playerState=state;playerSlide=-1;seeking=false;
      player=window.SlidePlayback.create({slides:state.slides,engine:window.speechSynthesis,utterance:window.SpeechSynthesisUtterance?text=>new SpeechSynthesisUtterance(text):null,notify:renderPlayer});
      hide('ss-editor',true);hide('ss-setup',true);hide('ss-player',false);
      $('lessonReadingPreviewContainer')?.classList.add('ss-playback-active');
      text('ss-resource-result','');updateResourceMenu();renderPlayer(player.view());
      requestAnimationFrame(()=>{$('ss-player')?.scrollIntoView({block:'start',behavior:'instant'});$('ss-player-play')?.focus({preventScroll:true});});
    }
    function isPlayerFullscreen(){return document.fullscreenElement===$('ss-player')||$('ss-player')?.classList.contains('ss-player-fullscreen');}
    function syncFullscreen(){const full=isPlayerFullscreen();playerButton('ss-player-fullscreen',full?'fullscreen-exit':'arrows-fullscreen',full?'Exit fullscreen':'Fullscreen',full);if(playerState)fitCanvas($('ss-present-canvas'));}
    async function toggleFullscreen(){
      const el=$('ss-player');if(!player||!el)return;
      if(isPlayerFullscreen()){if(document.fullscreenElement===el){try{await document.exitFullscreen();}catch(_){}}el.classList.remove('ss-player-fullscreen');}
      else if(el.requestFullscreen){try{await el.requestFullscreen();}catch(_){if(player)el.classList.add('ss-player-fullscreen');}}
      else el.classList.add('ss-player-fullscreen');
      syncFullscreen();
    }
    function closePlayer(restore=true){
      if(!player)return;
      const lastIndex=player.view().index;
      if(playerState&&Number.isInteger(lastIndex))playerState.index=Math.max(0,Math.min(lastIndex,playerState.slides.length-1));
      player.dispose();player=null;playerState=null;playerSlide=-1;playerAnimations=[];seeking=false;
      if(document.fullscreenElement===$('ss-player'))document.exitFullscreen?.().catch(()=>{});
      $('ss-player')?.classList.remove('ss-player-fullscreen');hide('ss-player',true);
      $('lessonReadingPreviewContainer')?.classList.remove('ss-playback-active');
      syncFullscreen();
      if(restore&&state){render();$('ss-present')?.focus({preventScroll:true});}
    }
    function removeSlide(id){
      const s=state,item=s.slides.find(x=>x.id===id);if(!item||s.slides.length<=1)return;
      confirmAction('Delete slide?','The selected slide and its image and notes will be deleted.','Delete',()=>{
        s.slides=s.slides.filter(x=>x.id!==id);s.index=Math.min(s.index,s.slides.length-1);mark(s);if(state===s)render();
      },true);
    }
    function moveSlide(id,newIndex){
      const old=state.slides.findIndex(s=>s.id===id);if(old<0||newIndex<0||newIndex>=state.slides.length||old===newIndex)return;
      const activeId=getSlide().id;const [slide]=state.slides.splice(old,1);state.slides.splice(newIndex,0,slide);
      state.index=state.slides.findIndex(s=>s.id===activeId);mark();render();
    }
    async function exportDeck(){
      if(!window.SlidePptx){toast('PowerPoint export is unavailable.');return;}
      const target=state;
      // An empty title is never silently written as a missing slide heading.
      if(target.slides.some(s=>!plain(s.title).trim())){toast('Give every slide a title before exporting.');return;}
      const slides=clone(target.slides),theme=THEMES[target.theme];
      const btn=$('ss-export');btn.disabled=true;btn.innerHTML=ico('arrow-repeat')+' Preparing…';
      try{
        const bytes=await window.SlidePptx.build({title:target.title,theme,slides});
        const url=URL.createObjectURL(new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.presentationml.presentation'}));
        const a=document.createElement('a');a.href=url;a.download=target.title.replace(/[^a-z0-9_-]+/gi,'-')+'-slides.pptx';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1200);
      }catch(e){toast('Export failed: '+e.message);}
      finally{btn.innerHTML=ico('download')+' Download PPTX';if(state===target)renderHeader();}
    }
    function updateField(field,value,source){
      const s=getSlide();if(!s)return;
      s[field]=field==='bullets'?value.split('\n'):value;mark();
      if(field==='prompt'&&$('ss-image-toolbar'))refreshImagePanelStatus();
      if(field==='altText'){const img=$('ss-canvas').querySelector('.ss-image-frame img');if(img)img.alt=s.decorative?'':s.altText;}
      if(field==='title'||field==='bullets'){draw(s,$('ss-canvas'),true);const thumbnail=$('ss-thumbnail-list').querySelector('[data-ss-thumb="'+s.id+'"] .ss-mini');if(thumbnail)thumbnail.outerHTML=thumbPreview(s,state.theme);}
      if(field==='title'){
        const label=$('ss-thumbnail-list').querySelector('[data-ss-select-slide="'+state.index+'"] .ss-thumbnail-title');
        if(label){label.textContent=plain(s.title)||'Untitled slide';label.title=plain(s.title);label.closest('button')?.setAttribute('aria-label','Slide '+(state.index+1)+': '+(plain(s.title)||'Untitled slide'));}
      }
      renderHeader();
    }
    function contentText(el){
      function serialize(n){if(n.nodeType===3)return n.textContent;const content=Array.from(n.childNodes).map(serialize).join('');return /^(STRONG|B)$/.test(n.nodeName)?'[B]'+content+'[/B]':n.nodeName==='BR'?'\n':content;}
      return Array.from(el.childNodes).map(serialize).join('').replace(/\n/g,' ');
    }
    function updateFromCanvas(el){
      const s=getSlide();if(!s)return;
      const value=contentText(el);
      if(el.dataset.ssContent==='title'){s.title=value;if($('ss-field-title'))$('ss-field-title').value=value;}
      else {s.bullets[Number(el.dataset.ssBullet)]=value;if($('ss-field-bullets'))$('ss-field-bullets').value=s.bullets.join('\n');}
      mark();renderHeader();
      const thumbnail=$('ss-thumbnail-list').querySelector('[data-ss-thumb="'+s.id+'"] .ss-mini');if(thumbnail)thumbnail.outerHTML=thumbPreview(s,state.theme);
      const label=$('ss-thumbnail-list').querySelector('[data-ss-select-slide="'+state.index+'"] .ss-thumbnail-title');
      if(label){label.textContent=plain(s.title)||'Untitled slide';label.title=plain(s.title);label.closest('button')?.setAttribute('aria-label','Slide '+(state.index+1)+': '+(plain(s.title)||'Untitled slide'));}
    }
    function setImage(target,slide,src){
      if(!target.slides.includes(slide)||slide.layout==='text'||running(target)&&target.job.ids.includes(slide.id))return;
      slide.image_url=src;slide.sample=false;slide.generatedPrompt='';slide.altText='';slide.decorative=false;mark(target);
      if(state===target)render();
    }
    let imageTarget=null,uploadTarget=null;
    function openImageURL(){
      const slide=getSlide();if(!slide||slide.layout==='text'||running()&&state.job.ids.includes(slide.id))return;
      imageTarget={target:state,slide};
      text('ss-image-url-title',slide.image_url?'Replace image from URL':'Add image from URL');
      $('ss-image-url').value='';$('ss-image-url').disabled=false;text('ss-image-error','');$('ss-image-url').classList.remove('is-invalid');
      text('ss-apply-image-url',slide.image_url?'Replace':'Add');disable('ss-apply-image-url',false);
      bootstrap.Modal.getOrCreateInstance($('ss-image-url-modal')).show();
    }
    function chooseUpload(){
      const slide=getSlide();if(!slide||slide.layout==='text')return;
      const target=state,open=()=>{uploadTarget={target,slide};$('ss-upload-image').value='';$('ss-upload-image').click();};
      if(slide.image_url)confirmAction('Replace image?','The current image is kept until the new image is loaded.','Replace',open);else open();
    }
    function validImage(src){
      return new Promise((resolve,reject)=>{
        const img=new Image(),timer=setTimeout(()=>reject(new Error('Image could not be loaded. Check the URL or upload an image.')),10000);
        img.onload=()=>{clearTimeout(timer);resolve(src);};img.onerror=()=>{clearTimeout(timer);reject(new Error('Image could not be loaded. Check the URL or upload an image.'));};img.src=src;
      });
    }
    host.querySelectorAll('[data-ss-guide]').forEach(el=>el.innerHTML=sourceGuide);
    // Place progress before the editor/setup, never below an offscreen list of slide cards.
    host.prepend($('ss-progress'));
    $('ss-confirm-action').addEventListener('click',()=>{const fn=pendingConfirm;pendingConfirm=null;bootstrap.Modal.getOrCreateInstance($('ss-confirm-modal')).hide();fn?.();});
    $('ss-confirm-modal').addEventListener('hidden.bs.modal',()=>{pendingConfirm=null;});
    $('ss-image-url-modal').addEventListener('shown.bs.modal',()=>$('ss-image-url').focus());
    $('ss-image-url-modal').addEventListener('hide.bs.modal',()=>{imageTarget=null;});
    $('ss-apply-image-url').addEventListener('click',async()=>{
      const context=imageTarget;if(!context)return;const input=$('ss-image-url'),val=input.value.trim(),btn=$('ss-apply-image-url');
      let url;try{url=new URL(val);if(!['http:','https:'].includes(url.protocol))throw Error();}catch(_){input.classList.add('is-invalid');text('ss-image-error','Enter a valid HTTP or HTTPS image URL.');return;}
      input.classList.remove('is-invalid');text('ss-image-error','');btn.disabled=true;input.disabled=true;btn.innerHTML='<span class="spinner-border spinner-border-sm" aria-hidden="true"></span> Loading…';
      try{await validImage(url.href);if(imageTarget!==context)return;setImage(context.target,context.slide,url.href);bootstrap.Modal.getOrCreateInstance($('ss-image-url-modal')).hide();}
      catch(e){if(imageTarget===context){input.classList.add('is-invalid');text('ss-image-error',e.message);}}
      finally{if(imageTarget===context){input.disabled=false;btn.disabled=false;btn.textContent=context.slide.image_url?'Replace':'Add';}}
    });
    $('ss-image-url').addEventListener('input',()=>{$('ss-image-url').classList.remove('is-invalid');text('ss-image-error','');});
    $('ss-image-url').addEventListener('keydown',e=>{if(e.key==='Enter'&&!$('ss-apply-image-url').disabled){e.preventDefault();$('ss-apply-image-url').click();}});
    $('ss-scope-apply').addEventListener('click',()=>{state.selected=[...modalScope];mark();bootstrap.Modal.getOrCreateInstance($('ss-scope-modal')).hide();renderHeader();renderInspector();});
    $('ss-script-retry').addEventListener('click',()=>{if(state?.job?.kind==='script'&&state.job.status==='error')state.job.retry();});
    $('ss-script-close').addEventListener('click',()=>{if(state?.job?.kind==='script'&&state.job.status==='error'){state.job=null;render();}});
    $('ss-script-modal').addEventListener('shown.bs.modal',()=>{if(state?.job?.kind!=='script')syncScriptModal(state?.job);});
    $('ss-script-modal').addEventListener('hidden.bs.modal',()=>{if(state?.job?.kind==='script'){syncScriptModal(state.job);return;}if($('reader-slides-pane')?.classList.contains('active')&&!player)$(state?.slides.length?'ss-present':'ss-start')?.focus({preventScroll:true});});
    $('ss-player-seek').addEventListener('input',()=>{if(!player)return;seeking=true;text('ss-player-time',fmtTime(Number($('ss-player-seek').value))+' / '+fmtTime(player.view().total));});
    $('ss-player-seek').addEventListener('change',()=>{const value=Number($('ss-player-seek').value);seeking=false;player?.seek(value);});
    $('ss-player-seek').addEventListener('pointercancel',()=>{seeking=false;if(player)renderPlayer(player.view());});
    $('ss-player').addEventListener('keydown',e=>{
      if(!player||e.target.closest('button,input,textarea,select,[role="menu"]'))return;
      if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();player.nav(e.key==='ArrowRight'?1:-1);}
      else if(e.key===' '){e.preventDefault();player.toggle();}
    });
    document.addEventListener('fullscreenchange',syncFullscreen);
    document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('ss-player')?.classList.contains('ss-player-fullscreen')){e.preventDefault();toggleFullscreen();}});
    document.addEventListener('visibilitychange',()=>{if(document.hidden)player?.pause();});
    window.addEventListener('pagehide',()=>{stopNotes();closePlayer(false);});
    function scopeClick(e){
      const b=e.target.closest('[data-ss-remove-objective]');if(!b)return;
      const modal=b.dataset.ssScope==='modal',value=b.dataset.ssRemoveObjective;
      if(modal)modalScope=modalScope.filter(x=>x!==value);
      else{state.selected=state.selected.filter(x=>x!==value);mark();}
      renderScope(modal);
    }
    function scopeChange(e){
      const b=e.target;
      if(b.dataset.ssSelectAll||b.dataset.ssObjective){
        const modal=(b.dataset.ssSelectAll||b.dataset.ssScope)==='modal';
        let list=modal?modalScope:state.selected;
        if(b.dataset.ssSelectAll)list=b.checked?state.topics.map(t=>t.id):[];
        else list=b.checked?[...new Set([...list,b.dataset.ssObjective])]:list.filter(x=>x!==b.dataset.ssObjective);
        if(modal)modalScope=list;else{state.selected=list;mark();}
        renderScope(modal);
        const next=b.dataset.ssSelectAll?document.querySelector('[data-ss-select-all="'+(modal?'modal':'setup')+'"]'):Array.from(document.querySelectorAll('[data-ss-objective]')).find(el=>el.dataset.ssObjective===b.dataset.ssObjective&&el.dataset.ssScope===b.dataset.ssScope);next?.focus({preventScroll:true});
        return true;
      }
      return false;
    }
    $('ss-scope-modal').addEventListener('change',scopeChange);$('ss-scope-modal').addEventListener('click',scopeClick);
    host.addEventListener('input',e=>{
      if(!state||scriptBusy())return;
      const el=e.target;
      if(el.id==='ss-setup-json'){state.manual=el.value;text('ss-setup-error','');}
      else if(el.id==='ss-json-editor'){state.jsonDraft=el.value;text('ss-json-error','');renderHeader();}
      else if(el.id==='ss-notes'){const sl=getSlide();sl.notes=el.value;scheduleSlideAudioPrep(state,sl);mark();disable('ss-play-notes',!el.value.trim()||!('speechSynthesis' in window));renderHeader();}
      else if(el.dataset.ssField)updateField(el.dataset.ssField,el.value,el);
      else if(el.dataset.ssContent)updateFromCanvas(el);
    });
    host.addEventListener('focusout',e=>{if(e.target.dataset.ssContent)fitCanvas($('ss-canvas'));});
    if(window.ResizeObserver){const observer=new ResizeObserver(entries=>entries.forEach(entry=>fitCanvas(entry.target)));observer.observe($('ss-canvas'));observer.observe($('ss-present-canvas'));}
    host.addEventListener('paste',e=>{
      const el=e.target.closest('[contenteditable="true"]');if(!el)return;
      e.preventDefault();const value=e.clipboardData.getData('text/plain').replace(/\s+/g,' ');
      document.execCommand('insertText',false,value);
    });
    host.addEventListener('keydown',e=>{
      if(e.target.matches('[contenteditable="true"]')&&e.key==='Enter'){e.preventDefault();e.target.blur();}
      if(e.target.matches('[data-ss-image-select]')&&(e.key==='Enter'||e.key===' ')){e.preventDefault();if(state.tab==='animations')selectAnimationTarget('image');else{state.tab='images';state.imageDetailsOpen=true;renderInspector();renderHeader();}}
    });
    host.addEventListener('change',e=>{
      if(!state)return;
      const el=e.target;
      if(el.id==='ss-accessibility'){state.accessibilityEnabled=el.checked;mark();renderHeader();return;}
      if(scriptBusy()||scopeChange(e))return;
      if(el.id==='ss-decorative'){getSlide().decorative=el.checked;mark();renderCanvas();renderInspector();renderHeader();}
      else if(el.id==='ss-upload-image'){
        const file=el.files?.[0],context=uploadTarget;uploadTarget=null;if(!file||!context)return;
        if(!/^image\/(png|jpeg)$/.test(file.type)||file.size>5*1024*1024){toast('Choose a PNG or JPEG image under 5 MB.');return;}
        const reader=new FileReader();reader.onload=async()=>{try{await validImage(reader.result);setImage(context.target,context.slide,reader.result);}catch(e){toast('Unable to read this image.');}};reader.onerror=()=>toast('Unable to read this image.');reader.readAsDataURL(file);
      }

    });
    host.addEventListener('click',e=>{
      if(!state)return;
      if(e.target.closest('[data-ss-remove-objective]')){scopeClick(e);return;}
      const element=e.target.closest('#ss-canvas [data-ss-element]');if(element&&state.tab==='animations'){selectAnimationTarget(element.dataset.ssElement);if(element.dataset.ssElement==='image')return;}
      const b=e.target.closest('button,[data-ss-image-select]');if(!b||b.disabled)return;const d=b.dataset;
      if(d.ssResource){saveResource(d.ssResource);return;}
      if(d.ssRate){player?.changeRate(d.ssRate);return;}
      if(d.ssTheme){if(!scriptBusy()&&state.theme!==d.ssTheme){state.theme=d.ssTheme;mark();if(state.slides.length){renderThumbs();renderCanvas();renderInspector();renderHeader();}else renderSetup();}return;}
      if(d.ssMethod){state.method=d.ssMethod;renderSetup();$(b.id)?.focus({preventScroll:true});return;}
      if(d.ssTab){state.tab=d.ssTab;state.lastTool=d.ssTab;renderInspector();renderHeader();return;}
      if(d.ssAnimationTarget){selectAnimationTarget(d.ssAnimationTarget);q('[data-ss-animation-target]').find(el=>el.dataset.ssAnimationTarget===d.ssAnimationTarget)?.focus({preventScroll:true});return;}
      if(d.ssMotion&&!scriptBusy()){
        const s=getSlide();if(d.ssMotion==='transition')s.transition=d.ssEffect;else s.animations[state.animationTarget]=d.ssEffect;
        mark();q('[data-ss-motion]').forEach(el=>{const chosen=el.dataset.ssEffect===d.ssEffect;el.classList.toggle('active',chosen);el.setAttribute('aria-pressed',String(chosen));});previewMotion(d.ssMotion==='transition'?'transition':state.animationTarget);renderHeader();return;
      }
      if(d.ssRetry!==undefined){state.job?.retry();return;}
      if(d.ssImagePrimary!==undefined){if(d.ssImagePrimary==='prompts')generatePrompts(state,false,imagePlan(state).missing.map(sl=>sl.id));else if(d.ssImagePrimary==='images')startImageBatch(state);return;}
      if(d.ssImageRow!==undefined){const index=Number(d.ssImageRow);if(index===state.index){state.imageDetailsOpen=state.imageDetailsOpen===false;renderInspector();}else selectSlide(index);q('[data-ss-image-row]').find(el=>Number(el.dataset.ssImageRow)===index)?.focus({preventScroll:true});return;}
      if(d.ssSelectSlide!==undefined){selectSlide(Number(d.ssSelectSlide));return;}
      if(d.ssImageSelect){state.tab='images';state.imageDetailsOpen=true;renderInspector();renderHeader();return;}
      if(d.ssScriptMode){if(d.ssScriptMode==='structured'&&state.jsonDraft!==null){confirmAction('Discard unapplied JSON?','Your existing presentation will remain unchanged.','Discard',()=>{state.jsonDraft=null;state.scriptMode='structured';renderInspector();renderHeader();});return;}state.scriptMode=d.ssScriptMode;renderInspector();return;}
      if(d.ssSlideAction){
        if(running())return;const i=state.slides.findIndex(sl=>sl.id===d.ssId);if(i<0)return;
        if(d.ssSlideAction==='duplicate'){const copy=clone(state.slides[i]);copy.id=uid();state.slides.splice(i+1,0,copy);state.index=i+1;mark();render();}
        else if(d.ssSlideAction==='delete')removeSlide(d.ssId);
        else moveSlide(d.ssId,i+(d.ssSlideAction==='up'?-1:1));return;
      }
      switch(b.id){
        case 'ss-start':if(state.method==='ai')generateScript(state);else applyManual(true);break;
        case 'ss-apply-json':applyManual();break;
        case 'ss-regenerate-script':if(!state.selected.length){editObjectives();break;}{const target=state;confirmAction('Regenerate script?','This replaces the current slides, speaker notes and images. Your theme and selected objectives are kept.','Regenerate',()=>generateScript(target));}break;
        case 'ss-change-scope':editObjectives();break;
        case 'ss-add-slide':state.slides.splice(state.index+1,0,newSlide({topic:state.title}));state.index++;mark();render();break;
        case 'ss-previous':selectSlide(state.index-1);break;
        case 'ss-next':selectSlide(state.index+1);break;
        case 'ss-generate-missing-prompts':generatePrompts(state,false,imagePlan(state).allMissing.map(sl=>sl.id));break;
        case 'ss-regenerate-prompts':{const target=state;confirmAction('Regenerate prompts?','This replaces existing prompts. Current images are kept until regenerated.','Regenerate',()=>generatePrompts(target,true));break;}
        case 'ss-generate-image':{const target=state,sl=getSlide();if(sl.image_url)confirmAction('Regenerate image?','The current image is kept until the replacement is ready.','Regenerate',()=>generateImages(target,[sl.id]));else generateImages(target,[sl.id]);break;}
        case 'ss-regenerate-all-images':startImageBatch(state,true);break;
        case 'ss-open-upload':chooseUpload();break;
        case 'ss-open-image-url':openImageURL();break;
        case 'ss-remove-image':{const target=state,sl=getSlide();confirmAction('Remove image?','This removes the image from this slide. The prompt is kept.','Remove',()=>setImage(target,sl,''),true);break;}
        case 'ss-image-properties':state.imagePropertiesOpen=!state.imagePropertiesOpen;hide('ss-image-properties-body',!state.imagePropertiesOpen);b.setAttribute('aria-expanded',String(state.imagePropertiesOpen));b.innerHTML='Image properties '+ico(state.imagePropertiesOpen?'chevron-up':'chevron-down');break;
        case 'ss-preview-motion':previewMotion(state.tab==='transitions'?'transition':state.animationTarget);break;
        case 'ss-more-effects':{const open=b.getAttribute('aria-expanded')!=='true';state.animationMore=open;b.setAttribute('aria-expanded',String(open));b.innerHTML=(open?'Fewer effects':'More effects')+' '+ico(open?'chevron-up':'chevron-down');hide('ss-extra-effects',!open);break;}
        case 'ss-apply-transitions':state.slides.forEach(sl=>sl.transition=getSlide().transition);mark();renderHeader();toast('Transition applied to all slides.');break;
        case 'ss-retry':state.job?.retry();break;
        case 'ss-play-notes':playNotes();break;
        case 'ss-notes-toggle':state.notesOpen=!state.notesOpen;renderNotes();break;
        case 'ss-present':openPlayer();break;
        case 'ss-player-back':closePlayer();break;
        case 'ss-player-play':player?.toggle();break;
        case 'ss-present-prev':player?.nav(-1);break;
        case 'ss-present-next':player?.nav(1);break;
        case 'ss-player-mute':player?.toggleMute();break;
        case 'ss-player-cc':player?.toggleCaptions();break;
        case 'ss-player-fullscreen':toggleFullscreen();break;
        case 'ss-save':if(state.jsonDraft!==null){toast('Apply or discard your JSON changes before saving.');break;}persist();renderHeader();break;
        case 'ss-export':exportDeck();break;
        case 'ss-reset':{const target=state;confirmAction('Reset presentation?','This removes this lesson’s presentation draft and generated images. Saved Resources are not affected.','Reset',()=>{target.job=null;try{localStorage.removeItem(storageKey(target.key));}catch(_){}const next=fresh({key:target.key,title:target.title,topics:target.topics});states.set(target.key,next);if(state===target){state=next;render();}},true);break;}
        case 'ss-help':bootstrap.Modal.getOrCreateInstance($('ss-help-modal')).show();break;
        case 'ss-back':stopNotes();options.back?.();break;
      }
    });
    let dragId=null;
    $('ss-thumbnail-list').addEventListener('dragstart',e=>{const el=e.target.closest('[data-ss-thumb]');if(!el||running())return;dragId=el.dataset.ssThumb;e.dataTransfer.setData('text/plain',dragId);e.dataTransfer.effectAllowed='move';});
    $('ss-thumbnail-list').addEventListener('dragover',e=>{if(dragId){e.preventDefault();e.dataTransfer.dropEffect='move';}});
    $('ss-thumbnail-list').addEventListener('drop',e=>{if(!dragId||running())return;e.preventDefault();const el=e.target.closest('[data-ss-thumb]');if(el)moveSlide(dragId,state.slides.findIndex(s=>s.id===el.dataset.ssThumb));dragId=null;});
    $('ss-thumbnail-list').addEventListener('dragend',()=>dragId=null);
    document.addEventListener('click',e=>{
      if(e.target.closest('#curriculumSidebarAccordion .sidebar-lesson-item,#curriculumSidebarAccordion .clean-accordion-toggle,#curriculumSidebarAccordion .clean-accordion-btn,#sidebarMiniRailItems [data-rail-id],[data-reader-tab="reader-slides-tab"]'))queueMicrotask(()=>{sync();if(!$('reader-slides-pane').classList.contains('active'))return;render();});
    });
    $('reader-slides-tab')?.addEventListener('shown.bs.tab',()=>{sync();render();});
    $('reader-slides-tab')?.addEventListener('hide.bs.tab',()=>{stopNotes();closePlayer(false);syncScriptModal(null);});
    $('itemBankItemsButton')?.addEventListener('click',()=>{stopNotes();closePlayer(false);});
    document.addEventListener('click',e=>{if(e.target.closest('.quick-filter-btn:not([data-filter="book"]),#footerCloseLessonPreviewBtn')){stopNotes();closePlayer(false);}});
    // Initialize Bootstrap dropdowns with the same menu rules, including fixed positioning in thumbnail scroll regions.
    host.addEventListener('pointerdown',e=>{const b=e.target.closest('.ss-thumbnail [data-bs-toggle="dropdown"],#ss-inspector [data-bs-toggle="dropdown"]');if(b&&window.bootstrap)bootstrap.Dropdown.getOrCreateInstance(b,{popperConfig:base=>({...base,strategy:'fixed'})});});
    sync();
  }
  window.SlideStudio={mount,parseScript,scriptJSON,THEMES};
})();
