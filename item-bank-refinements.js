/* Item bank interactions shared by initial and newly added rows. */
(() => {
  const byId=id=>document.getElementById(id);
  const option=(label,value)=>{const node=document.createElement('option');node.textContent=label;node.value=value;return node;};
  const notify=message=>window.showToast?.(message);
  function enhanceBadges(root){
    root.querySelectorAll('.question-item-row').forEach(row=>window.ItemBankBadges?.enhance(row));
    root.querySelectorAll('.question-item-row :is(.objective-chip,.activity-chip,.difficulty-chip,.audit-score-pill)').forEach(badge=>{
      const title=badge.getAttribute('data-bs-title')||badge.getAttribute('title')||'';
      if(!title||badge.classList.contains('d-none')||badge.closest('.d-none'))return;
      const clean=title.replace(/\s*\(Hover to remove\)/gi,'').replace(/\s*(?:·\s*)?Click for assignment options\.?/gi,'').trim();
      if(clean!==title)badge.setAttribute('data-bs-title',clean);
      const instance=window.bootstrap?.Tooltip?.getOrCreateInstance(badge,{title:()=>badge.getAttribute('data-bs-title'),trigger:'hover focus',container:'body',placement:'top'});
      if(instance&&badge.dataset.badgeTooltip!==clean){instance.setContent?.({'.tooltip-inner':clean});badge.dataset.badgeTooltip=clean;}
    });
  }
  document.addEventListener('DOMContentLoaded',()=>{
    enhanceBadges(document);
    const feed=byId('questionFeedList');
    if(feed)new MutationObserver(()=>enhanceBadges(document)).observe(feed,{childList:true,subtree:true});
    const dialog=document.createElement('dialog');dialog.className='existing-item-dialog';dialog.setAttribute('aria-labelledby','existingItemTitle');
    dialog.innerHTML=`<form id="existingItemForm"><header><h2 id="existingItemTitle">Add existing item</h2><button type="button" aria-label="Close" data-existing-close>×</button></header><div class="existing-item-body"><label for="existingLesson">Lesson</label><select class="form-select form-select-sm" id="existingLesson" required></select><label for="existingSection">Section</label><select class="form-select form-select-sm" id="existingSection" required></select><label for="existingGuid">Item GUID</label><input class="form-control form-control-sm" id="existingGuid" list="existingGuidOptions" placeholder="Paste a copied item GUID" required autocomplete="off"><datalist id="existingGuidOptions"></datalist><p class="small text-secondary">Choose an existing item or paste its GUID.</p><div id="existingItemPreview" class="existing-item-preview" hidden></div><p id="existingItemError" role="alert" class="text-danger small" hidden></p></div><footer><button type="button" class="btn btn-light border" data-existing-close>Cancel</button><button type="submit" class="btn btn-primary">Add to section</button></footer></form>`;
    document.body.append(dialog);
    const lessons=byId('existingLesson'),sections=byId('existingSection'),guid=byId('existingGuid'),error=byId('existingItemError'),preview=byId('existingItemPreview');
    const chapters=()=>[...document.querySelectorAll('#curriculumSidebarAccordion .chapter-accordion-item')];
    function updateSections(){sections.replaceChildren();const chapter=chapters().find((node,index)=>(node.dataset.chapterNum||String(index+1))===lessons.value);chapter?.querySelectorAll('.sidebar-lesson-item').forEach(row=>sections.add(option(row.querySelector('.lesson-title')?.textContent.trim()||row.dataset.lessonId,row.dataset.lessonId)));}
    function findItem(){return [...document.querySelectorAll('#questionFeedList .question-item-row')].find(row=>row.dataset.guid?.toLowerCase()===guid.value.trim().toLowerCase());}
    lessons.addEventListener('change',updateSections);
    guid.addEventListener('input',()=>{error.hidden=true;const row=findItem();preview.hidden=!row;preview.textContent=row?.querySelector('.question-stem-text')?.textContent.trim()||'';});
    byId('openExistingItem')?.addEventListener('click',()=>{
      lessons.replaceChildren();chapters().forEach((chapter,index)=>lessons.add(option(chapter.querySelector('.chapter-title')?.textContent.trim()||`Lesson ${index+1}`,chapter.dataset.chapterNum||String(index+1))));
      const current=document.querySelector('.sidebar-lesson-item.active')?.dataset.lessonId;lessons.value=current?.split('.')[0]||lessons.options[0]?.value;updateSections();if(current)sections.value=current;
      const seen=new Set();byId('existingGuidOptions').replaceChildren();document.querySelectorAll('#questionFeedList .question-item-row').forEach(row=>{if(seen.has(row.dataset.guid))return;seen.add(row.dataset.guid);byId('existingGuidOptions').append(option(row.querySelector('.question-stem-text')?.textContent.trim()||row.dataset.guid,row.dataset.guid));});
      guid.value='';preview.hidden=true;error.hidden=true;dialog.showModal();guid.focus();
    });
    dialog.querySelectorAll('[data-existing-close]').forEach(button=>button.addEventListener('click',()=>dialog.close()));
    byId('existingItemForm').addEventListener('submit',event=>{
      event.preventDefault();if(!event.target.reportValidity())return;
      const source=findItem(),section=sections.value;
      const fail=message=>{error.textContent=message;error.hidden=false;};
      if(!source){fail('This GUID is not available in the current item bank. Cross-course lookup needs a connected item service. No item has been added.');return;}
      const rows=[...byId('questionFeedList').querySelectorAll('.question-item-row')];
      if(rows.some(row=>row.dataset.guid===source.dataset.guid&&row.dataset.lesson===section)){fail('This item is already assigned to the selected section.');return;}
      const clone=source.cloneNode(true),unique=`existing-${Date.now()}`;
      clone.dataset.itemId=unique;clone.dataset.lesson=section;clone.hidden=false;clone.style.display='';clone.classList.remove('d-none');
      clone.querySelectorAll('[id]').forEach(node=>{const old=node.id;node.id=`${unique}-${old}`;clone.querySelectorAll('[for]').forEach(label=>{if(label.htmlFor===old)label.htmlFor=node.id;});});
      clone.querySelectorAll('[data-item-id]').forEach(node=>node.dataset.itemId=unique);
      clone.querySelectorAll('.item-checkbox').forEach(input=>{input.checked=false;input.value=unique;});
      clone.querySelectorAll('.dropdown-menu.show').forEach(node=>node.classList.remove('show'));
      clone.querySelectorAll('[aria-expanded="true"]').forEach(node=>node.setAttribute('aria-expanded','false'));
      const sectionLabel=clone.querySelector('.item-meta-section');if(sectionLabel){sectionLabel.textContent=section;sectionLabel.setAttribute('data-bs-title',`Curriculum Section: ${section}`);}
      const last=rows.filter(row=>row.dataset.lesson===section).at(-1);if(last)last.after(clone);else byId('questionFeedList').append(clone);
      dialog.close();document.querySelectorAll('.sidebar-lesson-item').forEach(node=>{if(node.dataset.lessonId===section)node.click();});document.dispatchEvent(new Event('item-bank-refresh'));clone.scrollIntoView({block:'center'});notify(`Item ${source.dataset.guid} added to section ${section}.`);
    });
  });
})();
