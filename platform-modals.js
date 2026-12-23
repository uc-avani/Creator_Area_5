/* Registers dynamic modal surfaces without changing their actions or event bindings. */
(() => {
  // The same severity deductions and grade vocabulary drive every audit report.
  window.ItemBankComponents = Object.assign(window.ItemBankComponents || {}, {
    auditSummary(issues) {
      const open = issues.filter(issue => !issue.resolved);
      const count = severity => open.filter(issue => (issue.severity || issue.sev) === severity).length;
      const critical = count('critical'), medium = count('medium'), suggestion = count('suggestion');
      const score = Math.max(0,100-critical*15-medium*10-suggestion*2);
      return {critical,medium,suggestion,score,openCount:open.length,
        scoreCls:score>=90?'':score>=70?'is-warn':'is-low',
        gradeCls:critical?'is-critical':medium?'is-warn':suggestion?'is-suggestion':'',
        gradeText:critical?'Critical Blocker':medium?'Needs Fix':suggestion?'Minor Polish':'Ready'};
    }
  });
  const confirmations=new Set(['deleteConfirmModal','removeItemModal','removeActivityConfirmModal']);
  function register(root){
    const surfaces=[...(root.matches?.('.modal,dialog,.slide-modal-overlay')?[root]:[]),...root.querySelectorAll('.modal,dialog,.slide-modal-overlay')];
    surfaces.forEach(modal=>{
      if(modal.dataset.platformModal)return;
      modal.dataset.platformModal='true';
      if(confirmations.has(modal.id))modal.classList.add('platform-confirmation');
      const title=modal.querySelector('.modal-title,h2,h3,h4,h5,h6');
      if(title&&!document.getElementById(modal.getAttribute('aria-labelledby'))){title.id ||= `${modal.id||'platform-modal'}-title`;modal.setAttribute('aria-labelledby',title.id);}
      modal.querySelectorAll('.btn-close').forEach(button=>{if(!button.hasAttribute('aria-label'))button.setAttribute('aria-label','Close');});
      const card=modal.querySelector('.slide-modal-card');
      if(card){
        const header=card.firstElementChild;
        if(header?.querySelector('h2,h3,h4,h5,h6'))header.classList.add('platform-modal-header');
        const last=card.lastElementChild;
        if(last?.matches('button.btn')){const footer=document.createElement('div');footer.className='platform-modal-footer';card.append(footer);footer.append(last);last.classList.remove('w-100');}
        if(last?.matches('div')&&last.querySelector('.btn')&&!last.querySelector('input,select,textarea,p,table'))last.classList.add('platform-modal-footer');
      }
    });
  }
  // Keep each original select as the form's source of truth, but render the
  // catalogue's bounded checklist/context menu for all single-select modal fields.
  const modalSelector = '.modal,dialog,.slide-modal-overlay';
  const selectViews = new WeakMap();
  let selectSequence = 0;
  function syncSelect(select) {
    const view = selectViews.get(select);
    if (!view) return;
    const {button,menu,wrapper,fieldLabel} = view;
    wrapper.hidden = select.hidden || select.classList.contains('d-none');
    const selected = select.selectedOptions[0];
    const label = selected?.textContent.trim() || 'Select…';
    button.textContent = label;
    button.title = label;
    button.setAttribute('aria-label',fieldLabel + ' : ' + label);
    button.disabled = select.disabled;
    button.classList.toggle('is-invalid', select.classList.contains('is-invalid'));
    const options = Array.from(select.options);
    const signature = JSON.stringify([select.disabled,options.map((option,index) => [index,option.value,option.textContent,option.selected,option.disabled,option.parentElement?.disabled,option.hidden])]);
    if (signature === view.signature) return;
    view.signature = signature;
    menu.replaceChildren();
    options.forEach((option,index) => {
      if (option.hidden) return;
      const li = document.createElement('li');
      const choice = document.createElement('button');
      choice.type = 'button';
      choice.className = 'dropdown-item' + (option.selected ? ' active' : '');
      choice.textContent = option.textContent.trim();
      choice.disabled = option.disabled || !!option.parentElement?.disabled || select.disabled;
      choice.setAttribute('role','option');
      choice.setAttribute('aria-selected',String(option.selected));
      choice.addEventListener('click',() => {
        if (choice.disabled || select.disabled) return;
        if (select.selectedIndex !== index) {
          select.selectedIndex = index;
          select.dispatchEvent(new Event('input',{bubbles:true}));
          select.dispatchEvent(new Event('change',{bubbles:true}));
        }
        syncSelect(select);
        window.bootstrap?.Dropdown.getInstance(button)?.hide();
        button.focus();
      });
      li.append(choice);
      menu.append(li);
    });
  }
  function enhanceSelect(select) {
    if (!select.closest(modalSelector) || select.multiple || select.size > 1 || select.dataset.ibNativeOnly === 'true' || !window.bootstrap?.Dropdown) return;
    if (selectViews.has(select)) { syncSelect(select); return; }
    const label = Array.from(select.labels || []).map(el => {const clone=el.cloneNode(true);clone.querySelectorAll('select,button').forEach(node=>node.remove());return clone.textContent.replace(/\s+/g,' ').trim();}).join(' ') || select.getAttribute('aria-label') || 'Select option';
    const wrapper = document.createElement('div');
    wrapper.className = 'dropdown ib-checklist-dd ib-modal-select';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'form-select ib-checklist-btn ib-form-control';
    if (select.classList.contains('form-select-sm')) button.classList.add('form-select-sm');
    button.setAttribute('data-bs-toggle','dropdown');
    button.setAttribute('aria-expanded','false');
    button.setAttribute('aria-haspopup','listbox');
    button.setAttribute('aria-label',label);
    const menu = document.createElement('ul');
    menu.className = 'dropdown-menu ib-context-menu ib-checklist-menu';
    menu.id = 'ib-modal-options-' + (++selectSequence);
    menu.setAttribute('role','listbox');
    button.setAttribute('aria-controls',menu.id);
    selectViews.set(select,{button,menu,wrapper,fieldLabel:label,signature:null});
    select.before(wrapper);
    wrapper.append(select,button,menu);
    select.classList.add('ib-modal-native-select');
    select.tabIndex = -1;
    select.setAttribute('aria-hidden','true');
    select.addEventListener('change',()=>syncSelect(select));
    select.addEventListener('invalid',event=>{event.preventDefault();button.classList.add('is-invalid');button.focus();});
    button.addEventListener('show.bs.dropdown',()=>syncSelect(select));
    Array.from(select.labels || []).forEach(el => el.addEventListener('click',event => {
      if (!wrapper.contains(event.target) && !select.disabled) {event.preventDefault();button.focus();}
    }));
    new window.bootstrap.Dropdown(button, {
      popperConfig: {modifiers:[{name:'preventOverflow',options:{boundary:select.closest('.modal-content,.slide-modal-card,dialog') || select.closest(modalSelector)}}]}
    });
    syncSelect(select);
  }
  function scanSelects(root) {
    if (root.matches?.('select')) enhanceSelect(root);
    root.querySelectorAll?.('select').forEach(enhanceSelect);
  }
  document.addEventListener('DOMContentLoaded',()=>{
    register(document);
    scanSelects(document);
    const observer = new MutationObserver(changes=>{
      const selects = new Set();
      changes.forEach(change=>{
        const select = change.target.closest?.('select');
        if (select) selects.add(select);
        if (change.target.matches?.('dialog[open]')) scanSelects(change.target);
        if(change.type==='childList') change.addedNodes.forEach(node=>{
          if(node.nodeType!==1)return;
          register(node);
          scanSelects(node);
        });
      });
      selects.forEach(enhanceSelect);
    });
    observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['disabled','selected','open','hidden']});
    document.addEventListener('shown.bs.modal',event=>scanSelects(event.target));
    ['input','change','click','reset'].forEach(name=>document.addEventListener(name,event=>{
      const modal=event.target.closest?.(modalSelector);
      if(modal) queueMicrotask(()=>scanSelects(modal));
    }));
  });
})();
