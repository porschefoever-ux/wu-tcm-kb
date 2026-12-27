(function () {
  'use strict';

  const DB = window.WU_DB;
  const PAGES = window.WU_PAGES;
  if (!DB) {
    document.getElementById('resultsGrid').innerHTML =
      '<div class="empty-state">資料庫尚未載入，請確認 data_db.js 存在。</div>';
    return;
  }

  // Simplified -> Traditional quick query normalizer for user input tolerance
  const S2T_MAP = {
    '发':'發','热':'熱','寒':'寒','风':'風','湿':'濕','燥':'燥','虚':'虛','实':'實',
    '气':'氣','血':'血','阴':'陰','阳':'陽','脏':'臟','腑':'腑','经':'經','络':'絡',
    '证':'證','症':'症','药':'藥','剂':'劑','汤':'湯','丸':'丸','散':'散','饮':'飲',
    '黄':'黃','芪':'耆','术':'朮','姜':'薑','干':'乾','归':'歸','参':'參','连':'連',
    '翘':'翹','壳':'殼','麦':'麥','枣':'棗','泽':'澤','泻':'瀉','猪':'豬','鸡':'雞',
    '龙':'龍','蛎':'蠣','龟':'龜','鳖':'鱉','芦':'蘆','苏':'蘇','葱':'蔥','独':'獨',
    '细':'細','苍':'蒼','陈':'陳','远':'遠','莲':'蓮','郁':'鬱','曲':'麴','里':'裡',
    '脉':'脈','头痛':'頭痛','头':'頭','痛':'痛','胀':'脹','满':'滿','闷':'悶','呕':'嘔',
    '吐':'吐','泻':'瀉','秘':'秘','肿':'腫','痒':'癢','疮':'瘡','疹':'疹','癌':'癌',
    '瘤':'瘤','结':'結','节':'節','肾':'腎','肝':'肝','脾':'脾','肺':'肺','心':'心',
    '胆':'膽','胃':'胃','肠':'腸','脑':'腦','压':'壓','糖':'糖','尿':'尿','闭':'閉',
    '经':'經','带':'帶','产':'產','孕':'孕','儿':'兒','惊':'驚','痫':'癇','瘫':'癱',
    '痹':'痹','痉':'痙','挛':'攣','厥':'厥','逆':'逆','烦':'煩','躁':'躁','眠':'眠',
    '梦':'夢','汗':'汗','渴':'渴','饮':'飲','食':'食','纳':'納','呆':'呆','厌':'厭',
    '酸':'酸','嗳':'噯','呃':'呃','痢':'痢','痔':'痔','淋':'淋','浊':'濁','遗':'遺',
    '滑':'滑','涩':'澀','迟':'遲','数':'數','弦':'弦','紧':'緊','缓':'緩','细':'細',
    '沉':'沉','浮':'浮','腻':'膩','薄':'薄','剥':'剝','裂':'裂','齿':'齒','痕':'痕',
    '瘀':'瘀','痰':'痰','浊':'濁','毒':'毒','温':'溫','补':'補','清':'清','解':'解',
    '调':'調','和':'和','升':'升','降':'降','敛':'斂','固':'固','涩':'澀','通':'通',
    '润':'潤','养':'養','滋':'滋','潜':'潛','镇':'鎮','安':'安','开':'開','窍':'竅',
    '乌':'烏','吴':'吳','茱':'茱','萸':'萸','僵':'僵','蚕':'蠶','蝉':'蟬','蝎':'蠍',
    '蜈':'蜈','蚣':'蚣','蛭':'蛭','虻':'虻','蟅':'䗪','虫':'蟲','苇':'葦','蔞':'蔞',
    '蒌':'蔞','朴':'朴','栀':'梔','茵':'茵','陈':'陳','菊':'菊','芽':'芽','薏':'薏',
    '苡':'苡','银':'銀','麻':'麻','桂':'桂','附':'附','胶':'膠','苁':'蓯','蓉':'蓉',
    '菟':'菟','丝':'絲','蛇':'蛇','膝':'膝','瞿':'瞿','侧':'側','柏':'柏','栀':'梔',
    '激':'激','素':'素','免':'免','疫':'疫','抗':'抗','炎':'炎','镇':'鎮','补':'補',
    '钙':'鈣','铁':'鐵','维':'維','疱':'皰','疮':'瘡','咽':'咽','峡':'峽','角':'角',
    '膜':'膜','宫':'宮','颈':'頸','腺':'腺','增':'增','生':'生','前':'前','列':'列',
    '管':'管','哮':'哮','喘':'喘','咳':'咳','嗽':'嗽','鼻':'鼻','窦':'竇','耳':'耳',
    '鸣':'鳴','聋':'聾','眩':'眩','晕':'暈','悸':'悸','颤':'顫','衰':'衰','梗':'梗'
  };

  function normalizeQuery(str) {
    if (!str) return '';
    let out = '';
    for (const ch of str.trim()) {
      out += S2T_MAP[ch] || ch;
    }
    return out.toLowerCase();
  }

  // Build synonym lookup map
  const SYN_MAP = new Map();
  (DB.synonyms || []).forEach(group => {
    const normGroup = group.map(g => normalizeQuery(g));
    normGroup.forEach(term => {
      if (!SYN_MAP.has(term)) SYN_MAP.set(term, new Set());
      normGroup.forEach(other => SYN_MAP.get(term).add(other));
    });
  });

  function expandTerm(rawTerm) {
    const t = normalizeQuery(rawTerm);
    const set = new Set([t]);
    if (SYN_MAP.has(t)) {
      SYN_MAP.get(t).forEach(s => set.add(s));
    } else {
      // Partial match into synonym groups for longer colloquial phrases
      for (const [k, groupSet] of SYN_MAP.entries()) {
        if (t.length >= 2 && (k === t || (k.length >= 2 && t.includes(k) && k.length >= t.length - 1))) {
          groupSet.forEach(s => set.add(s));
        }
      }
    }
    return Array.from(set);
  }

  // Persistent local state (Favorites, Recent Searches, Personal Notes, Compare List)
  const LS_FAVS = 'wu_tcm_favs_v1';
  const LS_RECENT = 'wu_tcm_recent_v1';
  const LS_NOTES = 'wu_tcm_notes_v1';

  const state = {
    tab: 'all',
    meridian: 'ALL',
    book: 'ALL',
    query: '',
    chipTerms: [],
    onlyFavs: false,
    quickPanel: null,
    favs: new Set(JSON.parse(localStorage.getItem(LS_FAVS) || '[]')),
    recent: JSON.parse(localStorage.getItem(LS_RECENT) || '[]'),
    notes: JSON.parse(localStorage.getItem(LS_NOTES) || '{}'),
    compare: [], // array of {kind, id}
    pageLimit: 40
  };

  function saveFavs() { localStorage.setItem(LS_FAVS, JSON.stringify(Array.from(state.favs))); }
  function saveRecent() { localStorage.setItem(LS_RECENT, JSON.stringify(state.recent.slice(0, 14))); }
  function saveNotes() { localStorage.setItem(LS_NOTES, JSON.stringify(state.notes)); }

  function addRecent(q) {
    const clean = (q || '').trim();
    if (!clean || clean.length < 2) return;
    state.recent = [clean, ...state.recent.filter(x => x !== clean)].slice(0, 14);
    saveRecent();
  }

  // Pre-build searchable text blobs for blazing fast scoring
  function buildFormulaBlob(f) {
    return normalizeQuery([
      f.name, ...(f.aliases || []), f.category, f.meridian,
      f.composition_teacher, f.composition_supplement, ...(f.composition_herbs || []),
      f.functions, ...(f.symptoms || []), ...(f.diseases || []),
      f.pattern_points, f.pathogenesis, f.differentiation,
      ...(f.modifications || []).map(m => `${m.condition} ${m.action}`),
      f.dosage_ratio, f.usage_frequency, f.course_timing, f.contraindications,
      ...(f.teacher_pearls || []),
      ...(f.cases || []).map(c => `${c.title} ${c.presentation} ${c.diagnosis_logic} ${c.prescription}`),
      ...(f.comparisons || []).map(c => `${c.target} ${c.difference}`),
      state.notes[`formula:${f.id}`] || ''
    ].join(' '));
  }

  function buildHerbBlob(h) {
    return normalizeQuery([
      h.name, h.display_name, h.meridian_role, h.meridian,
      h.yaozheng_core, h.pharmacology,
      ...(h.symptoms || []), ...(h.diseases || []),
      h.dosage_usage,
      ...(h.pairings_modifications || []).map(m => `${m.condition} ${m.action}`),
      h.contraindications, ...(h.teacher_pearls || []),
      ...(h.related_formulas || []),
      ...(h.cases || []).map(c => `${c.title} ${c.presentation} ${c.prescription}`),
      ...(h.comparisons || []).map(c => `${c.target} ${c.difference}`),
      state.notes[`herb:${h.id}`] || ''
    ].join(' '));
  }

  function buildConceptBlob(c) {
    return normalizeQuery([
      c.title, c.type, c.meridian, c.summary, ...(c.details || []),
      ...(c.symptoms || []), ...(c.diseases || []),
      ...(c.related_formulas || []), ...(c.related_herbs || []),
      c.contraindications,
      ...(c.cases || []).map(x => `${x.title} ${x.presentation} ${x.prescription}`),
      state.notes[`concept:${c.id}`] || ''
    ].join(' '));
  }

  function buildCaseBlob(k) {
    return normalizeQuery([
      k.title, k.parent_name, k.meridian, k.presentation,
      k.diagnosis_logic, k.prescription, k.outcome, k.source
    ].join(' '));
  }

  function buildChapterBlob(ch) {
    return normalizeQuery([
      ch.book_title, ch.chapter, ch.section, ch.summary,
      ...(ch.key_points || []), ...(ch.mentioned_formulas || []), ...(ch.mentioned_herbs || [])
    ].join(' '));
  }

  const INDEX = {
    formulas: DB.formulas.map(f => ({ kind: 'formula', item: f, blob: buildFormulaBlob(f) })),
    herbs: DB.herbs.map(h => ({ kind: 'herb', item: h, blob: buildHerbBlob(h) })),
    concepts: DB.concepts.map(c => ({ kind: 'concept', item: c, blob: buildConceptBlob(c) })),
    cases: DB.cases.map(k => ({ kind: 'case', item: k, blob: buildCaseBlob(k) })),
    chapters: DB.chapters.map(ch => ({ kind: 'chapter', item: ch, blob: buildChapterBlob(ch) }))
  };

  // Lookup maps for cross-linking
  const FORMULA_BY_NAME = new Map();
  DB.formulas.forEach(f => {
    FORMULA_BY_NAME.set(f.name, f);
    (f.aliases || []).forEach(a => { if (!FORMULA_BY_NAME.has(a)) FORMULA_BY_NAME.set(a, f); });
  });
  const HERBS_BY_NAME = new Map();
  DB.herbs.forEach(h => {
    if (!HERBS_BY_NAME.has(h.name)) HERBS_BY_NAME.set(h.name, []);
    HERBS_BY_NAME.get(h.name).push(h);
  });

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function getActiveTerms() {
    const typed = state.query.trim().split(/[\s,，、+＋]+/).filter(Boolean);
    const all = [...state.chipTerms];
    typed.forEach(t => { if (!all.includes(t)) all.push(t); });
    return all;
  }

  function highlightText(text, expandedGroups) {
    let html = esc(text);
    if (!expandedGroups || !expandedGroups.length) return html;
    const words = Array.from(new Set(expandedGroups.flat())).filter(w => w.length >= 1).sort((a, b) => b.length - a.length).slice(0, 24);
    if (!words.length) return html;
    const pat = new RegExp(`(${words.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'gi');
    return html.replace(pat, '<mark>$1</mark>');
  }

  function matchesMeridian(itemMeridian) {
    if (state.meridian === 'ALL') return true;
    const m = itemMeridian || '';
    if (state.meridian === 'OTHER') {
      return !['太陽', '少陽', '陽明', '太陰', '少陰', '厥陰'].some(k => m.includes(k));
    }
    return m.includes(state.meridian);
  }

  function matchesBook(entry) {
    if (state.book === 'ALL') return true;
    const item = entry.item;
    if (entry.kind === 'chapter') return item.book_title === state.book;
    if (entry.kind === 'case') return (item.source || '').includes(state.book);
    return (item.sources || []).some(s => (s.book || '') === state.book);
  }

  function scoreRecord(entry, rawTerms, expandedGroups) {
    const item = entry.item;
    if (state.onlyFavs) {
      const fk = `${entry.kind}:${item.id || item.section_id}`;
      if (!state.favs.has(fk)) return null;
    }
    if (!matchesBook(entry)) return null;
    if (entry.kind !== 'chapter' && !matchesMeridian(item.meridian)) return null;
    if (!rawTerms.length) return { entry, score: 1, matchedCount: 0, matchedTerms: [] };

    const title = normalizeQuery(item.name || item.display_name || item.title || item.section || '');
    let score = 0;
    let matchedCount = 0;
    const matchedTerms = [];

    for (let i = 0; i < rawTerms.length; i++) {
      const raw = normalizeQuery(rawTerms[i]);
      const group = expandedGroups[i];
      let hit = false;
      if (title === raw) {
        score += 120;
        hit = true;
      } else if (title.includes(raw)) {
        score += 65;
        hit = true;
      } else if (entry.blob.includes(raw)) {
        score += 30;
        hit = true;
      } else {
        for (const syn of group) {
          if (syn !== raw && entry.blob.includes(syn)) {
            score += 16;
            hit = true;
            break;
          }
        }
      }
      if (hit) {
        matchedCount++;
        matchedTerms.push(rawTerms[i]);
      }
    }
    if (matchedCount === 0) return null;
    // Strong boost for matching ALL multi-symptom terms
    if (rawTerms.length > 1 && matchedCount === rawTerms.length) {
      score += 80;
    }
    score += matchedCount * 25;
    return { entry, score, matchedCount, matchedTerms };
  }

  function searchFullText(rawTerms, expandedGroups) {
    if (!PAGES) return [];
    const results = [];
    const bookIds = Object.keys(PAGES).filter(bid => state.book === 'ALL' || PAGES[bid].title === state.book);
    for (const bid of bookIds) {
      const book = PAGES[bid];
      for (const p of book.pages) {
        const text = p.t || '';
        if (!text) continue;
        const norm = normalizeQuery(text);
        if (!rawTerms.length) {
          if (p.bp && p.bp <= 5) {
            results.push({ book_id: bid, book_title: book.title, pdf: p.pdf, bp: p.bp, text, score: 1, matchedCount: 0 });
          }
          continue;
        }
        let matched = 0;
        let score = 0;
        let firstIdx = -1;
        for (let i = 0; i < rawTerms.length; i++) {
          const raw = normalizeQuery(rawTerms[i]);
          let idx = norm.indexOf(raw);
          if (idx >= 0) {
            matched++;
            score += 20;
            if (firstIdx < 0) firstIdx = idx;
          } else {
            for (const syn of expandedGroups[i]) {
              const sidx = norm.indexOf(syn);
              if (sidx >= 0) {
                matched++;
                score += 10;
                if (firstIdx < 0) firstIdx = sidx;
                break;
              }
            }
          }
        }
        if (matched > 0) {
          if (rawTerms.length > 1 && matched === rawTerms.length) score += 50;
          const start = Math.max(0, firstIdx - 70);
          const snippet = (start > 0 ? '…' : '') + text.slice(start, start + 260) + (start + 260 < text.length ? '…' : '');
          results.push({ book_id: bid, book_title: book.title, pdf: p.pdf, bp: p.bp, snippet, score, matchedCount: matched });
        }
      }
    }
    results.sort((a, b) => b.score - a.score);
    return results;
  }

  // Renderers
  function fmtPage(p) {
    return String(p || '?').replace(/^p\.?\s*/i, '');
  }

  function renderFormulaCard(f, matchedInfo, expandedGroups, totalTerms) {
    const fk = `formula:${f.id}`;
    const isFav = state.favs.has(fk);
    const isCmp = state.compare.some(x => x.kind === 'formula' && x.id === f.id);
    const hasNote = Boolean(state.notes[fk]);

    const herbsHtml = (f.composition_herbs || []).slice(0, 14).map(h =>
      `<button class="herb-pill" data-jump-herb="${esc(h)}">${esc(h)}</button>`
    ).join('');

    const modsHtml = (f.modifications || []).slice(0, 3).map(m =>
      `<li><strong>${highlightText(m.condition || '兼證', expandedGroups)}：</strong>${highlightText(m.action, expandedGroups)}</li>`
    ).join('');
    const hasDose = f.dosage_ratio && f.dosage_ratio !== '原書未提及';
    const hasContra = f.contraindications && f.contraindications !== '原書未提及';

    const matchBadge = totalTerms > 1 && matchedInfo
      ? `<span class="badge badge-match">命中 ${matchedInfo.matchedCount}/${totalTerms} 條件</span>` : '';

    const srcBtns = (f.sources || []).slice(0, 2).map(s =>
      `<button class="src-btn" data-open-page="${esc(s.book)}" data-pages="${esc(fmtPage(s.pdf_pages))}" data-bpages="${esc(fmtPage(s.book_pages))}">📖 ${esc(s.book)} p.${esc(fmtPage(s.book_pages))}</button>`
    ).join('');

    const symTags = (f.symptoms || []).slice(0, 6).map(s =>
      `<button class="tag-btn" data-add-term="${esc(s)}">${highlightText(s, expandedGroups)}</button>`
    ).join('');
    const disTags = (f.diseases || []).slice(0, 4).map(d =>
      `<button class="tag-btn disease" data-add-term="${esc(d)}">${highlightText(d, expandedGroups)}</button>`
    ).join('');

    return `
      <article class="card">
        <div class="card-head">
          <div class="card-title-wrap">
            <h3 class="card-title serif" data-detail="formula" data-id="${f.id}">${highlightText(f.name, expandedGroups)}</h3>
            <div class="card-badges">
              <span class="badge badge-meridian">${esc(f.meridian)}</span>
              <span class="badge badge-teacher">老師原意</span>
              ${f.category ? `<span class="badge" style="background:var(--surface-alt);color:var(--ink-mid);">${esc(f.category)}</span>` : ''}
              ${f.cases && f.cases.length ? `<span class="badge badge-warn">病例 ${f.cases.length}</span>` : ''}
              ${hasNote ? `<span class="badge badge-note">我的筆記</span>` : ''}
              ${matchBadge}
            </div>
          </div>
          <div class="card-actions">
            <button class="mini-btn ${isFav ? 'fav-active' : ''}" data-fav="${fk}">${isFav ? '★' : '☆'}</button>
            <button class="mini-btn ${isCmp ? 'active' : ''}" data-cmp="formula:${f.id}">${isCmp ? '✓已選' : '⚖比較'}</button>
          </div>
        </div>

        <div class="comp-box">
          <div class="comp-label"><span>🌿 方劑組成（老師版本）</span></div>
          <div class="comp-text">${highlightText(f.composition_teacher, expandedGroups)}</div>
          ${f.composition_supplement ? `<div class="comp-ext"><strong>外部補充（衛福部基準方／經典原方）：</strong>${highlightText(f.composition_supplement, expandedGroups)}</div>` : ''}
          ${herbsHtml ? `<div class="herb-pills">${herbsHtml}</div>` : ''}
        </div>

        <p class="card-summary"><strong>功能主治：</strong>${highlightText(f.functions, expandedGroups)}</p>

        ${(modsHtml || hasDose) ? `
          <div class="mod-dose-box">
            <div class="mod-dose-title">⚖ 加減用藥與劑量比例</div>
            ${modsHtml ? `<ul class="mod-list">${modsHtml}</ul>` : ''}
            ${hasDose ? `<div class="dose-line">劑量比例：${highlightText(f.dosage_ratio, expandedGroups)}</div>` : ''}
          </div>
        ` : ''}

        ${hasContra ? `<div class="contra-box"><strong>⚠ 禁忌注意：</strong>${highlightText(f.contraindications.slice(0, 140) + (f.contraindications.length > 140 ? '…' : ''), expandedGroups)}</div>` : ''}

        ${(symTags || disTags) ? `<div class="tags-row">${symTags}${disTags}</div>` : ''}

        <div class="card-foot">
          <div class="source-links">${srcBtns}</div>
          <button class="detail-btn" data-detail="formula" data-id="${f.id}">完整 16 項詳情 →</button>
        </div>
      </article>
    `;
  }

  function renderHerbCard(h, matchedInfo, expandedGroups, totalTerms) {
    const fk = `herb:${h.id}`;
    const isFav = state.favs.has(fk);
    const isCmp = state.compare.some(x => x.kind === 'herb' && x.id === h.id);
    const hasNote = Boolean(state.notes[fk]);
    const siblingCount = (HERBS_BY_NAME.get(h.name) || []).length;
    const hasDose = h.dosage_usage && h.dosage_usage !== '原書未提及';
    const hasContra = h.contraindications && h.contraindications !== '原書未提及';

    const matchBadge = totalTerms > 1 && matchedInfo
      ? `<span class="badge badge-match">命中 ${matchedInfo.matchedCount}/${totalTerms} 條件</span>` : '';

    const relFormulas = (h.related_formulas || []).slice(0, 6).map(fn =>
      `<button class="tag-btn formula-link" data-jump-formula="${esc(fn)}">${esc(fn)}</button>`
    ).join('');

    const symTags = (h.symptoms || []).slice(0, 5).map(s =>
      `<button class="tag-btn" data-add-term="${esc(s)}">${highlightText(s, expandedGroups)}</button>`
    ).join('');
    const disTags = (h.diseases || []).slice(0, 3).map(d =>
      `<button class="tag-btn disease" data-add-term="${esc(d)}">${highlightText(d, expandedGroups)}</button>`
    ).join('');

    const srcBtns = (h.sources || []).slice(0, 2).map(s =>
      `<button class="src-btn" data-open-page="${esc(s.book)}" data-pages="${esc(fmtPage(s.pdf_pages))}" data-bpages="${esc(fmtPage(s.book_pages))}">📖 ${esc(s.book)} p.${esc(fmtPage(s.book_pages))}</button>`
    ).join('');

    return `
      <article class="card">
        <div class="card-head">
          <div class="card-title-wrap">
            <h3 class="card-title serif" data-detail="herb" data-id="${h.id}">${highlightText(h.display_name, expandedGroups)}</h3>
            <div class="card-badges">
              <span class="badge badge-meridian">${esc(h.meridian_role)}</span>
              <span class="badge badge-teacher">老師原意</span>
              ${siblingCount > 1 ? `<span class="badge badge-warn">同藥多經用法 (${siblingCount})</span>` : ''}
              ${hasNote ? `<span class="badge badge-note">我的筆記</span>` : ''}
              ${matchBadge}
            </div>
          </div>
          <div class="card-actions">
            <button class="mini-btn ${isFav ? 'fav-active' : ''}" data-fav="${fk}">${isFav ? '★' : '☆'}</button>
            <button class="mini-btn ${isCmp ? 'active' : ''}" data-cmp="herb:${h.id}">${isCmp ? '✓已選' : '⚖比較'}</button>
          </div>
        </div>

        <div class="comp-box">
          <div class="comp-label"><span>🌱 核心藥證／獨證特徵</span></div>
          <div class="comp-text">${highlightText(h.yaozheng_core, expandedGroups)}</div>
        </div>

        ${h.pharmacology && h.pharmacology !== '原書未提及' ? `<p class="card-summary"><strong>法象與現代藥理：</strong>${highlightText(h.pharmacology.slice(0, 160) + (h.pharmacology.length > 160 ? '…' : ''), expandedGroups)}</p>` : ''}

        ${hasDose ? `<div class="mod-dose-box"><div class="mod-dose-title">⚖ 劑量與用法</div><div>${highlightText(h.dosage_usage, expandedGroups)}</div></div>` : ''}

        ${hasContra ? `<div class="contra-box"><strong>⚠ 禁忌／反例：</strong>${highlightText(h.contraindications.slice(0, 140) + (h.contraindications.length > 140 ? '…' : ''), expandedGroups)}</div>` : ''}

        ${relFormulas ? `<div class="tags-row"><span style="font-size:0.76rem;color:var(--ink-muted);">關聯方劑：</span>${relFormulas}</div>` : ''}
        ${(symTags || disTags) ? `<div class="tags-row">${symTags}${disTags}</div>` : ''}

        <div class="card-foot">
          <div class="source-links">${srcBtns}</div>
          <button class="detail-btn" data-detail="herb" data-id="${h.id}">完整藥證詳情 →</button>
        </div>
      </article>
    `;
  }

  function renderConceptCard(c, matchedInfo, expandedGroups, totalTerms) {
    const fk = `concept:${c.id}`;
    const isFav = state.favs.has(fk);
    const matchBadge = totalTerms > 1 && matchedInfo
      ? `<span class="badge badge-match">命中 ${matchedInfo.matchedCount}/${totalTerms} 條件</span>` : '';

    const detailsPreview = (c.details || []).slice(0, 3).map(d => `<li>${highlightText(d, expandedGroups)}</li>`).join('');
    const relF = (c.related_formulas || []).slice(0, 5).map(fn => `<button class="tag-btn formula-link" data-jump-formula="${esc(fn)}">${esc(fn)}</button>`).join('');
    const relH = (c.related_herbs || []).slice(0, 5).map(hn => `<button class="herb-pill" data-jump-herb="${esc(hn)}">${esc(hn)}</button>`).join('');
    const srcBtns = (c.sources || []).slice(0, 2).map(s =>
      `<button class="src-btn" data-open-page="${esc(s.book)}" data-pages="${esc(fmtPage(s.pdf_pages))}" data-bpages="${esc(fmtPage(s.book_pages))}">📖 ${esc(s.book)} p.${esc(fmtPage(s.book_pages))}</button>`
    ).join('');

    return `
      <article class="card">
        <div class="card-head">
          <div class="card-title-wrap">
            <h3 class="card-title serif" data-detail="concept" data-id="${c.id}">${highlightText(c.title, expandedGroups)}</h3>
            <div class="card-badges">
              <span class="badge badge-meridian">${esc(c.type)}</span>
              <span class="badge badge-teacher">${esc(c.meridian)}</span>
              ${matchBadge}
            </div>
          </div>
          <div class="card-actions">
            <button class="mini-btn ${isFav ? 'fav-active' : ''}" data-fav="${fk}">${isFav ? '★' : '☆'}</button>
          </div>
        </div>
        <p class="card-summary">${highlightText(c.summary, expandedGroups)}</p>
        ${detailsPreview ? `<ul class="mod-list" style="font-size:0.86rem;color:var(--ink-mid);">${detailsPreview}</ul>` : ''}
        ${(relF || relH) ? `<div class="tags-row">${relF}${relH}</div>` : ''}
        <div class="card-foot">
          <div class="source-links">${srcBtns}</div>
          <button class="detail-btn" data-detail="concept" data-id="${c.id}">閱讀完整心法 →</button>
        </div>
      </article>
    `;
  }

  function renderCaseCard(k, expandedGroups) {
    return `
      <article class="card">
        <div class="card-head">
          <div class="card-title-wrap">
            <h3 class="card-title serif" data-detail="${k.parent_type}" data-id="${k.parent_id}">${highlightText(k.title, expandedGroups)}</h3>
            <div class="card-badges">
              <span class="badge badge-warn">臨床病例</span>
              <span class="badge badge-meridian">${esc(k.meridian)}</span>
              <span class="badge badge-teacher">出於：${esc(k.parent_name)}</span>
            </div>
          </div>
        </div>
        <div class="card-summary"><strong>病史與證候：</strong>${highlightText(k.presentation, expandedGroups)}</div>
        ${k.diagnosis_logic ? `<div class="card-summary"><strong>辨證邏輯：</strong>${highlightText(k.diagnosis_logic, expandedGroups)}</div>` : ''}
        ${k.prescription ? `<div class="mod-dose-box"><div class="mod-dose-title">處方與用藥</div><div>${highlightText(k.prescription, expandedGroups)}</div></div>` : ''}
        ${k.outcome ? `<div class="card-summary"><strong>療效轉歸：</strong>${highlightText(k.outcome, expandedGroups)}</div>` : ''}
        <div class="card-foot">
          <span style="font-size:0.76rem;color:var(--ink-muted);">${esc(k.source)}</span>
          <button class="detail-btn" data-detail="${k.parent_type}" data-id="${k.parent_id}">查看關聯條目 →</button>
        </div>
      </article>
    `;
  }

  function renderChapterCard(ch, expandedGroups) {
    const relF = (ch.mentioned_formulas || []).slice(0, 6).map(fn => `<button class="tag-btn formula-link" data-jump-formula="${esc(fn)}">${esc(fn)}</button>`).join('');
    const relH = (ch.mentioned_herbs || []).slice(0, 6).map(hn => `<button class="herb-pill" data-jump-herb="${esc(hn)}">${esc(hn)}</button>`).join('');
    return `
      <article class="card">
        <div class="card-head">
          <div class="card-title-wrap">
            <h3 class="card-title serif" data-open-page="${esc(ch.book_title)}" data-pages="${ch.pdf_page_start}" data-bpages="${ch.book_page_start}">${highlightText(`${ch.chapter}・${ch.section}`, expandedGroups)}</h3>
            <div class="card-badges">
              <span class="badge badge-meridian">${esc(ch.book_title)}</span>
              <span class="badge" style="background:var(--surface-alt);color:var(--ink-mid);">${esc(ch.pages)}</span>
            </div>
          </div>
        </div>
        <p class="card-summary">${highlightText(ch.summary, expandedGroups)}</p>
        ${(ch.key_points || []).length ? `<ul class="mod-list" style="font-size:0.84rem;color:var(--ink-mid);">${ch.key_points.slice(0, 4).map(p => `<li>${highlightText(p, expandedGroups)}</li>`).join('')}</ul>` : ''}
        ${(relF || relH) ? `<div class="tags-row">${relF}${relH}</div>` : ''}
        <div class="card-foot">
          <button class="src-btn" data-open-page="${esc(ch.book_title)}" data-pages="${ch.pdf_page_start}" data-bpages="${ch.book_page_start}">📖 開啟原書第 ${ch.book_page_start} 頁全文</button>
        </div>
      </article>
    `;
  }

  function renderFullTextCard(hit, expandedGroups) {
    return `
      <article class="card">
        <div class="card-head">
          <div class="card-title-wrap">
            <h3 class="card-title serif" data-open-page="${esc(hit.book_title)}" data-pages="${hit.pdf}" data-bpages="${hit.bp || ''}">
              ${esc(hit.book_title)}・${hit.bp ? `書頁 p.${hit.bp}` : `PDF p.${hit.pdf}`}
            </h3>
            <div class="card-badges">
              <span class="badge badge-meridian">原文定位</span>
              <span class="badge" style="background:var(--surface-alt);color:var(--ink-mid);">PDF p.${hit.pdf}</span>
            </div>
          </div>
        </div>
        <p class="card-summary">${highlightText(hit.snippet || hit.text.slice(0, 220), expandedGroups)}</p>
        <div class="card-foot">
          <button class="detail-btn" data-open-page="${esc(hit.book_title)}" data-pages="${hit.pdf}" data-bpages="${hit.bp || ''}">閱讀該頁完整原文 →</button>
        </div>
      </article>
    `;
  }

  // Main render loop
  function render() {
    const rawTerms = getActiveTerms();
    const expandedGroups = rawTerms.map(t => expandTerm(t));

    // Active term chips bar
    const bar = document.getElementById('activeTermsBar');
    bar.innerHTML = state.chipTerms.map(t =>
      `<span class="active-term-chip">${esc(t)}<button data-remove-term="${esc(t)}">✕</button></span>`
    ).join('') + (state.chipTerms.length ? `<button class="icon-btn" style="padding:2px 8px;font-size:0.75rem;" id="clearChipsBtn">清除條件</button>` : '');

    // Synonym expansion banner
    const synBanner = document.getElementById('synonymBanner');
    if (rawTerms.length) {
      const synExtras = [];
      rawTerms.forEach((rt, idx) => {
        const extras = expandedGroups[idx].filter(s => s !== normalizeQuery(rt)).slice(0, 5);
        if (extras.length) synExtras.push(`${rt} ≒ ${extras.join('、')}`);
      });
      if (synExtras.length) {
        synBanner.textContent = `同義詞聯動搜尋：${synExtras.join(' ｜ ')}`;
        synBanner.classList.add('visible');
      } else {
        synBanner.classList.remove('visible');
      }
    } else {
      synBanner.classList.remove('visible');
    }

    // Score all buckets
    const resFormulas = INDEX.formulas.map(e => scoreRecord(e, rawTerms, expandedGroups)).filter(Boolean).sort((a, b) => b.score - a.score);
    const resHerbs = INDEX.herbs.map(e => scoreRecord(e, rawTerms, expandedGroups)).filter(Boolean).sort((a, b) => b.score - a.score);
    const resConcepts = INDEX.concepts.map(e => scoreRecord(e, rawTerms, expandedGroups)).filter(Boolean).sort((a, b) => b.score - a.score);
    const resCases = INDEX.cases.map(e => scoreRecord(e, rawTerms, expandedGroups)).filter(Boolean).sort((a, b) => b.score - a.score);
    const resChapters = INDEX.chapters.map(e => scoreRecord(e, rawTerms, expandedGroups)).filter(Boolean).sort((a, b) => b.score - a.score);

    const totalAll = resFormulas.length + resHerbs.length + resConcepts.length;
    document.getElementById('cnt-all').textContent = totalAll;
    document.getElementById('cnt-formulas').textContent = resFormulas.length;
    document.getElementById('cnt-herbs').textContent = resHerbs.length;
    document.getElementById('cnt-concepts').textContent = resConcepts.length;
    document.getElementById('cnt-cases').textContent = resCases.length;
    document.getElementById('cnt-chapters').textContent = resChapters.length;
    document.getElementById('favCount').textContent = state.favs.size;
    document.getElementById('cmpCount').textContent = state.compare.length;

    const floatCmp = document.getElementById('floatingCompare');
    if (state.compare.length > 0) {
      document.getElementById('floatingCompareText').textContent = `已選 ${state.compare.length} 項比較`;
      floatCmp.classList.add('visible');
    } else {
      floatCmp.classList.remove('visible');
    }

    const totalPages = PAGES ? Object.values(PAGES).reduce((s, b) => s + (b.page_count || 0), 0) : 0;
    const ftCnt = document.getElementById('cnt-fulltext');
    if (ftCnt && totalPages) ftCnt.textContent = `${totalPages}頁`;

    const grid = document.getElementById('resultsGrid');
    const status = document.getElementById('resultStatus');
    let html = '';

    if (state.tab === 'fulltext') {
      const hits = searchFullText(rawTerms, expandedGroups);
      status.innerHTML = `<span>原書全文檢索：共命中 <strong>${hits.length}</strong> 頁（涵蓋 ${Object.keys(PAGES || {}).length} 本著作共 ${totalPages} 頁）</span>`;
      if (!hits.length) {
        html = `<div class="empty-state">原書 ${totalPages} 頁中找不到「${esc(rawTerms.join(' '))}」，請嘗試更換關鍵字。</div>`;
      } else {
        html = hits.slice(0, state.pageLimit).map(h => renderFullTextCard(h, expandedGroups)).join('');
        if (hits.length > state.pageLimit) {
          html += `<div style="grid-column:1/-1;text-align:center;"><button class="detail-btn" id="loadMoreBtn">載入更多（剩餘 ${hits.length - state.pageLimit} 頁）</button></div>`;
        }
      }
    } else {
      let list = [];
      if (state.tab === 'all') {
        list = [...resFormulas, ...resHerbs, ...resConcepts].sort((a, b) => b.score - a.score);
      } else if (state.tab === 'formulas') list = resFormulas;
      else if (state.tab === 'herbs') list = resHerbs;
      else if (state.tab === 'concepts') list = resConcepts;
      else if (state.tab === 'cases') list = resCases;
      else if (state.tab === 'chapters') list = resChapters;

      const filterLabel = [
        state.onlyFavs ? '★僅顯示收藏' : '',
        state.book !== 'ALL' ? `書籍：${state.book}` : '',
        state.meridian !== 'ALL' ? `六經：${state.meridian === 'OTHER' ? '總論／現代藥理' : state.meridian}` : '',
        rawTerms.length ? `搜尋：${rawTerms.join(' ＋ ')}` : ''
      ].filter(Boolean).join(' ｜ ');

      status.innerHTML = `<span>共 <strong>${list.length}</strong> 筆結果 ${filterLabel ? `（${esc(filterLabel)}）` : ''}</span>`
        + (rawTerms.length ? `<button class="src-btn" id="jumpFulltextBtn">改查 ${totalPages} 頁原書全文 →</button>` : '');

      if (!list.length) {
        html = `<div class="empty-state">找不到符合條件的條目。<br><br><button class="detail-btn" id="resetAllBtn">重設篩選條件</button></div>`;
      } else {
        const sliced = list.slice(0, state.pageLimit);
        html = sliced.map(r => {
          const e = r.entry;
          if (e.kind === 'formula') return renderFormulaCard(e.item, r, expandedGroups, rawTerms.length);
          if (e.kind === 'herb') return renderHerbCard(e.item, r, expandedGroups, rawTerms.length);
          if (e.kind === 'concept') return renderConceptCard(e.item, r, expandedGroups, rawTerms.length);
          if (e.kind === 'case') return renderCaseCard(e.item, expandedGroups);
          if (e.kind === 'chapter') return renderChapterCard(e.item, expandedGroups);
          return '';
        }).join('');
        if (list.length > state.pageLimit) {
          html += `<div style="grid-column:1/-1;text-align:center;"><button class="detail-btn" id="loadMoreBtn">載入更多（剩餘 ${list.length - state.pageLimit} 筆）</button></div>`;
        }
      }
    }

    grid.innerHTML = html;
    renderQuickPanel();
  }

  function renderQuickPanel() {
    const body = document.getElementById('quickChipsBody');
    document.querySelectorAll('.quick-toggle').forEach(b => {
      b.classList.toggle('active', b.dataset.qpanel === state.quickPanel);
    });
    if (!state.quickPanel) {
      body.classList.add('hidden');
      return;
    }
    body.classList.remove('hidden');
    let items = [];
    if (state.quickPanel === 'symptoms') items = DB.top_symptoms || [];
    else if (state.quickPanel === 'diseases') items = DB.top_diseases || [];
    else if (state.quickPanel === 'recent') items = state.recent || [];

    if (!items.length) {
      body.innerHTML = '<span style="font-size:0.82rem;color:var(--ink-muted);">尚無紀錄</span>';
      return;
    }
    body.innerHTML = items.map(it => {
      const sel = state.chipTerms.includes(it);
      return `<button class="chip ${sel ? 'selected' : ''}" data-toggle-chip="${esc(it)}">${esc(it)}</button>`;
    }).join('');
  }

  // Modal helpers
  const backdrop = document.getElementById('modalBackdrop');
  const modalTitle = document.getElementById('modalTitle');
  const modalBody = document.getElementById('modalBody');

  function openModal(title, html) {
    modalTitle.textContent = title;
    modalBody.innerHTML = html;
    backdrop.classList.add('open');
    document.body.classList.add('modal-open');
    document.body.style.overflow = 'hidden';
  }
  function closeModal() {
    backdrop.classList.remove('open');
    document.body.classList.remove('modal-open');
    document.body.style.overflow = '';
  }

  function openFormulaDetail(id) {
    const f = DB.formulas.find(x => x.id === id);
    if (!f) return;
    const fk = `formula:${f.id}`;
    const noteVal = state.notes[fk] || '';

    const herbsHtml = (f.composition_herbs || []).map(h =>
      `<button class="herb-pill" data-jump-herb="${esc(h)}">${esc(h)}</button>`
    ).join('');

    const modsHtml = (f.modifications || []).length
      ? `<ul class="mod-list">${f.modifications.map(m => `<li><strong>${esc(m.condition || '加減')}：</strong>${esc(m.action)}</li>`).join('')}</ul>`
      : '原書未另列加減';

    const casesHtml = (f.cases || []).length
      ? f.cases.map(c => `
        <div class="case-box">
          <div class="case-title">${esc(c.title)}</div>
          ${c.presentation ? `<div><strong>病史症狀：</strong>${esc(c.presentation)}</div>` : ''}
          ${c.diagnosis_logic ? `<div><strong>辨證思路：</strong>${esc(c.diagnosis_logic)}</div>` : ''}
          ${c.prescription ? `<div><strong>處方劑量：</strong>${esc(c.prescription)}</div>` : ''}
          ${c.outcome ? `<div><strong>療效轉歸：</strong>${esc(c.outcome)}</div>` : ''}
          ${c.source ? `<div style="font-size:0.76rem;color:var(--ink-muted);margin-top:4px;">出處：${esc(c.source)}</div>` : ''}
        </div>
      `).join('')
      : '<div class="field-val">原書未載病例</div>';

    const cmpHtml = (f.comparisons || []).length
      ? f.comparisons.map(c => `
        <div style="margin-bottom:6px;">
          <button class="tag-btn formula-link" data-jump-formula="${esc(c.target)}">⇄ ${esc(c.target)}</button>
          <span style="margin-left:6px;">${esc(c.difference)}</span>
        </div>
      `).join('')
      : '原書未特別比較';

    const ctxHtml = (f.context_usages || []).length
      ? `<div class="field-block" style="grid-column:1/-1;">
          <div class="field-label">📚 跨章節／多處不同臨床用法（完整保留不刪減）</div>
          ${f.context_usages.map(u => `
            <div class="case-box" style="border-left-color:var(--primary-mid);">
              <div class="case-title" style="color:var(--primary);">${esc(u.context)}（${esc(u.meridian)}）</div>
              ${u.functions ? `<div><strong>主治重點：</strong>${esc(u.functions)}</div>` : ''}
              ${u.pattern_points ? `<div><strong>辨證要點：</strong>${esc(u.pattern_points)}</div>` : ''}
              ${u.dosage_ratio && u.dosage_ratio !== '原書未提及' ? `<div><strong>劑量：</strong>${esc(u.dosage_ratio)}</div>` : ''}
              ${u.pearls && u.pearls.length ? `<div><strong>心得：</strong>${esc(u.pearls.join('；'))}</div>` : ''}
            </div>
          `).join('')}
        </div>` : '';

    const srcHtml = (f.sources || []).map(s =>
      `<button class="src-btn" data-open-page="${esc(s.book)}" data-pages="${esc(fmtPage(s.pdf_pages))}" data-bpages="${esc(fmtPage(s.book_pages))}">📖 ${esc(s.book)}・${esc(s.chapter || '')}（書頁 p.${esc(fmtPage(s.book_pages))} / PDF p.${esc(fmtPage(s.pdf_pages))}）</button>`
    ).join(' ');

    const html = `
      <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px;">
        <span class="badge badge-meridian">${esc(f.meridian)}</span>
        <span class="badge badge-teacher">老師原意</span>
        ${f.aliases && f.aliases.length ? `<span class="badge badge-warn">別名：${esc(f.aliases.join('、'))}</span>` : ''}
        <button class="mini-btn" data-cmp="formula:${f.id}" style="margin-left:auto;">⚖ 加入並排比較</button>
      </div>

      <div class="field-grid two-col">
        <div class="field-block green-block" style="grid-column:1/-1;">
          <div class="field-label">2. 方劑組成 <span class="badge badge-teacher">老師原意</span></div>
          <div class="field-val" style="font-weight:600;">${esc(f.composition_teacher)}</div>
          ${f.composition_supplement ? `<div class="comp-ext"><strong>外部補充（台灣衛福部中藥基準方／經典原方）：</strong>${esc(f.composition_supplement)}</div>` : ''}
          ${herbsHtml ? `<div class="herb-pills">${herbsHtml}</div>` : ''}
        </div>

        <div class="field-block">
          <div class="field-label">3. 功能與主治</div>
          <div class="field-val">${esc(f.functions)}</div>
        </div>

        <div class="field-block">
          <div class="field-label">4. 適用症狀與疾病（可點擊反查）</div>
          <div class="tags-row">
            ${(f.symptoms || []).map(s => `<button class="tag-btn" data-add-term="${esc(s)}">${esc(s)}</button>`).join('')}
            ${(f.diseases || []).map(d => `<button class="tag-btn disease" data-add-term="${esc(d)}">${esc(d)}</button>`).join('')}
          </div>
        </div>

        <div class="field-block">
          <div class="field-label">5. 辨證要點</div>
          <div class="field-val">${esc(f.pattern_points)}</div>
        </div>

        <div class="field-block">
          <div class="field-label">6. 病因病機</div>
          <div class="field-val">${esc(f.pathogenesis)}</div>
        </div>

        <div class="field-block" style="grid-column:1/-1;">
          <div class="field-label">7. 鑑別診斷</div>
          <div class="field-val">${esc(f.differentiation)}</div>
        </div>

        <div class="field-block gold-block" style="grid-column:1/-1;">
          <div class="field-label">8. 加減用藥</div>
          <div class="field-val">${modsHtml}</div>
        </div>

        <div class="field-block gold-block">
          <div class="field-label">9. 實際劑量與比例</div>
          <div class="field-val">${esc(f.dosage_ratio)}</div>
        </div>

        <div class="field-block">
          <div class="field-label">10 & 11. 使用方法、頻率與療程時機</div>
          <div class="field-val"><strong>用法頻率：</strong>${esc(f.usage_frequency)}\n<strong>療程時機：</strong>${esc(f.course_timing)}</div>
        </div>

        <div class="field-block warn-block" style="grid-column:1/-1;">
          <div class="field-label">12. 禁忌與注意事項（否定句、反例、副作用）</div>
          <div class="field-val">${esc(f.contraindications)}</div>
        </div>

        <div class="field-block green-block" style="grid-column:1/-1;">
          <div class="field-label">13. 吳雄志老師的特殊經驗與心法</div>
          ${(f.teacher_pearls || []).length ? `<ul class="mod-list">${f.teacher_pearls.map(p => `<li>${esc(p)}</li>`).join('')}</ul>` : '<div class="field-val">見上述主治與辨證</div>'}
        </div>

        <div class="field-block" style="grid-column:1/-1;">
          <div class="field-label">14. 臨床病例（${(f.cases || []).length} 例）</div>
          ${casesHtml}
        </div>

        <div class="field-block" style="grid-column:1/-1;">
          <div class="field-label">15. 相似治療方案比較</div>
          <div class="field-val">${cmpHtml}</div>
        </div>

        ${ctxHtml}

        <div class="field-block" style="grid-column:1/-1;">
          <div class="field-label">16. 原始資料出處（點擊直接開啟原書頁面）</div>
          <div class="source-links">${srcHtml || '原書出處待核'}</div>
        </div>
      </div>

      <div class="personal-note-box">
        <div class="field-label" style="color:var(--note);">📝 我的臨床筆記（僅儲存於本機瀏覽器，與老師原意區隔）</div>
        <textarea id="noteTextarea" placeholder="記錄您看診使用本方的加減心得、病患回饋或待查問題...">${esc(noteVal)}</textarea>
        <div style="margin-top:6px;display:flex;justify-content:flex-end;gap:8px;">
          <button class="detail-btn" style="background:var(--note);" data-save-note="${fk}">儲存我的筆記</button>
        </div>
      </div>
    `;
    openModal(f.name, html);
  }

  function openHerbDetail(id) {
    const h = DB.herbs.find(x => x.id === id);
    if (!h) return;
    const fk = `herb:${h.id}`;
    const noteVal = state.notes[fk] || '';
    const siblings = (HERBS_BY_NAME.get(h.name) || []).filter(x => x.id !== h.id);

    const siblingHtml = siblings.length
      ? `<div class="field-block gold-block" style="grid-column:1/-1;">
          <div class="field-label">🔄 同藥其他六經／藥理專篇（不刪減不同臨床用法）</div>
          <div class="tags-row">
            ${siblings.map(s => `<button class="detail-btn" style="background:var(--accent);" data-detail="herb" data-id="${s.id}">切換檢視：${esc(s.display_name)}</button>`).join('')}
          </div>
        </div>` : '';

    const pairingsHtml = (h.pairings_modifications || []).length
      ? `<ul class="mod-list">${h.pairings_modifications.map(p => `<li><strong>${esc(p.condition || '配伍')}：</strong>${esc(p.action)}</li>`).join('')}</ul>`
      : '原書未另列配伍';

    const casesHtml = (h.cases || []).length
      ? h.cases.map(c => `
        <div class="case-box">
          <div class="case-title">${esc(c.title)}</div>
          ${c.presentation ? `<div><strong>病史症狀：</strong>${esc(c.presentation)}</div>` : ''}
          ${c.diagnosis_logic ? `<div><strong>辨證思路：</strong>${esc(c.diagnosis_logic)}</div>` : ''}
          ${c.prescription ? `<div><strong>處方劑量：</strong>${esc(c.prescription)}</div>` : ''}
          ${c.outcome ? `<div><strong>療效轉歸：</strong>${esc(c.outcome)}</div>` : ''}
          ${c.source ? `<div style="font-size:0.76rem;color:var(--ink-muted);margin-top:4px;">出處：${esc(c.source)}</div>` : ''}
        </div>`).join('')
      : '<div class="field-val">原書未載病例</div>';

    const srcHtml = (h.sources || []).map(s =>
      `<button class="src-btn" data-open-page="${esc(s.book)}" data-pages="${esc(fmtPage(s.pdf_pages))}" data-bpages="${esc(fmtPage(s.book_pages))}">📖 ${esc(s.book)}・${esc(s.chapter || '')}（書頁 p.${esc(fmtPage(s.book_pages))} / PDF p.${esc(fmtPage(s.pdf_pages))}）</button>`
    ).join(' ');

    const html = `
      <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px;">
        <span class="badge badge-meridian">${esc(h.meridian_role)}</span>
        <span class="badge badge-teacher">老師原意</span>
        <button class="mini-btn" data-cmp="herb:${h.id}" style="margin-left:auto;">⚖ 加入並排比較</button>
      </div>

      <div class="field-grid two-col">
        ${siblingHtml}
        <div class="field-block green-block" style="grid-column:1/-1;">
          <div class="field-label">🌱 核心藥證（獨證／截藥特徵）</div>
          <div class="field-val">${esc(h.yaozheng_core)}</div>
        </div>
        <div class="field-block" style="grid-column:1/-1;">
          <div class="field-label">🔬 法象藥理與現代藥理</div>
          <div class="field-val">${esc(h.pharmacology)}</div>
        </div>
        <div class="field-block gold-block">
          <div class="field-label">⚖ 實際劑量與用法</div>
          <div class="field-val">${esc(h.dosage_usage)}</div>
        </div>
        <div class="field-block">
          <div class="field-label">🩺 適用症狀與疾病</div>
          <div class="tags-row">
            ${(h.symptoms || []).map(s => `<button class="tag-btn" data-add-term="${esc(s)}">${esc(s)}</button>`).join('')}
            ${(h.diseases || []).map(d => `<button class="tag-btn disease" data-add-term="${esc(d)}">${esc(d)}</button>`).join('')}
          </div>
        </div>
        <div class="field-block gold-block" style="grid-column:1/-1;">
          <div class="field-label">🧩 臨床配伍與加減化解</div>
          <div class="field-val">${pairingsHtml}</div>
        </div>
        <div class="field-block warn-block" style="grid-column:1/-1;">
          <div class="field-label">⚠ 禁忌、副作用與無效反例</div>
          <div class="field-val">${esc(h.contraindications)}</div>
        </div>
        <div class="field-block green-block" style="grid-column:1/-1;">
          <div class="field-label">💡 老師特殊經驗與用藥心法</div>
          ${(h.teacher_pearls || []).length ? `<ul class="mod-list">${h.teacher_pearls.map(p => `<li>${esc(p)}</li>`).join('')}</ul>` : '<div class="field-val">見核心藥證</div>'}
        </div>
        <div class="field-block" style="grid-column:1/-1;">
          <div class="field-label">💊 關聯方劑（點擊直接跳轉）</div>
          <div class="tags-row">
            ${(h.related_formulas || []).map(fn => `<button class="tag-btn formula-link" data-jump-formula="${esc(fn)}">${esc(fn)}</button>`).join('') || '暫無'}
          </div>
        </div>
        ${(h.comparisons || []).length ? `
          <div class="field-block" style="grid-column:1/-1;">
            <div class="field-label">⇄ 同類藥物求同／求異比較</div>
            ${h.comparisons.map(c => `<div style="margin-bottom:5px;"><button class="herb-pill" data-jump-herb="${esc(c.target)}">${esc(c.target)}</button> ${esc(c.difference)}</div>`).join('')}
          </div>` : ''}
        <div class="field-block" style="grid-column:1/-1;">
          <div class="field-label">📋 臨床病例（${(h.cases || []).length} 例）</div>
          ${casesHtml}
        </div>
        <div class="field-block" style="grid-column:1/-1;">
          <div class="field-label">📖 原始資料出處</div>
          <div class="source-links">${srcHtml || '原書出處待核'}</div>
        </div>
      </div>

      <div class="personal-note-box">
        <div class="field-label" style="color:var(--note);">📝 我的臨床筆記（僅儲存於本機）</div>
        <textarea id="noteTextarea" placeholder="記錄您使用本藥的劑量與加減心得...">${esc(noteVal)}</textarea>
        <div style="margin-top:6px;display:flex;justify-content:flex-end;">
          <button class="detail-btn" style="background:var(--note);" data-save-note="${fk}">儲存我的筆記</button>
        </div>
      </div>
    `;
    openModal(h.display_name, html);
  }

  function openConceptDetail(id) {
    const c = DB.concepts.find(x => x.id === id);
    if (!c) return;
    const srcHtml = (c.sources || []).map(s =>
      `<button class="src-btn" data-open-page="${esc(s.book)}" data-pages="${esc(fmtPage(s.pdf_pages))}" data-bpages="${esc(fmtPage(s.book_pages))}">📖 ${esc(s.book)}・${esc(s.chapter || '')}（書頁 p.${esc(fmtPage(s.book_pages))}）</button>`
    ).join(' ');
    const html = `
      <div style="display:flex;gap:6px;margin-bottom:12px;">
        <span class="badge badge-meridian">${esc(c.type)}</span>
        <span class="badge badge-teacher">${esc(c.meridian)}</span>
      </div>
      <div class="field-grid">
        <div class="field-block green-block">
          <div class="field-label">核心概要</div>
          <div class="field-val">${esc(c.summary)}</div>
        </div>
        <div class="field-block">
          <div class="field-label">臨床辨證與操作細則</div>
          <ul class="mod-list">${(c.details || []).map(d => `<li>${esc(d)}</li>`).join('')}</ul>
        </div>
        <div class="field-block warn-block">
          <div class="field-label">⚠ 禁忌、誤治警示與例外</div>
          <div class="field-val">${esc(c.contraindications)}</div>
        </div>
        <div class="field-block">
          <div class="field-label">關聯方劑與藥物</div>
          <div class="tags-row">
            ${(c.related_formulas || []).map(fn => `<button class="tag-btn formula-link" data-jump-formula="${esc(fn)}">${esc(fn)}</button>`).join('')}
            ${(c.related_herbs || []).map(hn => `<button class="herb-pill" data-jump-herb="${esc(hn)}">${esc(hn)}</button>`).join('')}
          </div>
        </div>
        ${(c.cases || []).length ? `
          <div class="field-block">
            <div class="field-label">臨床病例</div>
            ${c.cases.map(cs => `<div class="case-box"><div class="case-title">${esc(cs.title)}</div><div>${esc(cs.presentation)}</div>${cs.prescription ? `<div><strong>處方：</strong>${esc(cs.prescription)}</div>` : ''}</div>`).join('')}
          </div>` : ''}
        <div class="field-block">
          <div class="field-label">原始資料出處</div>
          <div class="source-links">${srcHtml}</div>
        </div>
      </div>
    `;
    openModal(c.title, html);
  }

  // Original Book Page Viewer
  function openBookPage(bookNameOrId, pdfPageNum) {
    if (!PAGES) return;
    let bid = bookNameOrId;
    if (bookNameOrId.includes('方劑')) bid = 'fangji';
    else if (bookNameOrId.includes('藥理')) bid = 'yaoli';
    else if (bookNameOrId.includes('藥證')) bid = 'yaozheng';
    else if (bookNameOrId.includes('濕熱')) bid = 'shire';
    else if (bookNameOrId.includes('免疫')) bid = 'mianyi';
    const book = PAGES[bid];
    if (!book) return;
    let pnum = parseInt(String(pdfPageNum).split(/[-–~,，]/)[0], 10);
    if (!pnum || pnum < 1) pnum = 7;
    if (pnum > book.page_count) pnum = book.page_count;
    const pageObj = book.pages[pnum - 1];
    const bpLabel = pageObj.bp ? `書頁 p.${pageObj.bp}` : '扉頁／目錄';
    const rawTerms = getActiveTerms();
    const expandedGroups = rawTerms.map(t => expandTerm(t));

    const html = `
      <div class="page-nav">
        <div>
          <strong>${esc(book.title)}</strong>｜${bpLabel}（PDF p.${pnum} / ${book.page_count}）
        </div>
        <div style="display:flex;gap:6px;">
          <button class="mini-btn" ${pnum <= 1 ? 'disabled' : ''} data-open-page="${bid}" data-pages="${pnum - 1}">← 上一頁</button>
          <button class="mini-btn" ${pnum >= book.page_count ? 'disabled' : ''} data-open-page="${bid}" data-pages="${pnum + 1}">下一頁 →</button>
        </div>
      </div>
      <div class="page-content">${highlightText(pageObj.t || '（本頁為插圖或空白頁）', expandedGroups)}</div>
    `;
    openModal(`${book.title}・${bpLabel}`, html);
  }

  // Side-by-Side Comparison Modal
  function openCompareModal() {
    if (!state.compare.length) {
      openModal('相似方劑／藥物並排比較', '<div class="empty-state">尚未選取任何方劑或藥物。<br>請在卡片右上角點擊「⚖比較」（最多同時並排 4 項）。</div>');
      return;
    }
    const items = state.compare.map(c => {
      if (c.kind === 'formula') return { kind: 'formula', d: DB.formulas.find(x => x.id === c.id) };
      return { kind: 'herb', d: DB.herbs.find(x => x.id === c.id) };
    }).filter(x => x.d);

    const rows = [
      ['六經歸屬', x => x.d.meridian_role || x.d.meridian],
      ['組成／核心藥證', x => x.kind === 'formula' ? x.d.composition_teacher : x.d.yaozheng_core],
      ['功能主治／藥理', x => x.kind === 'formula' ? x.d.functions : x.d.pharmacology],
      ['適用症狀', x => (x.d.symptoms || []).join('、') || '—'],
      ['適用疾病', x => (x.d.diseases || []).join('、') || '—'],
      ['辨證要點', x => x.kind === 'formula' ? x.d.pattern_points : '—'],
      ['劑量比例', x => x.kind === 'formula' ? x.d.dosage_ratio : x.d.dosage_usage],
      ['加減／配伍', x => (x.kind === 'formula' ? x.d.modifications : x.d.pairings_modifications || []).map(m => `${m.condition}→${m.action}`).join('\n') || '—'],
      ['禁忌與反例', x => x.d.contraindications],
      ['老師特殊經驗', x => (x.d.teacher_pearls || []).join('\n• ') || '—']
    ];

    const thead = `<tr><th>比較項目</th>${items.map(x => `<th>${esc(x.d.display_name || x.d.name)} <button class="mini-btn" style="margin-left:4px;font-size:0.7rem;" data-cmp="${x.kind}:${x.d.id}">移除</button></th>`).join('')}</tr>`;
    const tbody = rows.map(([label, fn]) =>
      `<tr><th>${label}</th>${items.map(x => `<td style="white-space:pre-line;">${esc(fn(x))}</td>`).join('')}</tr>`
    ).join('');

    openModal(`並排比較（${items.length} 項）`, `<div class="compare-table-wrap"><table class="compare-table"><thead>${thead}</thead><tbody>${tbody}</tbody></table></div>`);
  }

  // Audit & Verification Modal
  function openAuditModal() {
    const a = DB.audit;
    const vList = DB.verification_items || [];
    const html = `
      <div class="stats-grid">
        <div class="stat-card"><div class="stat-num">${a.source_inventory.total_pdf_pages}</div><div class="stat-lbl">已處理 PDF 頁數</div></div>
        <div class="stat-card"><div class="stat-num">${a.counts.formulas}</div><div class="stat-lbl">方劑與治療方案</div></div>
        <div class="stat-card"><div class="stat-num">${a.counts.herb_entries}</div><div class="stat-lbl">單味藥證／藥理條目</div></div>
        <div class="stat-card"><div class="stat-num">${a.counts.clinical_cases}</div><div class="stat-lbl">收錄臨床病例</div></div>
        <div class="stat-card"><div class="stat-num">${a.toc_coverage.summarized_sections}/${a.toc_coverage.total_toc_sections}</div><div class="stat-lbl">目錄章節收錄率</div></div>
        <div class="stat-card"><div class="stat-num">${a.counts.clinical_concepts}</div><div class="stat-lbl">辨證與臨床情境</div></div>
        <div class="stat-card"><div class="stat-num">${a.counts.unique_symptoms_indexed}</div><div class="stat-lbl">索引症狀詞條</div></div>
        <div class="stat-card"><div class="stat-num">${vList.length}</div><div class="stat-lbl">標示待核項目</div></div>
      </div>

      <div class="field-block green-block" style="margin-bottom:12px;">
        <div class="field-label">資料來源與完整性說明</div>
        <div class="field-val">${esc(a.source_inventory.note)}
• 方劑含老師原書組成：${a.formula_quality.with_teacher_composition} 方；附衛福部基準方外部補充：${a.formula_quality.with_mohw_external_supplement} 方；明確標記原書未詳列：${a.formula_quality.explicitly_marked_missing_composition} 方。
• 含加減用藥：${a.formula_quality.with_modifications} 方；含具體劑量比例：${a.formula_quality.with_explicit_dosage} 方；含禁忌／否定句標註：方劑 ${a.formula_quality.with_contraindications_or_negations} 條、藥物 ${a.herb_quality.with_contraindications_or_negations} 條。
• 同藥跨六經完整保留（不因重複刪除）：${esc((a.counts.multi_meridian_role_herbs || []).join('、'))}。
• 資料建置時間：${esc(a.generated_at)}</div>
      </div>

      <div class="field-block" style="margin-bottom:12px;">
        <div class="field-label">我的個人筆記備份與還原</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px;">
          <button class="mini-btn" id="exportNotesBtn">⬇ 匯出我的筆記與收藏 JSON</button>
        </div>
      </div>

      <div class="field-block warn-block">
        <div class="field-label">⚠ 待核對清單（共 ${vList.length} 項，方便對照原書核實）</div>
        ${vList.length ? `<ul class="mod-list">${vList.map(v => `<li><strong>[${esc(v.book)} ${esc(v.page)}] ${esc(v.item)}：</strong>${esc(v.context)}（${esc(v.note)}）</li>`).join('')}</ul>` : '<div class="field-val">目前無高風險待核項目。</div>'}
      </div>
    `;
    openModal('資料整理統計與完整性驗收', html);
  }

  // Event wiring
  const searchInput = document.getElementById('searchInput');
  const clearSearch = document.getElementById('clearSearch');

  let debounceTimer = null;
  searchInput.addEventListener('input', () => {
    state.query = searchInput.value;
    state.pageLimit = 40;
    clearSearch.classList.toggle('visible', state.query.length > 0);
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      if (state.query.trim().length >= 2) addRecent(state.query.trim());
      render();
    }, 120);
  });

  clearSearch.addEventListener('click', () => {
    state.query = '';
    searchInput.value = '';
    clearSearch.classList.remove('visible');
    render();
    searchInput.focus();
  });

  document.getElementById('mainTabs').addEventListener('click', e => {
    const btn = e.target.closest('.tab-btn');
    if (!btn) return;
    state.tab = btn.dataset.tab;
    state.pageLimit = 40;
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b === btn));
    render();
  });

  document.getElementById('meridianBar').addEventListener('click', e => {
    const btn = e.target.closest('.meridian-pill');
    if (!btn) return;
    state.meridian = btn.dataset.meridian;
    state.pageLimit = 40;
    document.querySelectorAll('#meridianBar .meridian-pill').forEach(b => b.classList.toggle('active', b === btn));
    render();
  });

  document.getElementById('bookBar').addEventListener('click', e => {
    const btn = e.target.closest('.meridian-pill');
    if (!btn) return;
    state.book = btn.dataset.book;
    state.pageLimit = 40;
    document.querySelectorAll('#bookBar .meridian-pill').forEach(b => b.classList.toggle('active', b === btn));
    render();
  });

  document.querySelectorAll('.quick-toggle').forEach(btn => {
    btn.addEventListener('click', () => {
      state.quickPanel = state.quickPanel === btn.dataset.qpanel ? null : btn.dataset.qpanel;
      renderQuickPanel();
    });
  });

  document.getElementById('btnFavs').addEventListener('click', () => {
    state.onlyFavs = !state.onlyFavs;
    document.getElementById('btnFavs').classList.toggle('active', state.onlyFavs);
    render();
  });

  document.getElementById('btnCompare').addEventListener('click', openCompareModal);
  document.getElementById('openCompareNow').addEventListener('click', openCompareModal);
  document.getElementById('clearCompareNow').addEventListener('click', () => {
    state.compare = [];
    render();
  });
  document.getElementById('btnAudit').addEventListener('click', openAuditModal);
  document.getElementById('modalClose').addEventListener('click', closeModal);
  backdrop.addEventListener('click', e => { if (e.target === backdrop) closeModal(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });

  // Delegated click handler for all interactive chips, cards, modals
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-detail],[data-fav],[data-cmp],[data-add-term],[data-remove-term],[data-toggle-chip],[data-jump-herb],[data-jump-formula],[data-open-page],[data-save-note],#clearChipsBtn,#loadMoreBtn,#resetAllBtn,#jumpFulltextBtn,#exportNotesBtn');
    if (!el) return;

    if (el.id === 'clearChipsBtn') {
      state.chipTerms = [];
      render();
      return;
    }
    if (el.id === 'loadMoreBtn') {
      state.pageLimit += 40;
      render();
      return;
    }
    if (el.id === 'resetAllBtn') {
      state.query = '';
      searchInput.value = '';
      clearSearch.classList.remove('visible');
      state.chipTerms = [];
      state.meridian = 'ALL';
      state.book = 'ALL';
      state.onlyFavs = false;
      document.getElementById('btnFavs').classList.remove('active');
      document.querySelectorAll('#meridianBar .meridian-pill').forEach(b => b.classList.toggle('active', b.dataset.meridian === 'ALL'));
      document.querySelectorAll('#bookBar .meridian-pill').forEach(b => b.classList.toggle('active', b.dataset.book === 'ALL'));
      render();
      return;
    }
    if (el.id === 'jumpFulltextBtn') {
      state.tab = 'fulltext';
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === 'fulltext'));
      render();
      return;
    }
    if (el.id === 'exportNotesBtn') {
      const payload = { exported_at: new Date().toISOString(), favs: Array.from(state.favs), notes: state.notes };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'wu_tcm_my_notes_backup.json';
      a.click();
      return;
    }
    if (el.dataset.detail) {
      const kind = el.dataset.detail;
      const id = el.dataset.id;
      if (kind === 'formula') openFormulaDetail(id);
      else if (kind === 'herb') openHerbDetail(id);
      else if (kind === 'concept') openConceptDetail(id);
      return;
    }
    if (el.dataset.fav) {
      const fk = el.dataset.fav;
      if (state.favs.has(fk)) state.favs.delete(fk); else state.favs.add(fk);
      saveFavs();
      render();
      return;
    }
    if (el.dataset.cmp) {
      const [kind, id] = el.dataset.cmp.split(':');
      const idx = state.compare.findIndex(x => x.kind === kind && x.id === id);
      if (idx >= 0) state.compare.splice(idx, 1);
      else if (state.compare.length < 4) state.compare.push({ kind, id });
      else alert('最多同時並排比較 4 項，請先移除其中一項。');
      render();
      if (backdrop.classList.contains('open') && modalTitle.textContent.startsWith('並排比較')) openCompareModal();
      return;
    }
    if (el.dataset.addTerm) {
      const t = el.dataset.addTerm;
      if (!state.chipTerms.includes(t)) state.chipTerms.push(t);
      addRecent(t);
      closeModal();
      render();
      return;
    }
    if (el.dataset.removeTerm) {
      state.chipTerms = state.chipTerms.filter(x => x !== el.dataset.removeTerm);
      render();
      return;
    }
    if (el.dataset.toggleChip) {
      const t = el.dataset.toggleChip;
      if (state.chipTerms.includes(t)) state.chipTerms = state.chipTerms.filter(x => x !== t);
      else state.chipTerms.push(t);
      addRecent(t);
      render();
      return;
    }
    if (el.dataset.jumpHerb) {
      const hName = el.dataset.jumpHerb;
      const matches = HERBS_BY_NAME.get(hName);
      if (matches && matches.length === 1) {
        openHerbDetail(matches[0].id);
      } else {
        closeModal();
        state.query = hName;
        searchInput.value = hName;
        clearSearch.classList.add('visible');
        state.chipTerms = [];
        state.tab = 'all';
        document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === 'all'));
        addRecent(hName);
        render();
      }
      return;
    }
    if (el.dataset.jumpFormula) {
      const fName = el.dataset.jumpFormula;
      const match = FORMULA_BY_NAME.get(fName);
      if (match) {
        openFormulaDetail(match.id);
      } else {
        closeModal();
        state.query = fName;
        searchInput.value = fName;
        clearSearch.classList.add('visible');
        state.chipTerms = [];
        state.tab = 'all';
        document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === 'all'));
        addRecent(fName);
        render();
      }
      return;
    }
    if (el.dataset.openPage) {
      openBookPage(el.dataset.openPage, el.dataset.pages || '7');
      return;
    }
    if (el.dataset.saveNote) {
      const fk = el.dataset.saveNote;
      const val = document.getElementById('noteTextarea').value.trim();
      if (val) state.notes[fk] = val; else delete state.notes[fk];
      saveNotes();
      // Rebuild blob for searchability
      const [kind, id] = fk.split(':');
      const arr = kind === 'formula' ? INDEX.formulas : INDEX.herbs;
      const rec = arr.find(x => x.item.id === id);
      if (rec) rec.blob = kind === 'formula' ? buildFormulaBlob(rec.item) : buildHerbBlob(rec.item);
      alert('已儲存至本機「我的筆記」！');
      render();
      return;
    }
  });

  // Initial render
  render();
})();
