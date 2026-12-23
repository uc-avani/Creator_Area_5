/* Local prototype workflows. Replace processDemo() with service calls when an AI backend is connected. */
(() => {
  const byId = id => document.getElementById(id);
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const makeOption = (text, value) => { const option = document.createElement('option'); option.textContent = text; option.value = value; return option; };
  const author = 'Avani';
  const records = new WeakMap();
  let context = null;
  let work = null;
  let timers = [];
  const ITEM_TYPES = {
    'audiobook': ['Audiobook', 'bi-headphones'],
    'insights': ['Insights', 'bi-lightbulb'],
    'virtual-lab': ['Virtual Lab', 'bi-cpu'],
    'ai-lab': ['AI Lab', 'bi-robot'],
    'notes': ['Notes', 'bi-sticky'],
    'lab-simulation': ['Lab Simulation', 'bi-pc-display'],
    'section': ['Section', 'bi-file-earmark-text'],
    'match-the-list': ['Match the List', 'bi-list-check'],
    'mcq': ['MCQ', 'bi-ui-radios'],
    'fill-in-the-blank': ['Fill in the Blank', 'bi-input-cursor-text'],
    'drag-and-drop': ['Drag and Drop', 'bi-arrows-move'],
    'choice-matrix': ['Choice Matrix', 'bi-grid-3x3'],
    'choose-and-reorder': ['Choose and Reorder', 'bi-arrow-down-up'],
    'glossary': ['Glossary', 'bi-card-text'],
    'cloud-ide': ['Cloud IDE', 'bi-code-square'],
    'open-emr': ['Open EMR', 'bi-clipboard2-pulse'],
    'align-match': ['Align Match', 'bi-diagram-2'],
    'hot-spot': ['Hot Spot', 'bi-bullseye'],
    'card': ['Section', 'bi-file-earmark-text'],
    'quiz': ['MCQ', 'bi-ui-radios'],
    'lab': ['Virtual Lab', 'bi-cpu']
  };
  const QUESTION_TYPE_KEYS = new Set([
    'quiz', 'mcq', 'fill-in-the-blank', 'match-the-list', 'drag-and-drop',
    'choice-matrix', 'choose-and-reorder', 'align-match', 'hot-spot'
  ]);
  const itemTypeInfo = (row, fallback = 'section') => {
    const key = (row?.dataset?.itemType || row?.dataset?.type || fallback || 'section').toLowerCase();
    return ITEM_TYPES[key] || ITEM_TYPES.section;
  };
  function collectSidebarObjectives(selector, prefix) {
    const list = [];
    const seen = new Set();
    document.querySelectorAll(selector).forEach(node => {
      const id = node.dataset.subId || node.dataset.subObjId || node.dataset.objId || node.dataset.subObjectiveId || node.getAttribute('data-objective-id');
      if (!id || seen.has(id)) return;
      seen.add(id);
      const title = node.dataset.subTitle || node.querySelector('.lesson-title')?.textContent.replace(/^\s*\d+(?:\.\d+)?\s*/, '').trim() || 'Objective';
      list.push({ id, title, code: `${prefix} ${id}` });
    });
    return list;
  }
  function getTodoChecks(row) {
    if (!row) return [];
    const eoChip = row.querySelector('.objective-chip-eo');
    const loChip = row.querySelector('.objective-chip-lo');
    const eoText = eoChip?.querySelector('.fw-bold, .assignment-code, span:first-child')?.textContent?.trim() || '';
    const loText = loChip?.querySelector('.fw-bold, .assignment-code, span:first-child')?.textContent?.trim() || '';
    const diffVal = (row.dataset.difficulty || '').trim();
    const diffOk = Boolean(diffVal && diffVal.toLowerCase() !== 'none');
    const lvlRaw = (row.dataset.level || '').trim();
    const lvlOk = Boolean(lvlRaw && lvlRaw.toLowerCase() !== 'none');
    const lvlFormatted = lvlOk ? lvlRaw.replace(/^L(\d)$/i, 'L-$1') : '';
    const typeKey = (row.dataset.itemType || row.dataset.type || '').trim().toLowerCase();
    const typeEntry = typeKey ? ITEM_TYPES[typeKey] : null;
    const typeLabel = typeEntry ? typeEntry[0] : (row.querySelector('.question-stem-text')?.previousElementSibling?.dataset?.bsTitle?.replace(/^Item Type:\s*/i, '').trim() || '');
    return [
      { key: 'lo', label: 'Learning Objective (LO)', short: 'LO', value: loText, ok: Boolean(loChip && loText) },
      { key: 'eo', label: 'Exam Objective (EO)', short: 'EO', value: eoText, ok: Boolean(eoChip && eoText) },
      { key: 'level', label: 'Cognitive Level', short: 'Level', value: lvlFormatted, ok: lvlOk },
      { key: 'difficulty', label: 'Difficulty Level', short: 'Difficulty', value: diffVal, ok: diffOk },
      { key: 'itemType', label: 'Item Type', short: 'Item Type', value: typeLabel, ok: Boolean(typeKey && typeLabel) }
    ];
  }
  function applyRowObjective(row, kind, objId) {
    const isLo = kind === 'lo';
    const chipSelector = isLo ? '.objective-chip-lo' : '.objective-chip-eo';
    let container = row.querySelector('.item-objectives-inline');
    if (!container) {
      const stream = row.querySelector('.item-meta-stream');
      if (stream) {
        container = document.createElement('div');
        container.className = 'd-inline-flex align-items-center gap-2 item-objectives-inline';
        const diffC = stream.querySelector('.item-meta-difficulty-container');
        if (diffC) stream.insertBefore(container, diffC);
        else stream.appendChild(container);
      }
    }
    if (!container) return;
    container.querySelectorAll(chipSelector).forEach(c => c.remove());
    if (objId) {
      container.classList.remove('d-none');
      const nodeSel = isLo ? '.outcome-sub-item' : '.exam-sub-obj-item';
      const matched = [...document.querySelectorAll(nodeSel)].find(n => (n.dataset.subId || n.dataset.objId) === objId);
      const chipTitle = matched?.dataset.subTitle || (isLo ? 'Learning objective' : 'Exam objective');
      const code = `${isLo ? 'LO' : 'EO'} ${objId}`;
      const chip = document.createElement('span');
      chip.className = `badge objective-chip ${isLo ? 'objective-chip-lo' : 'objective-chip-eo'} rounded-pill py-1 px-2 d-inline-flex align-items-center cursor-default`;
      chip.setAttribute('data-bs-toggle', 'tooltip');
      chip.setAttribute('data-bs-title', `${isLo ? 'Learning Objective' : 'Exam Objective'}: ${code}: ${chipTitle}`);
      chip.innerHTML = `<span class="fw-bold me-1 text-nowrap">${escape(code)}</span><span class="objective-chip-text text-truncate">${escape(chipTitle)}</span><button type="button" class="objective-chip-close shadow-none" aria-label="Remove ${escape(code)}" data-obj-type="${kind}" data-obj-code="${escape(code)}">&times;</button>`;
      if (isLo) container.appendChild(chip);
      else container.prepend(chip);
    }
    if (!isLo) row.dataset.objId = objId || '';
    if (!container.querySelector('.objective-chip')) container.classList.add('d-none');
  }
  function applyRowDifficulty(row, diffVal) {
    window.ItemBankBadges?.setDifficulty(row, diffVal);
  }
  function applyRowLevel(row, lvlVal) {
    window.ItemBankBadges?.setLevel(row, lvlVal);
  }
  function applyRowItemType(row, typeKey) {
    const info = ITEM_TYPES[typeKey];
    if (!info) return;
    row.dataset.itemType = typeKey;
    const glyphWrap = row.querySelector('.question-stem-text')?.previousElementSibling;
    if (glyphWrap) {
      glyphWrap.setAttribute('data-bs-title', `Item Type: ${info[0]}`);
      const icon = glyphWrap.querySelector('i');
      if (icon) icon.className = `bi ${info[1]} fs-6`;
      bootstrap.Tooltip.getInstance(glyphWrap)?.setContent?.({ '.tooltip-inner': `Item Type: ${info[0]}` });
    }
  }
  const categories = [
    ['Technical Accuracy','technical_0013dO.png','bi-display'],
    ['Psychometric Design','psycometric_0013do.png','bi-book'],
    ['Punctuation Perfect','punctuation_0013dn.png','bi-pencil'],
    ['Grammar & Syntax','grammar_0013dN.png','bi-type'],
    ['Formatting & Styling','formating_0013dl.png','bi-text-paragraph'],
    ['Conventions & Standards','convension_0013dm.png','bi-file-earmark-check'],
    ['Duplicate Prevention','duplicate_0013dW.png','bi-files'],
    ['Explanation Clarity','explanation_0013dv.png','bi-lightbulb'],
    ['Ambiguity Resolution','ambiguity_0013dw.png','bi-signpost-split'],
    ['Metadata & Objectives','others_0013dM.png','bi-tags']
  ];
  function timestamp(date = new Date()) {
    const parts = new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).formatToParts(date);
    const value = key => parts.find(p => p.type === key)?.value;
    return `${value('day')}-${value('month')}-${value('year')} ${value('hour')}:${value('minute')}:${value('second')}`;
  }
  const questionDemo = {
    guid:'04lPM',
    original:{stem:'Which  statement correctly describes Python ?',options:[
      {id:'A',text:'Python is dynamically typed.',is_correct:true,explanation:'Python checks the type of a value at runtime.'},
      {id:'B',text:'Python requires  variable types to be declared before use.',is_correct:false,explanation:''},
      {id:'C',text:'Python can only be used for desktop applications.',is_correct:false,explanation:'Python is also used for web development, automation and data analysis.'},
      {id:'D',text:'Python source code must always be compiled manually before it can run.',is_correct:false,explanation:'The Python interpreter handles compilation to bytecode automatically.'}
    ]},
    corrected:{stem:'Which statement correctly describes Python?',options:[
      {id:'A',text:'Python is dynamically typed.',is_correct:true,explanation:'Python checks the type of a value at runtime.'},
      {id:'B',text:'Python requires variable types to be declared before use.',is_correct:false,explanation:'Python does not require variable type declarations. A name can be bound to values of different types at runtime.'},
      {id:'C',text:'Python can only be used for desktop applications.',is_correct:false,explanation:'Python supports web development, automation, and data analysis in addition to desktop applications.'},
      {id:'D',text:'Python source code must always be compiled manually before it can run.',is_correct:false,explanation:'The Python interpreter handles compilation to bytecode automatically.'}
    ]}
  };
  function defaultRichBody(titleText, variantIdx = 0) {
    const cleanTitle = (titleText || 'Core Concept').replace(/[?!.]+$/, '').trim();
    const hasLegacySyntax = variantIdx % 3 === 0;
    const hasAcronym = variantIdx % 2 === 0;
    const hasMissingPunct = variantIdx % 3 !== 2;
    const challengeBullet = hasAcronym
      ? '- Tracking CD deployments without breaking production checks'
      : '- Distinguishing expected outcomes from common edge cases';
    const verifyLine = hasLegacySyntax
      ? '- Verify behavior with `print "Check passed"` before deploying'
      : '- Verify behavior using focused step-by-step checks';
    const closingPunct = hasMissingPunct ? '' : '.';
    return `Background\n${cleanTitle} introduces core concepts, practical architecture, and essential implementation workflows used in real-world engineering.\n\nChallenge\nLearners frequently encounter common hurdles while applying ${cleanTitle}:\n- Identifying core behavior and syntax boundaries cleanly\n${challengeBullet}\n- Maintaining clean, reliable structure in production scenarios\n\nSolution\nFollow these structured practices to master this topic:\n- Validate assumptions before executing operations\n${verifyLine}\n\nActivity\nReview the scenario above and test your understanding with the interactive exercise below${closingPunct}`;
  }
  function item(row) {
    if (records.has(row)) return records.get(row);
    const title = row.querySelector('.question-stem-text')?.textContent.trim() || 'Untitled item';
    let answers=[];try { answers=JSON.parse(row.dataset.answers||'[]');if(!Array.isArray(answers))answers=[]; } catch {}
    const itemTypeKey = (row.dataset.itemType || row.dataset.type || 'section').toLowerCase();
    const rowType = row.dataset.type || 'card';
    const rowFeedIdx = row?.parentElement ? Array.from(row.parentElement.children).indexOf(row) : 0;
    const initialStem = row.dataset.content || (rowType === 'quiz' ? title : defaultRichBody(title, Math.max(0, rowFeedIdx)));
    const model = {row,guid:row.dataset.guid || row.dataset.itemId,type:rowType,itemType:itemTypeKey,history:[],versions:[],sources:[],latest:null};
    model.latest = {number:Number(row.dataset.version || 1),title,stem:initialStem,solution:row.dataset.solution || '',remediation:'',answers,correct:String.fromCharCode(65+Math.max(0,answers.findIndex(answer=>answer?.is_correct))),status:row.dataset.status === 'published' ? 'Published' : 'In Draft',fixed:false,discarded:false};
    model.latest.question = QUESTION_TYPE_KEYS.has(model.type) || QUESTION_TYPE_KEYS.has(model.itemType);
    if (model.type === 'quiz') {
      let corrected;
      if (model.guid === questionDemo.guid && !row.dataset.content && !answers.length) {
        model.latest.stem = questionDemo.original.stem;
        model.latest.answers = JSON.parse(JSON.stringify(questionDemo.original.options));
        model.latest.correct = 'A';
        corrected = questionDemo.corrected;
      }
      if (row.dataset.aiFixedQuestion) { try { corrected = JSON.parse(row.dataset.aiFixedQuestion); } catch {} }
      if (corrected) model.questionProposal = {sourceVersion:Number(row.dataset.aiFixSourceVersion || model.latest.number),value:corrected};
    }
    const guidTip = row.querySelector('.copy-guid-btn')?.getAttribute('data-bs-title') || '';
    const tipAuthor = row.dataset.createdBy || guidTip.match(/\bBy\s+(.+)$/i)?.[1]?.trim() || author;
    const rawDate = guidTip.match(/^(\d{2}-[A-Za-z]{3})-(\d{2})\b/);
    const origStamp = row.dataset.createdAt || (rawDate ? `${rawDate[1]}-20${rawDate[2]} 15:35:14` : '12-Oct-2026 15:35:14');
    row.dataset.createdBy = tipAuthor;
    row.dataset.createdAt = origStamp;
    const actLabel = row.querySelector('.item-meta-activity, .activity-chip, .activity-badge')?.textContent?.trim() || ({card:'Book',quiz:'Quiz',lab:'Lab',glossary:'Glossary'}[model.type] || 'Book');
    const eoChipText = row.querySelector('.objective-chip-eo .assignment-code, .objective-chip-eo > span:first-child')?.textContent?.trim() || 'EO 1.6';
    const loChipText = row.querySelector('.objective-chip-lo .assignment-code, .objective-chip-lo > span:first-child')?.textContent?.trim() || 'LO 1.1';
    const baseVer = model.latest.number;
    model.versions.push(model.latest);
    model.history.push(
      {
        author,
        status: model.latest.status,
        dateLabel: 'Updated',
        updated: '18-Dec-2026 08:15:40',
        action: model.latest.status === 'Published' ? 'Published item after editorial review' : 'Updated stem wording and rationale details',
        version: baseVer,
        tags: [{ kind: 'guid', label: `ID:${model.guid}` }]
      },
      {
        author: 'Avani',
        status: 'Draft',
        dateLabel: 'Updated',
        updated: '16-Dec-2026 17:42:10',
        action: 'Automated quality audit passed with zero critical issues',
        version: baseVer,
        tags: [{ kind: 'audit', label: 'Audit: 100%' }]
      },
      {
        author: tipAuthor,
        status: 'In Draft',
        dateLabel: 'Updated',
        updated: '14-Nov-2026 11:20:05',
        action: `Assigned to section ${row.dataset.lesson || '1.1'} and mapped objectives`,
        version: 1,
        tags: [
          { kind: 'activity', label: actLabel },
          { kind: 'eo', label: eoChipText },
          { kind: 'lo', label: loChipText }
        ]
      },
      {
        author: tipAuthor,
        status: 'In Draft',
        dateLabel: 'Created',
        updated: origStamp,
        action: 'Initial item created in item bank',
        version: 1,
        tags: [{ kind: 'guid', label: `ID:${model.guid}` }]
      }
    );
    records.set(row,model); return model;
  }
  function addLog(model, action, changes = [], details = [], tags = [], dateLabel = 'Updated') {
    model.history.unshift({author,status:model.latest.status,dateLabel,updated:timestamp(),action,version:model.latest.number,changes:[...changes],details:JSON.parse(JSON.stringify(details)),tags:[...tags]});
  }
  function updateRow(model) {
    const row=model.row, version=model.latest;
    row.dataset.version=String(version.number);row.dataset.content=version.stem;row.dataset.solution=version.solution;row.dataset.answers=JSON.stringify(version.answers||[]);
    row.dataset.status=version.status === 'Published' ? 'published' : 'designer';
    const stem=row.querySelector('.question-stem-text');if(stem)stem.textContent=version.title || version.stem;
    const badge=row.querySelector('.item-status-badge');
    if(badge){badge.textContent=version.status==='Published'?'Published':'Draft';badge.className=`item-status-badge ${version.status==='Published'?'item-status-published':'item-status-draft'}`;badge.setAttribute('data-bs-title',`Status: ${version.status}`);}
    const pill=row.querySelector('.audit-score-pill');
    const currentReport=version.audit;
    row.dataset.audited=String(Boolean(currentReport));
    if(pill){pill.classList.toggle('d-none',!currentReport);if(currentReport){pill.innerHTML=`<i class="bi bi-shield-check me-1"></i>Audit: ${currentReport.score}%`;pill.setAttribute('data-bs-title',`Latest version v${version.number}: ${currentReport.score}%`);}}
    row.querySelector('.audit-score-sep')?.classList.toggle('d-none',!currentReport);
    normalizeMenu(row);
    context?.refresh?.();
  }
  function inlineRevision(before, after) {
    before=String(before??''); after=String(after??'');
    if(before===after)return escape(after);
    const a=before.match(/\s+|[^\s]+/g)||[], b=after.match(/\s+|[^\s]+/g)||[];
    let prefix=0;while(prefix<a.length&&prefix<b.length&&a[prefix]===b[prefix])prefix++;
    let suffix=0;while(suffix<a.length-prefix&&suffix<b.length-prefix&&a[a.length-1-suffix]===b[b.length-1-suffix])suffix++;
    const old=a.slice(prefix,a.length-suffix), next=b.slice(prefix,b.length-suffix);
    let middle='';
    if(old.length*next.length<=200000){
      const dp=Array.from({length:old.length+1},()=>new Uint16Array(next.length+1));
      for(let i=old.length-1;i>=0;i--)for(let j=next.length-1;j>=0;j--)dp[i][j]=old[i]===next[j]?1+dp[i+1][j+1]:Math.max(dp[i+1][j],dp[i][j+1]);
      let i=0,j=0,kind='',chunk='';
      const flush=()=>{if(chunk)middle+=kind?`<${kind}>${escape(chunk)}</${kind}>`:escape(chunk);chunk='';};
      const add=(type,text)=>{if(type!==kind){flush();kind=type;}chunk+=text;};
      while(i<old.length||j<next.length){if(i<old.length&&j<next.length&&old[i]===next[j]){add('',old[i++]);j++;}else if(j<next.length&&(i===old.length||dp[i][j+1]>dp[i+1][j]))add('ins',next[j++]);else add('del',old[i++]);}flush();
    }else middle=(old.length?`<del>${escape(old.join(''))}</del>`:'')+(next.length?`<ins>${escape(next.join(''))}</ins>`:'');
    return escape(a.slice(0,prefix).join(''))+middle+escape(suffix?a.slice(-suffix).join(''):'');
  }
  function questionDocument(version, original=version, revised=false, annotated=false) {
    const changed = (before, after) => revised && JSON.stringify(before) !== JSON.stringify(after);
    const text = (old,value) => annotated ? inlineRevision(old,value) : escape(value);
    const highlight = yes => yes ? ' is-revised' : '';
    const options = version.answers || [];
    return `<section class="item-question-stem item-document-field${highlight(changed(original.stem,version.stem))}" data-field="stem" data-changed="${changed(original.stem,version.stem)}"><h3>Question</h3><p>${text(original.stem,version.stem)}</p></section><section class="item-question-options"><h3>Answer options</h3>${options.length?options.map((value,index)=>{
      const option=typeof value==='string'?{text:value,is_correct:String.fromCharCode(65+index)===version.correct}:value;
      const oldValue=original.answers?.[index];
      const old=typeof oldValue==='string'?{text:oldValue,is_correct:String.fromCharCode(65+index)===original.correct}:oldValue||{};
      const letter=option.id||String.fromCharCode(65+index);
      return `<article class="item-question-option"><header><strong>Option ${escape(letter)}</strong><span class="item-answer-state ${option.is_correct?'is-correct':''}${highlight(changed(old.is_correct,option.is_correct))}">${annotated?inlineRevision(old.is_correct?'Correct':'Incorrect',option.is_correct?'Correct':'Incorrect'):(option.is_correct?'Correct':'Incorrect')}</span></header><div class="item-question-option-text${highlight(changed(old.text,option.text))}" data-field="answers.${index}.text">${text(old.text,option.text)}</div><div class="item-question-option-explanation${highlight(changed(old.explanation,option.explanation))}" data-field="answers.${index}.explanation"><h4>Explanation</h4>${(option.explanation||(annotated&&old.explanation))?`<p>${text(old.explanation,option.explanation)}</p>`:'<span class="item-compare-empty">Not provided</span>'}</div></article>`;
    }).join(''):'<p class="item-compare-empty">No answer options provided.</p>'}</section>${(version.solution||(annotated&&original.solution))?`<section class="item-document-field${highlight(changed(original.solution,version.solution))}"><h3>Overall explanation</h3><p>${text(original.solution,version.solution)}</p></section>`:''}`;
  }
  function preview(version) {
    if (version.question) return `<article class="item-result-preview item-question-preview">${questionDocument(version)}</article>`;
    return `<article class="item-result-preview"><h3>${escape(version.title)}</h3><p>${escape(version.stem)}</p>${version.answers?.some(Boolean)?`<h4>Answer options</h4><ol type="A">${version.answers.map((answer,index)=>`<li>${escape(typeof answer==='object'?answer.text:answer)}${String.fromCharCode(65+index)===version.correct?' <strong>(Correct)</strong>':''}</li>`).join('')}</ol>`:''}${version.solution?`<h4>Explanation</h4><p>${escape(version.solution)}</p>`:''}${version.remediation?`<h4>Further practice</h4><p>${escape(version.remediation)}</p>`:''}</article>`;
  }
  function ensureWorkflow() {
    if(byId('itemWorkflowModal'))return byId('itemWorkflowModal');
    const div=document.createElement('div');
    div.id='itemWorkflowModal';
    div.className='modal fade ib-modal';
    div.tabIndex=-1;
    div.setAttribute('aria-labelledby','itemWorkflowTitle');
    div.setAttribute('aria-hidden','true');
    div.innerHTML='<div class="modal-dialog modal-dialog-centered modal-dialog-scrollable"><div class="modal-content"><div class="modal-header"><div><h2 id="itemWorkflowTitle" class="modal-title"></h2><div id="itemWorkflowContext" class="ib-modal-subtitle"></div></div><button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button></div><div id="itemWorkflowBody" class="modal-body"></div><div id="itemWorkflowFooter" class="modal-footer"></div></div></div>';
    document.body.append(div);
    div.addEventListener('hide.bs.modal',event=>{if(work)event.preventDefault();});
    div.addEventListener('hidden.bs.modal',()=>{timers.forEach(clearTimeout);timers=[];work=null;});
    div.addEventListener('click',event=>{if(event.target.closest('[data-workflow-close]')&&!work)bootstrap.Modal.getOrCreateInstance(div).hide();});
    return div;
  }
  function showWorkflow(model,title,body,footer='',report=false) {
    const modal=ensureWorkflow();
    modal.classList.toggle('item-report-mode',report&&title==='Audit report');
    modal.classList.toggle('item-comparison-mode',title==='Review AI Fix');
    modal.classList.toggle('ib-modal-confirm',title==='Create a new version');
    byId('itemWorkflowTitle').textContent=title;
    byId('itemWorkflowContext').textContent=`ID:${model.guid}`;
    byId('itemWorkflowBody').innerHTML=body;
    byId('itemWorkflowFooter').innerHTML=footer || '<button type="button" class="btn btn-outline-secondary" data-workflow-close>Close</button>';
    modal.querySelector('.btn-close').classList.remove('d-none');
    if(!modal.classList.contains('show'))bootstrap.Modal.getOrCreateInstance(modal).show();
  }
  // Shared progress presentation for Item Bank and new analyzed-item creation.
  function workflowProgressMarkup(title, steps) {
    return `<div class="ib-step-progress" role="progressbar" aria-label="${escape(title)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><div class="ib-step-progress-bar ib-pw-0"></div></div><div class="ib-step-status" aria-live="polite"><span id="itemProcessStatus">Starting...</span><strong id="itemProcessPercent">0%</strong></div><ol class="ib-step-list">${steps.map((step,index)=>`<li data-process-step="${index}"><i class="bi bi-circle"></i><span>${escape(step)}</span></li>`).join('')}</ol>`;
  }
  function updateWorkflowProgress(index, message, finalStepLabel='') {
    const body=byId('itemWorkflowBody');
    const rows=[...body.querySelectorAll('[data-process-step]')];
    const pct=Math.round(Math.min(index,rows.length)/rows.length*100);
    const bar=body.querySelector('[role="progressbar"]');
    bar.setAttribute('aria-valuenow',String(pct));
    bar.firstElementChild.className=`ib-step-progress-bar ib-pw-${pct}`;
    byId('itemProcessStatus').textContent=message;
    byId('itemProcessPercent').textContent=`${pct}%`;
    rows.forEach((li,i)=>{
      li.classList.toggle('is-done',i<index);
      li.classList.toggle('is-current',i===index);
      li.querySelector('i').className=`bi ${i<index?'bi-check-circle-fill':i===index?'bi-arrow-repeat':'bi-circle'}`;
    });
    if(finalStepLabel)rows[rows.length-1].querySelector('span').textContent=finalStepLabel;
    else if(index===0)rows[rows.length-1].querySelector('span').textContent=rows[rows.length-1].dataset.originalLabel || rows[rows.length-1].querySelector('span').textContent;
  }
  function beginNewItemCreationProgress({title,steps,onCancelRemaining}) {
    if(work||!window.bootstrap?.Modal)return null;
    const modal=ensureWorkflow();
    const token={kind:'new-analyzed-item'};
    const shown=modal.classList.contains('show')
      ? Promise.resolve()
      : new Promise(resolve=>modal.addEventListener('shown.bs.modal',resolve,{once:true}));
    const footer=onCancelRemaining
      ?'<button type="button" class="btn btn-outline-secondary" id="cancelRemainingItemCreation">Cancel remaining</button>'
      :'<span class="small text-secondary">Please wait for processing to finish.</span>';
    showWorkflow({guid:''},title,workflowProgressMarkup(title,steps),footer);
    byId('itemWorkflowContext').textContent='';
    modal.querySelector('.btn-close').classList.add('d-none');
    const last=byId('itemWorkflowBody').querySelector('[data-process-step]:last-child');
    last.dataset.originalLabel=steps[steps.length-1];
    work=token;
    const cancel=()=>{
      const button=byId('cancelRemainingItemCreation');
      if(!button||button.disabled)return;
      button.disabled=true;
      button.textContent='Finishing current item…';
      onCancelRemaining?.();
    };
    byId('cancelRemainingItemCreation')?.addEventListener('click',cancel);
    const escapeCancel=event=>{if(event.key==='Escape'&&onCancelRemaining)cancel();};
    modal.addEventListener('keydown',escapeCancel);
    return {
      setContext(text){if(work===token)byId('itemWorkflowContext').textContent=text;},
      step(index,message=steps[index]){if(work===token)updateWorkflowProgress(index,message);},
      complete(message){if(work===token)updateWorkflowProgress(steps.length,message,message);},
      async close(){
        modal.removeEventListener('keydown',escapeCancel);
        if(work!==token)return;
        // A fast service failure can finish before Bootstrap's opening animation.
        await shown;
        if(work!==token)return;
        work=null;
        await new Promise(resolve=>{
          if(!modal.classList.contains('show')){resolve();return;}
          modal.addEventListener('hidden.bs.modal',resolve,{once:true});
          bootstrap.Modal.getOrCreateInstance(modal).hide();
        });
      }
    };
  }
  // The same confirmation shell as the Item Bank Remove and Re-Create flows.
  function confirmItemRejection({title,contextText='',message,onConfirm}) {
    if(work||!window.bootstrap?.Modal)return false;
    showWorkflow({guid:''},title,`<p class="mb-3">${escape(message)}</p><label class="form-label" for="itemRejectionReason">Reason for rejection <span class="text-danger">*</span></label><textarea class="form-control" id="itemRejectionReason" rows="3" placeholder="Enter reason for rejection" required></textarea>`,'<button type="button" class="btn btn-outline-secondary" data-workflow-close>Cancel</button><button type="button" class="btn btn-danger" id="confirmItemRejectionBtn" disabled>Reject</button>');
    const modal=ensureWorkflow();
    modal.classList.add('ib-modal-confirm');
    byId('itemWorkflowContext').textContent=contextText;
    const reason=byId('itemRejectionReason'),confirm=byId('confirmItemRejectionBtn');
    reason.addEventListener('input',()=>{confirm.disabled=!reason.value.trim();});
    confirm.addEventListener('click',()=>{
      const text=reason.value.trim();
      if(!text||confirm.disabled)return;
      confirm.disabled=true;
      onConfirm(text);
      bootstrap.Modal.getOrCreateInstance(modal).hide();
    });
    return true;
  }
  function prepareItemModal(id, title, model) {
    const modal = byId(id);
    modal.classList.add('ib-modal');
    if (id === 'removeItemModal') modal.classList.add('ib-modal-confirm');
    const titleId = modal.querySelector('.modal-title').id;
    const contextId = {itemAuthoringModal:'authoringModalGuid',itemLogModal:'logModalItemSubtitle',assignItemModal:'assignModalSubtitle',removeItemModal:'removeModalContext'}[id];
    const subtitleText = `ID:${escape(model.guid)}`;
    modal.querySelector('.modal-header').innerHTML = `<div><h2 id="${titleId}" class="modal-title">${escape(title)}</h2><div id="${contextId}" class="ib-modal-subtitle">${subtitleText}</div></div><button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>`;
    modal.querySelectorAll('.modal-footer [data-bs-dismiss]').forEach(button => { button.className = 'btn btn-outline-secondary'; });
    const save = modal.querySelector('#confirmSaveAuthoringBtn, #confirmSaveAssignmentBtn');
    if (save) { save.className = 'btn btn-primary'; save.textContent = id === 'assignItemModal' ? 'Save' : 'Save changes'; }
    const remove = modal.querySelector('#confirmRemoveItemBtn');
    if (remove) { remove.className = 'btn btn-danger'; remove.textContent = 'Remove'; }
    return modal;
  }
  function showRemove(model) {
    const modal = prepareItemModal('removeItemModal', 'Remove item', model);
    modal.querySelector('.modal-body').innerHTML = '<p class="mb-0">Remove this item from the item bank? It will also be removed from its assigned activities.</p>';
    bootstrap.Modal.getOrCreateInstance(modal).show();
  }
  function open(model, auditReport) {
    const v = model.latest || {};
    const guid = model.guid || model.row?.dataset?.guid || '0AZ65';
    const payload = {
      guid,
      title: v.title || model.row?.querySelector('.question-stem-text')?.textContent.trim() || 'Untitled item',
      stem: v.stem || ((model.type || '').toLowerCase() === 'quiz' ? (v.title || '') : defaultRichBody(v.title)),
      type: model.type || model.row?.dataset?.type || 'card',
      activity: model.row?.dataset?.activity || 'book',
      status: model.row?.dataset?.status || (v.status === 'Published' ? 'published' : 'designer'),
      version: `V${Number(v.number || 1).toFixed(1)}`,
      section: model.row?.dataset?.lesson || '1.1',
      difficulty: model.row?.dataset?.difficulty || 'none',
      level: model.row?.dataset?.level || 'none',
      answers: Array.isArray(v.answers) ? v.answers : [],
      correct: v.correct || 'A',
      solution: v.solution || '',
      remediation: v.remediation || ''
    };
    try {
      localStorage.setItem(`ib_editor_item_${guid}`, JSON.stringify(payload));
      if (auditReport) {
        const openIssues = (auditReport.issues || []).filter(iss => !iss.resolved);
        localStorage.setItem(`ib_editor_audit_${guid}`, JSON.stringify(openIssues));
      }
    } catch {}
    const auditParam = auditReport ? '&audit=1' : '';
    window.open(`item-editor.html?guid=${encodeURIComponent(guid)}${auditParam}`, '_blank');
  }
  function saveAuthoring(row) {
    const model=item(row),stem=byId('authoringItemStem');
    if(!stem?.value.trim()){stem?.reportValidity();return false;}
    const version={...model.latest,number:model.latest.number+1,title:byId('authoringItemTitle').value.trim()||stem.value.trim(),stem:stem.value.trim(),solution:byId('authoringItemSolution').value.trim(),remediation:byId('authoringItemRemediation').value.trim(),answers:['A','B','C','D'].map((letter,index)=>{const text=byId('authoringOption'+letter)?.value.trim()||'';const previous=model.latest.answers[index];return model.type==='quiz'?{...(previous&&typeof previous==='object'?previous:{}),id:letter,text,explanation:byId('authoringExplanation'+letter)?.value.trim()||'',is_correct:Boolean(byId('authoringRadio'+letter)?.checked)}:text;}),correct:document.querySelector('[name="authoringCorrectRadio"]:checked')?.value||'A',status:'In Draft',audit:undefined,fixed:false,discarded:false};
    model.latest=version;model.versions.push(version);addLog(model,'Item edited');updateRow(model);return true;
  }
  function create(model) {
    const isPublished = (model.row?.dataset?.status || '').toLowerCase() === 'published';
    if (isPublished) {
      showWorkflow(
        model,
        'Create a new version',
        '<p class="mb-0">This item is already created, if you create it again, it will be deleted the previous one.</p>',
        '<button type="button" class="btn btn-outline-secondary" data-workflow-close>Cancel</button><button type="button" class="btn btn-primary" id="confirmCreateVersion">Yes</button>'
      );
      byId('confirmCreateVersion').addEventListener('click',()=>processDemo(model,'create'));
      return;
    }
    processDemo(model,'create');
  }
  function generateNewGuid(oldGuid) {
    const chars='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
    const existing=new Set([...document.querySelectorAll('[data-guid]')].map(el=>el.dataset.guid));
    if(oldGuid)existing.add(oldGuid);
    let candidate='';
    do{
      candidate='0';
      for(let i=0;i<4;i++)candidate+=chars[Math.floor(Math.random()*chars.length)];
    }while(existing.has(candidate));
    return candidate;
  }
  function shortCreatedStamp() {
    const d=new Date();
    const dd=String(d.getDate()).padStart(2,'0');
    const mon=d.toLocaleString('en-GB',{month:'short'});
    const yy=String(d.getFullYear()).slice(-2);
    return `${dd}-${mon}-${yy} - By Avani`;
  }
  function processDemo(model,kind) {
    if(work)return;
    const source=model.latest;
    const nextGuid=kind==='create'?generateNewGuid(model.guid):model.guid;
    const steps=kind==='create'?['Load existing item and curriculum context','Prepare replacement item structure','Create new item draft content','Validate draft and assemble preview',`Create new GUID (${nextGuid}) & delete previous version`]:kind==='audit'?['Load the latest item version','Check technical accuracy and reference coverage','Review psychometric design and clarity','Check language, formatting, conventions, and duplication','Calculate the quality score and assemble the report']:['Load the latest item and its audit issues','Review the suggested corrections','Generate the proposed corrections','Check the updated explanation and formatting','Highlight the changes for review'];
    const title=kind==='create'?'Creating item':kind==='audit'?'Auditing latest version':'AI Fix · latest version';
    showWorkflow(model,title,workflowProgressMarkup(title,steps),'<span class="small text-secondary">Please wait for processing to finish.</span>');
    byId('itemWorkflowModal').querySelector('.btn-close').classList.add('d-none');
    const token={model,kind,source};work=token;
    steps.forEach((step,index)=>{
      timers.push(setTimeout(()=>{
        if(work!==token)return;
        updateWorkflowProgress(index,step);
      },index*450));
    });
    timers.push(setTimeout(()=>{
      if(work!==token)return;
      if(model.latest!==source){work=null;showWorkflow(model,'Item changed','<p class="mb-0">The latest version changed during processing. Run the action again to use the current version.</p>');return;}
      updateWorkflowProgress(steps.length,kind==='create'?`Created new GUID (${nextGuid}) & removed previous version`:'Done');
      timers.push(setTimeout(()=>{if(work!==token)return;work=null;complete(model,kind,source,nextGuid);},kind==='create'?600:300));
    },steps.length*450));
  }
  function proposeQuestionFixes(model, source, candidate) {
    const known = model.questionProposal?.sourceVersion === source.number ? model.questionProposal.value : null;
    const clean = text => String(text||'').replace(/[ \t]{2,}/g,' ').replace(/ +([,.?!])/g,'$1').trim();
    candidate.stem = known?.stem ?? clean(source.stem);
    candidate.answers = JSON.parse(JSON.stringify(known?.options || known?.answers || source.answers || []));
    if (!known) candidate.answers = candidate.answers.map((value,index)=>{
      const option=typeof value==='string'?{id:String.fromCharCode(65+index),text:value,is_correct:String.fromCharCode(65+index)===source.correct}:{...value};
      option.text=clean(option.text);if(option.explanation)option.explanation=clean(option.explanation);return option;
    });
    if (known?.solution !== undefined) candidate.solution = known.solution;
    const details=[];
    const record=(path,location,before,after)=>{if(JSON.stringify(before??'')!==JSON.stringify(after??''))details.push({path,location,before:String(before??''),after:String(after??''),reason:path.endsWith('is_correct')?'Corrected answer marking.':path.endsWith('explanation')?'Clarified the option-specific rationale.':'Improved wording, punctuation, or spacing.'});};
    record('stem','Question text',source.stem,candidate.stem);
    candidate.answers.forEach((option,index)=>{
      const original=source.answers?.[index];const old=typeof original==='string'?{text:original,is_correct:String.fromCharCode(65+index)===source.correct}:original||{};
      const label=`Option ${option.id||String.fromCharCode(65+index)}`;
      record(`answers.${index}.text`,`${label} · Answer text`,old.text,option.text);
      record(`answers.${index}.is_correct`,`${label} · Correct answer`,old.is_correct,option.is_correct);
      record(`answers.${index}.explanation`,`${label} · Explanation`,old.explanation,option.explanation);
    });
    record('solution','Overall explanation',source.solution,candidate.solution);
    const correct=candidate.answers.findIndex(option=>option.is_correct);candidate.correct=correct>=0?String.fromCharCode(65+correct):'';
    candidate.fixed=true;candidate.question=true;candidate.fixDetails=details;candidate.fixChanges=details.map(detail=>detail.location);
  }
  function complete(model,kind,source,nextGuid) {
    if(kind==='audit'){
      const report = buildAuditReport(model);
      source.audit = report;
      addLog(model,'Latest version audited',[],[],[{kind:'audit',label:`Audit: ${report.score}%`}]);
      updateRow(model);
      showReport(model,report);
      return;
    }
    const version={...source,number:source.number+1,status:'In Draft',audit:undefined,discarded:false,answers:JSON.parse(JSON.stringify(source.answers||[]))};
    if (kind === 'fix' && model.type === 'quiz') {
      proposeQuestionFixes(model,source,version);
      if (!version.fixDetails.length) { showWorkflow(model,'AI Fix review','<p class="item-confirm-copy">No corrections are available for this question in the local demo. The question is unchanged.</p>'); return; }
      reviewFix(model,source,version);return;
    }
    if(kind==='create'){
      source.discarded=true;
      version.fixed=false;
      const topic=source.title.replace(/[?!.]+$/,'');
      version.stem=model.type==='quiz'?`${source.stem}\n\nChoose the answer that best demonstrates the concept.`:source.stem;
      version.solution=`${topic}\n\nThis draft explains the key concept, provides context, and asks the learner to verify the result.\n\n${source.solution||'Review the concept, apply it to a practical example, and explain your reasoning.'}`;
      version.remediation='Review the relevant lesson, then practise with another example.';
    }else{
      const fixes = [];
      const fixDetails = [];
      const noteFix = (location,reason,before,after,path) => { fixDetails.push({location,reason,before:before||'',after:after||'',path}); };
      version.solution = source.solution || 'Review the concept and explain the result using a practical example.';
      if (!/^Summary:/m.test(version.solution)) {
        version.solution += `\n\nSummary: ${source.title.replace(/[?!.]+$/,'')}. Verify your result and explain the reasoning in your own words.`;
        fixes.push('Added a learner-facing summary');
        noteFix('Explanation · Summary','The explanation needs a concise conclusion.',source.solution,version.solution,'solution');
      }
      if (!/^Example:/m.test(version.solution)) {
        version.solution += '\n\nExample: Apply the concept to a small input, predict the result, and compare it with the observed result.';
        fixes.push('Added a practical example');
        noteFix('Explanation · Example','A practical example is missing.',source.solution,version.solution,'solution');
      }
      if (!/^Practice:/m.test(source.remediation || '')) {
        version.remediation = `${source.remediation ? source.remediation + '\n\n' : ''}Practice: Try a different example and explain why the result is correct.`;
        fixes.push('Added a follow-up practice prompt');
        noteFix('Further practice','A follow-up practice prompt is missing.',source.remediation,version.remediation,'remediation');
      }
      const cleanText = text => String(text || '').replace(/[ \t]{2,}/g,' ').replace(/ +([,.?!])/g,'$1').trim();
      const cleanedStem = cleanText(source.stem);
      if (cleanedStem !== source.stem) {
        version.stem = cleanedStem;
        fixes.push('Corrected question spacing');
        noteFix(model.type==='quiz'?'Question text':'Content','Remove repeated spaces and spaces before punctuation.',source.stem,cleanedStem,'stem');
      }
      version.answers = version.answers.map((answer,index)=>{
        const previous = typeof answer === 'string' ? {text:answer,is_correct:String.fromCharCode(65+index)===source.correct} : {...answer};
        const option = {...previous};
        const label = `Option ${String.fromCharCode(65+index)}`;
        const cleaned = cleanText(previous.text);
        if (cleaned !== previous.text) {
          option.text = cleaned;
          fixes.push(`${label}: corrected answer text spacing`);
          noteFix(`${label} · Answer text`,'Remove repeated spaces and spaces before punctuation.',previous.text,cleaned,`answers.${index}.text`);
        }
        if (previous.text && !previous.explanation) {
          option.explanation = `Add a rationale explaining why this option is ${previous.is_correct?'correct':'incorrect'} for the question.`;
          fixes.push(`${label}: added an explanation prompt`);
          noteFix(`${label} · Explanation`,'An option-level explanation is missing. Complete this suggested rationale before publishing.','',option.explanation,`answers.${index}.explanation`);
        } else if (previous.explanation && cleanText(previous.explanation) !== previous.explanation) {
          option.explanation = cleanText(previous.explanation);
          fixes.push(`${label}: corrected explanation spacing`);
          noteFix(`${label} · Explanation`,'Remove repeated spaces and spaces before punctuation.',previous.explanation,option.explanation,`answers.${index}.explanation`);
        }
        return option;
      });
      version.fixed = true;
      version.fixChanges = fixes;
      version.fixDetails = fixDetails;
      if (!fixes.length) {
        showWorkflow(model,'AI Fix review','<p class="item-confirm-copy">No additional fixes were suggested for this version. You can edit the item and run AI Fix again.</p>');
        return;
      }
    }
    if (kind === 'fix') { reviewFix(model, source, version); return; }
    model.latest=version;model.versions.push(version);
    if (kind === 'create') {
      const oldGuid = model.guid;
      const newGuid = nextGuid || generateNewGuid(oldGuid);
      const stamp = shortCreatedStamp();
      model.guid = newGuid;
      model.row.dataset.guid = newGuid;
      const guidEl = model.row.querySelector('.copy-guid-btn');
      if (guidEl) {
        guidEl.dataset.guid = newGuid;
        guidEl.textContent = `ID:${newGuid}`;
        guidEl.setAttribute('data-bs-title', stamp);
        bootstrap.Tooltip.getInstance(guidEl)?.setContent?.({ '.tooltip-inner': stamp });
      }
      addLog(model, `Created new GUID (${newGuid}); previous (${oldGuid}) deleted`, [], [], [{ kind: 'guid', label: `ID:${newGuid}` }], 'Created');
      updateRow(model);
      bootstrap.Modal.getOrCreateInstance(byId('itemWorkflowModal')).hide();
      model.row.classList.add('ib-row-created-flash');
      guidEl?.classList.add('ib-guid-created-flash');
      setTimeout(() => {
        model.row.classList.remove('ib-row-created-flash');
        guidEl?.classList.remove('ib-guid-created-flash');
      }, 2000);
      context?.notify?.(`Item created (${newGuid}). Please open it to check the created item.`);
      return;
    }
    addLog(model, 'AI Fix completed');
    updateRow(model);
    showWorkflow(
      model,
      'AI Fix completed',
      `<div class="ib-result-success"><i class="bi bi-check-circle-fill"></i><span>Corrections saved as the latest version, v${version.number}.</span></div>${preview(version)}`,
      '<button type="button" class="btn btn-outline-secondary" data-workflow-close>Close</button><button type="button" class="btn btn-primary" id="openLatestCreatedItem">Open in Editor</button>'
    );
    byId('openLatestCreatedItem').addEventListener('click',()=>{
      bootstrap.Modal.getOrCreateInstance(byId('itemWorkflowModal')).hide();
      open(model);
    });
  }
  function fieldValue(version, path) {
    const keys = path.split('.');
    let value = version;
    for (const key of keys) {
      if (typeof value === 'string' && key === 'text') return value;
      value = value?.[key];
    }
    return value || '';
  }
  function compareValue(field, version) {
    if (field === 'answers') {
      if (!version.answers?.some(Boolean)) return '<span class="item-compare-empty">No answer options</span>';
      return `<ol class="item-compare-options" type="A">${version.answers.map((answer,index)=>{
        const text = typeof answer === 'string' ? answer : answer.text || '';
        const correct = typeof answer === 'object' ? answer.is_correct : String.fromCharCode(65+index) === version.correct;
        return `<li><span>${escape(text)}</span>${correct?'<span class="item-answer-key">Correct</span>':''}${answer.explanation?`<p>${escape(answer.explanation)}</p>`:''}</li>`;
      }).join('')}</ol>`;
    }
    return fieldValue(version,field) ? `<p>${escape(fieldValue(version,field))}</p>` : '<span class="item-compare-empty">Not provided</span>';
  }
  function reviewFix(model, source, candidate) {
    const fields = [['stem',model.type==='quiz'?'Question':'Content']];
    if (source.title !== source.stem || candidate.title !== candidate.stem) fields.unshift(['title','Title']);
    if (source.answers?.some(Boolean) || candidate.answers?.some(Boolean)) {
      const count = Math.max(source.answers?.length||0,candidate.answers?.length||0);
      for(let index=0;index<count;index++){
        const label=`Option ${String.fromCharCode(65+index)}`;
        fields.push([`answers.${index}.text`,`${label} · Answer text`]);
        if(fieldValue(source,`answers.${index}.explanation`)||fieldValue(candidate,`answers.${index}.explanation`)) fields.push([`answers.${index}.explanation`,`${label} · Explanation`]);
      }
    }
    fields.push(['solution','Explanation']);
    if (source.remediation || candidate.remediation) fields.push(['remediation','Further practice']);
    const changedCount = candidate.fixChanges?.length || fields.filter(([field])=>JSON.stringify(fieldValue(source,field))!==JSON.stringify(fieldValue(candidate,field))).length;
    const documentBody = model.type === 'quiz' ? questionDocument(candidate,source,true,true) : fields.map(([field,label])=>`<section class="item-document-field ${JSON.stringify(fieldValue(source,field))!==JSON.stringify(fieldValue(candidate,field))?'is-revised':''}" data-field="${field}" data-changed="${JSON.stringify(fieldValue(source,field))!==JSON.stringify(fieldValue(candidate,field))}"><h3>${label}</h3><p>${inlineRevision(fieldValue(source,field),fieldValue(candidate,field))}</p></section>`).join('');
    showWorkflow(model,'Review AI Fix',`<div class="item-review-toolbar"><span>${escape(source.title)}</span><span class="item-review-count">${changedCount} proposed change${changedCount===1?'':'s'}</span></div><div class="item-revision-legend"><span><del>Removed text</del></span><span><ins>Suggested text</ins></span><span>Changes are highlighted within the question.</span></div><article class="item-annotated-question">${documentBody}</article>`,`<span class="item-footer-note">Not applied yet</span><button type="button" class="btn btn-outline-secondary" data-workflow-close>Discard</button><button type="button" class="btn btn-primary" id="applyItemAiFix">Apply changes</button>`,true);
    let applied = false;
    byId('applyItemAiFix').addEventListener('click',()=>{
      if (applied) return;
      if (model.latest !== source || !model.row.isConnected) {
        showWorkflow(model,'Item changed','<p class="item-confirm-copy">The item has changed since this preview was prepared. Run AI Fix again to review the latest content.</p>');
        return;
      }
      applied = true;
      candidate.number = source.number + 1;
      model.latest = candidate;
      model.versions.push(candidate);
      addLog(model,'AI Fix applied',candidate.fixChanges || [],candidate.fixDetails || []);
      updateRow(model);
      showWorkflow(model,'AI Fix applied',`<div class="ib-result-success"><i class="bi bi-check-circle-fill"></i><span>Changes saved as the latest version, v${candidate.number}.</span></div>${preview(candidate)}`);
    });
  }
  function buildAuditReport(model) {
    const source = model.latest || {};
    const row = model.row;
    const issues = [];
    const cleanText = t => String(t || '').replace(/[ \t]{2,}/g, ' ').replace(/ +([,.?!])/g, '$1').trim();

    const rawStem = String(source.stem || '');
    const legacyPrintMatch = /\bprint\s+"([^"]+)"/.exec(rawStem);
    if (legacyPrintMatch && !source.fixed) {
      const fixedPrintCall = `print("${legacyPrintMatch[1]}")`;
      issues.push({
        id: 'legacy-print-syntax',
        severity: 'critical',
        category: 'Technical Accuracy',
        location: 'Stem',
        targetId: 'auditInlineStem',
        title: 'Python 2 print syntax breaks Python 3',
        description: 'Unparenthesized print statement fails in Python 3 runtimes.',
        original: legacyPrintMatch[0],
        highlightText: legacyPrintMatch[0],
        proposed: fixedPrintCall,
        fixType: 'replace-stem',
        findText: legacyPrintMatch[0],
        replaceText: fixedPrintCall,
        resolved: false
      });
    }

    const isLabItem = ['lab', 'virtual-lab', 'ai-lab', 'lab-simulation'].includes(model.itemType) || model.type === 'lab';
    const curDifficulty = (row?.dataset?.difficulty || '').trim().toLowerCase();
    if (isLabItem && (!curDifficulty || curDifficulty === 'none')) {
      issues.push({
        id: 'missing-lab-difficulty',
        severity: 'critical',
        category: 'Metadata & Objectives',
        location: 'Full XML',
        title: 'Lab Question Difficulty Not Set',
        description: 'This Lab item does not have a difficulty level assigned.',
        original: source.title || model.latest?.title || 'Lab Scenario',
        proposed: 'Assign difficulty level 2 - Intermediate for this Lab item.',
        fixType: 'assign-difficulty',
        fixValue: 'Intermediate',
        resolved: false
      });
    }

    const fixedStem = cleanText(rawStem);
    const needsEndPunct = fixedStem && !/[.?!]$/.test(fixedStem);
    if ((rawStem !== fixedStem || needsEndPunct) && !source.fixed) {
      const endPunctChar = model.type === 'quiz' ? '?' : '.';
      const nextStem = needsEndPunct ? `${fixedStem}${endPunctChar}` : fixedStem;
      const tailSlice = fixedStem.split('\n').pop()?.trim() || fixedStem;
      const origTail = tailSlice.length > 72 ? `...${tailSlice.slice(-68)}` : tailSlice;
      const propTail = needsEndPunct ? `${origTail}${endPunctChar}` : 'Normalize extra whitespace.';
      issues.push({
        id: 'stem-clarity',
        severity: 'medium',
        category: 'Grammar & Syntax',
        location: 'Stem',
        targetId: 'auditInlineStem',
        title: 'Missing ending punctuation',
        description: 'Add closing punctuation before publishing.',
        original: origTail,
        highlightText: needsEndPunct ? tailSlice.split(/\s+/).slice(-3).join(' ') : '',
        proposed: propTail,
        fixType: 'punct-stem',
        endPunct: needsEndPunct ? endPunctChar : '',
        resolved: false
      });
    }

    if (/\bCD\b/.test(rawStem) && !/Continuous Deployment\s*\(CD\)/i.test(rawStem) && !source.fixed) {
      issues.push({
        id: 'acronym-first-use',
        severity: 'suggestion',
        category: 'Conventions & Standards',
        location: 'Stem',
        targetId: 'auditInlineStem',
        title: 'Acronym Full Form on First Use',
        description: 'Write the full name before the abbreviation on first appearance.',
        original: 'CD',
        highlightText: 'CD',
        proposed: 'Continuous Deployment (CD)',
        fixType: 'replace-stem',
        findText: /\bCD\b/,
        replaceText: 'Continuous Deployment (CD)',
        resolved: false
      });
    }

    const curSolution = String(source.solution || '').trim();
    if (!curSolution || (!/Summary:/i.test(curSolution) && !source.fixed)) {
      const summaryLine = `Summary: ${(source.title || 'Core concept').replace(/[?!.]+$/, '')} — verify the key behavior before continuing.`;
      const nextSol = curSolution ? `${curSolution}\n\n${summaryLine}` : summaryLine;
      issues.push({
        id: 'solution-summary',
        severity: 'suggestion',
        category: 'Explanation Clarity',
        location: 'Full XML',
        targetId: 'auditInlineSolution',
        title: 'Add learner takeaway summary',
        description: 'Include a brief summary line at the end of the explanation.',
        original: curSolution || '',
        proposed: nextSol,
        fixType: 'set-field',
        fixValue: nextSol,
        resolved: false
      });
    }

    if (row && !row.querySelector('.objective-chip-eo')) {
      const eoList = collectSidebarObjectives('.exam-sub-obj-item', 'EO');
      const suggestedEo = eoList[0];
      issues.push({
        id: 'missing-eo',
        severity: 'suggestion',
        category: 'Metadata & Objectives',
        location: 'Objective',
        title: 'Exam Objective Missing',
        description: 'Assign an Exam Objective to complete curriculum alignment.',
        proposed: suggestedEo ? `Map to ${suggestedEo.code} — ${suggestedEo.title}` : 'Map to the matching Exam Objective for this section.',
        fixType: 'assign-eo',
        fixValue: suggestedEo?.id || '1.1',
        resolved: false
      });
    }

    if (model.type === 'quiz' && Array.isArray(source.answers) && source.answers.length && !source.fixed) {
      const blankIndexes = source.answers.reduce((acc, ans, idx) => {
        const exp = typeof ans === 'object' ? (ans.explanation || '').trim() : '';
        if (!exp) acc.push(idx);
        return acc;
      }, []);
      const hasValidKey = source.answers.some(ans => Boolean(typeof ans === 'object' && ans?.is_correct));
      if (!hasValidKey) {
        const firstOptText = typeof source.answers[0] === 'object' ? (source.answers[0]?.text || 'Option A') : String(source.answers[0] || 'Option A');
        issues.push({
          id: 'missing-answer-key',
          severity: 'critical',
          category: 'Technical Accuracy',
          location: 'Full XML',
          targetId: 'auditInlineOption0',
          title: 'Correct answer key not marked',
          description: 'No option is flagged as correct for automated scoring.',
          original: firstOptText,
          proposed: 'Mark Option A as verified correct answer',
          fixType: 'mark-correct-key',
          optionIndex: 0,
          resolved: false
        });
      }
      if (blankIndexes.length >= 1) {
        const idx = blankIndexes[0];
        const optLetter = String.fromCharCode(65 + idx);
        const optText = typeof source.answers[idx] === 'object' ? (source.answers[idx]?.text || `Option ${optLetter}`) : String(source.answers[idx] || `Option ${optLetter}`);
        issues.push({
          id: `option-rationale-${idx}`,
          severity: 'medium',
          category: 'Psychometric Design',
          location: 'Full XML',
          targetId: `auditInlineOption${idx}`,
          title: 'Option rationale incomplete',
          description: `Add feedback explaining Option ${optLetter}.`,
          original: optText,
          proposed: 'Explain clearly why this option is right or serves as a distractor.',
          fixType: 'option-fix',
          optionIndex: idx,
          resolved: false
        });
      }
    }

    const sevOrder = { critical: 0, medium: 1, suggestion: 2 };
    issues.sort((a, b) => (sevOrder[a.severity] ?? 9) - (sevOrder[b.severity] ?? 9));

    const calcCounts = list => window.ItemBankComponents.auditSummary(list);
    const counts = calcCounts(issues);
    const failedCats = new Set(issues.filter(i => !i.resolved).map(i => i.category));
    const passedCategories = categories.map(c => c[0]).filter(name => !failedCats.has(name));

    return {
      version: source.number || 1,
      updated: timestamp(),
      issues,
      passedCategories,
      ...counts
    };
  }

  function showReport(model, report) {
    const eoOptions = collectSidebarObjectives('.exam-sub-obj-item', 'EO');
    const v = model.latest || {};
    const draftState = {
      guid: model.guid || model.row?.dataset?.guid || '04Eca',
      title: v.title || 'Untitled',
      stem: v.stem || (model.type === 'quiz' ? (v.title || '') : defaultRichBody(v.title)),
      solution: v.solution || '',
      correct: v.correct || 'A',
      answers: JSON.parse(JSON.stringify(Array.isArray(v.answers) ? v.answers : []))
    };
    const saveDraftToStorage = () => {
      try {
        localStorage.setItem(`ib_editor_item_${draftState.guid}`, JSON.stringify({
          guid: draftState.guid,
          title: draftState.title,
          stem: draftState.stem,
          type: model.type || model.row?.dataset?.type || 'card',
          activity: model.row?.dataset?.activity || 'book',
          status: model.row?.dataset?.status || (v.status === 'Published' ? 'published' : 'designer'),
          version: `V${Number(v.number || 1).toFixed(1)}`,
          section: model.row?.dataset?.lesson || '1.1',
          difficulty: model.row?.dataset?.difficulty || 'none',
          level: model.row?.dataset?.level || 'none',
          answers: draftState.answers,
          correct: draftState.correct,
          solution: draftState.solution,
          remediation: v.remediation || ''
        }));
      } catch {}
    };
    saveDraftToStorage();

    const visibleRows = [...document.querySelectorAll('#questionFeedList .question-item-row:not(.d-none)')];
    const rowIdx = Math.max(0, visibleRows.indexOf(model.row));
    const hasPrev = rowIdx > 0;
    const hasNext = visibleRows.length > 1 && rowIdx < visibleRows.length - 1;

    const bodyHtml = `
      <div class="ib-audit-grid">
        <section class="ib-audit-pane">
          <div class="ib-audit-pane-head">
            <h3 class="ib-audit-pane-title">Item Preview</h3>
            <div class="ib-audit-mode-switch" role="group" aria-label="Left pane mode">
              <button type="button" class="ib-audit-mode-btn active" id="auditModePreviewBtn">Preview</button>
              <button type="button" class="ib-audit-mode-btn" id="auditModeEditBtn">Edit</button>
            </div>
          </div>
          <div class="ib-audit-preview-box" id="auditPreviewPane"></div>
          <div class="ib-audit-editor-box d-none" id="auditEditPane">
            <iframe id="auditEditorFrame" class="ib-audit-editor-frame" title="Item Editor"></iframe>
          </div>
        </section>
        <section class="ib-audit-pane">
          <div id="auditScoreBarHost"></div>
          <div class="ib-audit-param-grid" id="auditParamGridHost"></div>
          <div id="auditToolbarHost"></div>
          <div class="ib-audit-issues" id="auditIssuesHost"></div>
        </section>
      </div>`;

    const footerHtml = visibleRows.length > 1
      ? `<div class="ib-audit-nav">
           <button type="button" class="btn btn-outline-secondary" id="auditPrevItemBtn" ${hasPrev ? '' : 'disabled'}>&lsaquo; Prev</button>
           <span class="ib-audit-nav-count">${rowIdx + 1} of ${visibleRows.length}</span>
           <button type="button" class="btn btn-outline-secondary" id="auditNextItemBtn" ${hasNext ? '' : 'disabled'}>Next &rsaquo;</button>
         </div>
         <button type="button" class="btn btn-outline-secondary" data-workflow-close>Close</button>
         <button type="button" class="btn btn-outline-secondary" id="auditOpenEditorBtn">Open in Editor</button>
         <button type="button" class="btn btn-primary" id="auditSaveReauditBtn">Save &amp; Re-Audit</button>`
      : `<button type="button" class="btn btn-outline-secondary" data-workflow-close>Close</button>
         <button type="button" class="btn btn-outline-secondary" id="auditOpenEditorBtn">Open in Editor</button>
         <button type="button" class="btn btn-primary" id="auditSaveReauditBtn">Save &amp; Re-Audit</button>`;

    showWorkflow(model, 'Audit report', bodyHtml, footerHtml, true);

    const formatPreviewSnippet = rawLine => {
      let html = escape(rawLine).replace(/`([^`]+)`/g, '<code>$1</code>');
      report.issues.filter(i => !i.resolved && i.highlightText).forEach(iss => {
        const needle = escape(iss.highlightText);
        if (!needle || !html.includes(needle)) return;
        const safeRegex = new RegExp(`(?![^<]*>)(${needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`);
        html = html.replace(safeRegex, `<mark class="ib-audit-inline-mark is-${iss.severity}" title="${escape(iss.title)}">$1</mark>`);
      });
      return html;
    };

    const renderStructuredEbook = text => {
      const blocks = String(text || '').split(/\n{2,}/).filter(Boolean);
      const isHeadingSection = blocks.some(b => /^(Background|Challenge|Solution|Activity)\b/i.test(b.trim()));
      if (!isHeadingSection) {
        return `<div class="ib-audit-preview-section ib-ebook-section" id="auditPreviewTitle"><h4 class="ib-ebook-heading">Background</h4><p class="ib-ebook-para" id="auditPreviewStem">${formatPreviewSnippet(text)}</p></div>`;
      }
      return blocks.map((block, bIdx) => {
        const lines = block.split('\n');
        const heading = lines[0]?.trim() || '';
        const restLines = lines.slice(1);
        const paras = [];
        const bullets = [];
        restLines.forEach(line => {
          const trimmed = line.trim();
          if (trimmed.startsWith('- ')) bullets.push(trimmed.slice(2));
          else if (trimmed) paras.push(trimmed);
        });
        const isLast = bIdx === blocks.length - 1;
        return `
          <div class="ib-audit-preview-section ib-ebook-section" ${bIdx === 0 ? 'id="auditPreviewStem"' : ''}>
            <h4 class="ib-ebook-heading">${escape(heading)}</h4>
            ${paras.map(p => `<p class="ib-ebook-para">${formatPreviewSnippet(p)}</p>`).join('')}
            ${bullets.length ? `<ul class="ib-ebook-list">${bullets.map(b => `<li><i class="bi bi-grid-fill" aria-hidden="true"></i><span>${formatPreviewSnippet(b)}</span></li>`).join('')}</ul>` : ''}
            ${isLast ? `<div class="ib-ebook-activity-frame"><span class="small fw-medium">${escape(draftState.title)} &bull; Interactive Lab</span><span class="badge text-bg-light text-dark">Start</span></div>` : ''}
          </div>`;
      }).join('');
    };

    const renderAuditPreviewPane = () => {
      const previewEl = byId('auditPreviewPane');
      if (!previewEl) return;
      if (model.type === 'quiz') {
        const optsHtml = `<ol type="A" class="ib-audit-preview-opts">${[0, 1, 2, 3].map(idx => {
          const raw = draftState.answers[idx];
          const text = typeof raw === 'object' ? (raw?.text || '') : (raw || '');
          if (!text) return '';
          const letter = String.fromCharCode(65 + idx);
          const isCorrect = letter === draftState.correct;
          return `<li class="ib-audit-preview-section" id="auditPreviewOption${idx}"><span>${escape(text)}</span>${isCorrect ? ' <strong class="text-success">(Correct)</strong>' : ''}</li>`;
        }).join('')}</ol>`;
        previewEl.innerHTML = `
          <div class="ib-audit-preview-section" id="auditPreviewTitle">
            <h4 class="ib-audit-preview-heading">${escape(draftState.title)}</h4>
            <p class="ib-audit-preview-text" id="auditPreviewStem">${escape(draftState.stem)}</p>
          </div>
          ${optsHtml}
          <div class="ib-audit-preview-section ib-audit-preview-sol" id="auditPreviewSolution"><strong class="d-block small text-dark mb-1">Explanation</strong>${draftState.solution ? escape(draftState.solution) : '<span class="text-secondary">No explanation added yet.</span>'}</div>`;
        return;
      }
      previewEl.innerHTML = `
        ${renderStructuredEbook(draftState.stem)}
        <div class="ib-audit-preview-section ib-audit-preview-sol" id="auditPreviewSolution"><strong class="d-block small text-dark mb-1">Explanation</strong>${draftState.solution ? escape(draftState.solution) : '<span class="text-secondary">No explanation added yet.</span>'}</div>`;
    };

    renderAuditPreviewPane();

    let editorLoaded = false;
    const editorFrame = byId('auditEditorFrame');
    const leftTitleEl = byId('itemWorkflowBody')?.querySelector('.ib-audit-pane-title');
    const onEditorMessage = ev => {
      const msg = ev.data || {};
      if (msg.type === 'ib-editor-sync' && msg.guid === draftState.guid && msg.data) {
        draftState.title = msg.data.title || draftState.title;
        draftState.stem = msg.data.stem ?? draftState.stem;
        draftState.solution = msg.data.solution ?? draftState.solution;
        draftState.correct = msg.data.correct || draftState.correct;
        if (Array.isArray(msg.data.answers)) draftState.answers = msg.data.answers;
        renderAuditPreviewPane();
      }
    };
    window.addEventListener('message', onEditorMessage);
    byId('itemWorkflowModal')?.addEventListener('hidden.bs.modal', () => {
      window.removeEventListener('message', onEditorMessage);
    }, { once: true });

    byId('auditModePreviewBtn')?.addEventListener('click', () => {
      if (leftTitleEl) leftTitleEl.textContent = 'Item Preview';
      renderAuditPreviewPane();
      byId('auditPreviewPane')?.classList.remove('d-none');
      byId('auditEditPane')?.classList.add('d-none');
      byId('auditModePreviewBtn')?.classList.add('active');
      byId('auditModeEditBtn')?.classList.remove('active');
    });
    byId('auditModeEditBtn')?.addEventListener('click', () => {
      if (leftTitleEl) leftTitleEl.textContent = 'Item Editor';
      saveDraftToStorage();
      if (editorFrame && !editorLoaded) {
        editorFrame.src = `item-editor.html?guid=${encodeURIComponent(draftState.guid)}&embedded=1`;
        editorLoaded = true;
      }
      byId('auditPreviewPane')?.classList.add('d-none');
      byId('auditEditPane')?.classList.remove('d-none');
      byId('auditModeEditBtn')?.classList.add('active');
      byId('auditModePreviewBtn')?.classList.remove('active');
    });

    const flashTarget = targetId => {
      if (!targetId) return;
      const inEditMode = !byId('auditEditPane')?.classList.contains('d-none');
      if (inEditMode && editorFrame?.contentWindow) {
        editorFrame.contentWindow.postMessage({ type: 'ib-audit-focus-field', guid: draftState.guid, fieldKey: targetId }, '*');
        return;
      }
      const previewMap = {
        auditInlineTitle: 'auditPreviewTitle',
        auditInlineStem: 'auditPreviewStem',
        auditInlineSolution: 'auditPreviewSolution',
        auditInlineOption0: 'auditPreviewOption0',
        auditInlineOption1: 'auditPreviewOption1',
        auditInlineOption2: 'auditPreviewOption2',
        auditInlineOption3: 'auditPreviewOption3'
      };
      const el = byId(previewMap[targetId] || targetId);
      if (!el) return;
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.classList.add('ib-audit-target');
      setTimeout(() => el.classList.remove('ib-audit-target'), 1400);
    };

    const pushDraftToEmbeddedEditor = () => {
      saveDraftToStorage();
      if (editorLoaded && editorFrame?.contentWindow) {
        editorFrame.contentWindow.postMessage({
          type: 'ib-audit-apply-item',
          guid: draftState.guid,
          data: { title: draftState.title, stem: draftState.stem, solution: draftState.solution, answers: draftState.answers, correct: draftState.correct }
        }, '*');
      }
    };

    const applyIssueFix = issue => {
      if (issue.fixType === 'replace-stem' && issue.findText) {
        draftState.stem = draftState.stem.replace(issue.findText, issue.replaceText);
        issue.resolved = true;
        pushDraftToEmbeddedEditor();
        renderAuditPreviewPane();
        flashTarget(issue.targetId);
      } else if (issue.fixType === 'punct-stem') {
        let updated = String(draftState.stem || '').replace(/[ \t]{2,}/g, ' ').replace(/ +([,.?!])/g, '$1').trim();
        if (updated && !/[.?!]$/.test(updated)) updated += (issue.endPunct || '.');
        draftState.stem = updated;
        issue.resolved = true;
        pushDraftToEmbeddedEditor();
        renderAuditPreviewPane();
        flashTarget(issue.targetId);
      } else if (issue.fixType === 'set-field' && issue.targetId) {
        if (issue.targetId === 'auditInlineStem') draftState.stem = issue.fixValue || draftState.stem;
        else if (issue.targetId === 'auditInlineSolution') draftState.solution = issue.fixValue || draftState.solution;
        else if (issue.targetId === 'auditInlineTitle') draftState.title = issue.fixValue || draftState.title;
        issue.resolved = true;
        pushDraftToEmbeddedEditor();
        renderAuditPreviewPane();
        flashTarget(issue.targetId);
      } else if (issue.fixType === 'mark-correct-key') {
        const idx = issue.optionIndex || 0;
        const letter = String.fromCharCode(65 + idx);
        draftState.correct = letter;
        if (Array.isArray(draftState.answers) && draftState.answers[idx]) {
          if (typeof draftState.answers[idx] === 'object') draftState.answers[idx].is_correct = true;
        }
        issue.resolved = true;
        pushDraftToEmbeddedEditor();
        renderAuditPreviewPane();
        flashTarget(issue.targetId);
      } else if (issue.fixType === 'option-fix') {
        const idx = issue.optionIndex || 0;
        const letter = String.fromCharCode(65 + idx);
        if (Array.isArray(draftState.answers) && draftState.answers[idx]) {
          if (typeof draftState.answers[idx] === 'string') {
            draftState.answers[idx] = { id: letter, text: draftState.answers[idx], explanation: issue.proposed, is_correct: draftState.correct === letter };
          } else {
            draftState.answers[idx].explanation = draftState.answers[idx].explanation || issue.proposed;
          }
        }
        issue.resolved = true;
        pushDraftToEmbeddedEditor();
        renderAuditPreviewPane();
        flashTarget(issue.targetId);
      } else if (issue.fixType === 'assign-eo') {
        const eoId = issue.fixValue || eoOptions[0]?.id || '1.1';
        if (model.row) applyRowObjective(model.row, 'eo', eoId);
        issue.resolved = true;
        context?.refresh?.();
      } else if (issue.fixType === 'assign-difficulty') {
        const diffVal = issue.fixValue || 'Intermediate';
        if (model.row) {
          model.row.dataset.difficulty = diffVal;
          const badge = model.row.querySelector('.difficulty-badge, .meta-difficulty');
          if (badge) badge.textContent = diffVal;
        }
        issue.resolved = true;
        context?.refresh?.();
      }
    };

    let activeSeverityFilter = 'all';
    let activeCategoryFilter = '';

    const renderAuditRightPane = () => {
      const openIssues = report.issues.filter(i => !i.resolved);
      const {critical,medium,suggestion,score,scoreCls,gradeCls,gradeText} = window.ItemBankComponents.auditSummary(openIssues);
      const passed = openIssues.length === 0;

      if (activeSeverityFilter !== 'all' && !openIssues.some(i => i.severity === activeSeverityFilter)) {
        activeSeverityFilter = 'all';
      }
      if (activeCategoryFilter && !openIssues.some(i => i.category === activeCategoryFilter)) {
        activeCategoryFilter = '';
      }

      const scoreHost = byId('auditScoreBarHost');
      if (scoreHost) {
        scoreHost.innerHTML = `
          <div class="ib-audit-score-bar">
            <div class="ib-audit-score-main">
              <strong class="ib-audit-score-num ${scoreCls}" data-bs-toggle="tooltip" data-bs-title="Deductions: Critical (-15%), Medium (-10%), Suggestion (-2%)">${score}%</strong>
              <span class="ib-audit-grade-pill ${gradeCls}">${gradeText}</span>
            </div>
            <div class="ib-audit-severity-strip" role="group" aria-label="Filter issues by severity">
              <button type="button" class="ib-audit-filter-btn ${activeSeverityFilter === 'all' ? 'is-active' : ''}" data-sev="all">All (${openIssues.length})</button>
              <button type="button" class="ib-audit-filter-btn is-critical ${critical ? '' : 'is-empty'} ${activeSeverityFilter === 'critical' ? 'is-active' : ''}" data-sev="critical">${critical} Critical</button>
              <button type="button" class="ib-audit-filter-btn is-medium ${medium ? '' : 'is-empty'} ${activeSeverityFilter === 'medium' ? 'is-active' : ''}" data-sev="medium">${medium} Medium</button>
              <button type="button" class="ib-audit-filter-btn is-suggestion ${suggestion ? '' : 'is-empty'} ${activeSeverityFilter === 'suggestion' ? 'is-active' : ''}" data-sev="suggestion">${suggestion} Suggestion</button>
            </div>
          </div>`;
        scoreHost.querySelectorAll('.ib-audit-filter-btn').forEach(btn => {
          btn.addEventListener('click', () => {
            const next = btn.dataset.sev || 'all';
            activeSeverityFilter = (next === activeSeverityFilter && next !== 'all') ? 'all' : next;
            activeCategoryFilter = '';
            renderAuditRightPane();
          });
        });
      }

      const sevRank = { critical: 3, medium: 2, suggestion: 1 };
      const catStats = {};
      openIssues.forEach(i => {
        const cur = catStats[i.category] || { count: 0, maxSev: '', maxRank: 0 };
        cur.count += 1;
        const r = sevRank[i.severity] || 0;
        if (r > cur.maxRank) {
          cur.maxRank = r;
          cur.maxSev = i.severity;
        }
        catStats[i.category] = cur;
      });
      const paramHost = byId('auditParamGridHost');
      if (paramHost) {
        paramHost.innerHTML = categories.map(([name, , iconCls]) => {
          const stat = catStats[name];
          const sevCls = stat ? `has-${stat.maxSev}` : '';
          const activeCls = activeCategoryFilter === name ? 'is-filter-active' : '';
          const sevWord = stat?.maxSev === 'critical' ? 'Critical' : (stat?.maxSev === 'medium' ? 'Medium' : 'Suggestion');
          const statusHtml = stat
            ? `${stat.count > 1 ? `${stat.count} ` : ''}${sevWord}`
            : '<i class="bi bi-check-lg text-success" aria-hidden="true"></i>Passed';
          return `
            <div class="ib-audit-param-item ${sevCls} ${activeCls} ${stat ? 'js-audit-param-jump' : ''}" data-cat="${escape(name)}">
              <div class="ib-audit-param-name">
                <i class="bi ${iconCls} text-secondary" aria-hidden="true"></i>
                <span>${escape(name)}</span>
              </div>
              <span class="ib-audit-param-badge">${statusHtml}</span>
            </div>`;
        }).join('');
        paramHost.querySelectorAll('.js-audit-param-jump').forEach(el => {
          el.addEventListener('click', () => {
            const cat = el.dataset.cat || '';
            activeCategoryFilter = activeCategoryFilter === cat ? '' : cat;
            activeSeverityFilter = 'all';
            renderAuditRightPane();
            const matched = report.issues.find(i => !i.resolved && i.category === cat);
            if (matched?.targetId) flashTarget(matched.targetId);
          });
        });
      }
      const fixableTypes = new Set(['set-field', 'option-fix', 'replace-stem', 'punct-stem', 'mark-correct-key', 'assign-eo', 'assign-difficulty']);
      const fixableCount = openIssues.filter(i => fixableTypes.has(i.fixType)).length;

      const toolbarHost = byId('auditToolbarHost');
      if (toolbarHost) {
        const filterLabel = activeCategoryFilter
          ? `${escape(activeCategoryFilter)}`
          : (activeSeverityFilter !== 'all' ? `${activeSeverityFilter.charAt(0).toUpperCase() + activeSeverityFilter.slice(1)}` : '');
        const resetBtn = filterLabel
          ? `<button type="button" class="btn btn-link btn-sm p-0 text-decoration-none" id="auditClearFilterBtn">Show all (${report.issues.length})</button>`
          : '';
        toolbarHost.innerHTML = report.issues.length
          ? `<div class="ib-audit-toolbar"><div class="d-flex align-items-center gap-2"><span class="small fw-semibold text-dark">${filterLabel ? `Issues &bull; ${filterLabel}` : 'Issues'}</span>${resetBtn}</div>${fixableCount ? '<button type="button" class="btn btn-sm btn-outline-primary" id="auditApplyAllBtn">Apply All Fixes</button>' : ''}</div>`
          : '';
        byId('auditClearFilterBtn')?.addEventListener('click', () => {
          activeSeverityFilter = 'all';
          activeCategoryFilter = '';
          renderAuditRightPane();
        });
      }

      const sortOrder = { critical: 0, medium: 1, suggestion: 2 };
      const filteredIssues = report.issues
        .filter(iss => {
          if (activeCategoryFilter && iss.category !== activeCategoryFilter) return false;
          if (activeSeverityFilter !== 'all' && (iss.resolved || iss.severity !== activeSeverityFilter)) return false;
          return true;
        })
        .sort((a, b) => Number(a.resolved) - Number(b.resolved) || ((sortOrder[a.severity] ?? 9) - (sortOrder[b.severity] ?? 9)));

      const issuesHost = byId('auditIssuesHost');
      if (issuesHost) {
        if (!report.issues.length) {
          issuesHost.innerHTML = '<div class="ib-result-success mb-0"><i class="bi bi-check-circle-fill"></i><span>All quality checks passed for this item.</span></div>';
        } else if (!filteredIssues.length) {
          issuesHost.innerHTML = '<div class="p-3 border rounded text-center text-secondary small">No open issues match this filter.</div>';
        } else {
          issuesHost.innerHTML = filteredIssues.map(iss => {
            const sevLabel = iss.severity === 'critical' ? 'Critical' : iss.severity === 'medium' ? 'Medium' : 'Suggestion';
            const actionBtn = iss.resolved
              ? '<span class="ib-status-dot-wrap ib-status-published"><span class="ib-dot ib-dot-published"></span>Fixed</span>'
              : `<button type="button" class="btn btn-sm btn-primary js-audit-apply-fix" data-issue-id="${iss.id}">Apply Fix</button>`;
            const originalBlock = iss.original && !iss.resolved
              ? `<div class="ib-audit-original"><span class="ib-audit-original-label">Original Phrase</span><div class="ib-audit-code-box">${escape(iss.original)}</div></div>`
              : '';
            const proposedBlock = iss.proposed && !iss.resolved
              ? `<div class="ib-audit-solution"><span class="ib-audit-solution-label">Proposed Solution</span><div class="ib-audit-code-box">${escape(iss.proposed)}</div></div>`
              : '';
            const locateBtn = iss.targetId
              ? `<button type="button" class="ib-audit-locate-btn js-audit-focus" data-target-id="${escape(iss.targetId)}" title="Highlight in item"><i class="bi bi-crosshair" aria-hidden="true"></i><span>Locate</span></button>`
              : '';
            return `
              <article class="ib-audit-card ${iss.resolved ? 'is-resolved' : `is-${iss.severity}`}" data-target-id="${escape(iss.targetId || '')}">
                <div class="ib-audit-card-head">
                  <div class="ib-audit-card-tags">
                    <span class="ib-audit-sev-pill is-${iss.severity}">${sevLabel}</span>
                    <span class="ib-tag-chip ib-tag-neutral">${escape(iss.location)}</span>
                  </div>
                  ${locateBtn}
                </div>
                <div class="ib-audit-card-title">${escape(iss.title)}</div>
                ${iss.description ? `<div class="ib-audit-card-desc">${escape(iss.description)}</div>` : ''}
                ${originalBlock}
                ${proposedBlock}
                <div class="ib-audit-card-actions">${actionBtn}</div>
              </article>`;
          }).join('');
        }
      }

      byId('auditApplyAllBtn')?.addEventListener('click', () => {
        report.issues.filter(i => !i.resolved && fixableTypes.has(i.fixType)).forEach(applyIssueFix);
        renderAuditRightPane();
        context?.notify?.('Applied all suggested fixes.');
      });

      issuesHost?.querySelectorAll('.js-audit-focus').forEach(btn => {
        btn.addEventListener('click', () => flashTarget(btn.dataset.targetId));
      });

      issuesHost?.querySelectorAll('.js-audit-apply-fix').forEach(btn => {
        btn.addEventListener('click', () => {
          const iss = report.issues.find(i => i.id === btn.dataset.issueId);
          if (!iss) return;
          applyIssueFix(iss);
          renderAuditRightPane();
          context?.notify?.(`Applied fix for "${iss.title}".`);
        });
      });

      initRowTooltips(byId('auditScoreBarHost'));
    };

    renderAuditRightPane();

    const syncInlineEditsToModel = markFixed => {
      const updatedVersion = {
        ...model.latest,
        number: (model.latest.number || 1) + 1,
        title: draftState.title.trim() || model.latest.title,
        stem: draftState.stem.trim() || model.latest.stem,
        solution: draftState.solution.trim(),
        correct: draftState.correct || model.latest.correct,
        answers: draftState.answers,
        fixed: markFixed ? true : model.latest.fixed
      };
      model.latest = updatedVersion;
      model.versions.push(updatedVersion);
    };

    byId('auditSaveReauditBtn')?.addEventListener('click', () => {
      const unresolvedNonEo = report.issues.some(i => !i.resolved && i.fixType !== 'assign-eo');
      syncInlineEditsToModel(!unresolvedNonEo);
      const refreshed = buildAuditReport(model);
      model.latest.audit = refreshed;
      addLog(model, `Saved inline edits & re-audited (${refreshed.score}%)`, [], [], [{ kind: 'audit', label: `Audit: ${refreshed.score}%` }]);
      updateRow(model);
      showReport(model, refreshed);
      context?.notify?.(`Saved & re-audited (${refreshed.score}%).`);
    });

    byId('auditOpenEditorBtn')?.addEventListener('click', () => {
      syncInlineEditsToModel(false);
      updateRow(model);
      open(model, report);
    });

    byId('auditPrevItemBtn')?.addEventListener('click', () => {
      if (!hasPrev) return;
      const prevRow = visibleRows[rowIdx - 1];
      const prevModel = item(prevRow);
      const prevReport = prevModel.latest.audit || buildAuditReport(prevModel);
      prevModel.latest.audit = prevReport;
      showReport(prevModel, prevReport);
    });

    byId('auditNextItemBtn')?.addEventListener('click', () => {
      if (!hasNext) return;
      const nextRow = visibleRows[rowIdx + 1];
      const nextModel = item(nextRow);
      const nextReport = nextModel.latest.audit || buildAuditReport(nextModel);
      nextModel.latest.audit = nextReport;
      showReport(nextModel, nextReport);
    });
  }
  function logStatusHtml(status) {
    const norm = String(status || '').toLowerCase();
    if (norm.includes('publish')) return '<span class="ib-status-dot-wrap ib-status-published"><span class="ib-dot ib-dot-published"></span>Published</span>';
    return '<span class="ib-status-dot-wrap ib-status-draft"><span class="ib-dot ib-dot-draft"></span>Draft</span>';
  }
  function showLog(model) {
    prepareItemModal('itemLogModal', 'Show log', model);
    byId('itemLogModal').querySelector('.modal-body').innerHTML=model.history.map(log=>`<article class="ib-log-entry"><div class="ib-log-head"><div class="ib-log-meta"><div class="ib-log-author"><i class="bi bi-person-circle" aria-hidden="true"></i><span>${escape(log.author)}</span></div><span class="ib-log-time">${escape(log.dateLabel || 'Updated')}: ${escape(log.updated)}</span></div>${logStatusHtml(log.status)}</div></article>`).join('');
    bootstrap.Modal.getOrCreateInstance(byId('itemLogModal')).show();
  }
  const ACTIVITY_OPTIONS = [
    ['unassigned', 'Unassigned'],
    ['book', 'Book'],
    ['quiz', 'Quiz'],
    ['knowledge-check', 'Knowledge Check'],
    ['lab', 'Lab'],
    ['cards', 'Cards'],
    ['glossary', 'Glossary'],
    ['pre-assessment', 'Pre-Assessment'],
    ['post-assessment', 'Post-Assessment'],
    ['test-prep', 'Test Prep']
  ];
  const ACTIVITY_ICON_MAP = {
    'unassigned': 'bi-dash-circle',
    'book': 'bi-book',
    'quiz': 'bi-patch-question',
    'knowledge-check': 'bi-question-circle',
    'lab': 'bi-terminal',
    'cards': 'bi-layers',
    'glossary': 'bi-card-text',
    'pre-assessment': 'bi-clipboard',
    'post-assessment': 'bi-clipboard-check',
    'test-prep': 'bi-journal-check'
  };
  let assignDraft = null;
  let assignTargetRow = null;

  function canonicalItemTypeKey(rawKey) {
    const key = (rawKey || '').trim().toLowerCase();
    if (!key) return '';
    if (key === 'card') return 'section';
    if (key === 'quiz') return 'mcq';
    if (key === 'lab') return 'virtual-lab';
    return ITEM_TYPES[key] ? key : '';
  }

  function collectLessonOptions() {
    const list = [];
    document.querySelectorAll('#curriculumSidebarAccordion .chapter-accordion-item').forEach((chapter, index) => {
      const id = chapter.dataset.chapterNum || String(index + 1);
      const label = chapter.querySelector('.chapter-title')?.textContent.trim() || `Lesson ${id}`;
      list.push([id, label]);
    });
    if (!list.length) list.push(['1', '1. Introduction']);
    return list;
  }

  function collectSectionOptions(lessonId) {
    const list = [['', 'No section']];
    const chapter = [...document.querySelectorAll('.chapter-accordion-item')].find(
      (node, index) => (node.dataset.chapterNum || String(index + 1)) === String(lessonId)
    );
    chapter?.querySelectorAll('.sidebar-lesson-item').forEach(section => {
      const id = section.dataset.lessonId || '';
      const label = section.querySelector('.subtopic-text')?.textContent.trim() || section.querySelector('.lesson-title')?.textContent.trim() || id;
      if (id) list.push([id, label]);
    });
    return list;
  }

  function buildChecklistRow(rowCfg) {
    const { key, label, ok, options, value } = rowCfg;
    const activeOpt = options.find(([optVal]) => optVal === value);
    const buttonText = activeOpt ? activeOpt[1] : (options[0]?.[1] || 'Select...');
    return `
      <div class="ib-todo-row">
        <div class="ib-todo-info">
          <i class="bi ${ok ? 'bi-check-circle-fill is-done' : 'bi-exclamation-circle is-missing'} ib-todo-check" aria-hidden="true"></i>
          <div class="ib-todo-label">${escape(label)}</div>
        </div>
        <div class="dropdown ib-checklist-dd" data-checklist-key="${escape(key)}">
          <button type="button" class="form-select ib-checklist-btn js-checklist-dd-btn" data-bs-toggle="dropdown" aria-expanded="false" aria-label="${escape(label)}">
            ${escape(buttonText)}
          </button>
          <ul class="dropdown-menu dropdown-menu-end ib-context-menu ib-checklist-menu">
            ${options.map(([optVal, optLabel]) => `
              <li>
                <button type="button" class="dropdown-item js-checklist-opt ${optVal === value ? 'active' : ''}" data-field="${escape(key)}" data-value="${escape(optVal)}">
                  ${escape(optLabel)}
                </button>
              </li>`).join('')}
          </ul>
        </div>
      </div>`;
  }

  function assign(model) {
    const row = model.row;
    assignTargetRow = row;
    const modal = prepareItemModal('assignItemModal', 'Assign & Todo', model);
    const checks = getTodoChecks(row);
    const rawLesson = (row.dataset.lesson || '').trim();
    const lessonOpts = collectLessonOptions();
    const initialLesson = rawLesson ? rawLesson.split('.')[0] : (lessonOpts[0]?.[0] || '1');
    const eoOptions = collectSidebarObjectives('.exam-sub-obj-item', 'EO');
    const loOptions = collectSidebarObjectives('.outcome-sub-item', 'LO');

    assignDraft = {
      lesson: lessonOpts.some(([id]) => id === initialLesson) ? initialLesson : (lessonOpts[0]?.[0] || '1'),
      section: rawLesson,
      activity: (row.dataset.activity || 'unassigned').toLowerCase() || 'unassigned',
      lo: (checks.find(c => c.key === 'lo')?.value || '').replace(/^LO\s+/i, ''),
      eo: (checks.find(c => c.key === 'eo')?.value || '').replace(/^EO\s+/i, ''),
      level: (row.dataset.level && row.dataset.level !== 'none') ? row.dataset.level.replace('-', '') : '',
      difficulty: (row.dataset.difficulty && row.dataset.difficulty !== 'none') ? row.dataset.difficulty : '',
      itemType: canonicalItemTypeKey(row.dataset.itemType || row.dataset.type)
    };

    const bodyEl = modal.querySelector('.modal-body');
    bodyEl.innerHTML = '<form id="assignItemForm"><div class="ib-todo-list" id="assignChecklistRows"></div></form>';

    const renderChecklist = () => {
      const sectionOpts = collectSectionOptions(assignDraft.lesson);
      if (assignDraft.section && !sectionOpts.some(([id]) => id === assignDraft.section)) {
        assignDraft.section = sectionOpts[1]?.[0] || '';
      }
      const typeOpts = [['', 'Select Item Type...']].concat(
        Object.entries(ITEM_TYPES).filter(([k]) => !['card', 'quiz', 'lab'].includes(k)).map(([k, v]) => [k, v[0]])
      );
      const eoList = [['', 'None']].concat(eoOptions.map(o => [o.id, `${o.code} — ${o.title}`]));
      if (assignDraft.eo && !eoList.some(([id]) => id === assignDraft.eo)) {
        eoList.splice(1, 0, [assignDraft.eo, `EO ${assignDraft.eo}`]);
      }
      const loList = [['', 'None']].concat(loOptions.map(o => [o.id, `${o.code} — ${o.title}`]));
      if (assignDraft.lo && !loList.some(([id]) => id === assignDraft.lo)) {
        loList.splice(1, 0, [assignDraft.lo, `LO ${assignDraft.lo}`]);
      }
      const lvlOpts = [['', 'None'], ['L1', 'L-1: Remember'], ['L2', 'L-2: Understand'], ['L3', 'L-3: Apply'], ['L4', 'L-4: Analyze'], ['L5', 'L-5: Evaluate']];
      const diffOpts = [['', 'None'], ['Beginner', 'Beginner'], ['Intermediate', 'Intermediate'], ['Advanced', 'Advanced']];

      const requiredMissing = [assignDraft.lo, assignDraft.eo, assignDraft.level, assignDraft.difficulty, assignDraft.itemType].filter(v => !v).length;
      const summaryEl = byId('assignChecklistSummary');
      if (summaryEl) {
        summaryEl.className = requiredMissing
          ? 'small text-secondary me-auto'
          : 'small text-success fw-medium me-auto';
        summaryEl.innerHTML = requiredMissing
          ? `${requiredMissing} required ${requiredMissing === 1 ? 'tag' : 'tags'} missing`
          : '<i class="bi bi-check-circle-fill me-1"></i>All required tags complete';
      }

      const rowsData = [
        { key: 'lesson', label: 'Lesson', ok: Boolean(assignDraft.lesson), options: lessonOpts, value: assignDraft.lesson },
        { key: 'section', label: 'Section', ok: Boolean(assignDraft.section), options: sectionOpts, value: assignDraft.section },
        { key: 'activity', label: 'Type of Activity', ok: Boolean(assignDraft.activity && assignDraft.activity !== 'unassigned'), options: ACTIVITY_OPTIONS, value: assignDraft.activity },
        { key: 'lo', label: 'Learning Objective (LO)', ok: Boolean(assignDraft.lo), options: loList, value: assignDraft.lo },
        { key: 'eo', label: 'Exam Objective (EO)', ok: Boolean(assignDraft.eo), options: eoList, value: assignDraft.eo },
        { key: 'level', label: 'Cognitive Level', ok: Boolean(assignDraft.level), options: lvlOpts, value: assignDraft.level },
        { key: 'difficulty', label: 'Difficulty Level', ok: Boolean(assignDraft.difficulty), options: diffOpts, value: assignDraft.difficulty },
        { key: 'itemType', label: 'Item Type', ok: Boolean(assignDraft.itemType), options: typeOpts, value: assignDraft.itemType }
      ];

      const host = byId('assignChecklistRows');
      host.innerHTML = rowsData.map(buildChecklistRow).join('');
      host.querySelectorAll('.js-checklist-dd-btn').forEach(btn => {
        if (window.bootstrap?.Dropdown) {
          new bootstrap.Dropdown(btn, {
            popperConfig: {
              modifiers: [
                { name: 'preventOverflow', options: { boundary: modal.querySelector('.modal-content') } }
              ]
            }
          });
        }
      });
      host.querySelectorAll('.js-checklist-opt').forEach(optBtn => {
        optBtn.addEventListener('click', () => {
          const field = optBtn.dataset.field;
          const val = optBtn.dataset.value || '';
          if (field === 'lesson') {
            assignDraft.lesson = val;
            const nextSecs = collectSectionOptions(val);
            assignDraft.section = nextSecs[1]?.[0] || '';
          } else {
            assignDraft[field] = val;
          }
          renderChecklist();
        });
      });
    };

    renderChecklist();
    bootstrap.Modal.getOrCreateInstance(modal).show();
  }
  function saveAssignment(row) {
    const targetRow = row || assignTargetRow;
    if (!assignDraft || !byId('assignChecklistRows') || !targetRow) return false;
    const model = item(targetRow);
    const nextLesson = assignDraft.section || assignDraft.lesson || '1';
    targetRow.dataset.lesson = nextLesson;
    targetRow.dataset.activity = assignDraft.activity || 'unassigned';

    const sectionLabel = targetRow.querySelector('.item-meta-section');
    if (sectionLabel) {
      sectionLabel.textContent = nextLesson;
      sectionLabel.setAttribute('data-bs-title', `Curriculum Section: ${nextLesson}`);
    }
    const badge = targetRow.querySelector('.badge.bg-secondary-subtle');
    if (badge) badge.innerHTML = `<i class="bi bi-tag text-secondary"></i> ${escape(nextLesson)}`;

    const actText = ACTIVITY_OPTIONS.find(([val]) => val === targetRow.dataset.activity)?.[1] || 'Unassigned';
    const activity = targetRow.querySelector('.item-meta-activity');
    if (activity) activity.textContent = actText;
    window.ItemBankBadges?.enhance(targetRow);

    applyRowObjective(targetRow, 'lo', assignDraft.lo);
    applyRowObjective(targetRow, 'eo', assignDraft.eo);
    targetRow.dataset.skillObj = assignDraft.eo ? `eo:${assignDraft.eo}` : (assignDraft.lo ? `lo:${assignDraft.lo}` : '');
    if (assignDraft.eo) {
      const objectiveNode = [...document.querySelectorAll('.exam-sub-obj-item')].find(node => node.dataset.subId === assignDraft.eo);
      targetRow.dataset.objCategory = objectiveNode?.dataset.parentCat || assignDraft.eo.split('.')[0] || '';
    } else {
      targetRow.dataset.objCategory = '';
    }

    applyRowLevel(targetRow, assignDraft.level || 'none');
    applyRowDifficulty(targetRow, assignDraft.difficulty || 'none');
    if (assignDraft.itemType) applyRowItemType(targetRow, assignDraft.itemType);

    addLog(model, `Assignment & Todo updated for section ${nextLesson}`, [], [], []);
    bootstrap.Modal.getInstance(byId('assignItemModal'))?.hide();
    context?.refresh?.();
    context?.notify?.(`Saved Assign & Todo for item ${model.guid}.`);
    return true;
  }
  function techCheck(model) {
    if (!model.sources.length) {
      const hay = `${model.latest?.title || ''} ${model.latest?.stem || ''}`;
      const isCloud = /\b(aws|cloud|iam|security|storage|encryption|shared responsibility)\b/i.test(hay);
      const isDns = /\b(dns|domain name|zone)\b/i.test(hay);
      const sources = isCloud ? [
        [
          "Explains the AWS Shared Responsibility Model, detailing the division between 'Security of the Cloud' (AWS) and 'Security in the Cloud' (Customer).",
          'https://docs.aws.amazon.com/wellarchitected/latest/security-pillar/shared-responsibility.html',
          'Customers are responsible for managing their data (including encryption options), classifying their assets, and using IAM tools to apply the appropriate permissions.'
        ]
      ] : (isDns ? [
        [
          'Explains DNS zones as contiguous administrative portions of the domain namespace managed by authoritative nameservers.',
          'https://www.ibm.com/think/topics/dns-zone',
          'A DNS zone is a specific portion of the DNS namespace that is managed by a specific organization or administrator.'
        ],
        [
          'Distinguishes primary, secondary, and stub DNS zone types and where authoritative zone data is stored.',
          'https://learn.microsoft.com/en-us/windows-server/networking/dns/zone-types',
          'When a zone is configured as a primary zone, the DNS server is the primary source for information about this zone and stores the master copy of zone data in a local file or in AD DS.'
        ]
      ] : [
        [
          'Explains Python core design principles, interpreted execution, and standard library modules for beginners.',
          'https://docs.python.org/3/tutorial/appetite.html',
          'Python is an easy to learn, powerful programming language. It has efficient high-level data structures and a simple but effective approach to object-oriented programming.'
        ],
        [
          'Covers Python built-in numeric, sequence, mapping, set, and truth-value behaviors for core type questions.',
          'https://docs.python.org/3/library/stdtypes.html',
          'The principal built-in types are numerics, sequences, mappings, classes, instances and exceptions.'
        ]
      ]);
      model.sources = sources.map(([scope, url, quote], index) => ({
        scope,
        url,
        quote,
        updated: index ? '18-Dec-26 04:45 PM' : '19-Dec-26 08:01 AM'
      }));
    }
    const listHtml = `<div class="ib-tech-list">${model.sources.map((source, index) => `
      <article class="ib-tech-source">
        <div class="ib-tech-head">
          <span class="ib-tech-meta">${escape(source.updated)}</span>
        </div>
        <p class="ib-tech-scope">${index + 1}. ${escape(source.scope)}</p>
        <a class="ib-tech-link" href="${escape(source.url)}" target="_blank" rel="noopener noreferrer">${escape(source.url)}</a>
        <p class="ib-tech-quote"><strong>Quote:</strong> "${escape(source.quote)}"</p>
      </article>`).join('')}</div>`;
    showWorkflow(model, 'Tech Check', listHtml);
  }
  function normalizeMenu(row) {
    if (!row) return;
    const isPublished = (row.dataset.status || '').toLowerCase() === 'published';
    const isAudited = isPublished || row.dataset.audited === 'true';
    const menu = row.querySelector('.item-action-dropdown');
    menu?.querySelectorAll('.item-action-btn[data-action="todo"]').forEach(btn => btn.closest('li')?.remove());
    row.querySelectorAll('.item-action-btn').forEach(button=>{
      const action=button.dataset.action;
      if(action==='set-level' || action==='ai-fix'){button.closest('li')?.remove();return;}
      if(action==='assign'){
        const icon=button.querySelector('i')?.outerHTML || '<i class="bi bi-clipboard-check"></i>';
        button.innerHTML=`${icon}Assign &amp; Todo`;
      }
      if(action==='create'){
        const icon=button.querySelector('i')?.outerHTML || '<i class="bi bi-stars"></i>';
        button.innerHTML=`${icon}${isPublished ? 'Re-Create' : 'Create'}`;
      }
      if(['audit','re-audit'].includes(action)){
        button.dataset.action=isAudited ? 're-audit' : 'audit';
        const text=button.querySelector('.audit-action-text');
        if(text)text.textContent=isAudited ? 'Re-Audit' : 'Audit';
      }
    });
  }
  window.ItemListActions={
    handle(action,row,services){
      context=services;normalizeMenu(row);const model=item(row);
      switch(action){
        case 'open':open(model);break;
        case 'create':create(model);break;
        case 'show-log':showLog(model);break;
        case 'assign':case 'todo':assign(model);break;
        case 'audit':case 're-audit':processDemo(model,'audit');break;
        case 'ai-fix':processDemo(model,'fix');break;
        case 'tech-check':techCheck(model);break;
        case 'remove':showRemove(model);break;
        default:return false;
      }
      return true;
    },saveAuthoring,saveAssignment,getTodoChecks,beginNewItemCreationProgress,confirmItemRejection,getState:row=>item(row)
  };
  function initRowTooltips(node) {
    if (!window.bootstrap?.Tooltip) return;
    node.querySelectorAll('[data-bs-toggle="tooltip"]').forEach(el => {
      if (!bootstrap.Tooltip.getInstance(el)) {
        new bootstrap.Tooltip(el, {
          container: 'body',
          trigger: 'hover',
          placement: el.classList.contains('copy-guid-btn') ? 'top' : 'auto'
        });
      }
    });
  }
  document.addEventListener('DOMContentLoaded',()=>{
    document.querySelectorAll('.question-item-row').forEach(row=>{normalizeMenu(row);initRowTooltips(row);});
    const feed=byId('questionFeedList');if(feed)new MutationObserver(mutations=>mutations.forEach(mutation=>mutation.addedNodes.forEach(node=>{if(node.nodeType!==1)return;if(node.matches('.question-item-row')){normalizeMenu(node);initRowTooltips(node);}node.querySelectorAll('.question-item-row').forEach(row=>{normalizeMenu(row);initRowTooltips(row);});}))).observe(feed,{childList:true,subtree:true});
  });
  window.addEventListener('storage', (e) => {
    if (e.key !== 'ib_editor_last_saved' || !e.newValue) return;
    try {
      const info = JSON.parse(e.newValue);
      const raw = localStorage.getItem(`ib_editor_item_${info.guid}`);
      if (!raw) return;
      const saved = JSON.parse(raw);
      const row = Array.from(document.querySelectorAll('#questionFeedList .question-item-row')).find(
        r => (r.dataset.guid || r.querySelector('.copy-guid-btn')?.dataset?.guid) === saved.guid
      );
      if (!row) return;
      const titleEl = row.querySelector('.question-stem-text');
      if (titleEl && saved.title) titleEl.textContent = saved.title;
      if (saved.stem) row.dataset.content = saved.stem;
      if (saved.solution !== undefined) row.dataset.solution = saved.solution;
      if (saved.difficulty) row.dataset.difficulty = saved.difficulty;
      if (saved.level) row.dataset.level = saved.level;
      if (saved.status) row.dataset.status = saved.status;
      if (saved.version) row.dataset.version = String(saved.version).replace(/[^0-9.]/g, '');
      const statusBadge = row.querySelector('.item-status-badge');
      if (statusBadge && saved.status) {
        const statusMap = {
          'published': ['item-status-published', 'Published'],
          'designer': ['item-status-draft', 'Draft'],
          'draft': ['item-status-draft', 'Draft']
        };
        const next = statusMap[saved.status] || statusMap.designer;
        statusBadge.className = `item-status-badge ${next[0]}`;
        statusBadge.textContent = next[1];
      }
      const model = item(row);
      model.latest.title = saved.title || model.latest.title;
      model.latest.stem = saved.stem || model.latest.stem;
      model.latest.solution = saved.solution ?? model.latest.solution;
    } catch {}
  });
})();
