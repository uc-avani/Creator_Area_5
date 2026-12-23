/* Local analyzed-item workflow. A connected analyzer can replace the sample proposal builder. */
(() => {
  const storageKey = 'creator-analyzed-items-04DYm-v1';
  const $ = id => document.getElementById(id);
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const labels = {fact:'Fact',lab:'Hands-on lab',glossary:'Glossary','knowledge-check':'Knowledge check','pre-assessment':'Pre-assessment','post-assessment':'Post-assessment','test-prep-a':'Test Prep A','test-prep-b':'Test Prep B','test-prep':'Test Prep',quiz:'Quiz',mcq:'MCQ',smq:'SMQ',unassigned:'Unassigned',card:'Reading card','role-play':'Role play'};
  const questionTypes = new Set(['quiz','mcq','smq','knowledge-check','pre-assessment','post-assessment','test-prep','test-prep-a','test-prep-b']);
  let data = {lessons:{}};
  try { data = {...data, ...JSON.parse(localStorage.getItem(storageKey) || '{}')}; } catch {}
  // Preserve the stored GUID exactly; shortening an identifier can break its bank-row link.
  let scope, host, filters, selection = new Set(), limits = {}, openRows = new Set(), creating = new Set();
  const persist = () => { try { localStorage.setItem(storageKey, JSON.stringify(data)); } catch {} };
  const uid = prefix => `${prefix}-${crypto.randomUUID()}`;
  const notify = text => window.showToast?.(text);
  const state = () => data.lessons[scope.id] ||= {items:[],batches:[]};
  const sourceRows = () => [...document.querySelectorAll('#questionFeedList .question-item-row')];
  const sourceFor = item => item && sourceRows().find(row =>
    row.dataset.lesson===item.sectionId &&
    (row.dataset.analysisItemId===item.id || (item.guid && row.dataset.guid===item.guid))
  );
  function linkCreatedItem(item,row) {
    if(!row?.dataset.guid)return false;
    item.guid=row.dataset.guid;
    item.createdGuid=row.dataset.guid;
    if(item.status!=='rejected')item.status='created';
    return true;
  }
  // Always resolve actions against the persisted proposal identity, never a title or row index.
  function canonicalItems(requested) {
    const byId=new Map(state().items.map(item=>[item.id,item]));
    return [...new Set(requested.filter(Boolean).map(item=>item.id))].map(id=>byId.get(id)).filter(Boolean);
  }
  const category = row => {
    const activity=row.dataset.activity, type=row.dataset.type;
    if (['pre-assessment','post-assessment','test-prep','test-prep-a','test-prep-b','knowledge-check','glossary','lab','unassigned'].includes(activity)) return activity;
    if (type === 'quiz' || ['multiple-choice','matrix'].includes(type)) return 'quiz';
    if (type === 'multi-select') return 'smq';
    return labels[type] ? type : 'card';
  };
  const defaultFilters = () => ({status:'all',type:'all',section:'all',query:'',latest:false});
  function mount(container, context) {
    if (!context.id) return;
    const changed = scope?.id !== context.id;
    scope=context; host=container;
    if (changed || !filters) {filters=defaultFilters();selection.clear();limits={};openRows.clear();}
    importExisting();
    seedDemoItems();
    state().items.filter(item=>item.localDocument&&(item.createdGuid||item.guid)&&(item.status==='created'||item.status==='rejected'||item.status==='not-created')).forEach(item=>{
      const guid=item.createdGuid||item.guid;
      const row=sourceFor(item)||addBankRow({...item,guid});
      linkCreatedItem(item,row);
    });
    persist();
    render();
  }
  function importExisting() {
    const record=state();
    for (const row of sourceRows()) {
      if (!scope.sections.some(section => section.id===row.dataset.lesson) || !row.dataset.guid) continue;
      const linked=record.items.find(item=>item.sectionId===row.dataset.lesson&&(item.id===row.dataset.analysisItemId||(item.guid&&item.guid===row.dataset.guid)));
      if(linked){linkCreatedItem(linked,row);continue;}
      const model=window.ItemListActions?.getState(row);
      const title=row.querySelector('.question-stem-text')?.textContent.trim() || 'Untitled item';
      record.items.push({id:uid('existing'),sectionId:row.dataset.lesson,type:category(row),title,summary:model?.latest.stem || row.dataset.content || title,objective:row.dataset.objId || '',chunk:row.dataset.content || model?.latest.stem || title,difficulty:row.dataset.difficulty || '',status:'created',guid:row.dataset.guid,batchId:null,origin:'existing'});
    }
    persist();
  }
  function seedDemoItems() {
    const record=state();if(record.demoSeedVersion===1||!scope.sections.length)return;
    const lines=[
      'Dynamic typing: A Python name can refer to values of different types at different times.',
      'Indentation: Python uses indentation to group statements into a block.',
      'Lists: A Python list is an ordered, mutable collection.',
      'Functions: A function groups reusable instructions and can accept parameters.'
    ];
    const fixtures=[
      ['mcq','Recognize dynamic typing','Identify which statement correctly describes how Python names refer to values.',0],
      ['card','How indentation defines a block','Explain how indentation groups related statements, using a short conditional example.',1],
      ['glossary','Define a mutable collection','Give learners a concise definition of a Python list and the meaning of mutable.',2],
      ['lab','Practice grouping reusable instructions','Create a small function, pass a parameter, and record the returned value.',3],
      ['knowledge-check','Check understanding of indentation','Check whether learners can recognize a correctly grouped block.',1],
      ['smq','Select statements about lists','Select the statements that describe an ordered, mutable Python collection.',2],
      ['fact','Names can refer to different value types','Highlight the distinction between a name and the type of its current value.',0],
      ['role-play','Explain a function to a teammate','Use a developer and reviewer conversation to explain parameters and reusable instructions.',3],
      ['pre-assessment','Check prior knowledge of Python names','Assess learners’ starting understanding before the lesson begins.',0],
      ['post-assessment','Review blocks and collections','Review understanding of statement grouping and collection behavior.',1],
      ['test-prep-a','Practice list terminology','Provide an exam-style question about ordered, mutable collections.',2],
      ['test-prep-b','Practice function terminology','Provide an exam-style question about reusable instructions and parameters.',3],
      ['mcq','Duplicate question about Python names','Rejected example: repeats the same dynamic-typing objective as another proposal.',0,'rejected'],
      ['glossary','Duplicate definition of a Python list','Rejected example: duplicates an existing glossary proposal.',2,'rejected'],
      ['card','Repeated introduction to indentation','Rejected example: adds no new coverage beyond the existing reading card.',1,'rejected'],
      ['lab','Function activity without a clear outcome','Rejected example: needs a more specific measurable outcome.',3,'rejected']
    ];
    fixtures.forEach(([type,title,summary,lineIndex,status='not-created'],index)=>{
      const section=scope.sections[index%scope.sections.length];
      const objective=sourceRows().find(row=>row.dataset.lesson===section.id&&row.dataset.objId)?.dataset.objId||sourceRows().find(row=>scope.sections.some(section=>section.id===row.dataset.lesson)&&row.dataset.objId)?.dataset.objId||'';
      record.items.push({id:uid('demo'),sectionId:section.id,type,title,summary,objective,chunk:lines[lineIndex],difficulty:['Beginner','Intermediate','Advanced'][index%3],status,guid:'',batchId:null,origin:'demo',sourceLines:lines});
    });
    record.demoSeedVersion=1;persist();
  }
  function sampleProposals(plan, context) {
    const concepts=context.concepts.split(/\n+/).map(text=>text.trim()).filter(Boolean);
    const lines=concepts.length ? concepts : [context.name];
    const difficultyCounts=window.LessonAnalysis.allocate(plan.total,[plan.beginner,100-plan.beginner-plan.advanced,plan.advanced]);
    const difficulties=difficultyCounts.flatMap((count,index)=>Array(count).fill(['Beginner','Intermediate','Advanced'][index]));
    return Array.from({length:plan.total},(_,index)=>{
      const line=lines[Math.floor(index / plan.types.length) % lines.length];
      const topic=line.split(':')[0].trim().replace(/[.!?]$/,'');
      const type=plan.types[index % plan.types.length];
      return {sectionId:context.sections[index % context.sections.length].id,type,title:`${topic} · ${labels[type] || type}${index>=lines.length*plan.types.length?' · '+(Math.floor(index/(lines.length*plan.types.length))+1):''}`,summary:`${labels[type] || type} covering ${topic}.`,objective:plan.objectives[index % plan.objectives.length],chunk:line,difficulty:difficulties[index],sourceLines:lines};
    });
  }
  async function analyze(plan, context) {
    if (!context.sections.length) throw new Error('Add at least one section to this lesson before analyzing.');
    const record=data.lessons[context.id] ||= {items:[],batches:[]};
    const service=window.LessonAnalysisService?.analyze;
    const proposals=service ? await service({plan,context}) : sampleProposals(plan,context);
    if (!Array.isArray(proposals) || !proposals.length) throw new Error('Analysis returned no items. Please try again.');
    const allowed=new Set(context.sections.map(section=>section.id));
    if (proposals.some(item=>!allowed.has(item.sectionId) || !labels[item.type] || !String(item.title || '').trim() || !String(item.summary || '').trim() || !String(item.chunk || '').trim())) throw new Error('Analysis returned an invalid section or item type. No results were added.');
    if (plan.behavior==='strict' && proposals.length!==plan.total) throw new Error('The analysis result does not match the exact target count. No results were added.');
    const batch={id:uid('batch'),date:new Date().toISOString(),count:proposals.length,sample:!service};
    const items=proposals.map(item=>({...item,id:uid('proposal'),batchId:batch.id,status:'not-created',guid:'',origin:'analysis',unread:true}));
    record.items.push(...items); record.batches.unshift(batch);persist();
    if (scope?.id===context.id) {filters=defaultFilters();selection.clear();limits={};render();(host?.querySelector('.analyzed-listing-row.is-unread')||host)?.scrollIntoView({block:'start',behavior:'smooth'});}
    return batch;
  }
  function matches(item) {
    const latest=state().batches[0]?.id;
    return (!filters.latest || item.batchId===latest) && (filters.status==='all'||item.status===filters.status) && (filters.type==='all'||item.type===filters.type) && (filters.section==='all'||item.sectionId===filters.section) && (!filters.query || [item.title,item.summary,item.objective,item.guid].join(' ').toLowerCase().includes(filters.query.toLowerCase()));
  }
  function countBy(items,key) {return items.reduce((out,item)=>(out[item[key]]=(out[item[key]]||0)+1,out),{});}
  const statusLabel = item => ({created:'Created','not-created':'Not created',rejected:'Rejected'})[item.status];
  function briefSettings(item) {
    const row=sourceFor(item),level=row?.dataset.level;
    const levels=window.ItemBankBadges?.LEVELS||{};
    const linkedBloom=row?(levels[window.ItemBankBadges?.normalizeLevel(level)]||(level==='L6'?'Create':'None')):null;
    return {subType:item.subType||({lab:'Insight',smq:'Multiple answer',glossary:'Definition',card:'Paragraph',fact:'Key fact','role-play':'Scenario'}[item.type]||'Single answer'),scene:item.scene||'AI decide',difficulty:row?(row.dataset.difficulty?.toLowerCase()==='none'?'None':row.dataset.difficulty||'None'):(item.difficulty&&item.difficulty!=='none'?item.difficulty:'Intermediate'),bloom:linkedBloom||item.bloom||'Apply',moduleVersion:item.moduleVersion||'Course default'};
  }
  function briefMarkup(item) {
    const settings=briefSettings(item),editable=true;
    const field=(key,label,values)=>`<label>${label}${editable?`<select class="form-select form-select-sm" data-brief-setting="${key}" data-brief-item="${escape(item.id)}">${[...new Set([settings[key],...values])].map(value=>`<option value="${escape(value)}" ${settings[key]===value?'selected':''}>${escape(value)}</option>`).join('')}</select>`:`<span class="analyzed-setting-value">${escape(settings[key])}</span>`}</label>`;
    const subtypes=item.type==='lab'?['Insight','Guided','Challenge']:item.type==='glossary'?['Definition','Competitive']:['card','fact'].includes(item.type)?['Paragraph','Note','Key fact']:item.type==='role-play'?['Scenario','Conversation']:[item.type==='smq'?'Multiple answer':'Single answer'];
    const emptyFallback=item.status==='created'?'View the original item to inspect its source content.':'Add a source content chunk before creating this item.';
    return `<div class="analyzed-brief-settings">${field('subType','Sub type',subtypes)}${item.type==='lab'?field('scene','Insight scene',['AI decide','Workplace','Practice']):''}${field('difficulty','Difficulty',['Beginner','Intermediate','Advanced'])}${field('bloom','Bloom taxonomy',['Remember','Understand','Apply','Analyze','Evaluate'])}${field('moduleVersion','Module version',['Course default','Version 3.0','Version 2.0'])}</div><div class="analyzed-brief-content"><section><h4>Summary</h4><p>${escape(item.summary)}</p></section><section><h4>Exam objective</h4><p>${escape(objectiveText(item.objective))}</p></section><section class="analyzed-source-chunk"><h4>${item.type==='lab'?'Lab idea':item.type==='role-play'?'Scenario':'Content chunk'}</h4><p>${escape(item.chunk||emptyFallback)}</p></section></div>${item.status==='rejected'&&item.rejectionReason?`<div class="border-top px-3 py-2"><h4 class="mb-1">Reason for rejection</h4><p class="mb-0 text-break">${escape(item.rejectionReason)}</p></div>`:''}${item.error?`<p class="text-danger small" role="alert">${escape(item.error)}</p>`:''}<div class="analyzed-detail-actions">${item.status==='not-created'?`<button type="button" class="btn btn-sm btn-primary" data-create-item="${escape(item.id)}">Create ${escape(labels[item.type])}</button>`:item.status==='created'?`<button type="button" class="btn btn-sm btn-primary" data-open-item="${escape(item.id)}" ${item.guid?'':'disabled'}>View item</button>`:`<button type="button" class="btn btn-sm btn-light border" data-restore-item="${escape(item.id)}">Restore item</button>`}</div>`;
  }
  function rowMarkup(item,index) {
    const expanded=openRows.has(item.id), latest=item.batchId && item.batchId===state().batches[0]?.id, unread=Boolean(item.unread);
    const rowStatus=statusLabel(item);
    const icon={fact:'bi-lightbulb',lab:'bi-terminal',glossary:'bi-journal-text','knowledge-check':'bi-question-circle',card:'bi-file-earmark-text','role-play':'bi-chat-square-text'}[item.type]||'bi-ui-radios';
    const bankRow=sourceFor(item);
    const auditReport=bankRow&&window.ItemListActions?.getState(bankRow)?.latest?.audit;
    const auditScore=auditReport?.score ?? (bankRow?.dataset.audited==='true'?Number(bankRow.querySelector('.audit-score-pill')?.textContent.match(/(\d+)%/)?.[1]):NaN);
    const audited=Boolean(auditReport||bankRow?.dataset.audited==='true');
    const menuItem=(action,icon,label,destructive=false,disabled=false)=>`<li><button type="button" class="dropdown-item${destructive?' text-danger':''}" data-analyzed-action="${action}" data-proposal-id="${escape(item.id)}" ${disabled?'disabled':''}><i class="bi ${icon}" aria-hidden="true"></i><span>${label}</span></button></li>`;
    const actions=[
      item.status==='not-created'?menuItem('create','bi-stars','Create',false,creating.has(item.id)):item.status==='created'?menuItem('open','bi-eye','View item',false,!bankRow):menuItem('restore','bi-arrow-counterclockwise','Restore'),
      menuItem('duplicate','bi-copy','Duplicate',false,creating.has(item.id)),
      item.status==='created'&&bankRow?menuItem('audit','bi-shield-check',audited?'Re-Audit':'Audit'):'',
      item.status!=='rejected'?'<li><hr class="dropdown-divider"></li>'+menuItem('reject','bi-x-circle','Reject',true,creating.has(item.id)):''
    ].filter(Boolean).join('');
    const sourceGuid=item.guid?sourceFor(item)?.querySelector('.copy-guid-btn'):null;
    const guidTooltip=sourceGuid?.getAttribute('data-bs-title')||sourceGuid?.getAttribute('data-bs-original-title')||sourceGuid?.getAttribute('title')||'Click to copy item GUID';
    const guidMarkup=item.guid
      ?`<button type="button" class="analyzed-guid ib-row-id copy-guid-btn" data-guid="${escape(item.guid)}" title="${escape(guidTooltip)}" aria-label="Copy item GUID ${escape(item.guid)}">ID:${escape(item.guid)}</button>`
      :'<span class="analyzed-guid ib-row-id" aria-label="No item GUID yet">ID:</span>';
    return `<article class="analyzed-row analyzed-listing-row ${latest?'is-latest':''} ${unread?'is-unread':'is-read'}" data-analysis-item="${escape(item.id)}"><div class="analyzed-row-main"><div class="analyzed-identity ib-row-index-col"><div><input class="form-check-input" type="checkbox" data-select-item="${escape(item.id)}" aria-label="Select ${escape(item.title)}" ${selection.has(item.id)?'checked':''}><span class="analyzed-row-number ib-row-num">${index+1}.</span></div>${guidMarkup}</div><div class="analyzed-row-copy"><div class="analyzed-title-line"><i class="bi ${icon}" aria-hidden="true"></i><button type="button" class="analyzed-title ib-item-title text-truncate" title="${escape(item.title)}" aria-label="${unread?'Unread: ':''}${escape(item.title)}" data-expand-item="${escape(item.id)}" aria-expanded="${expanded}">${escape(item.title)}</button></div><div class="analyzed-meta"><span class="ib-tag-chip ib-tag-neutral">${escape(labels[item.type])}</span>${Number.isFinite(auditScore)?`<span class="ib-tag-chip ib-tag-audit"><i class="bi bi-shield-check" aria-hidden="true"></i>Audit: ${escape(auditScore)}%</span>`:''}${latest?'<span class="ib-tag-chip">Latest</span>':''}</div></div><div class="analyzed-row-actions"><span class="ib-status-dot-wrap ib-status-${item.status}"><span class="ib-dot ib-dot-${item.status}" aria-hidden="true"></span>${escape(rowStatus)}</span><button type="button" class="analyzed-expand-control" data-expand-item="${escape(item.id)}" aria-expanded="${expanded}" aria-label="${expanded?'Collapse':'Expand'} summary for ${escape(item.title)}"><i class="bi ${expanded?'bi-chevron-up':'bi-chevron-down'}" aria-hidden="true"></i></button><div class="dropdown analyzed-action-menu"><button type="button" class="btn btn-sm btn-link text-secondary p-1 shadow-none ib-row-menu-trigger" data-bs-toggle="dropdown" aria-expanded="false" aria-label="Actions for ${escape(item.title)}"><i class="bi bi-three-dots-vertical fs-6" aria-hidden="true"></i></button><ul class="dropdown-menu dropdown-menu-end ib-context-menu">${actions}</ul></div></div></div>${expanded?`<div class="analyzed-item-details analyzed-creation-brief" aria-label="Creation brief">${briefMarkup(item)}</div>`:''}</article>`;
  }
  function objectiveText(id) {
    const node=[...document.querySelectorAll('.exam-sub-obj-item')].find(node=>node.dataset.subId===id);
    return id ? `${id}${node?.dataset.subTitle?' · '+node.dataset.subTitle:''}` : 'No objective mapped';
  }
  function render() {
    if (!host?.isConnected) return;
    const record=state(), all=record.items, latest=record.batches[0];
    const counted=filters.latest?all.filter(item=>item.batchId===latest?.id):all;const counts=countBy(counted,'status');
    host.innerHTML=`<section class="analyzed-items" aria-labelledby="analyzedItemsTitle"><header class="analyzed-heading"><h2 id="analyzedItemsTitle">Analyzed items</h2><div class="analyzed-status-filters ib-scope-nav" role="group" aria-label="Creation status">${[['all','All',counted.length],['not-created','Not created',counts['not-created']||0],['created','Created',counts.created||0],['rejected','Rejected',counts.rejected||0]].map(([id,label,count])=>`<button type="button" data-status-filter="${id}" aria-pressed="${filters.status===id}" class="nav-link ${filters.status===id?'active':''}">${label} <span class="badge rounded-pill text-bg-secondary bg-opacity-25 text-dark">${count}</span></button>`).join('')}</div></header><div class="analyzed-toolbar"><label class="analyzed-search"><span class="visually-hidden">Search analyzed items</span><input type="search" id="analyzedSearch" placeholder="Search items…" value="${escape(filters.query)}" class="form-control form-control-sm"></label><label><span class="visually-hidden">Section</span><select id="analyzedSectionFilter" class="form-select form-select-sm"><option value="all">All sections</option>${scope.sections.map(section=>`<option value="${escape(section.id)}" ${filters.section===section.id?'selected':''}>${escape(section.name)}</option>`).join('')}</select></label><label><span class="visually-hidden">Item type</span><select id="analyzedTypeFilter" class="form-select form-select-sm"><option value="all">All types</option>${Object.entries(labels).map(([id,label])=>`<option value="${id}" ${filters.type===id?'selected':''}>${label}</option>`).join('')}</select></label><button type="button" class="analyzed-clear" id="clearAnalyzedFilters">Reset filters</button></div><div class="analyzed-selection" id="analyzedSelectionBar" ${selection.size?'':'hidden'}><label><input type="checkbox" id="selectVisibleAnalyzed"> Select visible</label><span id="analyzedSelectionCount" ${selection.size?'':'hidden'}>${selection.size} selected</span><div id="analyzedBulkActions" ${selection.size?'':'hidden'}><button type="button" class="btn btn-sm btn-primary" id="createSelectedAnalyzed" ${[...selection].some(id=>all.find(item=>item.id===id)?.status==='not-created')?'':'disabled'}>Bulk create</button><button type="button" class="btn btn-sm btn-light border" id="rejectSelectedAnalyzed" ${[...selection].some(id=>all.find(item=>item.id===id)?.status==='not-created')?'':'disabled'}>Bulk reject</button></div><span id="analyzedResultCount" role="status"></span></div><div id="analyzedResults"></div></section>`;
    renderResults();bind();
  }
  function syncSelectionBar() {
    const visible=selection.size>0;
    $('analyzedSelectionBar').hidden=!visible;
    $('analyzedBulkActions').hidden=!visible;
    $('analyzedSelectionCount').hidden=!visible;
    $('analyzedSelectionCount').textContent=`${selection.size} selected`;
    $('createSelectedAnalyzed').disabled=!state().items.some(item=>selection.has(item.id)&&item.status==='not-created'&&!creating.has(item.id));
    $('rejectSelectedAnalyzed').disabled=!state().items.some(item=>selection.has(item.id)&&item.status!=='rejected'&&!creating.has(item.id));
  }
  function renderResults() {
    const items=state().items.filter(matches), results=$('analyzedResults');
    if (!results) return;
    syncSelectionBar();
    $('clearAnalyzedFilters').hidden=!filters.query&&!filters.latest&&filters.status==='all'&&filters.type==='all'&&filters.section==='all';
    $('analyzedResultCount').textContent=`${items.length} matching item${items.length===1?'':'s'}`;
    const groups=scope.sections.map(section=>{
      const group=items.filter(item=>item.sectionId===section.id);if(!group.length)return '';
      const limit=limits[section.id]||20,visible=group.slice(0,limit),types=countBy(group,'type');
      const sectionGuid=section.guid?`<button type="button" class="btn btn-link p-0 text-decoration-none flex-shrink-0 ib-row-id js-section-guid-copy" data-guid="${escape(section.guid)}" title="Section GUID: ${escape(section.guid)} (Click to copy)" aria-label="Copy section GUID ${escape(section.guid)}">(${escape(section.guid)})</button>`:'';
      return `<section class="analyzed-section"><header><h3>${escape(section.name)} ${sectionGuid}<span>${group.length}</span></h3><details class="analyzed-type-breakdown"><summary>Type breakdown</summary><div class="analyzed-section-counts">${Object.entries(types).map(([type,count])=>`<button type="button" data-section-type="${escape(section.id)}|${type}">${escape(labels[type])} <strong>${count}</strong></button>`).join('')}</div></details></header>${visible.map((item,index)=>rowMarkup(item,index)).join('')}${group.length>visible.length?`<button type="button" class="analyzed-load-more" data-more-section="${escape(section.id)}">Show next ${Math.min(20,group.length-visible.length)} · ${group.length-visible.length} remaining</button>`:''}</section>`;
    }).join('');
    results.innerHTML=groups||`<div class="analyzed-empty"><h3>${state().items.length?'No matching items':'No analyzed items yet'}</h3><p>${state().items.length?'Try a different filter or search.':'Analyze this lesson to add proposals here. Existing lesson items will appear alongside them.'}</p></div>`;
    const boxes=[...results.querySelectorAll('[data-select-item]')];const checked=boxes.filter(box=>box.checked).length;
    $('selectVisibleAnalyzed').checked=!!boxes.length&&checked===boxes.length;$('selectVisibleAnalyzed').indeterminate=checked>0&&checked<boxes.length;
  }
  function bind() {
    host.onclick=event=>{
      const button=event.target.closest('button');if(!button)return;
      const row=button.closest('[data-analysis-item]');
      const action=button.dataset.analyzedAction;
      if(action){
        // The action must belong to the same proposal as its containing row.
        if(!row||row.dataset.analysisItem!==button.dataset.proposalId||button.disabled)return;
        event.preventDefault();event.stopPropagation();
        const toggle=button.closest('.analyzed-action-menu')?.querySelector('[data-bs-toggle="dropdown"]');
        if(toggle)window.bootstrap?.Dropdown.getOrCreateInstance(toggle).hide();
        const item=state().items.find(value=>value.id===row.dataset.analysisItem);
        if(!item)return;
        switch(action){
          case 'create':if(item.status==='not-created')return createMany([item]);break;
          case 'open':if(item.status==='created')openItem(item);break;
          case 'duplicate':if(!creating.has(item.id))duplicateItem(item);break;
          case 'audit':if(item.status==='created')auditItem(item);break;
          case 'reject':return rejectMany([item]);
          case 'restore':restoreItem(item);break;
        }
        return;
      }
      const itemId=button.dataset.expandItem||button.dataset.createItem||button.dataset.openItem||button.dataset.restoreItem;
      const item=itemId?state().items.find(value=>value.id===itemId):null;
      if(itemId&&(!item||row?.dataset.analysisItem!==itemId))return;
      if(button.dataset.statusFilter){filters.status=button.dataset.statusFilter;selection.clear();limits={};render();}
      else if(button.id==='clearAnalyzedFilters'){filters=defaultFilters();selection.clear();limits={};render();}
      else if(button.dataset.sectionType){[filters.section,filters.type]=button.dataset.sectionType.split('|');selection.clear();limits={};render();}
      else if(button.dataset.moreSection){limits[button.dataset.moreSection]=(limits[button.dataset.moreSection]||20)+20;renderResults();}
      else if(button.dataset.expandItem){if(item.unread){item.unread=false;persist();}openRows.has(item.id)?openRows.delete(item.id):openRows.add(item.id);render();}
      else if(button.dataset.createItem&&item.status==='not-created'){event.preventDefault();event.stopPropagation();return createMany([item]);}
      else if(button.dataset.openItem&&item.status==='created'){if(item.unread){item.unread=false;persist();}openItem(item);}
      else if(button.dataset.restoreItem)restoreItem(item);
      else if(button.id==='createSelectedAnalyzed')return createMany(state().items.filter(item=>selection.has(item.id)&&item.status==='not-created'));
      else if(button.id==='rejectSelectedAnalyzed')return rejectMany(state().items.filter(item=>selection.has(item.id)&&item.status!=='rejected'));
    };
    host.onchange=event=>{
      const input=event.target;
      if(input.dataset.briefSetting){
        const item=state().items.find(value=>value.id===input.dataset.briefItem);if(!item)return;
        const key=input.dataset.briefSetting;
        const settings={...briefSettings(item),[key]:input.value};
        item[key]=input.value;
        if(item.status==='created'){
          item.creationSettings={...settings};
          const row=sourceFor(item);
          if(row){
            if(key==='bloom')window.ItemBankBadges?.setLevel(row,input.value);
            else if(key==='difficulty')window.ItemBankBadges?.setDifficulty(row,input.value);
            else row.dataset[key]=input.value;
            document.dispatchEvent(new CustomEvent('item-bank-refresh',{detail:{row,field:key}}));
          }
        }
        persist();return;
      }
      const names={analyzedSectionFilter:'section',analyzedTypeFilter:'type'};
      if(names[input.id]){filters[names[input.id]]=input.value;selection.clear();limits={};render();}
      if(input.dataset.selectItem){input.checked?selection.add(input.dataset.selectItem):selection.delete(input.dataset.selectItem);render();}
      if(input.id==='selectVisibleAnalyzed'){host.querySelectorAll('[data-select-item]').forEach(box=>input.checked?selection.add(box.dataset.selectItem):selection.delete(box.dataset.selectItem));render();}
    };
    $('analyzedSearch').oninput=event=>{filters.query=event.target.value;selection.clear();limits={};$('analyzedSelectionCount').textContent='0 selected';$('analyzedSelectionCount').hidden=true;$('analyzedSelectionBar').hidden=true;$('analyzedBulkActions').hidden=true;$('rejectSelectedAnalyzed').disabled=true;$('createSelectedAnalyzed').disabled=true;renderResults();};
  }
  function showDialog(title,body,footer) {
    const dialog=document.createElement('dialog');dialog.className='existing-item-dialog analyzed-dialog';
    const titleId=uid('analyzed-dialog-title');dialog.setAttribute('aria-labelledby',titleId);
    dialog.innerHTML=`<header><h2 id="${titleId}">${escape(title)}</h2><button type="button" data-close-analyzed aria-label="Close">×</button></header><div class="existing-item-body">${body}</div><footer>${footer||'<button type="button" class="btn btn-light border" data-close-analyzed>Close</button>'}</footer>`;
    dialog.querySelectorAll('[data-close-analyzed]').forEach(button=>button.onclick=()=>dialog.close());
    dialog.addEventListener('close',()=>dialog.remove(),{once:true});document.body.append(dialog);dialog.showModal();return dialog;
  }
  function buildDocument(item) {
    const topic=item.chunk.split(':')[0].trim(),definition=item.chunk.includes(':')?item.chunk.slice(item.chunk.indexOf(':')+1).trim():item.chunk;
    if(questionTypes.has(item.type)){
      const alternatives=(item.sourceLines||[]).filter(line=>line!==item.chunk).map(line=>line.includes(':')?line.slice(line.indexOf(':')+1).trim():line).slice(0,3);
      return {kind:'question',title:item.title,stem:`Which statement best describes ${topic}?`,options:[definition,...alternatives,...Array(3).fill('')].slice(0,4),correct:[0],explanation:item.chunk};
    }
    return {kind:item.type==='lab'?'lab':item.type==='role-play'?'role-play':item.type==='glossary'?'glossary':'reading',title:topic,content:definition,steps:item.type==='lab'?'1. Review the lab idea and source content.\n2. Carry out the activity in your practice environment.\n3. Record your observations and justify your decisions.':item.type==='role-play'?'Work with a partner. Discuss the scenario, explain your decision, and compare it against the objective.':'',criteria:['lab','role-play'].includes(item.type)?'Explain your result using the supplied content and the exam objective.':''};
  }
  function validateDocument(doc,item,sample) {
    const kind=questionTypes.has(item.type)?'question':item.type==='lab'?'lab':item.type==='role-play'?'role-play':item.type==='glossary'?'glossary':'reading';
    if(!doc||doc.kind!==kind||!String(doc.title||'').trim())throw new Error('Creation did not return the expected item format.');
    if(kind==='question'){
      if(!String(doc.stem||'').trim()||!Array.isArray(doc.options)||doc.options.length<2||!Array.isArray(doc.correct)||!doc.correct.length||doc.correct.some(index=>!Number.isInteger(index)||index<0||index>=doc.options.length))throw new Error('The generated question is incomplete.');
      if(!sample&&doc.options.some(text=>!String(text).trim()))throw new Error('The generated answer options are incomplete.');
    }else if(!String(doc.content||'').trim())throw new Error('The generated content is empty.');
    if(!sample&&['lab','role-play'].includes(kind)&&(!String(doc.steps||'').trim()||!String(doc.criteria||'').trim()))throw new Error('The generated activity is incomplete.');
  }
  function flashCreatedRow(row) {
    if(!row)return;
    const guid=row.querySelector('.copy-guid-btn');
    row.classList.add('ib-row-created-flash');
    guid?.classList.add('ib-guid-created-flash');
    setTimeout(()=>{
      row.classList.remove('ib-row-created-flash');
      guid?.classList.remove('ib-guid-created-flash');
    },2000);
  }
  async function createMany(requested) {
    const candidates=canonicalItems(requested).filter(item=>item.status==='not-created'&&!creating.has(item.id));
    const items=[];
    let linkedCount=0;
    for(const item of candidates){
      const existing=sourceFor(item)||(item.localDocument&&(item.createdGuid||item.guid)?addBankRow({...item,guid:item.createdGuid||item.guid}):null);
      if(linkCreatedItem(item,existing)){selection.delete(item.id);linkedCount++;}
      else items.push(item);
    }
    if(linkedCount){persist();if(filters.status==='not-created')filters.status='all';render();document.dispatchEvent(new Event('item-bank-refresh'));}
    if(!items.length){if(linkedCount)notify('The selected item is already created.');return;}
    const runLesson=scope.id,service=window.LessonAnalysisService?.create,sample=!service,bulk=items.length>1;
    let cancelled=false;
    const results=[];
    const steps=['Load item and curriculum context','Prepare item structure','Create new item draft content','Validate draft and assemble preview','Generate GUID and save item'];
    const progress=window.ItemListActions?.beginNewItemCreationProgress({
      title:bulk?`Creating ${items.length} items`:'Creating item',
      steps,
      onCancelRemaining:bulk?()=>{cancelled=true;}:undefined
    });
    if(!progress){notify('Another item workflow is in progress. Please try again.');return;}
    items.forEach(item=>creating.add(item.id));
    // Show the standard steps without claiming the service has finished before it does.
    const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
    const step=async index=>{progress.step(index);await pause(bulk?80:450);};
    try {
      for(let index=0;index<items.length;index++){
        if(cancelled)break;
        const item=items[index];
        const snapshot=JSON.parse(JSON.stringify(item));
        let addedRow;
        progress.setContext([bulk?`Item ${index+1} of ${items.length}`:'',sample?'Local sample draft':''].filter(Boolean).join(' · '));
        try {
          await step(0);
          await step(1);
          const settings=briefSettings(item);
          await step(2);
          const response=service?await service({proposal:JSON.parse(JSON.stringify(item)),settings,lessonId:runLesson}):{document:buildDocument(item)};
          await step(3);
          const doc=response?.document;validateDocument(doc,item,sample);
          await step(4);
          const guid=service?String(response.guid||'').trim():uniqueGuid();if(!guid)throw new Error('Creation did not return an item GUID.');
          const existing=sourceFor(item);
          if(existing){
            linkCreatedItem(item,existing);
          }else{
            if(sourceRows().some(row=>row.dataset.guid===guid))throw new Error('This item GUID already exists.');
            Object.assign(item,settings,{creationSettings:settings,localDocument:doc,guid,createdGuid:guid,status:'created',createdAt:new Date().toISOString(),sampleDraft:sample,unread:false});delete item.error;
            addedRow=addBankRow(item);if(!addedRow)throw new Error('The item bank could not save this item.');
          }
          item.unread=false;
          selection.delete(item.id);persist();results.push({item,success:true,row:existing||addedRow});
          progress.complete(`Created new GUID (${item.guid})`);
          await pause(bulk?120:600);
        }catch(error){
          addedRow?.remove();Object.keys(item).forEach(key=>delete item[key]);Object.assign(item,snapshot);
          item.error=error.message||'Could not create this item.';persist();results.push({item,success:false,error:item.error});
        }
      }
    }finally{
      items.forEach(item=>creating.delete(item.id));
      await progress.close();
      if(scope.id===runLesson&&host?.isConnected){
        const created=results.filter(result=>result.success);
        // Keep the newly created single item visible even when the "Not created" filter was selected.
        if(!bulk&&created.length===1&&filters.status==='not-created'){
          filters.status='all';
          const item=created[0].item;
          const position=state().items.filter(value=>value.sectionId===item.sectionId&&matches(value)).indexOf(item);
          if(position>=0)limits[item.sectionId]=Math.max(limits[item.sectionId]||20,position+1);
        }
        render();
        created.forEach(result=>{
          const row=[...host.querySelectorAll('[data-analysis-item]')].find(node=>node.dataset.analysisItem===result.item.id);
          flashCreatedRow(row);
        });
      }
      document.dispatchEvent(new Event('item-bank-refresh'));
      results.filter(result=>result.success).forEach(result=>flashCreatedRow(result.row));
    }
    const successful=results.filter(result=>result.success),failed=results.filter(result=>!result.success);
    if(!bulk&&successful.length===1){
      notify(`Created successfully — New GUID: ${successful[0].item.guid}`);
    }else{
      const resultDialog=showDialog('Creation results',`<p>${successful.length} created${failed.length?` · ${failed.length} failed`:''}${cancelled?` · ${items.length-results.length} cancelled`:''}</p>${sample?'<p class="analyzed-draft-notice">Local sample drafts. Review the generated content before publishing.</p>':''}<div class="analyzed-bulk-results">${results.map(result=>`<article><div><strong>${escape(result.item.title)}</strong><small>${result.success?'ID:'+escape(result.item.guid):escape(result.error)}</small></div>${result.success?`<button type="button" class="btn btn-light border" data-open-result="${escape(result.item.id)}">View item</button>`:'<span class="text-danger small">Not created</span>'}</article>`).join('')}</div>`);
      resultDialog.querySelectorAll('[data-open-result]').forEach(button=>button.onclick=()=>openItem(results.find(result=>result.item.id===button.dataset.openResult).item));
    }
    return results;
  }
  function uniqueGuid(){let value;do{value='AI'+crypto.randomUUID().replaceAll('-','').slice(0,3);}while(sourceRows().some(row=>row.dataset.guid===value));return value;}
  function addBankRow(item) {
    const doc=item.localDocument;if(!doc||!$('questionFeedList'))return;
    const existing=sourceFor(item);
    if(existing)return existing;
    const settings=briefSettings(item);
    const row=document.createElement('div');row.className='list-group-item py-2 px-3 border-bottom question-item-row';
    const content=doc.kind==='question'?doc.stem:[doc.content,doc.steps&&`Instructions\n${doc.steps}`,doc.criteria&&`Success criteria\n${doc.criteria}`].filter(Boolean).join('\n\n');
    Object.assign(row.dataset,{itemId:item.id,guid:item.guid,lesson:item.sectionId,type:doc.kind==='question'?'quiz':item.type==='card'||item.type==='fact'?'card':item.type,activity:item.type==='mcq'||item.type==='smq'?'quiz':item.type==='card'||item.type==='fact'?'book':item.type,status:'designer',category:'todo',objId:item.objective,content,solution:doc.explanation||'',difficulty:settings.difficulty,level:window.ItemBankBadges?.normalizeLevel(settings.bloom)||'none',analysisItemId:item.id,questionFormat:item.type,subType:item.subType||'',bloom:settings.bloom,moduleVersion:settings.moduleVersion});
    if(doc.kind==='question')row.dataset.answers=JSON.stringify(doc.options.map((text,index)=>({id:String.fromCharCode(65+index),text,is_correct:doc.correct.includes(index),explanation:doc.explanation})));
    const nowDate=new Date();
    const createdMeta=`${String(nowDate.getDate()).padStart(2,'0')}-${nowDate.toLocaleString('en-GB',{month:'short'})}-${String(nowDate.getFullYear()).slice(-2)} - By Avani`;
    row.innerHTML=`<div class="d-flex align-items-start gap-3 py-1"><input type="checkbox" class="form-check-input item-checkbox" value="${escape(item.id)}" aria-label="Select ${escape(doc.title)}"><div class="flex-grow-1 min-w-0"><div class="question-stem-text">${escape(doc.title)}</div><div class="item-meta-stream d-flex align-items-center flex-wrap"><span class="copy-guid-btn" data-guid="${escape(item.guid)}" data-bs-toggle="tooltip" data-bs-title="${escape(createdMeta)}">ID:${escape(item.guid)}</span><span class="item-meta-section">${escape(item.sectionId)}</span><span class="audit-score-pill ib-tag-chip ib-tag-audit d-none"></span></div></div><span class="item-status-badge item-status-draft">Draft</span><div class="dropdown"><button type="button" class="btn btn-sm btn-link text-secondary p-1 shadow-none ib-row-menu-trigger" data-bs-toggle="dropdown" aria-expanded="false" aria-label="Item actions"><i class="bi bi-three-dots-vertical fs-6" aria-hidden="true"></i></button><ul class="dropdown-menu dropdown-menu-end ib-context-menu item-action-dropdown">${[['open','Open','eye'],['create','Create','stars'],['show-log','Show Log','file-earmark-text'],['assign','Assign & Todo','clipboard-check'],['audit','Audit','shield-check'],['tech-check','Tech Check','link-45deg']].map(([action,label,icon])=>`<li><button type="button" class="dropdown-item item-action-btn" data-action="${action}"><i class="bi bi-${icon}" aria-hidden="true"></i><span${action==='audit'?' class="audit-action-text"':''}>${label}</span></button></li>`).join('')}<li><hr class="dropdown-divider"></li><li><button type="button" class="dropdown-item item-action-btn text-danger" data-action="remove"><i class="bi bi-trash3" aria-hidden="true"></i>Remove</button></li></ul></div></div>`;
    $('questionFeedList').append(row);window.ItemBankBadges?.enhance(row);return row;
  }
  function openItem(item) {
    if(!item.guid)return;
    const row=sourceFor(item);
    const latest=row&&window.ItemListActions?.getState(row)?.latest;
    let doc=item.localDocument;
    if(!doc){
      if(!row){showDialog('Item unavailable','<p>This item is not available in the current item bank.</p>');return;}
      doc=latest?.question?{kind:'question',title:latest.title,stem:latest.stem,options:latest.answers.map(answer=>typeof answer==='object'?answer.text:answer),correct:latest.answers.flatMap((answer,index)=>answer?.is_correct?[index]:[]),explanation:latest.solution}:{kind:item.type==='glossary'?'glossary':item.type==='lab'?'lab':'reading',title:latest?.title||item.title,content:latest?.stem&&latest.stem!==(latest.title||item.title)?latest.stem:row.dataset.content||'',steps:'',criteria:''};
    }else if(latest&&latest.number>1){doc=doc.kind==='question'?{...doc,title:latest.title,stem:latest.stem,options:latest.answers.map(answer=>typeof answer==='object'?answer.text:answer),correct:latest.answers.flatMap((answer,index)=>answer?.is_correct?[index]:[]),explanation:latest.solution}:{...doc,title:latest.title,content:latest.stem,steps:'',criteria:''};item.localDocument=doc;persist();}
    const markup=doc.kind==='question'?`<p class="analyzed-created-stem">${escape(doc.stem)}</p><ol type="A" class="analyzed-created-options">${doc.options.map((text,index)=>`<li class="${doc.correct.includes(index)?'is-correct':''}">${escape(text)}${doc.correct.includes(index)?'<span>Correct</span>':''}</li>`).join('')}</ol><h3>Explanation</h3><p>${escape(doc.explanation)}</p>`:`${doc.kind==='glossary'?'<h3>Definition</h3>':''}<p>${doc.content?escape(doc.content):'The full source content is not included in this imported sample item.'}</p>${doc.steps?`<h3>${doc.kind==='lab'?'Instructions':'Roles and task'}</h3><p>${escape(doc.steps)}</p><h3>Success criteria</h3><p>${escape(doc.criteria)}</p>`:''}`;
    const previewDialog=showDialog(doc.title,`${item.sampleDraft?'<p class="analyzed-draft-notice">Local sample draft · Review before publishing.</p>':''}<div class="analyzed-created-meta"><span>${escape(labels[item.type])}</span><span>GUID: ${escape(item.guid)}</span><span>${escape(latest?.status||'In Draft')}</span></div><article class="analyzed-created-preview">${markup}</article>`,undefined);
    if(['card','fact'].includes(item.type)&&doc.content){const library=window.ReadingComponentLibrary?.render(item.type==='fact'||item.creationSettings?.subType==='Key fact'?'fact':item.creationSettings?.subType==='Note'?'note':'text',{title:doc.title,content:doc.content});if(library)previewDialog.querySelector('.analyzed-created-preview').replaceChildren(library);}

  }
  function duplicateItem(item) {
    const items=state().items, idx=items.indexOf(item);
    const copy={...JSON.parse(JSON.stringify(item)),id:uid('proposal'),title:item.title.replace(/\s+\(Copy(?:\s+\d+)?\)$/,'')+' (Copy)',status:'not-created',guid:'',createdGuid:'',unread:true,origin:'analysis'};
    ['createdAt','error','localDocument','auditScore','aiFixed','rejectionReason','rejectedAt','rejectedFromStatus','sampleDraft','creationSettings'].forEach(key=>delete copy[key]);
    items.splice(idx>=0?idx+1:items.length,0,copy);persist();render();
    notify(`Duplicated "${item.title}".`);
  }
  function auditItem(item) {
    if(item.status!=='created')return;
    const row=sourceFor(item);
    if(!row||!window.ItemListActions?.handle){notify('Create the item before running Audit.');return;}
    const runLesson=scope.id;
    item.unread=false;persist();
    window.ItemListActions.handle('audit',row,{
      notify,
      refresh:()=>{
        document.dispatchEvent(new Event('item-bank-refresh'));
        if(scope.id===runLesson&&host?.isConnected)render();
      }
    });
  }
  function rejectMany(requested) {
    const items=canonicalItems(requested).filter(item=>item.status!=='rejected'&&!creating.has(item.id));
    if(!items.length)return;
    const runLesson=scope.id,ids=new Set(items.map(item=>item.id));
    const hasCreated=items.some(item=>item.status==='created'||sourceFor(item));
    const title=items.length===1?'Reject item':`Reject ${items.length} items`;
    const message=(items.length===1?'Are you sure you want to reject this item?':`Are you sure you want to reject these ${items.length} items?`)+(hasCreated?' Existing Item Bank content will be retained.':'');
    const confirmed=window.ItemListActions?.confirmItemRejection({
      title,
      contextText:items.length===1?items[0].title:'',
      message,
      onConfirm:reason=>{
        const record=data.lessons[runLesson];
        if(!record||!reason.trim())return;
        let count=0;
        record.items.forEach(item=>{
          if(!ids.has(item.id)||item.status==='rejected'||creating.has(item.id))return;
          item.rejectedFromStatus=item.status==='created'||sourceFor(item)?'created':'not-created';
          item.rejectionReason=reason.trim();
          item.rejectedAt=new Date().toISOString();
          item.status='rejected';item.unread=false;
          if(scope.id===runLesson)selection.delete(item.id);
          count++;
        });
        persist();
        if(scope.id===runLesson)render();
        if(count)notify(count===1?'Item rejected.':`${count} items rejected.`);
      }
    });
    if(!confirmed)notify('Another item workflow is in progress. Please try again.');
  }
  function restoreItem(item) {
    if(item?.status!=='rejected')return;
    const row=sourceFor(item)||(item.localDocument&&(item.createdGuid||item.guid)?addBankRow({...item,guid:item.createdGuid||item.guid}):null);
    item.status=item.rejectedFromStatus==='created'||row||item.guid?'created':'not-created';
    if(row)linkCreatedItem(item,row);
    persist();render();
    notify('Item restored.');
  }
  window.AnalyzedItems={mount,analyze,getState:()=>state(),sampleProposals,create:createMany};
})();
