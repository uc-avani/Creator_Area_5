/* Item Bank metadata badges: the live catalogue defines the shared classes and interaction rules. */
(() => {
  'use strict';
  const LEVELS = Object.freeze({L1:'Remember', L2:'Understand', L3:'Apply', L4:'Analyze', L5:'Evaluate'});
  const ACTIVITIES = Object.freeze({
    book:['Book','book'], quiz:['Quiz','patch-question'], 'knowledge-check':['Knowledge Check','question-circle'],
    lab:['Lab','terminal'], glossary:['Glossary','card-text'], cards:['Cards','layers'],
    'pre-assessment':['Pre-Assessment','clipboard'], 'post-assessment':['Post-Assessment','clipboard-check'],
    'test-prep':['Test Prep','journal-check'], 'test-prep-a':['Test Prep A','journal-check'], 'test-prep-b':['Test Prep B','journal-check'], unassigned:['Unassigned','dash-circle']
  });
  const normalizeLevel = value => {
    const raw = String(value ?? '').trim().toUpperCase().replace('-', '');
    return Object.hasOwn(LEVELS, raw) ? raw : Object.keys(LEVELS).find(key => LEVELS[key].toUpperCase() === raw) || 'none';
  };
  const levelLabel = value => normalizeLevel(value)==='none'?'':normalizeLevel(value).replace('L','L-');
  const setText = (node,text) => { if (node && node.textContent!==text) node.textContent=text; };
  const setAttr = (node,name,value) => { if(node.getAttribute(name)!==value)node.setAttribute(name,value); };
  const removeBootstrapBadge = node => node.classList.remove('badge','rounded-pill','py-1','px-2','fw-medium','bg-success-subtle','text-success-emphasis','border','border-success-subtle','cursor-default');
  function ensureStream(row) {
    return row.querySelector('.item-meta-stream');
  }
  function ensureLevel(row) {
    const stream=ensureStream(row);
    if(!stream)return null;
    let wrap=stream.querySelector('.item-meta-level-container');
    if(!wrap) {
      wrap=document.createElement('span');wrap.className='item-meta-level-container';
      const audit=stream.querySelector('.audit-score-pill');stream.insertBefore(wrap,audit||null);
    }
    let button=wrap.querySelector('.js-kit-level-btn');
    if(!button){
      wrap.innerHTML='<span class="dropdown d-inline-block"><button type="button" class="ib-tag-chip ib-tag-neutral dropdown-toggle js-kit-level-btn" data-bs-toggle="dropdown" aria-expanded="false" title="Click to change Bloom\'s Level"></button><ul class="dropdown-menu ib-context-menu">'+Object.entries(LEVELS).map(([key,name])=>'<li><button type="button" class="dropdown-item js-kit-level-opt" data-level="'+levelLabel(key)+'">'+levelLabel(key)+': '+name+'</button></li>').join('')+'</ul></span>';
      button=wrap.querySelector('.js-kit-level-btn');
    }
    return {wrap,button};
  }
  function updateLevel(row){
    const selector=ensureLevel(row);if(!selector)return;
    const {wrap,button}=selector;
    const raw=String(row.dataset.level||'').toUpperCase().replace('-','');
    const level=normalizeLevel(raw);
    // Preserve any legacy nonstandard value, rather than silently reclassifying an existing item.
    const display=level==='none'&&/^L\d+$/.test(raw)?raw.replace('L','L-'):levelLabel(level);
    wrap.classList.toggle('d-none',!display);
    setText(button,display);
    setAttr(button,'aria-label',display?'Change cognitive level, '+display+(LEVELS[level]?' '+LEVELS[level]:''):'Change cognitive level');
    wrap.querySelectorAll('.js-kit-level-opt').forEach(option=>{
      const active=option.dataset.level===display;
      option.classList.toggle('active',active);
      if(active)setAttr(option,'aria-current','true');else option.removeAttribute('aria-current');
    });
  }
  function setLevel(row,value){
    if(!row)return;
    const level=normalizeLevel(value);
    row.dataset.level=level;
    row.dataset.bloom=LEVELS[level]||'';
    updateLevel(row);
  }
  function updateDifficulty(row){
    const stream=ensureStream(row);if(!stream)return;
    let wrap=stream.querySelector('.item-meta-difficulty-container');
    if(!wrap){
      wrap=document.createElement('span');wrap.className='item-meta-difficulty-container';
      wrap.innerHTML='<span class="ib-tag-chip ib-tag-difficulty difficulty-chip"><span class="item-meta-difficulty"></span></span>';
      stream.insertBefore(wrap,stream.querySelector('.item-meta-level-container, .audit-score-pill')||null);
    }
    const chip=wrap.querySelector('.difficulty-chip');
    if(!chip)return;
    chip.classList.add('ib-tag-chip','ib-tag-difficulty');
    const value=row.dataset.difficulty||'none';
    const visible=value.toLowerCase()!=='none';
    wrap.classList.toggle('d-none',!visible);
    setText(chip.querySelector('.item-meta-difficulty')||chip,visible?value:'');
    if(visible)setAttr(chip,'data-bs-title','Difficulty Level: '+value);
  }
  function setDifficulty(row,value){if(!row)return;row.dataset.difficulty=String(value||'none').toLowerCase()==='none'?'none':value;updateDifficulty(row)}
  function enhance(row){
    if(!row?.matches('.question-item-row'))return;
    const stream=ensureStream(row);if(!stream)return;
    stream.querySelectorAll('.objective-chip').forEach(chip=>{
      removeBootstrapBadge(chip);
      chip.classList.add('ib-tag-chip');
      if(chip.classList.contains('objective-chip-lo'))chip.classList.add('ib-tag-lo');
      const code=chip.querySelector('span:first-child');
      if(code){code.classList.remove('fw-bold','me-1');code.classList.add('fw-semibold')}
      chip.querySelector('.objective-chip-text')?.classList.add('ib-tag-desc');
      const button=chip.querySelector('.objective-chip-close');
      if(button){button.classList.add('ib-tag-remove');button.removeAttribute('aria-hidden');if(button.tabIndex<0)button.tabIndex=0}
    });
    const activity=(row.dataset.activity||'unassigned').toLowerCase();
    let chip=stream.querySelector('.activity-chip,.activity-badge,.ib-tag-activity');
    if(!chip){
      chip=document.createElement('span');
      chip.className='ib-tag-chip ib-tag-activity activity-chip';
      const section=stream.querySelector('.item-meta-section');
      if(section)section.after(chip);else stream.prepend(chip);
    }
    removeBootstrapBadge(chip);
    chip.classList.add('ib-tag-chip','ib-tag-activity','activity-chip');
    // The data model is authoritative. Preserve the exact known labels for alternate activity types.
    const [label,icon]=ACTIVITIES[activity]||[activity.replace(/(^|-)(\w)/g,(_,sep,c)=>(sep?' ':'')+c.toUpperCase()),'tag'];
    if(chip.dataset.ibActivity!==activity||!chip.querySelector('span')||(activity!=='unassigned'&&!chip.querySelector('.remove-activity-btn'))||(activity==='unassigned'&&chip.querySelector('.remove-activity-btn'))){
      const existingLabel=chip.dataset.ibActivity===undefined?chip.querySelector('span')?.textContent?.trim():'';
      const text=ACTIVITIES[activity]?label:existingLabel||label;
      const i=document.createElement('i');i.className='bi bi-'+icon;i.setAttribute('aria-hidden','true');
      const name=document.createElement('span');name.textContent=text;
      let remove=chip.querySelector('.remove-activity-btn');
      chip.replaceChildren(i,name);
      if(activity!=='unassigned'){
        if(!remove){remove=document.createElement('button');remove.type='button';remove.textContent='×';remove.className='remove-activity-btn'}
        remove.classList.add('ib-tag-remove');remove.removeAttribute('aria-hidden');remove.tabIndex=0;
        remove.dataset.itemId=row.dataset.itemId||'';remove.dataset.activity=activity;
        remove.setAttribute('aria-label','Unassign '+text);chip.append(remove);
      }
      chip.dataset.ibActivity=activity;
      setAttr(chip,'data-bs-title',activity==='unassigned'?'Unassigned':'Assigned Activity: '+text);
    }
    stream.querySelectorAll('.audit-score-pill').forEach(pill=>{removeBootstrapBadge(pill);pill.classList.add('ib-tag-chip','ib-tag-audit')});
    updateDifficulty(row);updateLevel(row);
  }
  function init(){
    const feed=document.getElementById('questionFeedList');if(!feed)return;
    const run=()=>feed.querySelectorAll('.question-item-row').forEach(enhance);
    run();
    let queued=false;
    const schedule=()=>{if(queued)return;queued=true;queueMicrotask(()=>{queued=false;run()})};
    new MutationObserver(schedule).observe(feed,{childList:true,subtree:true,attributes:true,attributeFilter:['data-level','data-difficulty','data-activity']});
    document.addEventListener('item-bank-refresh',schedule);
    document.addEventListener('click',event=>{
      const option=event.target.closest('#questionFeedList .js-kit-level-opt');
      if(!option)return;
      const row=option.closest('.question-item-row');if(!row)return;
      event.preventDefault();
      setLevel(row,option.dataset.level);
      window.showToast?.('Cognitive level set to '+levelLabel(row.dataset.level));
      document.dispatchEvent(new CustomEvent('item-bank-refresh',{detail:{row,field:'level'}}));
    });
  }
  window.ItemBankBadges={LEVELS,normalizeLevel,levelLabel,enhance,setLevel,setDifficulty};
  document.addEventListener('DOMContentLoaded',init);
})();
