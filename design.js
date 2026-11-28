(() => {
  'use strict';

  const characters = window.FIREBUG_CHARACTERS || {};
  const archive = window.FIREBUG_ARCHIVE || {};
  const trainingAchievements = window.FIREBUG_TRAINING_ACHIEVEMENTS || [];
  const bestiary = window.FIREBUG_BESTIARY || [];
  const dailyModifiers = window.FIREBUG_DAILY_MODIFIERS || [];
  const publicCards = window.FIREBUG_CARDS || [];
  const worldEntries = window.FIREBUG_WORLD || [];
  const cardCategories = {
    normal: { name: '普通强化', className: 'normal' }, premium: { name: '至臻卡', className: 'premium' },
    active: { name: '主动异能', className: 'active' }, passive: { name: '被动异能', className: 'passive' }
  };
  const characterEntries = Object.entries(characters);
  const $ = (id) => document.getElementById(id);

  function escapeHTML(value) {
    return String(value ?? '').replace(/[&<>'"]/g, (character) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
    })[character]);
  }

  function inlineMarkdown(value) {
    return escapeHTML(value)
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  }

  function renderCharacters() {
    $('character-grid').innerHTML = characterEntries.map(([id, character], index) => `
      <article class="character-card" id="quick-${escapeHTML(id)}">
        <header class="character-card-header">
          <span class="character-number">${String(index + 1).padStart(2, '0')}</span>
          <div><h3>${escapeHTML(character.name)}<small>${escapeHTML(character.realName)}</small></h3><p class="character-title">${escapeHTML(character.title)}</p></div>
          <span class="element-badge">${escapeHTML(character.element)}</span>
        </header>
        <div class="character-stats">
          <div><span>生命</span><strong>${character.hp}</strong></div>
          <div><span>普攻</span><strong>${character.attack}</strong></div>
          <div><span>移速</span><strong>${character.speed}</strong></div>
          <div><span>普攻间隔</span><strong>${character.interval}s</strong></div>
        </div>
        <div class="character-skills">
          <div><small>自动 / ${escapeHTML(character.autoElement)}</small><strong>${escapeHTML(character.auto)}</strong><span>${character.autoCooldown}s</span></div>
          <div><small>技能 Q</small><strong>${escapeHTML(character.dual)}</strong><span>${character.qCooldown}s</span></div>
          <div><small>技能 E</small><strong>${escapeHTML(character.flame)}</strong><span>${character.eCooldown}s</span></div>
        </div>
        <p class="character-passive"><b>${escapeHTML(character.passive)}</b> · ${escapeHTML(character.passiveDescription)}<br>${escapeHTML(character.trait)}</p>
        <a class="character-rule-link" href="#character-${escapeHTML(id)}">查看完整机制、专属卡与共鸣 →</a>
      </article>
    `).join('');
  }

  function renderLiveData() {
    $('bestiary-grid').innerHTML = bestiary.map((entry, index) => `
      <article class="training-record"><span>${String(index + 1).padStart(2, '0')}</span><div><h3>${escapeHTML(entry.name)}</h3><p>${escapeHTML(entry.description)}</p></div><b>${escapeHTML(entry.family)}</b></article>
    `).join('');
    $('daily-modifier-grid').innerHTML = dailyModifiers.map((entry, index) => `
      <article class="training-record"><span>${String(index + 1).padStart(2, '0')}</span><div><h3>${escapeHTML(entry.name)}</h3><p>${escapeHTML(entry.description)}</p></div><b>DAILY</b></article>
    `).join('');
  }

  function renderWorldAndCards() {
    $('world-grid').innerHTML = worldEntries.map((entry, index) => `
      <article class="training-record world-record"><span>${String(index + 1).padStart(2, '0')}</span><div><h3>${escapeHTML(entry.title)}</h3><p>${entry.paragraphs.map(escapeHTML).join('<br><br>')}</p></div><b>WORLD</b></article>
    `).join('');
    $('card-grid').innerHTML = publicCards.map((card, index) => {
      const category = cardCategories[card.category];
      return `<article class="training-record card-record card-${category.className}" data-category="${card.category}"><span>${String(index + 1).padStart(3, '0')}</span><div><h3>${escapeHTML(card.icon)} ${escapeHTML(card.name)}</h3><p>${escapeHTML(card.description)}</p></div><b>${escapeHTML(category.name)}${card.cooldown ? `<br>${card.cooldown}s` : ''}<br>${escapeHTML(card.id)}</b></article>`;
    }).join('');
    filterCards();
  }

  function filterCards() {
    const query = $('card-search').value.trim().toLocaleLowerCase();
    const category = $('card-category').value;
    let matches = 0;
    document.querySelectorAll('#card-grid .card-record').forEach((record) => {
      const visible = (!category || record.dataset.category === category) && (!query || record.textContent.toLocaleLowerCase().includes(query));
      record.hidden = !visible;
      if (visible) matches += 1;
    });
    $('card-search-count').textContent = query || category ? `${matches} 项` : '';
  }

  function renderTraining() {
    $('training-total').textContent = `${String(trainingAchievements.length).padStart(2, '0')} RECORDS`;
    $('training-grid').innerHTML = trainingAchievements.map((achievement, index) => `
      <article class="training-record">
        <span>${String(index + 1).padStart(2, '0')}</span>
        <div><h3>${escapeHTML(achievement.name)}</h3><p>${escapeHTML(achievement.description)}</p></div>
        <b>× ${achievement.target}</b>
      </article>
    `).join('');
  }

  function renderMarkdown(markdown) {
    const lines = markdown.replace(/\r\n/g, '\n').split('\n');
    const toc = [];
    let html = '';
    let sectionOpen = false;
    let listType = '';
    let paragraph = [];
    let inCode = false;
    let codeLines = [];
    let chapter = 0;

    function closeParagraph() {
      if (!paragraph.length) return;
      html += `<p>${paragraph.map(inlineMarkdown).join('<br>')}</p>`;
      paragraph = [];
    }

    function closeList() {
      if (!listType) return;
      html += `</${listType}>`;
      listType = '';
    }

    function closeBlocks() {
      closeParagraph();
      closeList();
    }

    function openSection(className = '') {
      closeBlocks();
      if (sectionOpen) html += '</section>';
      html += `<section class="manual-section ${className}">`;
      sectionOpen = true;
    }

    lines.forEach((line) => {
      if (/^```/.test(line)) {
        closeBlocks();
        if (inCode) {
          html += `<pre><code>${escapeHTML(codeLines.join('\n'))}</code></pre>`;
          codeLines = [];
          inCode = false;
        } else {
          inCode = true;
        }
        return;
      }
      if (inCode) {
        codeLines.push(line);
        return;
      }
      if (!line.trim()) {
        closeBlocks();
        return;
      }

      const heading = line.match(/^(#{1,3})\s+(.+)$/);
      if (heading) {
        const level = heading[1].length;
        const title = heading[2];
        if (level === 1 && chapter === 0 && !sectionOpen) return;
        if (level === 2) {
          chapter += 1;
          const id = `chapter-${chapter}`;
          openSection();
          html += `<h2 id="${id}">${inlineMarkdown(title)}</h2>`;
          toc.push({ id, title });
          return;
        }
        closeBlocks();
        if (!sectionOpen) openSection('manual-prologue');
        if (level === 3) {
          const characterHeading = title.match(/^5\.(\d+)\s/);
          const characterId = characterHeading ? characterEntries[Number(characterHeading[1]) - 1]?.[0] : '';
          html += `<h3${characterId ? ` id="character-${escapeHTML(characterId)}"` : ''}>${inlineMarkdown(title)}</h3>`;
        } else {
          html += `<h1>${inlineMarkdown(title)}</h1>`;
        }
        return;
      }

      if (!sectionOpen) openSection('manual-prologue');
      const unordered = line.match(/^-\s+(.+)$/);
      const ordered = line.match(/^\d+\.\s+(.+)$/);
      if (unordered || ordered) {
        closeParagraph();
        const nextList = unordered ? 'ul' : 'ol';
        if (listType !== nextList) {
          closeList();
          listType = nextList;
          html += `<${listType}>`;
        }
        html += `<li>${inlineMarkdown((unordered || ordered)[1])}</li>`;
        return;
      }
      closeList();
      paragraph.push(line);
    });

    closeBlocks();
    if (inCode) html += `<pre><code>${escapeHTML(codeLines.join('\n'))}</code></pre>`;
    if (sectionOpen) html += '</section>';
    return { html, toc };
  }

  function scrollToLocationHash() {
    if (!location.hash) return;
    try {
      const target = $(decodeURIComponent(location.hash.slice(1)));
      if (!target) return;
      const root = document.documentElement;
      const scrollBehavior = root.style.scrollBehavior;
      root.style.scrollBehavior = 'auto';
      target.scrollIntoView({ block: 'start' });
      root.style.scrollBehavior = scrollBehavior;
    } catch (_) {}
  }

  async function loadManual() {
    try {
      const response = await fetch('GAME_DESIGN.md', { cache: 'no-cache' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const { html, toc } = renderMarkdown(await response.text());
      $('manual-content').innerHTML = html;
      $('manual-status').hidden = true;
      $('chapter-nav').innerHTML = toc.map(({ id, title }) => `<a href="#${id}">${escapeHTML(title)}</a>`).join('');
      $('mobile-chapter-nav').innerHTML = toc.map(({ id, title }) => `<a href="#${id}">${escapeHTML(title.replace(/^\d+\.\s*/, ''))}</a>`).join('');
      $('mobile-chapter-nav').querySelectorAll('a').forEach((link) => {
        link.addEventListener('click', () => { document.querySelector('.mobile-toc').open = false; });
      });
      scrollToLocationHash();
    } catch (error) {
      $('manual-status').className = 'error-message';
      $('manual-status').innerHTML = `规则读取失败，请刷新重试，或打开 <a href="GAME_DESIGN.md">GAME_DESIGN.md</a>。`;
      console.error('Unable to load Firebug design manual:', error);
    }
  }

  function filterRules() {
    const query = $('rule-search').value.trim().toLocaleLowerCase();
    let matches = 0;
    document.querySelectorAll('#manual-content .manual-section, #character-grid .character-card').forEach((section) => {
      const visible = !query || section.textContent.toLocaleLowerCase().includes(query);
      section.hidden = !visible;
      if (visible) matches += 1;
    });
    $('rule-search-count').textContent = query ? `${matches} 项` : '';
  }

  function archiveGroup(title, count, records) {
    return `<section class="archive-group"><h4>${escapeHTML(title)} <span>${count}</span></h4>${records.join('')}</section>`;
  }

  function renderArchive(id) {
    const data = archive[id];
    if (!data) return;
    const index = Object.keys(archive).indexOf(id);
    const groups = [];
    groups.push(archiveGroup('详细档案', '03', data.details.map((entry) => `
      <article class="archive-record"><small>${escapeHTML(entry.type)}</small><h5>${escapeHTML(entry.title)}</h5><p>${escapeHTML(entry.text)}</p></article>
    `)));
    groups.push(archiveGroup('个人资料', '24', [`<dl class="profile-list">${data.profile.map((entry) => `
      <div class="profile-row archive-record"><dt>${escapeHTML(entry.label)}</dt><dd>${escapeHTML(entry.value)}</dd></div>
    `).join('')}</dl>`]));
    groups.push(archiveGroup('专属成就', '02', data.achievements.map((entry) => `
      <article class="archive-record"><small>ACHIEVEMENT</small><h5>${escapeHTML(entry.name)}</h5><p>${escapeHTML(entry.description)}</p><p class="requirement">解锁条件：${escapeHTML(entry.requirement)}</p></article>
    `)));
    groups.push(archiveGroup('专属彩蛋', '01', [`
      <article class="archive-record"><small>EASTER EGG</small><h5>${escapeHTML(data.easterEgg.name)}</h5><p>${escapeHTML(data.easterEgg.text)}</p><p class="requirement">${escapeHTML(data.easterEgg.condition)}</p></article>
    `]));
    groups.push(archiveGroup('分级死亡文案', String(data.death.length).padStart(2, '0'), data.death.map((entry) => `
      <article class="archive-record"><small>${escapeHTML(entry.tag)}</small><p>${escapeHTML(entry.text)}</p></article>
    `)));
    groups.push(archiveGroup('金币复活文案', '02', [
      `<article class="archive-record"><small>金币足够 / {c} = 复活价格</small><p>${escapeHTML(data.revive.enough)}</p></article>`,
      `<article class="archive-record"><small>金币不足 / {g} = 缺少金币</small><p>${escapeHTML(data.revive.insufficient)}</p></article>`
    ]));

    $('archive-content').innerHTML = `
      <header class="archive-identity"><span>${String(index + 1).padStart(2, '0')}</span><div><h3>${escapeHTML(data.name)}<small>${escapeHTML(data.realName)}</small></h3><p>34 项原始档案内容 · 另含 ${data.death.length + 2} 条死亡与复活文案</p></div></header>
      ${groups.join('')}<p id="archive-empty" class="archive-empty" hidden>当前人物没有匹配的内容。</p>
    `;
    $('archive-search').value = '';
    $('archive-search-count').textContent = '';
    $('archive-character-tabs').querySelectorAll('button').forEach((button) => {
      const selected = button.dataset.archiveCharacter === id;
      button.setAttribute('aria-selected', String(selected));
      button.tabIndex = selected ? 0 : -1;
    });
  }

  function filterArchive() {
    const query = $('archive-search').value.trim().toLocaleLowerCase();
    let matches = 0;
    document.querySelectorAll('#archive-content .archive-record').forEach((record) => {
      const visible = !query || record.textContent.toLocaleLowerCase().includes(query);
      record.hidden = !visible;
      if (visible) matches += 1;
    });
    document.querySelectorAll('#archive-content .archive-group').forEach((group) => {
      group.hidden = !group.querySelector('.archive-record:not([hidden])');
    });
    $('archive-empty').hidden = matches !== 0;
    $('archive-search-count').textContent = query ? `${matches} 项` : '';
  }

  function setupArchives() {
    const ids = Object.keys(archive);
    $('archive-character-tabs').innerHTML = ids.map((id, index) => `
      <button type="button" role="tab" data-archive-character="${escapeHTML(id)}" aria-selected="${index === 0}" aria-controls="archive-content" tabindex="${index === 0 ? 0 : -1}">${escapeHTML(archive[id].name)}</button>
    `).join('');
    $('archive-character-tabs').addEventListener('click', (event) => {
      const button = event.target.closest('[data-archive-character]');
      if (button) renderArchive(button.dataset.archiveCharacter);
    });
    $('archive-character-tabs').addEventListener('keydown', (event) => {
      if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
      event.preventDefault();
      const current = ids.indexOf(document.activeElement.dataset.archiveCharacter);
      if (current < 0) return;
      const direction = event.key === 'ArrowRight' ? 1 : -1;
      const next = ids[(current + direction + ids.length) % ids.length];
      renderArchive(next);
      $(`archive-character-tabs`).querySelector(`[data-archive-character="${next}"]`).focus();
    });
    $('archive-search').addEventListener('input', filterArchive);
    renderArchive(ids[0]);
  }

  renderCharacters();
  renderLiveData();
  renderWorldAndCards();
  renderTraining();
  setupArchives();
  $('rule-search').addEventListener('input', filterRules);
  $('card-search').addEventListener('input', filterCards);
  $('card-category').addEventListener('change', filterCards);
  window.addEventListener('hashchange', scrollToLocationHash);
  window.addEventListener('load', () => setTimeout(scrollToLocationHash, 0));
  document.fonts?.ready.then(scrollToLocationHash);
  loadManual();
})();
