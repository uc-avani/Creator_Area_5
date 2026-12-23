/* Bridge to the unmodified uCertify renderer in this isolated component surface. */
(() => {
  let state = null;
  let scheduled = false;
  const originalGroups = JSON.parse(JSON.stringify(GROUPS));
  const originalBookGroups = JSON.parse(JSON.stringify(BOOK_GROUPS));
  function send(kind, detail = {}) {
    if (state) parent.postMessage({ channel: 'uc-reading-component', id: state.id, kind, ...detail }, '*');
  }
  function measure() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      const content = document.querySelector('#content');
      send('height', { height: Math.ceil(content.getBoundingClientRect().height) + 4 });
    });
  }
  function customizeEntry(entry, options) {
    const definitions = [entry.definition, ...(entry.variants || []).map(v => v.definition)].filter(Boolean);
    definitions.forEach(definition => {
      if (options.title) definition[4] = options.title;
      if (options.content) {
        let content = options.content;
        if (state.group === 'List') content = content.split('\n').join('|');
        if (state.group === 'Timeline') content = content.split('\n').join(';');
        definition[5] = content;
        if (state.group === 'Table') {
          const rows = content.split(/\n/).filter(line => line.trim()).map(line => line.split('|').map(value => esc(value.trim())));
          if (rows.length > 1) definition[6] = { headers: rows[0], rows: rows.slice(1) };
        }
      }
    });
    if (state.group === 'Table' && options.content) {
      const rows = options.content.split(/\n/).filter(line => line.trim()).map(line => line.split('|').map(value => value.trim()));
      if (rows.length > 1) { entry.tableHeaders = rows[0]; entry.tableRows = rows.slice(1); }
      if (options.title) entry.tableCaption = options.title;
    }
    if (state.group === 'Timeline' && options.content) {
      entry.timelineEvents = options.content.split(/\n/).filter(line => line.trim()).map((line, index) => {
        const values = line.split('|');
        return values.length > 1 ? [values[0].trim(), values[1].trim(), values.slice(2).join('|').trim()] : [String(index + 1), line.trim(), ''];
      });
    }
    if (entry.labels && options.content) entry.labels.forEach(label => { label.body = options.content; });
  }
  function safeSource(value) {
    try {
      const url = new URL(value, location.href);
      return ['https:', 'http:', 'data:', 'blob:', 'file:'].includes(url.protocol) ? url.href : '';
    } catch { return ''; }
  }
  function finishCard() {
    const card = document.querySelector('#content > .new-card');
    if (!card) return;
    const options = state.options || {};
    card.querySelectorAll('[data-add-book],.added-count,.add-to-book-row').forEach(node => node.remove());
    const settings = card.querySelector(':scope > details');
    if (settings) settings.open = state.mode === 'configure';
    // Embed reference cards keep their actual player inside settings in the source library.
    // Lift that same player into the reading surface instead of showing a catalog thumbnail.
    const live = card.querySelector('.embed-live-preview > .preview');
    if (live) {
      let stage = card.querySelector('.embed-reading-stage');
      if (!stage) { stage = document.createElement('div'); stage.className = 'embed-reading-stage'; card.insertBefore(stage, settings); }
      stage.append(live);
    }
    if (state.group === 'Others' && options.title) {
      const heading = card.querySelector('.preview h5');
      if (heading) heading.textContent = options.title;
    }
    if (state.type === 'link' && options.url) {
      const practice = card.querySelector('.practice');
      if (practice) { const link = document.createElement('a'); link.href = safeSource(options.url); link.target = '_blank'; link.rel = 'noopener'; link.textContent = options.title || options.url; practice.replaceChildren(link); }
    }
    if (state.type === 'instruction' && options.instructionText) {
      const practice = card.querySelector('.practice');
      if (practice) { const text = document.createElement('p'); text.textContent = options.instructionText; practice.replaceChildren(text); }
    }
    if (state.type === 'option-reference' && options.sequenceLetter) {
      const reference = card.querySelector('.practice b');
      if (reference) reference.parentElement.textContent = `Referenced option: ${options.sequenceLetter}`;
    }
    if (options.content && state.group === 'Multicolumn') {
      const lines = options.content.split('\n').filter(Boolean);
      card.querySelectorAll('.multi-column p').forEach((p, index) => { if (lines[index]) p.textContent = lines[index]; });
    }
    if (options.url && ['image', 'image-align', 'image-annotation'].includes(state.type)) {
      const image = card.querySelector('.network img');
      if (image) { image.src = safeSource(options.url); image.alt = options.alt || 'Reading illustration'; }
    }
    if (state.type === 'quote' && options.attribution) {
      const cite = card.querySelector('cite');
      if (cite) cite.textContent = options.attribution;
    }
    if (state.type === 'knowledge-check' && options.linkedQuestions?.length) {
      const practice = card.querySelector('.practice');
      if (practice) {
        practice.replaceChildren();
        options.linkedQuestions.forEach((question, index) => {
          const article = document.createElement('article');
          const label = document.createElement('h6'); label.textContent = `Question ${index + 1}`;
          const stem = document.createElement('p'); stem.textContent = question.stem;
          article.append(label, stem); practice.append(article);
        });
      }
    }
    if (options.url && ['media', 'embed'].includes(state.type)) {
      const preview = card.querySelector('.preview');
      if (preview) {
        const player = document.createElement(options.mediaType === 'Audio' ? 'audio' : 'video');
        player.controls = true; player.preload = 'metadata'; player.src = safeSource(options.url);
        player.style.width = '100%';
        const heading = document.createElement('h5'); heading.textContent = options.title || 'Media';
        preview.replaceChildren(heading, player);
      }
    }
    measure();
  }
  function publishSettings() {
    const card = document.querySelector('#content > .new-card');
    if (card) send('settings', { settings: captureSettings(card) });
  }
  function render(payload) {
    state = payload;
    document.body.dataset.readingMode = state.mode;
    // Each instance has its own copies, including variants used by changeDesignVariant().
    GROUPS.splice(0, GROUPS.length, ...JSON.parse(JSON.stringify(originalGroups)));
    BOOK_GROUPS.splice(0, BOOK_GROUPS.length, ...JSON.parse(JSON.stringify(originalBookGroups)));
    const group = GROUPS.find(g => g.id === state.group);
    const entry = group?.entries.find(e => e.id === state.entryId);
    if (!entry) { send('error', { message: 'This library variant is unavailable.' }); return; }
    customizeEntry(entry, state.options || {});
    BOOK_GROUPS.forEach(g => g.entries.forEach(e => { if (e.id === entry.id) customizeEntry(e, state.options || {}); }));
    const savedVariant = (state.settings || []).find(setting => setting.action === 'design-variant');
    document.querySelector('#content').innerHTML = newCard(group, entry, Number(savedVariant?.value || 0));
    const card = document.querySelector('#content > .new-card');
    restoreSettings(card, state.settings || []);
    finishCard();
    publishSettings();
    send('ready');
  }
  window.addEventListener('message', event => {
    if (event.source !== parent || event.data?.channel !== 'uc-reading-parent') return;
    if (event.data.kind === 'render') {
      try { render(event.data); }
      catch (error) { send('error', { message: error.message }); }
    }
    if (event.data.kind === 'capture') publishSettings();
  });
  // These listeners run after the source library's own delegated handlers.
  document.querySelector('#content').addEventListener('change', () => {
    finishCard(); publishSettings();
  });
  document.addEventListener('click', () => { measure(); });
  document.addEventListener('toggle', measure, true);
  document.addEventListener('load', measure, true);
  new ResizeObserver(measure).observe(document.querySelector('#content'));
  parent.postMessage({ channel: 'uc-reading-component', kind: 'booted' }, '*');
})();
