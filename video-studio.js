/* Videos: GUID-bound, browser-local studio prototype. No Gemini/FFmpeg/GCP service is configured. */
(function (root) {
  'use strict';
  const STEPS = ['Visual source', 'Narration', 'Render & save'];
  const TASKS = [
    ['Add clips or images', 'Trim or cut unwanted segments'],
    ['Write or generate script', 'Generate timed voiceover'],
    ['Preview timeline & render MP4', 'Save video to GUID']
  ];
  const jobStep = kind => ({ narration: 1, script: 1, voice: 1, render: 2, upload: 2 })[kind];
  const $ = (id) => document.getElementById(id);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clean = s => String(s || '').replace(/\s+/g, ' ').trim();
  const mediaKind = f => (f?.type || '').startsWith('image/') ? 'image' : (f?.type || '').startsWith('video/') ? 'video' : f?.type === 'image' || f?.type === 'video' ? f.type : '';
  const fileFormat = media => {
    const extension = String(media?.name || '').match(/\.([a-z0-9]+)$/i)?.[1];
    if (extension) return extension.toUpperCase();
    const subtype = String(media?.blob?.type || '').split('/')[1]?.split(/[;+]/)[0];
    if (subtype) return ({ jpeg: 'JPG', quicktime: 'MOV', 'x-matroska': 'MKV' }[subtype.toLowerCase()] || subtype.toUpperCase());
    return String(media?.type || 'File').toUpperCase();
  };
  const fileSize = media => {
    const bytes = Number(media?.blob?.size ?? media?.size);
    if (!Number.isFinite(bytes) || bytes < 0) return '';
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    if (bytes < 1024 * 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
    return (bytes / (1024 * 1024 * 1024)).toFixed(1) + ' GB';
  };
  const fileMeta = media => [fileFormat(media), fileSize(media)].filter(Boolean).join(' · ');
  const mixedMedia = (existing, files) => { const kinds = new Set((existing || []).map(m => m.type).filter(Boolean)); (files || []).forEach(f => { const k = mediaKind(f); if (k) kinds.add(k) }); return kinds.size > 1 };
  const cannotCombineMedia = 'Videos and images cannot be combined. Remove the current selection before choosing a different media type.';
  const clock = s => { const cs=Math.round(Math.max(0,Number(s)||0)*100);return String(Math.floor(cs/6000)).padStart(2,'0')+':'+String(Math.floor(cs/100)%60).padStart(2,'0')+'.'+String(cs%100).padStart(2,'0') };
  const uid = () => globalThis.crypto?.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2);
  const titleCase = s => s === 'mcq' ? 'MCQ' : s === 'ai-lab' ? 'AI Lab' : s.split('-').map(t => t[0]?.toUpperCase() + t.slice(1)).join(' ');
  const copy = v => structuredClone(v);
  function gcpUrl(raw) {
    try {
      let str = raw.trim(); if (str.startsWith('gs://')) str = 'https://storage.googleapis.com/' + str.slice(5);
      const u = new URL(str);
      if (u.protocol !== 'https:' || u.username || u.password || u.port || !((u.hostname === 'storage.googleapis.com' && u.pathname.split('/').filter(Boolean).length >= 2) || (u.hostname.endsWith('.storage.googleapis.com') && u.pathname.length > 1)) || !/\.mp4$/i.test(decodeURIComponent(u.pathname))) return '';
      return u.href;
    } catch { return '' }
  }
  function newDraft(row) { return { media: [], title: row.snippet, prompt: 'Explain ' + row.snippet + ' in the context of ' + row.activity + '. Use concise instructional narration aligned to the visible media.', mode: 'unified', aspect: '16:9', voice: 'Aria', audioAvailable: false, audioMode:'replace', extract: false, sourceTranscript: '', trim: false, titleSlide: false, manualScript: '', scriptSource: '', scenes: [], scriptReady: false, voiceReady: false, renderReady: false, stage: 0, link: '', usage: 0, demoUploadReady: false, savedToGuid: false } }
  function resolveNarrationScript(draft,row) {
    const entered=clean(draft.manualScript), regenerate=draft.scriptSource==='ai'&&draft.scriptNeedsRefresh;
    if(entered&&!regenerate)return {text:draft.manualScript,source:draft.scriptSource==='ai'?'ai':'user',generated:false};
    const context=clean(row.context||row.snippet), prompt=clean(draft.prompt);
    return {text:[context,prompt&&prompt!==context?prompt:''].filter(Boolean).join(' '),source:'ai',generated:true};
  }
  function keptRanges(media) {
    if (media.type !== 'video') return [{ start: 0, end: Math.max(0.1, Number(media.duration) || 5) }];
    const min = Math.max(0, Number(media.start) || 0), max = Math.max(min, Number(media.end) || 0);
    const cuts = [...(media.cuts || [])].map(c => ({ start: Math.max(min, Number(c.start) || 0), end: Math.min(max, Number(c.end) || 0) })).filter(c => c.end > c.start + 0.05).sort((a, b) => a.start - b.start);
    const merged = [];
    for (const c of cuts) {
      if (!merged.length || c.start > merged.at(-1).end) merged.push({ ...c });
      else merged.at(-1).end = Math.max(merged.at(-1).end, c.end);
    }
    const kept = [];
    let cursor = min;
    for (const c of merged) {
      if (c.start - cursor > 0.00001) kept.push({ start: cursor, end: c.start });
      cursor = Math.max(cursor, c.end);
    }
    if (max - cursor > 0.00001) kept.push({ start: cursor, end: max });
    return kept;
  }
  function duration(media) { return media.type === 'image' ? Number(media.duration) : keptRanges(media).reduce((sum, r) => sum + Math.max(0, r.end - r.start), 0) }
  function buildScenes(draft) {
    let t = 0; const result = [];
    if (draft.titleSlide) { result.push({ id: uid(), assetId: 'title', start: 0, end: 3, sourceStart: 0, sourceEnd: 3, text: '' }); t = 3 }
    draft.media.forEach(m => {
      keptRanges(m).forEach(range => {
        const length = Math.max(0.1, range.end - range.start);
        const parts = m.type === 'video' ? Math.max(1, Math.ceil(length / 15)) : 1;
        for (let i = 0; i < parts; i++) {
          const end = t + length / parts;
          result.push({ id: uid(), assetId: m.id, start: t, end, sourceStart: range.start + i * length / parts, sourceEnd: range.start + (i + 1) * length / parts, text: '' });
          t = end;
        }
      });
    });
    return result;
  }
  function syncManualScriptToScenes(draft) {
    if (!draft.media.length) return;
    if (!draft.scenes.length) draft.scenes = buildScenes(draft);
    const full = String(draft.manualScript || '').trim();
    const targets = draft.scenes.filter(s => s.assetId !== 'title');
    if (draft.titleSlide && draft.scenes[0]?.assetId === 'title') draft.scenes[0].text = draft.title;
    const sentences = full.split(/(?<=[.!?])\s+|\n+/).map(clean).filter(Boolean);
    targets.forEach((s, i) => {
      const from = Math.floor(i * sentences.length / targets.length), to = Math.floor((i + 1) * sentences.length / targets.length);
      // Spread narration across the scenes; leave intentional silence instead of repeating text.
      s.text = sentences.length <= targets.length ? sentences[i] || '' : sentences.slice(from,to).join(' ');
      delete s.needsReview;
    });
    draft.scriptReady = targets.some(s => clean(s.text));
    draft.scriptNeedsRefresh = false;
  }
  function hasScriptContent(d) { return d.scenes.length > 0 && d.scenes.some(s => s.assetId !== 'title' && clean(s.text)) }
  // Migrate existing browser-local drafts without changing their timing.
  function ensureSceneSources(d) {
    const offsets = new Map();
    (d.scenes || []).forEach(s => {
      const m = d.media?.find(x => x.id === s.assetId), start = offsets.get(s.assetId) ?? (m?.type === 'video' ? m.start : 0);
      if (!Number.isFinite(s.sourceStart)) s.sourceStart = start;
      if (!Number.isFinite(s.sourceEnd)) s.sourceEnd = s.sourceStart + s.end - s.start;
      offsets.set(s.assetId, s.sourceEnd);
    });
  }
  function syncManualText(d){d.manualScript=d.scenes.filter(s=>s.assetId!=='title').map(s=>s.text).filter(Boolean).join('\n\n')}
  function reflowScenes(d) { let t = 0; d.scenes.forEach(s => { const length = s.end - s.start; s.start = t; s.end = t + length; t = s.end }) }
  function invalidate(draft, from) {
    if (from <= 1) { draft.scriptReady = false; draft.scriptNeedsRefresh = false; draft.scenes = [] }
    if (from <= 2) draft.voiceReady = false;
    if (from <= 3) { draft.renderReady = false; draft.demoUploadReady = false; draft.savedToGuid = false; }
    draft.stage = Math.min(draft.stage, from);
  }
  function draftStage(d) { return !d.media.length ? 0 : (!scriptValid(d) || !d.voiceReady) ? 1 : 2 }
  const scriptValid = d => !!d.scriptReady && hasScriptContent(d) && !d.scriptNeedsRefresh && !d.scenes.some(s=>s.needsReview);
  function accessibleSteps(d, direct = false, attached = false) {
    const script = !!d.media.length && scriptValid(d);
    return [true, !!d.media.length, (script && !!d.voiceReady) || direct || attached];
  }
  function preserveFraming(next, previous) {
    for(const s of next) {
      const match=previous.find(o=>o.assetId===s.assetId&&Math.abs(o.sourceStart-s.sourceStart)<.025&&Math.abs(o.sourceEnd-s.sourceEnd)<.025);
      if(match?.crop)s.crop=copy(match.crop);
    }
    return next;
  }
  const originalAudioOnly = d => !!d.audioAvailable&&!d.titleSlide&&d.media.length>0&&d.media.every(m=>m.type==='video'&&m.hasAudio!==false);
  const testAPI = { originalAudioOnly, accessibleSteps, scriptValid, preserveFraming, gcpUrl, newDraft, resolveNarrationScript, buildScenes, duration, invalidate, draftStage, clock, keptRanges, syncManualScriptToScenes, hasScriptContent, mixedMedia, fileFormat, fileSize, fileMeta };
  if (typeof module !== 'undefined' && module.exports) { module.exports = testAPI; return }
  const icon = (name) => '<i class="bi bi-' + name + '" aria-hidden="true"></i>';
  const primary = (action, label, disabled = false, ico = '') => '<button type="button" class="btn btn-sm btn-primary vs-primary" data-vs="' + action + '" ' + (disabled ? 'disabled' : '') + '>' + (ico ? icon(ico) + ' ' : '') + esc(label) + '</button>';
  const secondary = (action, label, disabled = false, ico = '') => '<button type="button" class="btn btn-sm btn-outline-secondary ib-bulk-btn" data-vs="' + action + '" ' + (disabled ? 'disabled' : '') + '>' + (ico ? icon(ico) + ' ' : '') + esc(label) + '</button>';
  const field = (id, label, value, extra = '') => '<label class="ib-form-label" for="' + id + '">' + esc(label) + '</label><input id="' + id + '" class="form-control form-control-sm ib-form-control" value="' + esc(value) + '" ' + extra + '>';
  const toggle = (id, label, checked, disabled = false) => '<div class="form-check form-switch vs-toggle"><input class="form-check-input" type="checkbox" role="switch" id="' + id + '" ' + (checked ? 'checked' : '') + ' ' + (disabled ? 'disabled' : '') + '><label class="form-check-label" for="' + id + '">' + esc(label) + '</label></div>';
  const checkbox = (id, label, checked, disabled = false) => '<div class="form-check vs-checkbox"><input class="form-check-input" type="checkbox" id="' + id + '" ' + (checked ? 'checked' : '') + ' ' + (disabled ? 'disabled' : '') + '><label class="form-check-label" for="' + id + '">' + esc(label) + '</label></div>';
  const status = (present) => '<span class="ib-status-dot-wrap ib-status-' + (present ? 'created' : 'not-created') + '"><span class="ib-dot ib-dot-' + (present ? 'created' : 'not-created') + '"></span>' + (present ? 'Present' : 'Not present') + '</span>';
  let initialized = false;
  function mount(options = {}) {
    if (initialized || !$('video-studio')) return; initialized = true;
    const tableHost = $('video-studio'), records = new Map(), urls = new WeakMap();
    const studioModal = document.createElement('div');
    studioModal.id = 'vs-studio-modal'; studioModal.className = 'modal ib-modal ib-modal-fullscreen vs-fullscreen-modal';
    studioModal.tabIndex = -1; studioModal.setAttribute('aria-labelledby', 'vs-modal-title');
    studioModal.innerHTML = '<div class="modal-dialog modal-fullscreen"><div class="modal-content"><div class="modal-header"><div class="vs-modal-heading"><h2 class="modal-title" id="vs-modal-title">Video Studio</h2><div class="ib-modal-subtitle" id="vs-modal-context"></div></div><div class="vs-modal-actions" id="vs-modal-actions"></div><button data-vs="back" type="button" class="btn-close" aria-label="Close Video Studio"></button></div><div class="modal-body" id="vs-modal-body"><section id="video-studio-modal-content"></section><aside id="vs-workflow-section" class="vs-workflow-strip" aria-label="Video workflow"></aside></div></div></div>';
    document.body.append(studioModal);
    const modalHost = $('video-studio-modal-content');
    const studioInstance = bootstrap.Modal.getOrCreateInstance(studioModal, { backdrop: 'static', keyboard: false });
    // Standard Item Bank playback modal, separate from the editing workspace.
    const previewModal = document.createElement('div');
    previewModal.id = 'vs-preview-modal'; previewModal.className = 'modal fade ib-modal';
    previewModal.tabIndex = -1; previewModal.setAttribute('aria-labelledby', 'vs-preview-title');
    previewModal.innerHTML = '<div class="modal-dialog modal-lg modal-dialog-centered modal-dialog-scrollable"><div class="modal-content"><div class="modal-header"><h2 class="modal-title" id="vs-preview-title">Video preview</h2><button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close video preview"></button></div><div class="modal-body" id="vs-quick-preview-content"></div></div></div>';
    document.body.append(previewModal);
    const previewHost = $('vs-quick-preview-content');
    const previewInstance = bootstrap.Modal.getOrCreateInstance(previewModal);
    let previewTrigger = null;
    let host = tableHost, returnGuid = '', returnAction = 'open', tableScroll = 0, lastOperation = null, scenePreviewId = '', thumbnailObserver = null;
    let db = null, storageFailed = false, ready = false, active = false, screen = 'table', current = null, selectedMedia = '', job = null, dragId = '', busyMedia = false, validation = false, saving = false, previewRecord = null;
    let viewStep=0, beforeLink=0, railFocus=null, pendingSeek=null, playbackPosition=0, usageOpen=false, framePlayer=null; let sourcePlayer = null, sourcePlayerId='', sample = null, settingsOpen = false, sceneTimingId = ''; const sourceTimes = new Map();
    let notice = '', noticeType = 'secondary', search = '', activity = 'all', stateFilter = 'all', scope = 'lesson', player = null, jobTimer = null, showLink = false, validatedUrl = '', linkError = '', rawEditing = false, rawText = '', promptOpen = false, expandedRails = new Set([0]), lastRailRendered = null, focusSection = '', playerData = null;
    const toast = msg => options.toast?.(msg);
    const tell = (msg, type = 'secondary') => {
      notice = msg; noticeType = type; const n = $(screen === 'table' ? 'vs-table-notice' : 'vs-notice');
      if (n) { n.textContent = msg; n.className = 'vs-notice text-' + type; n.hidden = !msg }
      if (screen === 'studio' && current && !n && msg) renderWorkflow();
    };
    const urlFor = blob => { if (!blob) return ''; if (!urls.has(blob)) urls.set(blob, URL.createObjectURL(blob)); return urls.get(blob) };
    const save = (record = current) => {
      if (!record) return;
      records.set(record.guid, record);
      if (db) try { const tx = db.transaction('projects', 'readwrite'); tx.objectStore('projects').put(copy(record)); tx.onerror = () => { storageFailed = true; tell('Browser storage is unavailable. Keep this tab open to retain the draft.', 'warning') } } catch { storageFailed = true }
    };
    try {
      const req = indexedDB.open('creator-video-studio-v1', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('projects', { keyPath: 'guid' });
      req.onsuccess = () => { db = req.result; const r = db.transaction('projects').objectStore('projects').getAll(); r.onsuccess = () => { r.result.forEach(p => records.set(p.guid, p)); ready = true; if (active && screen === 'table') render() }; r.onerror = () => { storageFailed = true; ready = true; if (active) render() } };
      req.onerror = () => { storageFailed = true; ready = true; if (active) render() };
      req.onblocked = () => { storageFailed = true; ready = true; if (active) render() };
    } catch { storageFailed = true; ready = true }
    const getChapter = () => {
      const activeRow = document.querySelector('#curriculumSidebarAccordion .sidebar-lesson-item.active');
      if (activeRow) return activeRow.closest('.chapter-accordion-item')?.dataset.chapterNum || '1';
      const activeChapter = document.querySelector('#curriculumSidebarAccordion .clean-accordion-btn.active-chapter'); if (activeChapter) return activeChapter.closest('.chapter-accordion-item')?.dataset.chapterNum || '1';
      return [...document.querySelectorAll('#curriculumSidebarAccordion .chapter-accordion-item')].find(c => clean(c.querySelector('.chapter-title')?.textContent).replace(/^\d+[.\s]*/, '') === options.getLessonTitle?.())?.dataset.chapterNum || '1';
    };
    function rows() {
      const chapter = getChapter(), section = document.querySelector('#curriculumSidebarAccordion .sidebar-lesson-item.active')?.dataset.lessonId, result = [], seen = new Set();
      const push = r => { if (r.guid && !seen.has(r.guid)) { seen.add(r.guid); result.push(r) } };
      if (chapter === '1' && scope === 'lesson') push({ guid: '08skF', activity: 'Lesson', snippet: 'Introduction', context: chapter === '1' ? options.getLessonText?.() : '', icon: 'book', chapter: '1' });
      document.querySelectorAll('#curriculumSidebarAccordion .sidebar-lesson-item').forEach(el => {
        const ch = el.closest('.chapter-accordion-item')?.dataset.chapterNum;
        if (ch !== chapter) return;
        if (scope === 'section' && el.dataset.lessonId !== section) return;
        const guid = window.getItemBankSectionGuid?.(el) || el.dataset.sectionGuid;
        if (guid) { const matching = [...document.querySelectorAll('#reader-preview-pane .js-section-guid-copy')].find(b => b.dataset.guid === guid); const sectionBody = matching?.closest('.lesson-reading-body'); const context = sectionBody ? [...sectionBody.querySelectorAll('.preview-topic-content p')].map(p => clean(p.textContent)).join(' ') : ''; push({ guid, activity: 'Section', snippet: clean(el.querySelector('.lesson-title')?.textContent), context, icon: 'file-earmark-text', chapter: ch }) }
      });
      document.querySelectorAll('#questionFeedList .question-item-row[data-guid]').forEach(el => {
        const ch = (el.dataset.lesson || el.dataset.objId || '').split('.')[0];
        if (ch !== chapter) return;
        if (scope === 'section' && el.dataset.lesson !== section) return;
        const stem = clean(el.querySelector('.question-stem-text')?.textContent);
        const kind = el.dataset.itemType || el.dataset.type || 'item';
        const i = el.querySelector('.question-stem-text')?.previousElementSibling?.querySelector('i')?.className.match(/\bbi-([\w-]+)/)?.[1];
        const meta = el.querySelector('.copy-guid-btn')?.getAttribute('data-bs-original-title') || el.querySelector('.copy-guid-btn')?.getAttribute('data-bs-title') || '';
        push({ guid: el.dataset.guid, activity: titleCase(kind), snippet: stem || titleCase(kind), context: clean(el.dataset.content || stem), icon: i || 'file-earmark-text', meta, chapter: ch });
      }); return result;
    }
    function menu(id, label, value, choices, disabled = false) {
      if (id === 'vs-voice' || id === 'vs-aspect') return '<div class="dropdown ib-checklist-dd ib-modal-select vs-dropdown"><button type="button" class="form-select ib-checklist-btn ib-form-control" id="' + id + '" data-bs-toggle="dropdown" aria-expanded="false" aria-haspopup="listbox" aria-controls="'+id+'-options" aria-label="' + esc(label) + '" ' + (disabled ? 'disabled' : '') + '>' + esc(choices.find(c=>c[0]===value)?.[1] || label) + '</button><ul class="dropdown-menu ib-context-menu ib-checklist-menu" id="'+id+'-options" role="listbox" aria-labelledby="'+id+'">' + choices.map(([v,l])=>'<li role="presentation"><button type="button" role="option" aria-selected="'+(v===value)+'" class="dropdown-item '+(v===value?'active':'')+'" data-vs-option="'+id+'" data-value="'+esc(v)+'">'+esc(l)+'</button></li>').join('')+'</ul></div>';
      return '<div class="dropdown vs-dropdown"><button type="button" class="btn btn-sm btn-outline-secondary ib-bulk-btn dropdown-toggle vs-dropdown-trigger" id="' + id + '" aria-label="' + esc(label) + '" data-bs-toggle="dropdown" aria-expanded="false" ' + (disabled ? 'disabled' : '') + '><span class="text-truncate">' + esc(choices.find(c => c[0] === value)?.[1] || label) + '</span></button><ul class="dropdown-menu ib-context-menu" aria-labelledby="' + id + '">' + choices.map(([v, l]) => '<li><button type="button" class="dropdown-item ' + (v === value ? 'active' : '') + '" data-vs-option="' + id + '" data-value="' + esc(v) + '" ' + (v === value ? 'aria-current="true"' : '') + '>' + esc(l) + '</button></li>').join('') + '</ul></div>';
    }
    function destroySourcePlayer() { if(framePlayer){framePlayer.destroy();framePlayer=null} if (sourcePlayer) { sourceTimes.set(sourcePlayerId, sourcePlayer.current()); sourcePlayer.destroy(); sourcePlayer = null } }
    function setSampleButton(b,playing){const label=playing?'Stop sample':'Play sample';b.innerHTML=icon(playing?'stop-fill':'play-fill');b.title=label;b.setAttribute('aria-label',label);b.setAttribute('aria-pressed',String(playing));}
    function cancelSample() { if (sample) { sample = null; window.speechSynthesis?.cancel();const b=studioModal.querySelector('[data-vs="voice-sample"]');if(b)setSampleButton(b,false) } }
    function destroyPlayer() { if (player) { player.destroy(); player = null } playerData = null }
    function setScreen(next) {
      destroyPlayer(); destroySourcePlayer(); cancelSample(); window.speechSynthesis?.cancel();
      if (screen === 'table' && next !== 'table') {
        tableScroll = tableHost.querySelector('.vs-table-scroll')?.scrollTop || 0;
        returnGuid = current?.guid; returnAction = 'open';
      }
      screen = next; notice = ''; render();
      if (next === 'table') {
        studioInstance.hide(); modalHost.replaceChildren();
        const sc = tableHost.querySelector('.vs-table-scroll'); if (sc) sc.scrollTop = tableScroll;
        (tableHost.querySelector('[data-vs="' + returnAction + '"][data-guid="' + CSS.escape(returnGuid || '') + '"]') || tableHost.querySelector('#vs-search'))?.focus({ preventScroll: true });
      } else {
        if (!studioModal.classList.contains('show')) { studioInstance.show(); studioModal.focus({ preventScroll: true }) }
        $('vs-modal-body').scrollTop = 0;
      }
    }
    // Portal menus out of the scrollable panes, preserving Bootstrap positioning.
    const floatingMenus = new Map();
    function prepareStudioDropdown(e) {
      const trigger=e.target.closest('[data-bs-toggle="dropdown"]');
      if (!trigger || !studioModal.contains(trigger) || trigger.disabled) return;
      bootstrap.Dropdown.getOrCreateInstance(trigger, {
        boundary:studioModal,
        popperConfig: base=>({...base,strategy:'fixed'})
      });
    }
    studioModal.addEventListener('click',prepareStudioDropdown,true);
    studioModal.addEventListener('keydown',prepareStudioDropdown,true);
    studioModal.addEventListener('show.bs.dropdown', e => {
      const trigger=e.target, menu=trigger.parentElement.querySelector('.ib-context-menu');
      if(!menu || !studioModal.contains(trigger))return;
      for(const other of floatingMenus.keys())if(other!==trigger)bootstrap.Dropdown.getInstance(other)?.hide();
      floatingMenus.set(trigger,{menu,parent:menu.parentElement,next:menu.nextSibling,width:menu.style.width});
      if(menu.classList.contains('ib-checklist-menu'))menu.style.width=trigger.getBoundingClientRect().width+'px';
      menu.classList.add('vs-floating-menu');
      studioModal.append(menu);
    });
    studioModal.addEventListener('hidden.bs.dropdown', e => {
      const entry=floatingMenus.get(e.target);if(!entry)return;
      const {menu,parent,next,width}=entry;
      menu.classList.remove('vs-floating-menu');menu.style.width=width;
      parent.insertBefore(menu,next);floatingMenus.delete(e.target);
    });
    // Bootstrap's keyboard delegate expects the menu and trigger to be siblings.
    studioModal.addEventListener('keydown', e => {
      const menu=e.target.closest('.vs-floating-menu');if(!menu)return;
      const trigger=[...floatingMenus].find(([,entry])=>entry.menu===menu)?.[0];
      if(!trigger||!['ArrowDown','ArrowUp','Home','End','Escape','Tab'].includes(e.key))return;
      e.stopPropagation();
      if(e.key==='Tab'){bootstrap.Dropdown.getInstance(trigger)?.hide();trigger.focus({preventScroll:true});return}
      e.preventDefault();
      if(e.key==='Escape'){bootstrap.Dropdown.getInstance(trigger)?.hide();trigger.focus({preventScroll:true});return}
      const items=[...menu.querySelectorAll('.dropdown-item:not(:disabled):not(.disabled):not([aria-disabled="true"])')];
      const index=items.indexOf(document.activeElement);
      const next=e.key==='Home'?0:e.key==='End'?items.length-1:e.key==='ArrowDown'?Math.min(items.length-1,index+1):Math.max(0,index<0?items.length-1:index-1);
      items[next]?.focus({preventScroll:true});
    },true);
    studioModal.addEventListener('keydown', e => {
      if (e.key !== 'Escape' || $('vs-confirm')) return;
      e.preventDefault(); e.stopPropagation();
      const openMenu=studioModal.querySelector('[data-bs-toggle="dropdown"][aria-expanded="true"]');
      if(openMenu){bootstrap.Dropdown.getInstance(openMenu)?.hide();openMenu.focus({preventScroll:true});return}
      studioModal.querySelector('[data-vs="back"]').click();
    });
    function openPreview(trigger) {
      if (screen !== 'table') return;
      const record = records.get(trigger.dataset.guid);
      if (!record?.attached) return;
      previewRecord = record; previewTrigger = trigger;
      screen = 'preview'; host = previewHost;
      trigger.classList.add('active');
      $('vs-preview-title').textContent = record.attached.kind === 'demo' ? 'Video preview (demo)' : 'Video preview';
      previewHost.innerHTML = '<div id="vs-player"></div>';
      makePlayer(record.attached, 'vs-player', true, true);
      previewInstance.show(trigger);
    }
    previewModal.addEventListener('hide.bs.modal', () => {
      if (previewModal.contains(document.fullscreenElement)) document.exitFullscreen?.().catch(() => {});
      destroyPlayer();
      if (previewModal.contains(document.activeElement)) document.activeElement.blur();
    });
    previewModal.addEventListener('hidden.bs.modal', () => {
      previewHost.replaceChildren();
      screen = 'table'; host = tableHost;
      const trigger = previewTrigger, guid = previewRecord?.guid;
      trigger?.classList.remove('active');
      previewTrigger = null; previewRecord = null;
      if (active) (trigger?.isConnected ? trigger : tableHost.querySelector('[data-vs="preview"][data-guid="' + CSS.escape(guid || '') + '"]') || tableHost.querySelector('#vs-search'))?.focus({ preventScroll: true });
    });
    function renderModalHeader() {
      const rec = current, d = rec.draft;
      $('vs-modal-context').innerHTML = '<button type="button" class="btn btn-link ib-row-id ib-guid-copy p-0" data-vs="copy" data-guid="' + esc(rec.guid) + '" title="' + esc(rec.row.meta || rec.row.activity + ' · ' + rec.row.snippet + ' · Copy GUID') + '" aria-label="Copy GUID ' + esc(rec.guid) + '">ID:' + esc(rec.guid) + '</button><span class="vs-context-label"> · '+esc(rec.row.activity)+' · '+esc(rec.row.snippet)+'</span>';
      $('vs-modal-actions').innerHTML =
        (rec.attached && !d.savedToGuid ? '<span class="text-secondary small">Existing video retained</span>' : '') +
        (storageFailed ? '<span class="small text-warning">Session-only draft</span>' : '') + (!showLink && !d.renderReady && !d.savedToGuid ? secondary('link-direct', 'Use GCP URL', locked(), 'link-45deg') : showLink && !d.savedToGuid ? secondary('link-cancel', 'Use media instead', locked(), 'arrow-left') : '');
    }
    function render() {
      if (screen === 'preview' || !active && screen === 'table') return; const libraryScroll=modalHost.querySelector('.vs-library-pane')?.scrollTop||0, mediaScroll=modalHost.querySelector('.vs-media-list')?.scrollTop||0, editorScroll=modalHost.querySelector('.vs-editor-pane')?.scrollTop||0, railScroll=$('vs-workflow-section').scrollTop; if(screen==='studio'&&player?.current)playbackPosition=player.current(); destroyPlayer(); destroySourcePlayer(); cancelSample();
      // Hide and dispose menu positioning before replacing the active pane or closing it.
      studioModal.querySelectorAll('[data-bs-toggle="dropdown"]').forEach(trigger=>{
        const dropdown=bootstrap.Dropdown.getInstance(trigger);
        if(dropdown){dropdown.hide();dropdown.dispose()}
      });
      host = screen === 'table' ? tableHost : modalHost;
      if (screen !== 'table') { const d=current.draft;if(!d.media.length&&!showLink&&!d.savedToGuid){viewStep=0;railFocus=null}if(!accessibleSteps(d,showLink,!!current.attached)[viewStep]||viewStep===2&&!showLink&&!d.savedToGuid&&!d.voiceReady&&d.media.length){viewStep=draftStage(d);railFocus=null;}renderModalHeader(); }
      renderWorkflow();
      host.innerHTML = screen === 'table' ? tableHTML() : studioHTML();
      if (screen === 'table') { updateRows(); return }
      const d = current.draft;
      mountStudioPlayer();
      initFramePreviews();
      initPreviewPlayer();
      for(const [el,pos] of [[modalHost.querySelector('.vs-library-pane'),libraryScroll],[modalHost.querySelector('.vs-media-list'),mediaScroll],[modalHost.querySelector('.vs-editor-pane'),editorScroll],[$('vs-workflow-section'),railScroll]])if(el)el.scrollTop=pos;
      const fv=host.querySelector('video[data-vs-scene-end]');if(fv&&$('vs-scene-player-play')){framePlayer=VideoTrimEditor.playback(fv,'vs-scene-player',()=>[{start:Number(fv.dataset.vsFrameTime),end:Number(fv.dataset.vsSceneEnd)}]);}
      const video = $('vs-media-preview-video'), media = d.media.find(m => m.id === selectedMedia);
      if (video && media) {sourcePlayerId=media.id;sourcePlayer = VideoTrimEditor.playback(video,'vs-source-player',()=>keptRanges(media),()=>{},Math.max(keptRanges(media)[0]?.start||0,sourceTimes.get(media.id)||0));video.addEventListener('play',()=>{player?.pause();cancelSample()})}
      if (job) updateJob();
      if (focusSection) { const section = $(focusSection); focusSection = ''; requestAnimationFrame(() => section?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })) }

    }
    function tableHTML() {
      if(!document.querySelector('#curriculumSidebarAccordion .sidebar-lesson-item.active'))scope='lesson';
      const all = rows(), types = [...new Set(all.map(r => r.activity))].sort();
      return '<div class="vs-table-toolbar"><div class="d-flex align-items-center gap-2"><span class="text-secondary small" id="vs-count"></span></div><div class="vs-filters"><div class="vs-search"><i class="bi bi-search text-secondary"></i><input id="vs-search" class="form-control form-control-sm ib-form-control" placeholder="Search GUID or text" aria-label="Search videos" value="' + esc(search) + '"></div>' + menu('vs-type', 'Filter activity', activity, [['all', 'All activities'], ...types.map(v => [v, v])]) + menu('vs-state', 'Video state', stateFilter, [['all', 'All states'], ['present', 'Present'], ['absent', 'Not present']]) + '</div></div><div id="vs-table-notice" class="vs-notice text-warning" ' + (storageFailed ? '' : 'hidden') + '>Browser storage unavailable; changes are session-only.</div><div class="vs-table-scroll"><div class="vs-rows-list" id="vs-rows" role="list"></div></div>';
    }
    function refreshRows() { if (db) { try { const r = db.transaction('projects').objectStore('projects').getAll(); r.onsuccess = () => { r.result.forEach(p => records.set(p.guid, p)); if (screen === 'table') updateRows() } } catch { updateRows() } } else updateRows() }
    $('topbarVideosRefreshBtn')?.addEventListener('click', refreshRows);
    function updateRows() {
      if (!$('vs-rows')) return;
      const all = rows(), q = search.toLowerCase(), filtered = all.filter(r => (activity === 'all' || r.activity === activity) && (stateFilter === 'all' || (stateFilter === 'present') === !!records.get(r.guid)?.attached) && (!q || [r.guid, r.activity, r.snippet].some(v => v.toLowerCase().includes(q))));
      $('vs-count').textContent = ready ? filtered.length + ' of ' + all.length : 'Loading…';
      thumbnailObserver?.disconnect(); thumbnailObserver = null;
      $('vs-rows').innerHTML = ready ? (filtered.map((r, idx) => {
        const rec = records.get(r.guid), a = rec?.attached;
        let preview = '';
        if (a) {
          const scene = a.scenes?.find(s => s.assetId !== 'title'), thumb = a.media?.find(m => m.id === scene?.assetId) || a.media?.[0];
          const frame = a.kind === 'url' ? { src: a.url, time: .12 } : thumb?.type === 'video' ? { src: urlFor(thumb.blob), time: scene?.sourceStart ?? thumb.start ?? 0 } : null;
          const artwork = frame ? '<video muted playsinline preload="none" class="vs-thumb-frame" data-vs-thumb-src="' + esc(frame.src) + '" data-vs-thumb-time="' + frame.time + '" aria-hidden="true"></video>' : thumb?.type === 'image' ? '<img src="' + esc(urlFor(thumb.blob)) + '" loading="lazy" alt="">' : '';
          preview = '<button type="button" title="' + (a.kind === 'demo' ? 'Local demo preview — not uploaded to GCP' : 'Preview saved video') + '" class="vs-preview-thumb" aria-haspopup="dialog" aria-controls="vs-preview-modal" data-vs="preview" data-guid="' + esc(r.guid) + '" aria-label="Preview video for ' + esc(r.snippet) + '">' + artwork + '<span class="vs-thumb-play">' + icon('play-fill') + '</span></button>';
        }
        return '<div class="ib-item-row vs-item-row" role="listitem"><div class="ib-row-index-col"><div class="ib-row-num">' + (idx + 1) + '.</div><button type="button" class="btn btn-link ib-row-id ib-guid-copy p-0 mt-1 vs-guid" data-vs="copy" data-guid="' + esc(r.guid) + '" title="' + esc(r.meta || 'Copy GUID') + '" aria-label="Copy GUID ' + esc(r.guid) + '">ID:' + esc(r.guid) + '</button></div><div class="vs-row-main"><div class="ib-item-title vs-snippet" title="' + esc(r.snippet) + '">' + esc(r.snippet) + '</div><div class="vs-row-badges"><span class="ib-tag-chip ib-tag-activity" title="' + esc(r.activity) + '">' + icon(r.icon) + esc(r.activity) + '</span></div></div><div class="vs-row-actions">' + (preview ? '<div class="vs-row-preview">' + preview + '</div>' : '') + '<span class="vs-row-status">' + status(!!a) + '</span><button type="button" class="btn btn-sm btn-outline-secondary ib-bulk-btn" data-vs="open" data-guid="' + esc(r.guid) + '" aria-label="Open Video Studio for ' + esc(r.snippet) + '">Open</button></div></div>';
      }).join('') || '<div class="text-center text-secondary py-4">No matching activities with a GUID.</div>') : '<div class="text-center text-secondary py-4">Loading videos…</div>';
      initVideoThumbnails();
    }
    function initVideoThumbnails() {
      const videos = tableHost.querySelectorAll('video[data-vs-thumb-src]');
      const loadFrame = v => {
        if (!v.isConnected || v.hasAttribute('src')) return;
        const reveal = () => { if (v.readyState >= 2) v.classList.add('is-loaded') };
        v.addEventListener('loadedmetadata', () => { try { v.currentTime = Math.max(0, Math.min(Number(v.dataset.vsThumbTime) || 0, (v.duration || 1) - .05)) } catch { } }, { once: true });
        v.addEventListener('loadeddata', reveal, { once: true }); v.addEventListener('seeked', reveal);
        v.addEventListener('error', () => v.classList.remove('is-loaded'), { once: true });
        v.preload = 'metadata'; v.src = v.dataset.vsThumbSrc;
      };
      if ('IntersectionObserver' in window) {
        thumbnailObserver = new IntersectionObserver(entries => entries.forEach(entry => { if (entry.isIntersecting) { thumbnailObserver?.unobserve(entry.target); loadFrame(entry.target) } }), { rootMargin: '100px' });
        videos.forEach(v => thumbnailObserver.observe(v));
      } else videos.forEach(loadFrame);
    }
    function usageHTML(d) {
      return '<div class="vs-usage-inline"><dl><div><dt>Input tokens</dt><dd>0</dd></div><div><dt>Output tokens</dt><dd>0</dd></div><div><dt>Calls</dt><dd>0</dd></div><div><dt>Est. cost</dt><dd>$0.00</dd></div></dl><span class="text-secondary small">Local demo · ' + d.usage + ' script runs · No Gemini charges</span></div>';
    }
    function locked() { return !!job || validation || busyMedia || saving || rawEditing }
    function hasScript(d) { return hasScriptContent(d) }
    function activeStep(d) {
      if (busyMedia) return 0;
      if (validation) return 2;
      if (job) return jobStep(job.kind) ?? draftStage(d);
      if (d.savedToGuid) return -1;
      return showLink && (validatedUrl || !d.voiceReady || d.renderReady) ? 2 : draftStage(d);
    }
    function stepButton(step,label,secondaryOnly=false) {
      return '<button type="button" class="btn btn-sm '+(secondaryOnly?'btn-outline-secondary ib-bulk-btn':'btn-primary vs-primary')+'" data-vs="navigate-step" data-step="'+step+'" '+(!accessibleSteps(current.draft,showLink,!!current.attached)[step]||locked()?'disabled':'')+'>'+esc(label)+' '+icon('arrow-right')+'</button>';
    }
    function voiceControlHTML(d) {
      const busy=locked();
      return '<div class="vs-voice-inline"><div class="vs-voice-field"><label class="ib-form-label mb-1" for="vs-voice">AI voice</label><div class="vs-voice-controls">'+menu('vs-voice','AI voice',d.voice,[['Aria','Aria · Warm & clear'],['Guy','Guy · Professional'],['Jenny','Jenny · Conversational']],busy)+'<button type="button" class="btn btn-sm btn-outline-secondary ib-bulk-btn vs-voice-sample" data-vs="voice-sample" title="Play sample" aria-label="Play sample" aria-pressed="false" '+(busy?'disabled':'')+'>'+icon('play-fill')+'</button>'+'</div></div></div>';
    }
    function saveActions(d) {
      const busy=locked(),fresh=d.savedToGuid&&current.attached,valid=!!validatedUrl&&validatedUrl===gcpUrl(d.link);
      const downloads=[];
      if(fresh&&current.attached.kind==='url')downloads.push(['download-mp4','MP4']);
      if(d.scenes.length&&scriptValid(d))downloads.push(['download-vtt','WebVTT']);
      let out=downloads.length===1?secondary(downloads[0][0],'Download '+downloads[0][1],busy,'download'):downloads.length>1?'<div class="dropdown"><button type="button" class="btn btn-sm btn-outline-secondary ib-bulk-btn" data-bs-toggle="dropdown" aria-expanded="false" '+(busy?'disabled':'')+'>'+icon('download')+' Download '+icon('chevron-down')+'</button><ul class="dropdown-menu dropdown-menu-end ib-context-menu">'+downloads.map(([act,label])=>'<li><button class="dropdown-item" type="button" data-vs="'+act+'">'+icon('download')+' '+label+'</button></li>').join('')+'</ul></div>':'';
      if(valid&&(!fresh||current.attached?.url!==validatedUrl))out=primary('attach-url','Save video',busy,'check-lg')+out;
      else if(d.demoUploadReady&&!fresh&&!showLink)out=primary('save-demo','Save video (demo)',busy,'check-lg')+out;
      
      return out;
    }
    function railButton(stage,label) {
      return '<button type="button" class="btn btn-sm btn-primary vs-primary" data-vs="navigate-rail" data-step="'+stage+'" '+(locked()?'disabled':'')+'>'+esc(label)+' '+icon('arrow-right')+'</button>';
    }
    function stageActionsHTML(d, step) {
      const busy=locked(), stage=step===0?1:selectedRail(d);
      if(rawEditing||busyMedia||validation||saving)return '';
      if(job)return '<div class="vs-job-controls">'+(job.kind==='render'?secondary('pause-job',job.paused?'Resume':'Pause'):'')+'<button type="button" class="btn btn-sm btn-outline-danger" data-vs="stop-job">Stop</button></div>';
      if(stage===0)return '';
      if(stage<=2){
        if(!d.media.length)return '';
        return primary('gen-narration',d.voiceReady?'Regenerate narration':'Generate narration',busy,'soundwave');
      }
      if(stage===3)return d.renderReady?secondary('render','Render again (demo)',busy,'arrow-repeat'):primary('render','Render MP4 (demo)',busy||!d.voiceReady,'film');
      if(stage===4)return !d.demoUploadReady&&!d.savedToGuid&&!validatedUrl&&d.renderReady&&!showLink?primary('upload','Upload to GCP (demo)',busy,'cloud-upload'):'';
      return saveActions(d);
    }
    function centerActions(d,step){
      return '<div id="'+(step!==2?'vs-narration-actions':'vs-stage-actions')+'" class="vs-center-actions">'+stageActionsHTML(d,step)+'</div>';
    }
    function studioNoticeHTML(){
      return '<div id="vs-notice" class="vs-notice vs-notice-'+esc(noticeType)+'" role="status" '+(!notice?'hidden':'')+'>'+esc(notice)+'</div>';
    }
    function studioHTML() {
      const d=current.draft, step=viewStep, source=previewSource(d);
      const empty=!d.media.length&&!showLink, editing=empty||step<=1&&d.media.length>0&&!showLink;
      const showPreview=!!source||showLink;
      const preview=showPreview?'<section class="vs-editor-section vs-preview-section"><div class="vs-preview-heading"><h3 class="ib-list-heading" id="vs-step-title" tabindex="-1">Preview</h3></div>'+(source?previewPanel(d,source):'<div class="vs-preview-placeholder">'+icon('film')+'<span>Validate a GCP video URL to preview it</span></div>')+'</section>':'';
      let center='';
      if(editing){
        const framesListed=d.scenes.length>0&&d.scenes.some(s=>clean(s.text));
        center='<section class="vs-editor-section vs-narration-section"><h3 class="ib-list-heading"'+(showPreview?'':' id="vs-step-title" tabindex="-1"')+'><span class="vs-step-badge">2</span>Narration script</h3>'+narrationHTML(d)+manualScriptHTML(d,locked())+'<div class="vs-voiceover-bar">'+aspectControlHTML(d)+centerActions(d,step)+'</div></section>'+
          (framesListed?'<section class="vs-editor-section vs-scene-section"><div id="vs-script-content">'+narrationBodyHTML(d)+'</div></section>':'');
      }else if(step===2){
        center=(!showLink&&d.media.length?'<div class="vs-narration-summary"><h3 class="ib-list-heading"><span class="vs-step-badge">2</span>Narration script</h3><span class="small text-secondary">'+esc(d.audioAvailable?'Original audio · '+d.voice:'AI · '+d.voice)+'</span><button type="button" class="btn btn-sm btn-outline-secondary ib-bulk-btn" data-vs="navigate-rail" data-step="1" '+(locked()?'disabled':'')+'>'+icon('pencil')+' Edit</button></div>':'')+
          '<section class="vs-editor-section"><h3 class="ib-list-heading"><span class="vs-step-badge">'+(selectedRail(d)+1)+'</span>'+esc(['Visual source','Narration script','Timed voiceover','Render MP4','Upload to GCP','Save video'][selectedRail(d)])+'</h3>'+(selectedRail(d)===4?centerActions(d,step)+previewSaveHTML(d):previewSaveHTML(d)+centerActions(d,step))+'</section>';
      }else center=step===0?'<div class="vs-stage-guidance small text-secondary"'+(showPreview?'':' id="vs-step-title" tabindex="-1"')+'>'+esc(nextTaskLabel(d,step))+'</div>':'';
      return '<aside class="vs-library-pane" aria-labelledby="vs-source-title" data-vs-drop>'+mediaHTML(d)+preview+'</aside><main class="vs-step-pane vs-editor-pane" id="vs-stage-content" tabindex="-1"><div class="vs-step-body">'+studioNoticeHTML()+center+'</div></main>';
    }
    function nextTaskLabel(d, stage) {
      if(busyMedia&&stage===0)return 'Preparing media files…';
      if(validation&&stage===4)return 'Validating Cloud Storage video…';
      if(lastOperation?.rail===stage&&lastOperation.state)return lastOperation.state+' — retry when ready';
      switch(stage){
        case 0:return d.media.length?'Arrange or trim media, then open Narration script.':'Add images or videos to begin.';
        case 1:return d.voiceReady?'Review the generated narration or continue to render.':clean(d.manualScript)?'Generate narration from your script.':'Write a script or leave it blank to generate narration from the GUID content.';
        case 2:return d.voiceReady?'Review the preview before rendering.':d.scenes.some(s=>clean(s.text).split(/\s+/).length>Math.max(1,(s.end-s.start)*3.4))?'Some narration may exceed its scene duration. Review timing before generating voiceover.':originalAudioOnly(d)?'Review the transcript and prepare original audio.':'Review narration and generate timed voiceover.';
        case 3:return d.renderReady?'Demo render complete. Upload to GCP next.':'Preview video and audio before rendering (demo).';
        case 4:return validatedUrl||d.demoUploadReady||d.savedToGuid?'Video ready to save.':showLink?'Paste a Cloud Storage MP4 URL and validate.':'Upload the demo or validate an existing MP4 URL.';
        case 5:return d.savedToGuid?'Video saved to this GUID.':'Save the video and transcript to this GUID.';
      }
      return '';
    }
    function railStages(d) {
      const script=scriptValid(d),uploaded=!!d.demoUploadReady||!!(validatedUrl&&validatedUrl===gcpUrl(d.link))||!!d.savedToGuid;
      return [
        ['Visual source',0,!!d.media.length,true,d.media.length?d.media.length+' file'+(d.media.length===1?'':'s')+' added':'Add media'],
        ['Narration script',1,script,!!d.media.length,script?d.scenes.length+' scenes':'Write or generate narration'],
        ['Timed voiceover',1,!!d.voiceReady,script,'Review narration and generate voiceover'],
        ['Render MP4',2,!!d.renderReady,!!d.voiceReady,'Preview and render'],
        ['Upload to GCP',2,uploaded,!!d.renderReady||showLink||!!d.savedToGuid,'Upload or validate a GCP URL'],
        ['Save video',2,!!d.savedToGuid,uploaded,'Attach video to this GUID']
      ];
    }
    function selectedRail(d){
      if(saving)return 5;
      if(busyMedia)return 0;
      if(job)return {narration:1,script:1,voice:2,render:3,upload:4}[job.kind];
      if(validation)return 4;
      if(railFocus!==null && railStages(d)[railFocus][1]===viewStep && railStages(d)[railFocus][3])return railFocus;
      if(viewStep===0)return 0;
      if(viewStep===1)return scriptValid(d)?2:1;
      return d.savedToGuid||d.demoUploadReady||validatedUrl?5:showLink||d.renderReady?4:3;
    }
    const jobRail=kind=>({narration:1,script:1,voice:2,render:3,upload:4})[kind];
    function railState(d,i,stage=railStages(d)[i]){
      if(job&&jobRail(job.kind)===i)return job.paused?'Paused':'Running';
      if((busyMedia&&i===0)||(validation&&i===4)||(saving&&i===5))return 'Running';
      if(lastOperation?.rail===i)return lastOperation.state;
      if(stage[2])return 'Completed';
      if(i<4&&(showLink||d.savedToGuid&&current.attached?.kind==='url'))return 'Skipped';
      return stage[3]?'Ready':'Pending';
    }
    function workflowHint(d,i,state){
      if(state==='Skipped')return 'Not required for an existing video URL.';
      if(state==='Failed'||state==='Stopped')return 'Retry this step when ready.';
      if(state==='Pending')return ['Add media first.','Add media first.','Complete narration first.','Generate timed voiceover first.','Render MP4 or use GCP URL.','Upload or validate a video first.'][i];
      if(state==='Running'||state==='Paused')return '';
      return nextTaskLabel(d,i);
    }
    function workflowTasks(d,i) {
      if(job&&jobRail(job.kind)===i)return job.steps;
      if(lastOperation?.rail===i&&lastOperation.tasks)return lastOperation.tasks;
      return [
        ['Add clips or images','Review media sequence','Trim video (optional)'],
        ['Review settings and script','Create script when blank','Map narration to scenes','Check script'],
        d.audioAvailable?['Preparing source audio','Checking narration timing','Syncing audio with video']:['Preparing narration timing','Generating AI voice','Syncing audio with video'],
        ['Preparing video & audio tracks','Preparing renderer','Rendering MP4','Checking playback'],
        showLink||current.attached?.kind==='url'?['Validate Cloud Storage URL']:['Preparing upload','Simulating cloud upload','Checking attachment'],
        ['Attach video to GUID']
      ][i];
    }
    function workflowProgress(d) {
      const statuses=railStages(d).map((stage,i)=>railState(d,i,stage));
      const completed=statuses.filter(state=>state==='Completed').length;
      const skipped=statuses.filter(state=>state==='Skipped').length;
      const resolved=completed+skipped;
      return {statuses,completed,skipped,resolved,percent:Math.round(resolved*100/statuses.length)};
    }
    function workflowNextTip(d) {
      const stages=railStages(d), progress=workflowProgress(d);
      let index=progress.statuses.findIndex(state=>state==='Failed'||state==='Stopped');
      if(index>=0)return 'Retry '+stages[index][0].toLowerCase()+' when ready.';
      index=progress.statuses.findIndex(state=>state==='Running'||state==='Paused');
      if(index>=0){
        const tasks=workflowTasks(d,index), part=job&&jobRail(job.kind)===index?Math.min(tasks.length-1,Math.floor(job.progress*tasks.length/100)):0;
        return (progress.statuses[index]==='Paused'?'Resume ':'Working on ')+String(tasks[part]||stages[index][0]).toLowerCase()+'.';
      }
      index=progress.statuses.findIndex(state=>state!=='Completed'&&state!=='Skipped');
      if(index<0)return 'All workflow steps are complete.';
      return workflowHint(d,index,progress.statuses[index])||nextTaskLabel(d,index);
    }
    function workflowRunProgressHTML(i,state) {
      const ownJob=job&&jobRail(job.kind)===i;
      if(ownJob)return '<div class="vs-right-job"><div class="vs-job-summary"><span id="vs-job-title" class="small fw-semibold"></span><span id="vs-job-percent" class="small fw-semibold"></span></div><div class="ib-step-progress" id="vs-job-track" role="progressbar" aria-label="Current task progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><div id="vs-job-bar" class="ib-step-progress-bar"></div></div><span class="small text-secondary" id="vs-job-eta"></span><span id="vs-job-sub" class="visually-hidden"></span></div>';
      const running=(busyMedia&&i===0)||(validation&&i===4)||(saving&&i===5);
      if(!running)return '';
      const label=saving?'Saving video…':busyMedia?'Preparing media…':'Validating URL…';
      return '<div class="vs-right-job"><span class="small fw-semibold">'+label+'</span><div class="ib-step-progress vs-indeterminate" role="progressbar" aria-label="'+esc(label)+'"><div class="ib-step-progress-bar"></div></div></div>';
    }
    function workflowDetailsHTML(d,i=selectedRail(d)) {
      const stage=railStages(d)[i], state=railState(d,i,stage), tasks=workflowTasks(d,i), ownJob=job&&jobRail(job.kind)===i;
      const part=ownJob?Math.min(tasks.length-1,Math.floor(job.progress*tasks.length/100)):lastOperation?.rail===i?lastOperation.part:-1;
      const trimmed=d.media.some(m=>m.type==='video'&&(m.start>0||m.end<m.duration||m.cuts?.length));
      const taskState=n=>{
        if(state==='Skipped')return 'Skipped';
        if(ownJob||part>=0)return n<part?'Completed':n===part?state:'Pending';
        if(i===0)return n===0?(busyMedia?'Running':d.media.length?'Completed':'Pending'):n===1?(d.media.length?'Review':'Pending'):trimmed?'Completed':'Optional';
        if(state==='Completed')return 'Completed';
        if(state==='Running'&&n===0)return 'Running';
        if(i===1&&hasScript(d)&&!d.scriptNeedsRefresh&&n<tasks.length-1)return 'Completed';
        return 'Pending';
      };
      const hint=workflowHint(d,i,state);
      return workflowRunProgressHTML(i,state)+(hint?'<div class="vs-step-hint">'+esc(hint)+'</div>':'')+'<ol class="vs-drawer-tasks">'+tasks.map((task,n)=>{
        const status=taskState(n),cls=status==='Completed'?'is-done':status==='Running'||status==='Paused'?'is-current':status==='Failed'?'text-danger':'';
        return '<li class="'+cls+'">'+icon(status==='Completed'?'check-lg':status==='Running'||status==='Paused'?'record-circle':status==='Failed'?'exclamation-circle':'circle')+'<span class="vs-task-label">'+esc(task)+'</span><small class="vs-task-state">'+esc(status)+'</small></li>';
      }).join('')+'</ol>';
    }
    function workflowList(d) {
      const selected=selectedRail(d), stages=railStages(d);
      return '<ol class="nav ib-scope-nav vs-right-steps" aria-label="Video creation steps">'+stages.map(([label,group,done,enabled,hint],i)=>{
        const active=i===selected, open=expandedRails.has(i), status=railState(d,i,stages[i]);
        const numCls=status==='Completed'?' is-done':status==='Failed'||status==='Stopped'?' is-failed':'';
        const stateClass='is-'+status.toLowerCase().replace(/[^a-z]+/g,'-');
        return '<li class="vs-right-step '+stateClass+'"><div class="vs-workflow-row-control"><button type="button" class="nav-link '+(active?'active':'')+'" data-vs="navigate-rail" data-step="'+i+'" '+(active?'aria-current="step" ':'')+'aria-label="'+esc(label+' — '+status)+'"><span class="vs-step-number'+numCls+'" aria-hidden="true">'+(i+1)+'</span><span class="vs-step-copy"><span class="vs-step-name">'+esc(label)+'</span><small class="vs-step-state">'+esc(status)+'</small></span></button><button type="button" class="btn btn-sm ib-icon-btn text-secondary vs-step-toggle" data-vs="workflow-toggle" data-step="'+i+'" aria-label="'+(open?'Collapse ':'Expand ')+esc(label)+'" aria-expanded="'+open+'" aria-controls="vs-progress-drawer-'+i+'" title="'+(open?'Collapse':'Expand')+' breakdown">'+icon(open?'chevron-up':'chevron-down')+'</button></div><div id="vs-progress-drawer-'+i+'" class="vs-progress-drawer" '+(open?'':'hidden')+'>'+ (open?workflowDetailsHTML(d,i):'')+'</div></li>';
      }).join('')+'</ol>';
    }
    function workflowHTML(d) {
      const all=expandedRails.size===6, progress=workflowProgress(d);
      const summary=progress.skipped?progress.completed+' complete · '+progress.skipped+' skipped':progress.completed+' of 6 steps complete';
      return '<div class="vs-workflow-heading"><h3 class="ib-list-heading">Workflow</h3><button type="button" class="btn btn-sm btn-link vs-details-btn" data-vs="workflow-details" aria-expanded="'+all+'">'+(all?'Collapse all':'Expand all')+'</button></div><div class="vs-workflow-overview"><div class="vs-overall-summary"><span>'+esc(summary)+'</span><strong>'+progress.percent+'%</strong></div><div class="ib-step-progress vs-overall-track vs-progress-'+progress.resolved+'" role="progressbar" aria-label="Overall workflow progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+progress.percent+'"><div class="ib-step-progress-bar"></div></div></div><div class="vs-next-tip" role="status"><span class="vs-next-label">Next</span><span>'+esc(workflowNextTip(d))+'</span></div>'+workflowList(d)+'<details id="vs-usage-details" class="vs-prompt" '+(usageOpen?'open':'')+'><summary>Gemini usage</summary>'+usageHTML(d)+'</details>';
    }
    function renderWorkflow() {
      const panel=$('vs-workflow-section');
      if(screen!=='studio'||!current){panel.innerHTML='';return}
      const selected=selectedRail(current.draft);
      if(lastRailRendered!==selected){expandedRails.add(selected);lastRailRendered=selected;}
      const scroll=panel.scrollTop;panel.innerHTML=workflowHTML(current.draft);panel.scrollTop=scroll;
      if(job)updateJob();
    }
    function navigateStep(step) {
      if(!Number.isInteger(step)||step<0||step>2||locked()||!accessibleSteps(current.draft,showLink,!!current.attached)[step])return;
      if(viewStep===step){renderWorkflow();return;}
      viewStep=step;railFocus=null;notice='';render();$('vs-modal-body').scrollTop=0;$('vs-step-title')?.focus({preventScroll:true});
    }
    function mediaHTML(d) {
      const selected=d.media.find(m=>m.id===selectedMedia)||d.media[0];
      if(selected)selectedMedia=selected.id;
      const disabled=locked();
      const multiple=d.media.length>1;
      const existingKind=d.media[0]?.type||'', accept=existingKind==='video'?'video/*':existingKind==='image'?'image/*':'video/*,image/*', pickerLabel=existingKind==='video'?'Select videos':existingKind==='image'?'Select images':'Select videos or images';
      const upload='<h3 class="ib-list-heading" id="vs-source-title"><span class="vs-step-badge">1</span>Visual source</h3><div class="vs-media-upload"><label class="visually-hidden" for="vs-file">'+pickerLabel+'</label><input type="file" id="vs-file" class="form-control form-control-sm ib-form-control" accept="'+accept+'" multiple aria-describedby="vs-media-limits" '+(disabled?'disabled':'')+'><div id="vs-media-limits" class="small text-secondary vs-media-limits">Up to 100 MB · 30 min per video</div></div>';
      if(!d.media.length)return upload+'<div class="vs-library-empty">No media added yet.</div>';
      const rows=d.media.map((m,i)=>{
        const src=urlFor(m.blob), id=esc(m.id);
        const item=(act,label,symbol,extra='',cls='')=>'<li><button type="button" class="dropdown-item '+(cls||'')+'" data-vs="'+act+'" data-id="'+id+'"'+(disabled?' disabled':'')+(extra?' '+extra:'')+'>'+icon(symbol)+' '+label+'</button></li>';
        return '<div class="vs-media-row '+(selectedMedia===m.id?'active':'')+'" data-media-id="'+id+'" draggable="'+(multiple&&!disabled)+'">'+
          '<button type="button" class="vs-media-select" data-vs="select-media" data-id="'+id+'" aria-pressed="'+(selectedMedia===m.id)+'" '+(disabled?'disabled':'')+'>'+
            (multiple?'<span class="vs-grip">'+icon('grip-vertical')+'</span>':'')+
            '<span class="vs-media-thumb">'+(m.type==='image'?'<img src="'+esc(src)+'" alt="">':'<video muted playsinline preload="metadata" data-vs-frame-time="'+Math.min(m.duration-.01,keptRanges(m)[0]?.start||0)+'" src="'+esc(src)+'" aria-hidden="true"></video>')+'</span>'+
            '<span class="vs-media-label"><span class="text-truncate" title="'+esc(m.name)+'">'+esc(m.name)+'</span><small class="text-secondary">'+esc(fileMeta(m))+'</small></span>'+
          '</button>'+
          '<div class="vs-media-actions">'+
            '<div class="dropdown"><button class="btn btn-sm btn-link p-1 ib-row-menu-trigger" type="button" data-bs-toggle="dropdown" aria-expanded="false" aria-label="Actions for '+esc(m.name)+'" '+(disabled?'disabled':'')+'>'+icon('three-dots-vertical')+'</button><ul class="dropdown-menu dropdown-menu-end ib-context-menu">'+
              (m.type==='video'?item('open-trim','Trim video','scissors'):'')+
              (multiple?item('move-up','Move up','arrow-up',i===0?'disabled':'')+item('move-down','Move down','arrow-down',i===d.media.length-1?'disabled':''):'')+
              ((m.type==='video'||multiple)?'<li><hr class="dropdown-divider"></li>':'')+
              item('delete-media','Remove','trash','','text-danger')+
            '</ul></div>'+
          '</div>'+
        '</div>'
      }).join('');
      return upload+'<div class="vs-media-group"><div class="vs-media-heading"><h4 class="ib-eyebrow mb-0">Media ('+d.media.length+')</h4></div><div class="vs-media-list">'+rows+'</div></div>';
    }
    function focusMediaMenu(id){
      requestAnimationFrame(()=>host.querySelector('[data-media-id="'+CSS.escape(id)+'"] .dropdown > .ib-row-menu-trigger')?.focus({preventScroll:true}));
    }
    function sceneListHTML(d){
      if(!d.scenes.length||!d.scenes.some(s=>clean(s.text)))return '';
      if(!d.scenes.some(s=>s.id===scenePreviewId))scenePreviewId=d.scenes[0].id;
      return '<div class="vs-library-scenes"><h3 class="ib-list-heading">Scenes <span class="text-secondary fw-normal">('+d.scenes.length+')</span></h3><div class="vs-scene-list">'+d.scenes.map((s,i)=>'<button type="button" class="vs-scene-select '+(s.id===scenePreviewId?'is-selected':'')+'" data-scene="'+i+'" data-vs="preview-scene" data-id="'+esc(s.id)+'" aria-pressed="'+(s.id===scenePreviewId)+'" '+(locked()?'disabled':'')+'><span class="vs-scene-thumbnail vs-crop-frame" style="--vs-frame-ratio:'+VideoCropEditor.ratio(d.aspect)+'" data-crop-scene="'+esc(s.id)+'">'+sceneThumbnail(d,s)+'</span><span class="vs-scene-select-label"><span>Scene '+(i+1)+'</span><small class="text-secondary">'+sceneClock(s.start)+' – '+sceneClock(s.end)+'</small></span></button>').join('')+'</div></div>';
    }
    const stamp = t => { const ms = Math.max(0, Math.round(t * 1000)); return [Math.floor(ms / 3600000), Math.floor(ms / 60000) % 60, Math.floor(ms / 1000) % 60].map(n => String(n).padStart(2, '0')).join(':') + '.' + String(ms % 1000).padStart(3, '0') };
    const sceneClock = clock;
    const scriptText = d => d.scenes.map((s, i) => (i + 1) + '\n' + stamp(s.start) + ' --> ' + stamp(s.end) + '\n' + s.text).join('\n\n');
    function sceneThumbnail(d, s) {
      const m = d.media?.find(a => a.id === s.assetId);
      if (s.assetId === 'title') return '<div class="vs-scene-title-thumb">' + esc(d.title) + '</div>';
      if (!m) return '<span class="text-secondary">' + icon('film') + '</span>';
      if (m.type === 'image') return '<img src="' + esc(urlFor(m.blob)) + '" alt="">';
      const time = Math.max(m.start, Math.min(m.end - .03, s.sourceStart ?? m.start));
      return '<video muted playsinline preload="metadata" data-vs-frame-time="' + time + '" src="' + esc(urlFor(m.blob)) + '" aria-hidden="true"></video>';
    }
    function initFramePreviews() {
      if(screen==='studio'&&current)host.querySelectorAll('[data-crop-scene]').forEach(frame=>{const s=current.draft.scenes.find(v=>v.id===frame.dataset.cropScene),m=current.draft.media.find(v=>v.id===s?.assetId);if(s&&m)VideoCropEditor.apply(frame.querySelector('video,img'),current.draft.aspect,s.crop,m.width/m.height)});
      host.querySelectorAll('video[data-vs-frame-time]').forEach(v => { const seek = () => { try { v.currentTime = Number(v.dataset.vsFrameTime) } catch { } }; if (v.readyState >= 1) seek(); else v.addEventListener('loadedmetadata', seek, { once: true }); if(v.dataset.vsSceneEnd){ const start=Number(v.dataset.vsFrameTime),end=Number(v.dataset.vsSceneEnd); v.addEventListener('play',()=>{if(v.currentTime<start||v.currentTime>=end-.025)v.currentTime=start;player?.pause();sourcePlayer?.pause()});v.addEventListener('timeupdate',()=>{if(!v.paused&&v.currentTime>=end-.025){v.pause();v.currentTime=end}}); v.addEventListener('seeking',()=>{if(v.currentTime<start||v.currentTime>end+.01)v.currentTime=Math.max(start,Math.min(end,v.currentTime))}) } }) }
    function sceneHTML(d, editable) {
      if(!d.scenes.length)return '';
      const disabled=locked();return '<div class="vs-scene-list-heading"><h3 class="ib-list-heading">Scenes <span class="fw-normal text-secondary">('+d.scenes.length+')</span></h3>'+secondary('edit-raw','Edit as text',disabled,'file-earmark-text')+'</div><div class="vs-narration-scenes">'+d.scenes.map((s,i)=>{const media=d.media.find(m=>m.id===s.assetId);
      const time=sceneClock(s.start)+' – '+sceneClock(s.end),tooLong=clean(s.text)&&clean(s.text).split(/\s+/).length>Math.max(1,(s.end-s.start)*3.4);
      const menuItems=[['scene-up','arrow-up','Move scene up',i===0],['scene-down','arrow-down','Move scene down',i===d.scenes.length-1],['scene-delete','trash','Delete scene',d.scenes.length===1]];
      return '<div class="vs-scenes vs-selected-scene '+(s.id===scenePreviewId?'is-selected':'')+'" data-scene="'+i+'"><div class="vs-scene-heading"><span class="fw-semibold">Scene '+(i+1)+'</span><div class="vs-scene-tools"><button type="button" class="btn btn-sm btn-link text-secondary p-0 text-decoration-none" data-vs="scene-timing" data-id="'+esc(s.id)+'" '+(disabled?'disabled':'')+'>'+esc(time)+' '+icon('pencil')+'</button>'+(media?'<button type="button" class="btn btn-sm btn-outline-secondary ib-bulk-btn" data-vs="crop-scene" data-id="'+esc(s.id)+'" '+(disabled?'disabled':'')+'>'+icon('crop')+' Crop</button>':'')+(d.scenes.length>1?'<div class="dropdown"><button type="button" class="btn btn-sm btn-link ib-row-menu-trigger" data-bs-toggle="dropdown" aria-expanded="false" aria-label="Scene actions" '+(disabled?'disabled':'')+'>'+icon('three-dots-vertical')+'</button><ul class="dropdown-menu dropdown-menu-end ib-context-menu">'+menuItems.map(([action,ico,label,dis])=>(action==='scene-delete'?'<li><hr class="dropdown-divider"></li>':'')+'<li><button type="button" class="dropdown-item '+(action==='scene-delete'?'text-danger':'')+'" data-vs="'+action+'" data-id="'+esc(s.id)+'" '+(dis||disabled?'disabled':'')+'>'+icon(ico)+' '+label+'</button></li>').join('')+'</ul></div>':'')+'</div></div>'+(sceneTimingId===s.id?'<div class="vs-scene-time-edit"><label class="ib-form-label" for="vs-scene-duration-'+i+'">Duration (s)</label><input id="vs-scene-duration-'+i+'" type="number" min=".1" max="1800" step=".1" class="form-control form-control-sm ib-form-control" data-scene-duration="'+i+'" value="'+Number((s.end-s.start).toFixed(2))+'">'+secondary('cancel-scene-time','Cancel',disabled)+primary('apply-scene-time','Apply',disabled)+'</div>':'')+'<div class="vs-scene-editor-grid"><button type="button" class="vs-scene-select '+(s.id===scenePreviewId?'is-selected':'')+'" data-vs="preview-scene" data-id="'+esc(s.id)+'" aria-label="Preview scene '+(i+1)+'" aria-pressed="'+(s.id===scenePreviewId)+'" '+(disabled?'disabled':'')+'><span class="vs-scene-thumbnail vs-crop-frame" style="--vs-frame-ratio:'+VideoCropEditor.ratio(d.aspect)+'" data-crop-scene="'+esc(s.id)+'">'+sceneThumbnail(d,s)+'</span><span class="vs-scene-play-icon" aria-hidden="true">'+icon('play-fill')+'</span></button><div class="vs-scene-editor-text"><label class="visually-hidden" for="vs-scene-'+i+'">Narration for scene '+(i+1)+'</label><textarea id="vs-scene-'+i+'" data-scene-input="'+i+'" class="form-control form-control-sm ib-form-control" rows="3" placeholder="Write narration for this scene" '+(disabled?'disabled':'')+'>'+esc(s.text)+'</textarea><div class="small text-secondary text-truncate mt-1" title="'+esc(s.assetId==='title'?'Title slide':media?.name||'Scene')+'">'+esc(s.assetId==='title'?'Title slide':media?.name||'Scene')+'</div>'+(s.needsReview||tooLong?'<div class="small text-warning-emphasis vs-scene-warning">'+icon('exclamation-triangle')+' '+(s.needsReview?'Review updated timing. ':'')+(tooLong?'Narration may exceed duration.':'')+'</div>':'')+'</div></div></div>';}).join('')+'</div>';
    }
    function narrationActions(d) {
      if (rawEditing) return '';
      return primary('gen-narration',d.voiceReady?'Regenerate narration':'Generate narration',locked()||!d.media.length,'soundwave')+(d.voiceReady?stepButton(2,'Next: Render & save'): '');
    }
    function manualScriptHTML(d, disabled) {
      const text = d.manualScript ?? '';
      return '<div class="vs-script-input"><div class="d-flex justify-content-between align-items-center mb-1"><label class="ib-form-label mb-0" for="vs-narration-script">Narration script</label><span class="small text-secondary" id="vs-manual-count">' + (clean(text) ? clean(text).split(/\s+/).length + ' words' : '0 words') + '</span></div><textarea id="vs-narration-script" class="form-control form-control-sm ib-form-control" rows="7" placeholder="Write or paste a script, or leave blank to generate it from the video prompt." ' + (disabled ? 'disabled' : '') + '>' + esc(text) + '</textarea><div class="small text-secondary mt-1">Your text is preserved. If left blank, narration is created from the GUID content and video prompt.</div></div>';
    }
    function aspectControlHTML(d){
      return '<div class="vs-aspect-inline"><label class="ib-form-label mb-0" for="vs-aspect">Aspect ratio</label>'+menu('vs-aspect','Aspect ratio',VideoCropEditor.ASPECT(d.aspect),VideoCropEditor.ASPECTS.map(a=>[a,a]),locked())+'</div>';
    }
    function narrationHTML(d) {
      const hasVideo=d.media.some(m=>m.type==='video'), hasAudio=d.media.some(m=>m.type==='video'&&m.hasAudio!==false), disabled=locked();
      const options='<div class="vs-config-options vs-config-wide">'+(hasAudio?checkbox('vs-audio-available','Audio already available',d.audioAvailable,disabled):'')+(hasVideo?checkbox('vs-trim','Smart trim',d.trim,disabled):'')+(hasVideo?checkbox('vs-title-slide','Start the video with a title slide and narration',d.titleSlide,disabled):'')+'</div>';
      const audioHint=hasAudio&&d.audioAvailable?'<div class="small text-secondary vs-config-wide">The existing video audio will be preserved. The selected AI voice is used for the title slide or generated sections.</div>':'';
      const trimHint=hasVideo&&d.trim?'<div class="small text-secondary vs-config-wide">Automatic Smart trim requires the media service.</div>':'';
      const title=d.titleSlide?'<div class="vs-config-wide">'+field('vs-title','Video title',d.title,disabled?'disabled':'')+'</div>':'';
      const prompt='<div class="vs-config-wide"><div class="d-flex justify-content-between align-items-center mb-1"><label class="ib-form-label mb-0" for="vs-prompt">Video prompt</label><button type="button" class="btn btn-link btn-sm p-0" data-vs="reset-prompt" '+(disabled?'disabled':'')+'>Reset to default</button></div><textarea id="vs-prompt" class="form-control form-control-sm ib-form-control" rows="3" '+(disabled?'disabled':'')+'>'+esc(d.prompt)+'</textarea><div class="small text-secondary mt-1">Pre-filled from this GUID. Edit it to guide generated narration.</div></div>';
      return '<div class="vs-config-form"><div class="vs-config-fields">'+options+audioHint+trimHint+title+prompt+voiceControlHTML(d)+'</div></div>';
    }
    function narrationBodyHTML(d){
      if(rawEditing)return '<div class="vs-raw"><label class="ib-form-label" for="vs-raw">Timestamped narration</label><textarea id="vs-raw" class="form-control form-control-sm ib-form-control font-monospace" rows="9">'+esc(rawText)+'</textarea><div class="small text-secondary mt-1">Edit narration or timestamps. Keep scene numbers and continuous timing from zero.</div><div class="text-danger small mt-1" id="vs-raw-error" role="alert"></div><div class="vs-center-actions">'+secondary('cancel-raw','Cancel')+primary('apply-raw','Apply')+'</div></div>';
      const editable=d.scenes.length&&d.scenes.some(s=>clean(s.text));
      return editable?'<div id="vs-manual-mapping">'+sceneHTML(d,true)+'</div>':'<div id="vs-manual-mapping"></div>';
    }
    function timingWarning(d,review=false) { const count = d.scenes.filter(s => clean(s.text) && clean(s.text).split(/\s+/).length > Math.max(1, (s.end - s.start) * 3.4)).length; return count ? '<div class="vs-timing-warning small text-warning-emphasis">'+icon('exclamation-triangle')+' '+count+' scene'+(count===1?'':'s')+' may need more time. '+(review?'<button class="btn btn-sm btn-link p-0" data-vs="navigate-step" data-step="1" '+(locked()?'disabled':'')+'>Review scene timing</button>':'Shorten narration or adjust scene duration.')+'</div>':'' }
    function previewSource(d) {
      if(showLink&&validatedUrl&&!d.savedToGuid)return {kind:'url',url:validatedUrl};
      if(showLink&&!validatedUrl)return current.attached?.kind==='url'&&d.savedToGuid?current.attached:null;
      if(d.savedToGuid&&current.attached?.kind==='url'&&viewStep===2)return current.attached;
      if(d.media.length&&!showLink)return d;
      return current.attached||null;
    }
    function mountStudioPlayer(){
      const source=previewSource(current.draft);
      if($('vs-player')&&source){
        makePlayer(source,'vs-player',source.voiceReady||source.kind==='demo'||source.kind==='url');
        const t=pendingSeek!==null?pendingSeek:playbackPosition;
        pendingSeek=null;
        if(t>0)player?.seek(t);
      }
    }
    function previewPanel(d,source){
      const frame=(inner,cls='')=>'<div class="vs-preview-block"><div class="vs-preview-frame '+cls+'">'+inner+'</div></div>';
      const video=(src,label,attrs)=>'<div class="vs-preview-video-frame"><video playsinline preload="metadata" '+attrs+' aria-label="'+esc(label)+'" src="'+esc(src)+'"></video><div class="vs-preview-controls"><button type="button" class="vs-preview-control" data-preview="play" aria-label="Play" title="Play">'+icon('play-fill')+'</button><span class="vs-preview-time" data-preview="time">0:00 / 0:00</span><input type="range" class="vs-preview-seek" data-preview="seek" min="0" max="0" step="0.01" value="0" aria-label="Seek preview"><button type="button" class="vs-preview-control" data-preview="mute" aria-label="Mute" aria-pressed="false" title="Mute">'+icon('volume-up')+'</button><button type="button" class="vs-preview-control" data-preview="fullscreen" aria-label="Fullscreen" title="Fullscreen">'+icon('arrows-fullscreen')+'</button></div></div>';
      if(source.kind==='url')return frame(video(source.url,'Source video preview',''));
      if(source!==d)return frame(icon('film'),'vs-preview-empty');
      const m=d.media.find(a=>a.id===selectedMedia)||d.media[0];
      if(!m)return frame(icon('film'),'vs-preview-empty');
      if(m.type==='image')return frame('<img src="'+esc(urlFor(m.blob))+'" alt="Preview of '+esc(m.name)+'">');
      const t=Math.max(m.start||0,Math.min((m.end||m.duration||0)-.03,keptRanges(m)[0]?.start||0));
      return frame(video(urlFor(m.blob),'Preview of '+m.name,'data-vs-frame-time="'+t+'"'));
    }
    function initPreviewPlayer(){
      const frame=host.querySelector('.vs-preview-video-frame'); if(!frame)return;
      const video=frame.querySelector('video'), play=frame.querySelector('[data-preview="play"]'), seek=frame.querySelector('[data-preview="seek"]'), time=frame.querySelector('[data-preview="time"]'), mute=frame.querySelector('[data-preview="mute"]'), full=frame.querySelector('[data-preview="fullscreen"]');
      if(!video||!play||!seek||!time||!mute||!full)return;
      const total=()=>Number.isFinite(video.duration)?video.duration:0;
      const short=t=>{const s=Math.max(0,Math.floor(t||0));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')};
      let seeking=false;
      const sync=()=>{
        const dur=total(); if(dur>0){seek.max=String(dur); if(!seeking)seek.value=String(Math.min(dur,video.currentTime||0))}
        time.textContent=short(seeking?Number(seek.value):video.currentTime)+' / '+short(seeking?Number(seek.max):dur);
        play.innerHTML=icon(video.paused?'play-fill':'pause-fill'); const playLabel=video.paused?'Play':'Pause'; play.setAttribute('aria-label',playLabel); play.title=playLabel;
        mute.innerHTML=icon(video.muted?'volume-mute':'volume-up'); const muteLabel=video.muted?'Unmute':'Mute'; mute.setAttribute('aria-label',muteLabel); mute.title=muteLabel; mute.setAttribute('aria-pressed',String(video.muted));
      };
      play.onclick=()=>{ if(video.paused){ if(video.ended||video.currentTime>=total()-.02)video.currentTime=0; video.play().catch(()=>{}) } else video.pause() };
      seek.oninput=()=>{ seeking=true; sync() };
      seek.onchange=()=>{ seeking=false; if(total()>0)video.currentTime=Math.min(total(),Number(seek.value)); sync() };
      mute.onclick=()=>{ video.muted=!video.muted; sync() };
      full.onclick=()=>{ if(document.fullscreenElement)document.exitFullscreen?.().catch(()=>{}); else (video.requestFullscreen?.()||frame.requestFullscreen?.())?.catch?.(()=>{}) };
      video.addEventListener('loadedmetadata',sync); video.addEventListener('durationchange',sync); video.addEventListener('timeupdate',sync); video.addEventListener('play',sync); video.addEventListener('pause',sync); video.addEventListener('ended',sync); video.addEventListener('volumechange',sync); video.addEventListener('error',()=>{play.disabled=true;time.textContent='Unavailable'});
      sync();
    }
    function previewSaveHTML(d) {
      const busy=locked(),fresh=d.savedToGuid&&current.attached,valid=!!validatedUrl&&validatedUrl===gcpUrl(d.link),stage=selectedRail(d);
      if(stage===3)return timingWarning(d,true)+'<div class="small text-secondary">Review the preview before rendering. MP4 rendering requires the media service; this is a demo.</div>';
      if(stage===5){
        const url=valid?validatedUrl:fresh&&current.attached.kind==='url'?current.attached.url:'';
        return (fresh?'<div class="small text-success">'+icon('check-circle')+' Video saved to GUID</div>':'<div class="small text-secondary">Ready to attach to this GUID.</div>')+
          (url?'<div class="vs-saved-url"><span class="small text-secondary text-break">'+esc(url)+'</span><button type="button" class="btn btn-sm btn-outline-secondary ib-bulk-btn" data-vs="navigate-rail" data-step="4" '+(busy?'disabled':'')+'>Edit URL</button></div>':'');
      }
      const existingURL=fresh&&current.attached?.kind==='url'&&gcpUrl(d.link)===current.attached.url;
      const uploadAvailable=d.renderReady&&!showLink&&!d.demoUploadReady&&!d.savedToGuid&&!valid;
      return (d.demoUploadReady&&!showLink?'<div class="small text-success">'+icon('check-circle')+' Demo upload completed</div>':'')+
        '<div class="vs-gcp-form"><label class="ib-form-label mb-0" for="vs-url">'+(uploadAvailable?'Or use an existing GCP video URL':'GCP video URL')+'</label><div class="vs-url-row"><input id="vs-url" type="url" class="form-control form-control-sm ib-form-control" value="'+esc(d.link)+'" placeholder="https://storage.googleapis.com/bucket/video.mp4" '+(busy?'disabled':'')+'>'+(!uploadAvailable&&!valid&&!existingURL?primary:secondary)('validate-url',validation?'Validating…':'Validate',busy||!gcpUrl(d.link))+'</div><div class="small text-secondary">Use a playable Cloud Storage MP4 URL for player and transcript integration.</div>'+(linkError?'<div class="small text-danger" role="alert">'+esc(linkError)+'</div>':'')+(valid||existingURL?'<div class="small text-success">'+icon('check-circle')+' '+(valid?'URL validated':'Saved URL')+'</div>':'')+'</div>';
    }
    // Update the downstream panels without replacing a textarea while the user types.
    function refreshAfterEdit() {
      renderModalHeader();renderWorkflow();
      if($('vs-narration-actions'))$('vs-narration-actions').innerHTML=stageActionsHTML(d,viewStep);else if($('vs-stage-actions'))$('vs-stage-actions').innerHTML=stageActionsHTML(d,viewStep);
    }
    function makePlayer(d, id, narrated, quickPreview = false) {
      const wrap = $(id); if (!wrap) return; playerData = d;
      if (d.kind === 'url') {
        wrap.innerHTML = '<div class="vs-player-screen"><video controls playsinline preload="metadata" src="' + esc(d.url) + '"></video></div><div id="vs-player-error" class="vs-notice text-warning mt-2" hidden role="status">Could not play the saved MP4. Check the URL or access permissions.' + (quickPreview ? ' ' : ' Any saved transcript is retained. ') + secondary('retry-preview', 'Retry', false, 'arrow-repeat') + '</div>';
        const v = wrap.querySelector('video'); v.addEventListener('error', () => { const error = wrap.querySelector('#vs-player-error'); if (error) error.hidden = false }); v.addEventListener('loadedmetadata', () => { const error = wrap.querySelector('#vs-player-error'); if (error) error.hidden = true }); v.addEventListener('timeupdate', () => highlight(v.currentTime)); player = { destroy: () => { v.pause(); v.removeAttribute('src'); v.load() }, pause: () => v.pause(), current:()=>v.currentTime, seek: t => { v.currentTime = t } }; return;
      }
      ensureSceneSources(d); const timeline = d.scenes?.length ? d.scenes : buildScenes(d), total = timeline.at(-1)?.end || 0;
      if (!total) { wrap.innerHTML = '<div class="vs-player-screen text-secondary">No media yet</div>'; return }
      wrap.innerHTML = '<div class="vs-player vs-aspect-player" style="--vs-frame-ratio:'+VideoCropEditor.ratio(d.aspect)+'"><div class="vs-player-screen"><div class="vs-visual vs-crop-frame"></div></div><div class="vs-player-controls"><button class="btn btn-sm btn-outline-secondary ib-bulk-btn vs-play" aria-label="Play">' + icon('play-fill') + '</button><span class="vs-player-time">' + clock(0) + '</span><input class="form-range vs-scrub" type="range" min="0" max="' + total + '" step="0.01" value="0" aria-label="Seek video"><span class="vs-player-time">' + clock(total) + '</span><button class="btn btn-sm btn-outline-secondary ib-bulk-btn vs-mute" aria-label="Mute">' + icon('volume-up') + '</button>' + (quickPreview || !narrated ? '' : '<button class="btn btn-sm btn-outline-secondary ib-bulk-btn vs-audio-only" aria-label="Audio only" aria-pressed="false" title="Audio only">' + icon('headphones') + '</button>') + '<button class="btn btn-sm btn-outline-secondary ib-bulk-btn vs-fullscreen" aria-label="Fullscreen">' + icon('arrows-fullscreen') + '</button></div></div>';
      const visual = wrap.querySelector('.vs-visual'), play = wrap.querySelector('.vs-play'), scrub = wrap.querySelector('.vs-scrub'), mute = wrap.querySelector('.vs-mute'), time = wrap.querySelector('.vs-player-time');
      let pos = 0, playing = false, muted = false, previous = -1, mediaId = '', timer = null, last = 0, vid = null, ownsSpeech = false;
      function silence() { if (ownsSpeech) { window.speechSynthesis?.cancel();window.speechSynthesis?.resume(); ownsSpeech = false } }
      function speech(s) { silence(); if (!narrated || (d.audioAvailable&&d.media.find(m=>m.id===s.assetId&&m.type==='video'&&m.hasAudio!==false)) || muted || !playing || !clean(s.text) || !window.speechSynthesis) return; const words=clean(s.text).split(/\s+/),offset=Math.min(words.length-1,Math.floor(words.length*Math.max(0,pos-s.start)/Math.max(.01,s.end-s.start)));const u = new SpeechSynthesisUtterance(words.slice(offset).join(' ')); const voices = speechSynthesis.getVoices(); u.voice = voices.find(v => v.name.toLowerCase().includes(d.voice.toLowerCase())) || voices.find(v => v.lang.startsWith('en')) || null; u.rate = Math.max(.85, Math.min(1.6, s.text.split(/\s+/).length / (Math.max(1, s.end - s.start) * 2.4))); ownsSpeech = true; speechSynthesis.speak(u) }
      function draw(force = false) {
        let index = timeline.findIndex(s => pos >= s.start && pos < s.end); if (index < 0) index = timeline.length - 1;
        const s = timeline[index], m = d.media.find(a => a.id === s.assetId);
        if (mediaId !== s.id || force) {
          if (vid) vid.pause(); vid = null; visual.replaceChildren(); mediaId = s.id;
          if (s.assetId === 'title') { const title = document.createElement('div'); title.className = 'vs-title-slide'; title.textContent = d.title; visual.append(title) }
          else if (m) { const el = document.createElement(m.type === 'video' ? 'video' : 'img'); el.src = urlFor(m.blob); if (m.type === 'video') { vid = el; vid.playsInline = true; vid.muted = (narrated&&!d.audioAvailable) || muted; vid.preload = 'auto'; vid.addEventListener('loadedmetadata', () => { if (vid !== el) return; syncVideo(); if (playing) vid.play().catch(() => { }) }, { once: true }) } else el.alt = m.name; visual.append(el);VideoCropEditor.apply(el,d.aspect,s.crop,m.width/m.height) }
        }
        function syncVideo() { if (!vid || !m) return; const sourceStart = s.sourceStart ?? m.start, sourceEnd = s.sourceEnd ?? m.end, ratio = (sourceEnd - sourceStart) / Math.max(.01, s.end - s.start); const desired = Math.min(sourceEnd - .02, sourceStart + (pos - s.start) * ratio); try { vid.playbackRate = Math.max(.25, Math.min(4, ratio)); if (Number.isFinite(desired) && Math.abs(vid.currentTime - desired) > .25) vid.currentTime = Math.max(m.start, desired) } catch { } }
        if (vid) { syncVideo(); if (playing && vid.paused && vid.readyState >= 2) vid.play().catch(() => { }); if (!playing) vid.pause() }
        if (index !== previous || force) { previous = index; speech(s) }
        time.textContent = clock(pos); scrub.value = pos; highlight(pos,playing||force); const tt = $('vs-timeline-time'), ph = $('vs-playhead'); if (tt) tt.textContent = pos.toFixed(2) + 's / ' + total.toFixed(2) + 's'; if (ph) ph.style.setProperty('--vs-progress', String(pos / total));
      }
      function tick() { const now = performance.now(); pos = Math.min(total, pos + (now - last) / 1000); last = now; if (pos >= total) { pause();silence(); draw(); return } draw() }
      function pause() { playing = false; clearInterval(timer); timer = null; vid?.pause(); if(ownsSpeech)window.speechSynthesis?.pause(); play.innerHTML = icon('play-fill'); play.setAttribute('aria-label', 'Play') }
      function start() { sourcePlayer?.pause();framePlayer?.pause();cancelSample();host.querySelectorAll('video[data-vs-scene-end]').forEach(v=>v.pause());if (pos >= total) {pos = 0;silence()} playing = true; last = performance.now(); if(ownsSpeech&&window.speechSynthesis?.paused)window.speechSynthesis.resume();else previous = -1; draw(); timer = setInterval(tick, 100); play.innerHTML = icon('pause-fill'); play.setAttribute('aria-label', 'Pause') }
      play.onclick = () => playing ? pause() : start();
      const seek = t => { pos = Math.max(0, Math.min(total, Number(t))); last = performance.now(); draw(true) };
      scrub.oninput = () => seek(scrub.value);
      mute.onclick = () => { muted = !muted; mute.innerHTML = icon(muted ? 'volume-mute' : 'volume-up'); mute.setAttribute('aria-label', muted ? 'Unmute' : 'Mute'); if (vid) vid.muted = muted || (narrated&&!d.audioAvailable); if (muted) silence(); else if (playing) { previous = -1; draw() } };
      const audioOnly = wrap.querySelector('.vs-audio-only');
      if (audioOnly) audioOnly.onclick = () => { const enabled = audioOnly.getAttribute('aria-pressed') !== 'true'; audioOnly.setAttribute('aria-pressed', String(enabled)); audioOnly.classList.toggle('active', enabled); wrap.querySelector('.vs-player').classList.toggle('audio-only', enabled) };
      wrap.querySelector('.vs-fullscreen').onclick = () => wrap.querySelector('.vs-player').requestFullscreen?.().catch(() => toast('Fullscreen unavailable'));
      player = { destroy: () => { pause();silence(); if (vid) { vid.removeAttribute('src'); vid.load() } }, pause, seek, current:()=>pos }; draw();
    }
    function applySceneDuration(d,el) {
      const scene=d.scenes[Number(el.dataset.sceneDuration)], n=Number(el.value);
      if(!scene||!el.value||!Number.isFinite(n)||n<.1||n>1800){tell('Enter a duration between 0.1 and 1800 seconds.','danger');el.focus();return}
      scene.end=scene.start+n;reflowScenes(d);changes(2);d.scriptReady=hasScript(d)&&!d.scriptNeedsRefresh&&!d.scenes.some(s=>s.needsReview);save();sceneTimingId='';render();
    }
    function selectSceneForPreview(id) {
      const d=current.draft, scene=d.scenes.find(s=>s.id===id);
      if(!scene)return;
      scenePreviewId=id;
      host.querySelectorAll('.vs-scene-select').forEach(el=>{const selected=el.dataset.id===id;el.classList.toggle('is-selected',selected);el.setAttribute('aria-pressed',String(selected))});
      host.querySelectorAll('.vs-selected-scene').forEach(el=>{const s=d.scenes[Number(el.dataset.scene)];el.classList.toggle('is-selected',s?.id===id)});
    }
    function highlight(pos,follow=false) { if (screen !== 'studio' || !host || screen === 'studio' && playerData !== current.draft && !current.draft.savedToGuid) return; host.querySelectorAll('[data-scene]').forEach(el => { const s = current?.draft?.scenes?.[Number(el.dataset.scene)]; el.classList.toggle('is-playing', !!s && pos >= s.start && pos < s.end) });if(follow&&viewStep===1&&!rawEditing&&!locked()&&!document.activeElement?.closest('.vs-selected-scene,.vs-manual-editor')){const sc=current.draft.scenes.find(s=>pos>=s.start&&pos<s.end);if(sc&&sc.id!==scenePreviewId)selectSceneForPreview(sc.id)} }
    function confirmAction(title, message, confirmLabel, callback, destructive = true, onCancel = null) {
      if ($('vs-confirm')) return;
      const modal = document.createElement('div'); modal.className = 'modal fade ib-modal ib-modal-confirm'; modal.id = 'vs-confirm'; modal.tabIndex = -1; modal.setAttribute('aria-labelledby', 'vs-confirm-title'); modal.innerHTML = '<div class="modal-dialog modal-dialog-centered"><div class="modal-content"><div class="modal-header"><h5 class="modal-title" id="vs-confirm-title">' + esc(title) + '</h5><button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button></div><div class="modal-body">' + esc(message) + '</div><div class="modal-footer"><button class="btn btn-sm btn-outline-secondary ib-bulk-btn" data-bs-dismiss="modal">Cancel</button><button class="btn btn-sm btn-' + (destructive ? 'danger' : 'primary') + '" id="vs-confirm-action" disabled>' + esc(confirmLabel) + '</button></div></div></div>';
      document.body.append(modal); const instance = bootstrap.Modal.getOrCreateInstance(modal); let confirmed = false; const priorFocus = document.activeElement, priorOverflow=document.body.style.overflow; studioInstance._focustrap?.deactivate();
      $('vs-confirm-action').onclick = () => { confirmed = true; instance.hide() };
      modal.addEventListener('shown.bs.modal', () => { $('vs-confirm-action').disabled = false }, { once: true });
      modal.addEventListener('hidden.bs.modal', () => { instance.dispose(); modal.remove(); if (studioModal.classList.contains('show')) { document.body.classList.add('modal-open');document.body.style.overflow=priorOverflow; studioInstance._focustrap?.activate(); if (priorFocus?.isConnected) priorFocus.focus({ preventScroll: true }) } if (confirmed) callback(); else onCancel?.() }, { once: true }); instance.show(); document.querySelectorAll('.modal-backdrop').item(document.querySelectorAll('.modal-backdrop').length-1)?.classList.add('vs-trim-backdrop');
    }
    async function inspectFile(file) {
      const type = file.type.startsWith('image/') ? 'image' : file.type.startsWith('video/') ? 'video' : '';
      if (!type) throw Error('Unsupported file: ' + file.name);
      if (file.size > 100 * 1024 * 1024) throw Error(file.name + ' exceeds 100 MB.');
      const src = urlFor(file), m = { id: uid(), blob: file, name: file.name, type, duration: 5, start: 0, end: 5, cuts: [] };
      await new Promise((resolve, reject) => {
        const el = type === 'image' ? new Image() : document.createElement('video');
        const cleanup = () => { clearTimeout(timeout); el.removeAttribute('src') };
        const done = () => { if (type === 'video') { if (!Number.isFinite(el.duration) || el.duration <= 0) { cleanup(); reject(Error('Invalid video duration: ' + file.name)); return } if (el.duration > 1800) { cleanup(); reject(Error(file.name + ' exceeds 30 minutes.')); return } m.duration = m.end = el.duration;m.width=el.videoWidth;m.height=el.videoHeight;if(el.audioTracks&&typeof el.audioTracks.length==='number')m.hasAudio=el.audioTracks.length>0 } else {m.width=el.naturalWidth;m.height=el.naturalHeight} cleanup(); resolve() };
        const timeout = setTimeout(() => { cleanup(); reject(Error('Could not read ' + file.name)) }, 7000);
        el.onerror = () => { cleanup(); reject(Error('Could not preview ' + file.name)) }; if (type === 'image') el.onload = done; else { el.preload = 'metadata'; el.onloadedmetadata = done } el.src = src;
      }); return m;
    }
    function changes(from) {
      notice = '';
      const d = current.draft, old = d.scenes; if (lastOperation && lastOperation.step >= from) lastOperation = null;
      invalidate(d, from);
      if (from <= 1 && d.media.length && (old.length || clean(d.manualScript))) {
        d.scenes=preserveFraming(buildScenes(d),old);
        if(clean(d.manualScript))syncManualScriptToScenes(d);
      }
      validatedUrl = ''; save()
    }
    function markScriptStale(d) { notice = ''; if (d.scriptSource === 'ai' && d.scenes.length) { if(lastOperation?.step>=1)lastOperation=null;d.scriptNeedsRefresh = true; d.scriptReady = false; invalidate(d, 2); validatedUrl = ''; save(); refreshAfterEdit() } else save() }
    async function addFiles(files) {
      if (!current || screen !== 'studio' || locked() || !files.length) return; const rec = current; if (mixedMedia(rec.draft.media, files)) { tell(cannotCombineMedia, 'warning'); return } const size = rec.draft.media.reduce((n, m) => n + (m.blob?.size || 0), 0) + [...files].reduce((n, f) => n + f.size, 0); if (size > 100 * 1024 * 1024) { tell('Combined media must not exceed 100 MB.', 'danger'); return } busyMedia = true; tell('Preparing media…'); render();
      const results = [], errors = [];
      for (const [index,file] of [...files].entries()) { tell('Preparing '+(index+1)+' of '+files.length+': '+file.name);try { results.push(await inspectFile(file)) } catch (e) { errors.push(e.message) } }
      if (rec === current && results.length) { showLink = false; const d = rec.draft; d.media.push(...results); selectedMedia = results[0].id; changes(1);viewStep=1;railFocus=null;settingsOpen=false }
      busyMedia = false; notice = errors.join(' · '); noticeType = 'danger'; if (active) render();
    }
    function updateJob() {
      if (!job) return;
      const part = Math.min(job.steps.length - 1, Math.floor(job.progress * job.steps.length / 100));
      const idx=jobRail(job.kind),drawer=$('vs-progress-drawer-'+idx);
      if(expandedRails.has(idx)&&drawer)drawer.innerHTML=workflowDetailsHTML(current.draft,idx);
      if(!$('vs-job-title'))return;
      $('vs-job-title').textContent = job.paused ? 'Paused' : 'Demo: '+job.steps[part];
      $('vs-job-percent').textContent = Math.floor(job.progress) + '%';
      $('vs-job-eta').textContent = job.paused ? '' : 'Simulated processing';
      $('vs-job-bar').style.width = job.progress + '%'; $('vs-job-track').setAttribute('aria-valuenow', Math.floor(job.progress));
      $('vs-job-sub').textContent = 'Demo progress · Step ' + (part + 1) + ' of ' + job.steps.length;
      const pauseBtn = studioModal.querySelector('[data-vs="pause-job"]'); if (pauseBtn) pauseBtn.textContent = job.paused ? 'Resume' : 'Pause';
    }
    function startJob(kind, steps, done) {
      if (job || validation || busyMedia || saving) return; notice = ''; lastOperation = null; viewStep=jobStep(kind);railFocus=null;expandedRails.add(jobRail(kind));job = { kind, steps, progress: 0, rate: kind === 'render' ? 1.8 : 3.5, paused: false, done }; render();
      jobTimer = setInterval(() => { if (!job || job.paused) return; job.progress = Math.min(100, job.progress + job.rate); updateJob(); if (job.progress >= 100) { clearInterval(jobTimer); const complete = job.done, failedStep = jobStep(job.kind), failedRail=({narration:1,script:1,voice:2,render:3,upload:4})[job.kind], failedPart = job.steps.length - 1, failedTasks=job.steps; job = null; try { complete(); save(); render();host.querySelector('.vs-editor-pane')?.scrollTo({top:0}) } catch (e) { lastOperation = { step: failedStep, rail:failedRail, part: failedPart, tasks:failedTasks, state: 'Failed' };railFocus=failedRail; tell(e.message || 'Could not complete. Try again.', 'danger'); render() } } }, 100);
    }
    function generateNarration() {
      const d = current.draft, resolved=resolveNarrationScript(d,current.row);settingsOpen=false;
      d.manualScript=resolved.text;d.scriptSource=resolved.source;if(resolved.generated)d.usage++;
      d.scenes=preserveFraming(buildScenes(d),d.scenes);syncManualScriptToScenes(d);
      d.scriptReady=hasScript(d);d.scriptNeedsRefresh=false;d.voiceReady=true;d.renderReady=false;d.stage=2;d.demoUploadReady=false;d.savedToGuid=false;
      scenePreviewId=d.scenes[0]?.id||'';pendingSeek=0;viewStep=1;railFocus=2;
      tell(d.audioAvailable?'Narration ready. Existing video audio will be preserved.':'Narration generated. Review the script and scene timing.','success');
    }
    function validateURL() {
      const d = current.draft, u = gcpUrl(d.link); if (!u) { tell('Enter an HTTPS Cloud Storage MP4 URL.', 'danger'); return }
      viewStep=2;validation = true; lastOperation = null; validatedUrl = ''; linkError = ''; showLink = true; notice = 'Checking video playback…'; noticeType = 'secondary'; render();
      const v = document.createElement('video'); v.preload = 'auto'; let finished = false;
      const end = (ok) => { if (finished) return; finished = true; clearTimeout(timeout); v.removeAttribute('src'); v.load(); validation = false; if (ok) { railFocus=null; linkError = ''; validatedUrl = u; if (current.attached?.kind !== 'url' || current.attached.url !== u) d.savedToGuid = false; tell('URL validated. Save the video to this GUID.', 'success') } else { lastOperation = { step: 2, rail:4, part: 0, state: 'Failed' }; linkError = 'Could not load this MP4. Check the URL and access permissions.'; tell('Video URL could not be validated. The previous video is unchanged.', 'danger') } render() };
      const timeout = setTimeout(() => end(false), 12000); v.onloadeddata = () => end(Number.isFinite(v.duration) && v.duration > 0 && v.readyState>=2); v.onerror = () => end(false); v.src = u;
    }
    async function saveAttachment(kind) {
      const record=current,d=record.draft;
      if(saving||kind==='url'&&(!validatedUrl||gcpUrl(d.link)!==validatedUrl)||kind==='demo'&&(!d.renderReady||!d.demoUploadReady))return;
      if(!db){lastOperation={rail:5,step:2,part:0,state:'Failed'};tell('Browser storage is unavailable. Your previous saved video is unchanged.','danger');renderWorkflow();return}
      const next=copy(record);next.draft.savedToGuid=true;next.draft.link=kind==='demo'?'':validatedUrl;
      next.attached=kind==='url'?{kind:'url',url:validatedUrl,title:d.title,scenes:hasScript(d)?copy(d.scenes):[],media:[],voice:d.voice}:{...copy(next.draft),kind:'demo'};
      lastOperation=null;saving=true;render();
      try{
        await new Promise((resolve,reject)=>{const tx=db.transaction('projects','readwrite');tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);tx.objectStore('projects').put(next)});
        records.set(record.guid,next);current=next;saving=false;toast('Video saved to '+next.guid);setScreen('table');
      }catch{saving=false;storageFailed=true;lastOperation={rail:5,step:2,part:0,state:'Failed'};tell('Could not save the video. Your previous attachment is unchanged.','danger');render()}
    }
    function open(guid) {
      const row = rows().find(r => r.guid === guid) || records.get(guid)?.row; if (!row) return;
      current = records.get(guid) || { guid, row, attached: null, draft: newDraft(row) }; current.row = row;
      const d = current.draft;
      if (d.savedToGuid === undefined) { d.savedToGuid = !!current.attached && (current.attached.kind === 'url' && current.attached.url === gcpUrl(d.link) || current.attached.kind === 'demo' && d.renderReady && JSON.stringify(current.attached.scenes) === JSON.stringify(d.scenes) && current.attached.voice === d.voice); d.demoUploadReady = d.savedToGuid && current.attached.kind === 'demo' }
      d.aspect=VideoCropEditor.ASPECT(d.aspect);ensureSceneSources(d); if (current.attached) ensureSceneSources(current.attached);if(d.audioAvailable===undefined)d.audioAvailable=d.audioMode==='keep';if(!clean(d.manualScript)&&d.scenes?.length)syncManualText(d);d.scriptSource=d.scriptSource||(d.mode==='manual'&&clean(d.manualScript)?'user':d.scenes?.length?'ai':'');d.mode='unified';d.audioMode=d.audioAvailable?'keep':'replace';d.extract=false; lastOperation = null; scenePreviewId = '';sceneTimingId='';railFocus=null;pendingSeek=null;playbackPosition=0;settingsOpen=false;sourceTimes.clear(); selectedMedia = d.media[0]?.id || ''; showLink = (!d.media.length && !!d.link) || current.attached?.kind === 'url' && !d.media.length; validatedUrl = ''; linkError = ''; rawEditing = false; rawText = ''; promptOpen = false; expandedRails = new Set();lastRailRendered=null;usageOpen=false;viewStep=d.savedToGuid||showLink?2:d.voiceReady?2:d.media.length?1:0;beforeLink=0;
      save(); setScreen('studio');
    }
    function downloadBlob(blob, name) { const link = document.createElement('a'); link.href = URL.createObjectURL(blob); link.download = name; document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(link.href), 1000) }
    function downloadVTT(d) { downloadBlob(new Blob(['WEBVTT\n\n' + d.scenes.filter(s=>clean(s.text)).map(s => stamp(s.start) + ' --> ' + stamp(s.end) + '\n' + s.text).join('\n\n') + '\n'], { type: 'text/vtt' }), current.guid + '.vtt') }
    async function downloadMP4() {
      const a = current.attached; if (a?.kind !== 'url') return;
      try { const response = await fetch(a.url); if (!response.ok) throw Error(); downloadBlob(await response.blob(), current.guid + '.mp4') } catch { tell('Download unavailable. Open the saved MP4 using the video player or its URL.', 'warning') }
    }
    function applyRaw(d) {
      const blocks = rawText.trim().split(/\r?\n\s*\r?\n(?=\d+\r?\n\d{2}:\d{2}:\d{2}\.\d{3} --> )/);
      const parseStamp = value => { const m = value.match(/^(\d{2}):(\d{2}):(\d{2})\.(\d{3})$/); if (!m || +m[2] >= 60 || +m[3] >= 60) return NaN; return +m[1] * 3600 + +m[2] * 60 + +m[3] + +m[4] / 1000 };
      const values = blocks.map((block, i) => { const [number, timing, ...lines] = block.split(/\r?\n/); const times = (timing || '').trim().split(' --> ').map(parseStamp); return d.scenes[i] && Number(number) === i + 1 && times.length === 2 ? { start: times[0], end: times[1], text: lines.join('\n').trim() } : null });
      if (blocks.length !== d.scenes.length || values.some((v, i) => !v || !v.text || !Number.isFinite(v.start) || !Number.isFinite(v.end) || v.end <= v.start || Math.abs(v.start - (i === 0 ? 0 : values[i - 1]?.end)) > .001)) { $('vs-raw-error').textContent = 'Keep scene numbers, enter narration, and use continuous, increasing timestamps starting at 00:00:00.000.'; return }
      if (values.some((v, i) => v.text !== d.scenes[i].text || v.start !== d.scenes[i].start || v.end !== d.scenes[i].end)) { ensureSceneSources(d); values.forEach((v, i) => {Object.assign(d.scenes[i], v);delete d.scenes[i].needsReview}); syncManualText(d); changes(2); d.scriptReady = hasScript(d) }
      rawEditing = false; save(); render();
    }
    function shiftMedia(id, delta) {
      const d = current.draft, i = d.media.findIndex(m => m.id === id), j = i + delta; if (i < 0 || j < 0 || j >= d.media.length) return;[d.media[i], d.media[j]] = [d.media[j], d.media[i]]; changes(1); render()
    }
    function copyGuid(guid) {
      if (navigator.clipboard?.writeText) navigator.clipboard.writeText(guid).then(() => toast('Copied GUID: ' + guid)).catch(() => fallback());
      else fallback();
      function fallback() { const t = document.createElement('textarea'); t.value = guid; t.style.position = 'fixed'; t.style.opacity = '0'; document.body.append(t); t.select(); if (document.execCommand('copy')) toast('Copied GUID: ' + guid); else toast('GUID: ' + guid); t.remove() }
    }
    for (const surface of [tableHost, studioModal, previewModal]) {
      surface.addEventListener('click', e => {
        const opt = e.target.closest('[data-vs-option]'); if (opt) {
          const id = opt.dataset.vsOption, v = opt.dataset.value;
          const entry=[...floatingMenus].find(([,entry])=>entry.menu.contains(opt));
          if(entry){bootstrap.Dropdown.getInstance(entry[0])?.hide();requestAnimationFrame(()=>$(id)?.focus({preventScroll:true}))}
          if(id==='vs-aspect'&&current&&!locked()){const d=current.draft;if(VideoCropEditor.ASPECT(d.aspect)!==v&&VideoCropEditor.ASPECTS.includes(v)){d.aspect=v;changes(3);render();$('vs-aspect')?.focus({preventScroll:true})}} else if (id === 'vs-type') { activity = v; render() } else if (id === 'vs-state') { stateFilter = v; render() } else if (id === 'vs-voice' && current && current.draft.voice !== v) { current.draft.voice = v; changes(2); render() } return;
        }
        const b = e.target.closest('[data-vs]'); if (!b || b.disabled) return; const action = b.dataset.vs, id = b.dataset.id;
        if (action === 'refresh') { refreshRows(); return }
        if (action === 'copy') { copyGuid(b.dataset.guid); return }
        if (action === 'open') { if (screen === 'table') open(b.dataset.guid); return }
        if (action === 'preview') { openPreview(b); return }
        if (action === 'back') { if (rawEditing) { confirmAction('Discard text edits?', 'Changes in the text editor have not been applied.', 'Discard', () => { rawEditing = false; setScreen('table') }); return } if (job || validation || busyMedia || saving) { tell('Wait for the current operation or stop it before returning.', 'warning'); return } setScreen('table'); return }
        if (action === 'workflow-details' && current && screen === 'studio') {expandedRails=expandedRails.size===6?new Set():new Set([0,1,2,3,4,5]);renderWorkflow();studioModal.querySelector('[data-vs="workflow-details"]')?.focus({preventScroll:true});return}
        if(action==='workflow-toggle'&&current&&screen==='studio'){const i=Number(b.dataset.step);if(i>=0&&i<6){if(expandedRails.has(i))expandedRails.delete(i);else expandedRails.add(i);renderWorkflow();studioModal.querySelector('[data-vs="workflow-toggle"][data-step="'+i+'"]')?.focus({preventScroll:true});}return}
        if(action==='navigate-step'&&screen==='studio'){railFocus=null;navigateStep(Number(b.dataset.step));return}
        if(action==='navigate-rail'&&screen==='studio'){
          const i=Number(b.dataset.step),d=current.draft,stage=railStages(d)[i],fromRail=!!b.closest('.vs-right-steps');
          if(!stage)return;
          expandedRails.add(i);
          if(stage[3]&&!locked()&&i!==selectedRail(d)&&!(showLink&&i<4)&&railState(d,i,stage)!=='Skipped'){
            if(i===4&&!d.renderReady&&current.attached?.kind==='url')showLink=true;
            railFocus=i;viewStep=stage[1];notice='';render();host.querySelector('.vs-editor-pane')?.scrollTo({top:0});
          }else renderWorkflow();
          if(fromRail)studioModal.querySelector('.vs-right-steps [data-vs="navigate-rail"][data-step="'+i+'"]')?.focus({preventScroll:true});
          else $('vs-step-title')?.focus({preventScroll:true});
          return
        }
        if (action === 'retry-preview') { const v = $('vs-player')?.querySelector('video'); if (v) { $('vs-player-error').hidden = true; v.load() } return }
        if (action === 'seek') { const t=Number(b.dataset.time);const scene=current?.draft.scenes.find(s=>t>=s.start&&t<s.end);if(scene&&screen==='studio'&&!locked())selectSceneForPreview(scene.id);player?.seek(t);return }
        if (screen !== 'studio' || !current) return; const d = current.draft;
        if (action === 'pause-job' && job) { job.paused = !job.paused; updateJob(); return }
        if (action === 'stop-job' && job) { const wasPaused = job.paused; job.paused = true; updateJob(); confirmAction('Stop this operation?', 'Completed work is kept. You can restart this step.', 'Stop', () => { clearInterval(jobTimer); lastOperation = { step: jobStep(job.kind), rail:({narration:1,script:1,voice:2,render:3,upload:4})[job.kind], part: Math.min(job.steps.length - 1, Math.floor(job.progress * job.steps.length / 100)), tasks:job.steps, state: 'Stopped' }; railFocus=lastOperation.rail;job = null; tell('Operation stopped. Try this step again when ready.', 'secondary'); render() }, true, () => { if (job) { job.paused = wasPaused; updateJob() } }); return }
        if (job || validation || busyMedia || saving) return;
        if (rawEditing && !['apply-raw', 'cancel-raw'].includes(action)) return;
        const actionMenu=b.closest('.vs-floating-menu');
        if(actionMenu){const trigger=[...floatingMenus].find(([,entry])=>entry.menu===actionMenu)?.[0];if(trigger){bootstrap.Dropdown.getInstance(trigger)?.hide();trigger.focus({preventScroll:true})}}
        switch (action) {
          case 'link-direct': beforeLink=viewStep;showLink = true;railFocus=4;viewStep=2;render();$('vs-modal-body').scrollTop=0;$('vs-url')?.focus();break;
          case 'link-cancel': showLink = false; railFocus=null; validatedUrl = ''; linkError = '';viewStep=accessibleSteps(d,false,!!current.attached)[beforeLink]?beforeLink:0;render();$('vs-modal-body').scrollTop=0;break;
          case 'edit-raw': rawEditing = true; rawText = scriptText(d); render(); $('vs-raw')?.focus(); break;
          case 'cancel-raw': rawEditing = false; render(); break;
          case 'apply-raw': applyRaw(d); break;
          case 'select-media': selectedMedia=id;{const scene=(d.scenes.length?d.scenes:buildScenes(d)).find(s=>s.assetId===id);if(scene){selectSceneForPreview(scene.id);pendingSeek=scene.start;}}host.querySelectorAll('[data-media-id]').forEach(row=>{const on=row.dataset.mediaId===id;row.classList.toggle('active',on);row.querySelector('.vs-media-select')?.setAttribute('aria-pressed',String(on))});render();host.querySelector('[data-vs="select-media"][aria-pressed="true"]')?.focus({preventScroll:true});break;
          case 'crop-scene': {
            const scene=d.scenes.find(s=>s.id===id),media=d.media.find(m=>m.id===scene?.assetId);if(!media)break;
            player?.pause();sourcePlayer?.pause();framePlayer?.pause();cancelSample();
            VideoCropEditor.open({media,src:urlFor(media.blob),scene,aspect:d.aspect,studio:studioInstance,onApply:crop=>{scene.crop=crop;changes(3);render()},restoreFocus:()=>host.querySelector('[data-vs="crop-scene"][data-id="'+CSS.escape(id)+'"]')?.focus({preventScroll:true})});
            break;
          }
          case 'reset-crop': {const scene=d.scenes.find(s=>s.id===id);if(scene&&VideoCropEditor.custom(scene.crop)){delete scene.crop;changes(3);render();host.querySelector('[data-vs="crop-scene"][data-id="'+CSS.escape(id)+'"]')?.focus({preventScroll:true})}break}
          case 'cancel-scene-time': sceneTimingId='';render();break;
          case 'apply-scene-time': {const input=host.querySelector('[data-scene-duration]');if(input)applySceneDuration(d,input);break}
          case 'scene-timing': sceneTimingId=sceneTimingId===id?'':id; render(); if(sceneTimingId)host.querySelector('[data-scene-duration]')?.focus(); break;
          case 'preview-scene': {const scene=d.scenes.find(s=>s.id===id);if(scene){if(viewStep!==1){scenePreviewId=id;pendingSeek=scene.start;viewStep=1;railFocus=1;render()}else{selectSceneForPreview(id);player?.seek(scene.start)}host.querySelector('[data-vs="preview-scene"][aria-pressed="true"]')?.focus({preventScroll:true})}break;}
          case 'scene-up': case 'scene-down': {
            const i = d.scenes.findIndex(s => s.id === id), j = i + (action === 'scene-up' ? -1 : 1);
            if (i < 0 || j < 0 || j >= d.scenes.length) break;
            [d.scenes[i], d.scenes[j]] = [d.scenes[j], d.scenes[i]]; reflowScenes(d); syncManualText(d); changes(2); d.scriptReady = hasScript(d); save(); render(); break
          }
          case 'scene-delete': if(d.scenes.length<=1)break; confirmAction('Delete scene?', 'Remove this scene and its narration from the draft? Source media and any attached video are kept.', 'Delete', () => { d.scenes = d.scenes.filter(s => s.id !== id); reflowScenes(d); syncManualText(d); changes(2); d.scriptReady = hasScript(d); save(); render() }); break;
          case 'move-up': shiftMedia(id, -1); focusMediaMenu(id); break;
          case 'move-down': shiftMedia(id, 1); focusMediaMenu(id); break;
          case 'delete-media': confirmAction('Remove media?', 'This removes the file from the draft and requires regenerating affected steps. Existing attached video is kept.', 'Remove', () => { const index=d.media.findIndex(m=>m.id===id);d.media = d.media.filter(m => m.id !== id);selectedMedia=d.media[Math.min(index,d.media.length-1)]?.id||''; changes(1); render();if(selectedMedia)focusMediaMenu(selectedMedia);else $('vs-file')?.focus({preventScroll:true}) }); break;
          case 'open-trim': {
            const m = d.media.find(a => a.id === id);
            if (!m || m.type !== 'video') break;
            sourcePlayer?.pause(); player?.pause(); cancelSample();
            VideoTrimEditor.open({media:m,src:urlFor(m.blob),ranges:keptRanges,studio:studioInstance,onClose:()=>focusMediaMenu(m.id),initial:(()=>{const t=player?.current()||0;const sc=(d.scenes.length?d.scenes:buildScenes(d)).find(s=>s.assetId===m.id&&t>=s.start&&t<s.end);return sc?sc.sourceStart+(t-sc.start)*(sc.sourceEnd-sc.sourceStart)/Math.max(.01,sc.end-sc.start):keptRanges(m)[0]?.start||0})(),onApply:trim=>{destroySourcePlayer();Object.assign(m,trim);sourceTimes.set(m.id,keptRanges(m)[0]?.start||0);changes(1);if(d.scenes.length)tell('Trim updated. Review narration timing before regenerating voiceover.','warning');render()}});
            break;
          }
          case 'reset-prompt': d.prompt = newDraft(current.row).prompt; markScriptStale(d); render(); break;
          case 'voice-sample': {
            if(!window.speechSynthesis){tell('Speech preview is unavailable.','warning');break}
            if(sample){cancelSample();break}
            player?.pause();sourcePlayer?.pause();speechSynthesis.cancel();speechSynthesis.resume();
            const u=new SpeechSynthesisUtterance('Welcome to '+d.title+'. Let’s explore this topic.');
            const vv=speechSynthesis.getVoices();u.voice=vv.find(v=>v.name.toLowerCase().includes(d.voice.toLowerCase()))||vv.find(v=>v.lang.startsWith('en'))||null;
            sample=u;setSampleButton(b,true);
            const end=()=>{if(sample===u){sample=null;if(b.isConnected)setSampleButton(b,false)}};
            u.onend=end;u.onerror=()=>{if(sample!==u)return;end();tell('Browser voice preview unavailable.','warning')};speechSynthesis.speak(u);break;
          }
          case 'manual-scenes': if (d.media.length) { d.scenes = buildScenes(d); d.scriptReady = false; save(); render(); $('vs-scene-0')?.focus() } break;
          case 'gen-narration': {
            if(!d.media.length)break;
            const run=()=>startJob('narration',d.audioAvailable?['Reviewing settings','Preparing source audio','Creating script when blank','Mapping narration to scenes','Checking timing']:['Reviewing settings','Creating script when blank','Mapping narration to scenes','Generating AI voice','Checking timing'],generateNarration);
            if(d.voiceReady)confirmAction('Regenerate narration?','Apply the current settings and script again? Your existing attached video is kept.','Regenerate',run,false);else run();
            break
          }
          case 'render': if (d.voiceReady) startJob('render', ['Preparing video & audio tracks', 'Preparing renderer', 'Rendering MP4', 'Checking playback'], () => { d.renderReady = true; d.demoUploadReady = false; d.savedToGuid = false; tell('Demo render complete. Upload or use an existing MP4 URL.', 'success') }); break;
          case 'upload': {
            if (!d.renderReady) break;
            const run = () => startJob('upload', ['Preparing upload', 'Simulating cloud upload', 'Checking attachment'], () => { d.demoUploadReady = true; showLink = false; tell('Demo upload complete. Save the video to this GUID.', 'success'); viewStep=2 });
            confirmAction('Simulate GCP upload?', 'No MP4 is uploaded. This prepares a local storyboard for attachment to the GUID.', 'Continue', run, false); break
          }
          case 'validate-url': validateURL(); break;
          case 'attach-url': saveAttachment('url'); break;
          case 'save-demo': saveAttachment('demo'); break;
          case 'download-vtt': downloadVTT(d); break;
          case 'download-mp4': downloadMP4(); break;
        }
      });
      surface.addEventListener('input', e => {
        const t = e.target, id = t.id; if (id === 'vs-search') { search = t.value; updateRows(); return }
        if (!current || screen !== 'studio' || job || saving) return; const d = current.draft;
        if (id === 'vs-raw') { rawText = t.value; return }
        if (id === 'vs-narration-script') { if(framePlayer){framePlayer.destroy();framePlayer=null}scenePreviewId=''; const downstream = d.voiceReady || d.renderReady || d.savedToGuid; notice = ''; d.manualScript = t.value;d.scriptSource=clean(t.value)?'user':'';d.scriptNeedsRefresh=false; invalidate(d, 2); validatedUrl = ''; if(d.scenes.length)syncManualScriptToScenes(d); save(); const count=$('vs-manual-count'), mapping=$('vs-manual-mapping');if(count)count.textContent=(clean(d.manualScript)?clean(d.manualScript).split(/\s+/).length:0)+' words';if(mapping&&d.scenes.length){mapping.innerHTML=sceneHTML(d,true);initFramePreviews()} if (downstream) refreshAfterEdit(); else { if ($('vs-narration-actions')) $('vs-narration-actions').innerHTML = stageActionsHTML(d,viewStep); renderWorkflow() } return }
        if (t.dataset.sceneInput !== undefined) { const scene = d.scenes[Number(t.dataset.sceneInput)]; if (scene && scene.text !== t.value) { const downstream = d.voiceReady || d.renderReady || d.savedToGuid; notice = ''; scene.text = t.value;d.scriptSource='user';syncManualText(d);if($('vs-narration-script'))$('vs-narration-script').value=d.manualScript; delete scene.needsReview; invalidate(d, 2); validatedUrl = ''; d.scriptReady = hasScript(d) && !d.scriptNeedsRefresh && !d.scenes.some(s=>s.needsReview); save(); if (downstream) refreshAfterEdit(); else { if ($('vs-narration-actions')) $('vs-narration-actions').innerHTML = stageActionsHTML(d,viewStep); renderWorkflow() } } }
        if (id === 'vs-title') { notice = ''; const old = d.title, downstream = d.voiceReady || d.renderReady || d.savedToGuid; d.title = t.value; invalidate(d, 2); validatedUrl = ''; if (d.scenes[0]?.assetId === 'title' && d.scenes[0].text === old) { d.scenes[0].text = t.value; const scene = $('vs-scene-0'); if (scene) scene.value = t.value } save(); if (downstream) refreshAfterEdit() }
        if (id === 'vs-prompt') { d.prompt = t.value; markScriptStale(d) }
        if (id === 'vs-url') { notice = ''; d.link = t.value; validatedUrl = ''; linkError = ''; if(lastOperation?.rail===4)lastOperation=null; host.querySelector('.vs-gcp-form [role="alert"]')?.remove(); if (d.savedToGuid && current.attached?.url !== gcpUrl(t.value)) d.savedToGuid = false; save(); const btn = host.querySelector('[data-vs="validate-url"]'); if (btn) btn.disabled = !gcpUrl(t.value); if ($('vs-url')) { const invalid = !!t.value && !gcpUrl(t.value); $('vs-url').classList.toggle('is-invalid', invalid); $('vs-url').setAttribute('aria-invalid', String(invalid)) } host.querySelector('.vs-gcp-form .text-success')?.remove();renderWorkflow();if($('vs-stage-actions'))$('vs-stage-actions').innerHTML=stageActionsHTML(d,viewStep) }
      });
      surface.addEventListener('change', e => {
        const el = e.target, id = el.id; if (id === 'vs-file') {
          const files=[...el.files]; el.value=''; addFiles(files); return
        } if (!current || screen !== 'studio' || job || saving) return;
        const d = current.draft;
        if (id === 'vs-audio-available') { d.audioAvailable = el.checked;d.audioMode=el.checked?'keep':'replace';changes(2);render() }
        if (id === 'vs-title-slide') { d.titleSlide = el.checked; changes(1); render() }
        if (id === 'vs-trim') { d.trim = el.checked;changes(1);render() }
      });
      surface.addEventListener('toggle', e => { if (e.target.id === 'vs-prompt-details') promptOpen = e.target.open; if(e.target.id==='vs-config-details')settingsOpen=e.target.open;if(e.target.id==='vs-usage-details')usageOpen=e.target.open; }, true);
      surface.addEventListener('dragstart', e => { const row = e.target.closest('[data-media-id]'); if (row) { dragId = row.dataset.mediaId; e.dataTransfer.setData('text/plain', dragId); e.dataTransfer.effectAllowed = 'move' } });
      surface.addEventListener('dragend', () => { dragId = ''; host.querySelectorAll('.vs-dragover,.vs-drop-before,.vs-drop-after').forEach(el => el.classList.remove('vs-dragover','vs-drop-before','vs-drop-after')) });
      surface.addEventListener('dragover', e => { if (screen === 'studio' && !locked()) { const row = e.target.closest('[data-media-id]'); if (row || e.dataTransfer.types.includes('Files')) { e.preventDefault(); if(row&&dragId&&row.dataset.mediaId!==dragId){const after=e.clientY>row.getBoundingClientRect().top+row.getBoundingClientRect().height/2;row.classList.toggle('vs-drop-before',!after);row.classList.toggle('vs-drop-after',after)}else if(row&&e.dataTransfer.types.includes('Files'))row.classList.add('vs-dragover') } } });
      surface.addEventListener('dragleave', e => e.target.closest('[data-media-id]')?.classList.remove('vs-dragover','vs-drop-before','vs-drop-after'));
      surface.addEventListener('drop', e => { if (screen !== 'studio' || locked()) return; e.preventDefault(); if (e.dataTransfer.files.length) { addFiles([...e.dataTransfer.files]); return } const row=e.target.closest('[data-media-id]'),target=row?.dataset.mediaId; if (dragId && target && target !== dragId) {const list=current.draft.media,i=list.findIndex(m=>m.id===dragId);if(i>=0){const after=e.clientY>row.getBoundingClientRect().top+row.getBoundingClientRect().height/2;const [m]=list.splice(i,1);const j=list.findIndex(m=>m.id===target);list.splice(j+(after?1:0),0,m);changes(1);render()}}dragId='';host.querySelectorAll('.vs-drop-before,.vs-drop-after,.vs-dragover').forEach(el=>el.classList.remove('vs-drop-before','vs-drop-after','vs-dragover')) });
    }
    document.addEventListener('shown.bs.tab', e => { if (e.target.id === 'reader-videos-tab') { active = true; render() } });
    document.addEventListener('hide.bs.tab', e => { if (e.target.id === 'reader-videos-tab') { active = false; if (screen === 'preview') previewInstance.hide(); destroyPlayer(); window.speechSynthesis?.cancel() } });
    document.addEventListener('click', e => { if (e.target.closest('#curriculumSidebarAccordion .sidebar-lesson-item,#curriculumSidebarAccordion .chapter-accordion-item .clean-accordion-btn,#curriculumSidebarAccordion .chapter-accordion-item .clean-accordion-toggle')) { const isSection = !!e.target.closest('.sidebar-lesson-item'); setTimeout(() => { if (screen === 'table') { scope = isSection ? 'section' : 'lesson'; activity = 'all'; if(active)render() } }, 0) } if (e.target.closest('[data-reader-tab="reader-videos-tab"]')) setTimeout(() => { active = true; render() }, 0) });
    const workspace = $('lessonReadingPreviewContainer'); if (workspace) new MutationObserver(() => { if (workspace.classList.contains('d-none')) { active = false; if (screen === 'preview') previewInstance.hide(); destroyPlayer(); window.speechSynthesis?.cancel() } }).observe(workspace, { attributes: true, attributeFilter: ['class'] });
    if ($('reader-videos-pane')?.classList.contains('active')) { active = true; render() }
  }
  root.VideoStudio = { mount, ...testAPI };
})(typeof window !== 'undefined' ? window : globalThis);
