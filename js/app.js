/* Koçak Aile Müzesi — etkileşim katmanı
   Bağımlılık yoktur. Veri: window.FAMILY_DATA (js/family-data.js) */
(() => {
  'use strict';
  document.documentElement.classList.add('js');

  const DATA = window.FAMILY_DATA;
  if (!DATA || !DATA.family) {
    document.body.insertAdjacentHTML('afterbegin', '<div class="noscript">Müze verisi yüklenemedi. Lütfen <code>js/family-data.js</code> dosyasının varlığını kontrol edin.</div>');
    return;
  }

  const F = DATA.family;
  const STORIES = DATA.stories || [];
  const PEOPLE = F.people;
  const byId = new Map(PEOPLE.map(p => [p.id, p]));
  const PLACES = F.places;
  const placeById = new Map(PLACES.map(p => [p.id, p]));
  const SOURCES = F.sources;
  const sourceById = new Map(SOURCES.map(s => [s.id, s]));
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Mahremiyet ---------- */
  const privacyKey = 'kocak_museum_family_mode';
  let unlocked = false;
  try { unlocked = sessionStorage.getItem(privacyKey) === '1'; } catch (_) { unlocked = false; }
  const isLocked = p => Boolean(p && p.living && !unlocked);

  function yearsText(p) {
    if (!p) return '';
    if (p.anonymized) return 'Yaşayan — gizli';
    if (isLocked(p)) return 'Yaşayan — ayrıntılar gizli';
    const b = p.birth && p.birth.year;
    const d = p.death && p.death.year;
    if (b && d) return `${b}–${d}`;
    if (b) return `d. ${b}`;
    if (d) return `ö. ${d}`;
    return 'Tarihler bilinmiyor';
  }

  function shortYears(p) {
    if (!p) return '';
    if (p.anonymized) return '';
    if (isLocked(p)) return '';
    const b = p.birth && p.birth.year;
    const d = p.death && p.death.year;
    if (b && d) return `${b}–${d}`;
    if (b) return `${b}`;
    if (d) return `ö. ${d}`;
    return '';
  }

  function lineClass(line) {
    return ({ 'Koçak': 'kocak', 'Topsakal': 'topsakal', 'Korkmaz': 'korkmaz', 'Yılmaz': 'yilmaz', 'Gürbüz': 'gurbuz' })[line] || 'kocak';
  }

  function genText(gen) {
    if (gen === 0) return 'En genç kuşak';
    if (gen === 1) return '1 kuşak önce';
    return `${gen} kuşak önce`;
  }

  function optionLabel(p) {
    const y = shortYears(p);
    const extra = p.anonymized ? `${p.gen}. kuşak` : (y || p.village || `${p.gen}. kuşak`);
    return `${p.name} · ${extra}`;
  }

  /* ---------- Aile grafiği ---------- */
  const parentsOf = new Map(PEOPLE.map(p => [p.id, []]));
  const childrenOf = new Map(PEOPLE.map(p => [p.id, []]));
  const spousesOf = new Map(PEOPLE.map(p => [p.id, []]));
  const siblingSet = new Map(PEOPLE.map(p => [p.id, new Set()]));
  const unionsOfChild = new Map(PEOPLE.map(p => [p.id, []]));
  const unionsOfPartner = new Map(PEOPLE.map(p => [p.id, []]));

  for (const u of F.unions) {
    for (const c of u.children) {
      for (const par of u.partners) if (!parentsOf.get(c).includes(par)) parentsOf.get(c).push(par);
      unionsOfChild.get(c).push(u);
    }
    for (const par of u.partners) {
      unionsOfPartner.get(par).push(u);
      for (const c of u.children) if (!childrenOf.get(par).includes(c)) childrenOf.get(par).push(c);
      for (const other of u.partners) if (other !== par && !spousesOf.get(par).includes(other)) spousesOf.get(par).push(other);
    }
    if (u.children.length > 1) {
      for (const c of u.children) for (const sib of u.children) if (sib !== c) siblingSet.get(c).add(sib);
    }
  }

  function areSpouses(aId, bId) {
    return F.unions.some(u => u.partners.includes(aId) && u.partners.includes(bId));
  }

  function relationSet(id) {
    const s = new Set([id]);
    (parentsOf.get(id) || []).forEach(x => s.add(x));
    (childrenOf.get(id) || []).forEach(x => s.add(x));
    (spousesOf.get(id) || []).forEach(x => s.add(x));
    (siblingSet.get(id) || []).forEach(x => s.add(x));
    return s;
  }

  /* =========================================================
     ZAMAN TÜNELİ
     ========================================================= */
  function renderTimeline() {
    const track = $('#timeline-track');
    if (!track) return;
    track.innerHTML = F.timeline.map(t => {
      const hiddenPrivate = t.private && !unlocked;
      const year = hiddenPrivate ? '••••' : t.display;
      const title = hiddenPrivate ? 'Yaşayan bir kişi' : t.title;
      const text = hiddenPrivate ? 'Bu kişinin doğum yılı ve yeri Aile Modu açılınca görünür.' : t.text;
      const label = hiddenPrivate ? 'Aile tanıklığı · gizli' : t.label;
      return `<article class="timeline-card" data-kind="${esc(t.kind)}">
        <span class="year">${esc(year)}</span>
        <h3>${esc(title)}</h3>
        <p>${esc(text)}</p>
        <span class="tag tag--${esc(t.kind)}">${esc(label)}</span>
      </article>`;
    }).join('');
  }

  function initTimeline() {
    renderTimeline();
    const track = $('#timeline-track');
    $('#timeline-prev')?.addEventListener('click', () => track.scrollBy({ left: -track.clientWidth * 0.85, behavior: 'smooth' }));
    $('#timeline-next')?.addEventListener('click', () => track.scrollBy({ left: track.clientWidth * 0.85, behavior: 'smooth' }));
  }

  /* =========================================================
     AİLE AĞACI
     ========================================================= */
  const TREE = { W: 2880, H: 1124, nodeW: 160, nodeH: 62, top: 92, rowH: 100, col0: 60, step: 420, pairStep: 170 };
  const colX = gen => TREE.col0 + (6 - gen) * TREE.step;
  const treeState = { x: 0, y: 0, k: 1, drag: null, moved: 0 };
  let treeSvg, treeStage, treeWorld;
  const state = { selectedPerson: null, selectedPlace: null };

  function coupleUnionFor(p) {
    return F.unions.find(u => u.partners.length === 2 && u.partners.includes(p.id)) || null;
  }

  function personPos(p) {
    const u = coupleUnionFor(p);
    const idx = u ? u.partners.indexOf(p.id) : 0;
    const x = colX(p.gen) + (u ? idx * TREE.pairStep : 90);
    const y = TREE.top + p.row * TREE.rowH;
    return { x, y, paired: Boolean(u) };
  }

  function applyTreeTransform() {
    if (treeWorld) treeWorld.setAttribute('transform', `translate(${treeState.x} ${treeState.y}) scale(${treeState.k})`);
    const z = $('#tree-zoom-readout');
    if (z) z.textContent = `${Math.round(treeState.k * 100)}%`;
  }

  function fitTree() {
    // Sahne "slice" ile ölçeklendiğinden görünür viewBox alanını hesaplayıp tüm ağacı sığdır.
    const rect = treeStage ? treeStage.getBoundingClientRect() : { width: 898, height: 720 };
    const w = rect.width || 898, h = rect.height || 720;
    const svgScale = Math.max(w / TREE.W, h / TREE.H); // preserveAspectRatio="xMinYMid slice"
    const visibleW = w / svgScale, visibleH = h / svgScale;
    const k = Math.min(visibleW / TREE.W, visibleH / TREE.H) * 0.95;
    treeState.k = clamp(k, 0.36, 1.2);
    treeState.x = (visibleW - TREE.W * treeState.k) / 2;
    treeState.y = (visibleH - TREE.H * treeState.k) / 2;
    applyTreeTransform();
  }

  function treePointFromEvent(evt) {
    const pt = treeSvg.createSVGPoint();
    pt.x = evt.clientX; pt.y = evt.clientY;
    return pt.matrixTransform(treeSvg.getScreenCTM().inverse());
  }

  function zoomTreeAt(px, py, factor) {
    const oldK = treeState.k;
    const newK = clamp(oldK * factor, 0.52, 3.4);
    if (newK === oldK) return;
    treeState.x = px - (px - treeState.x) * (newK / oldK);
    treeState.y = py - (py - treeState.y) * (newK / oldK);
    treeState.k = newK;
    applyTreeTransform();
  }

  function buildTree() {
    if (!treeSvg) return;
    const selected = state.selectedPerson;
    const related = selected ? relationSet(selected) : new Set();
    const activeUnions = new Set();
    if (selected) {
      F.unions.forEach(u => {
        if (u.partners.includes(selected) || u.children.includes(selected)) activeUnions.add(u.id);
      });
    }

    let s = `<g id="tree-world" transform="translate(${treeState.x} ${treeState.y}) scale(${treeState.k})">`;

    // Generation bands and labels
    for (let g = 6; g >= 0; g--) {
      const bx = colX(g) - 22;
      s += `<rect class="gen-band ${g % 2 ? 'gen-band--alt' : ''}" x="${bx}" y="0" width="374" height="${TREE.H}" rx="18"></rect>`;
      s += `<line class="gen-rule" x1="${bx + 12}" y1="58" x2="${bx + 12}" y2="${TREE.H - 12}"></line>`;
      s += `<text class="gen-label" x="${bx + 20}" y="44">${esc(genText(g))}</text>`;
    }

    // Parent-child edges
    for (const u of F.unions) {
      if (!u.children.length) continue;
      const p0 = personPos(byId.get(u.partners[0]));
      let ax, ay;
      if (u.partners.length === 2) {
        const p1 = personPos(byId.get(u.partners[1]));
        ax = p1.x + TREE.nodeW;
        ay = p0.y + TREE.nodeH / 2;
      } else {
        ax = p0.x + TREE.nodeW;
        ay = p0.y + TREE.nodeH / 2;
      }
      for (const cid of u.children) {
        const c = byId.get(cid);
        const cp = personPos(c);
        const cx = cp.x;
        const cy = cp.y + TREE.nodeH / 2;
        const d = `M ${ax} ${ay} C ${ax + 44} ${ay}, ${cx - 44} ${cy}, ${cx} ${cy}`;
        s += `<path class="edge ${activeUnions.has(u.id) ? 'edge--active' : ''}" data-union="${esc(u.id)}" data-child="${esc(cid)}" d="${d}"></path>`;
      }
    }

    // Spouse connectors and cousin badges
    for (const u of F.unions) {
      if (u.partners.length !== 2) continue;
      const a = personPos(byId.get(u.partners[0]));
      const b = personPos(byId.get(u.partners[1]));
      const y = a.y + TREE.nodeH / 2;
      const x1 = a.x + TREE.nodeW;
      const x2 = b.x;
      s += `<line class="spouse-line ${u.cousin ? 'spouse-line--cousin' : ''}" x1="${x1}" y1="${y}" x2="${x2}" y2="${y}"></line>`;
      if (u.cousin) {
        const mx = (x1 + x2) / 2;
        s += `<g class="cousin-badge"><rect class="cousin-badge-bg" x="${mx - 58}" y="${y - 34}" width="116" height="17" rx="8.5"></rect><text class="cousin-badge-text" x="${mx}" y="${y - 22}" text-anchor="middle">KUZEN EVLİLİĞİ</text></g>`;
      }
    }

    // Nodes
    for (const p of PEOPLE) {
      const pos = personPos(p);
      const classes = ['node', `node--${lineClass(p.line)}`];
      if (p.id === selected) classes.push('is-selected');
      else if (related.has(p.id)) classes.push('is-related');
      if (p.gen === 0) classes.push('node-you');
      const locked = isLocked(p);
      const years = yearsText(p);
      const minor = p.anonymized ? 'Kimlik gizli' : (locked ? 'Aile Modu’nda görünür' : (p.village || ''));
      const label = `${p.name}, ${years}`;
      s += `<g class="${classes.join(' ')}" data-id="${esc(p.id)}" transform="translate(${pos.x} ${pos.y})" tabindex="0" role="button" aria-label="${esc(label)}">
        <rect class="node-card" width="${TREE.nodeW}" height="${TREE.nodeH}" rx="12"></rect>
        <rect class="node-accent" x="0" y="9" width="4" height="${TREE.nodeH - 18}" rx="2"></rect>
        <text class="node-name" x="15" y="23">${esc(p.name)}</text>
        <text class="node-years" x="15" y="40">${esc(years)}</text>
        <text class="node-years" x="15" y="54" style="font-size:9.3px;opacity:.8">${esc(minor)}</text>
      </g>`;
    }

    s += '</g>';
    treeSvg.innerHTML = s;
    treeWorld = $('#tree-world');
  }

  function renderPersonPanel() {
    const panel = $('#panel-content');
    const empty = $('#panel-empty');
    if (!panel || !empty) return;
    const p = state.selectedPerson ? byId.get(state.selectedPerson) : null;
    if (!p) {
      panel.hidden = true; panel.innerHTML = ''; empty.hidden = false; return;
    }
    empty.hidden = true; panel.hidden = false;
    const locked = isLocked(p);
    const restricted = locked || Boolean(p.anonymized);
    const meta = [];
    if (restricted) {
      meta.push('<span class="tag tag--family">Yaşayan kişi</span>');
      meta.push(`<span class="tag tag--context">${esc(p.line)}</span>`);
    } else {
      meta.push(`<span class="tag tag--context">${esc(yearsText(p))}</span>`);
      if (p.village) meta.push(`<span class="tag tag--family">${esc(p.village)}</span>`);
      meta.push(`<span class="tag tag--verified">${esc(p.line)}</span>`);
    }

    const relGroup = (title, ids, extra = '') => {
      if (!ids.length) return '';
      return `<div class="panel-rel-group"><h4>${esc(title)}</h4><div class="rel-links">${ids.map(id => `<button type="button" class="rel-link" data-person="${esc(id)}">${esc(byId.get(id).name)}${ids.length && extra && id === ids[0] ? '' : ''}</button>`).join('')}${extra}</div></div>`;
    };

    const partners = (unionsOfPartner.get(p.id) || [])
      .filter(u => u.partners.length === 2)
      .map(u => ({ id: u.partners.find(x => x !== p.id), cousin: Boolean(u.cousin) }));
    const partnerButtons = partners.map(x => `<button type="button" class="rel-link" data-person="${esc(x.id)}">${esc(byId.get(x.id).name)}${x.cousin ? ' · kuzen evliliği' : ''}</button>`).join('');
    const parents = [...new Set(parentsOf.get(p.id) || [])];
    const children = [...new Set(childrenOf.get(p.id) || [])];
    const siblings = [...siblingSet.get(p.id) || []];

    let html = `<p class="eyebrow eyebrow--dark" style="margin-bottom:6px">${esc(p.line)} hattı</p>`;
    html += `<h3>${esc(p.name)}</h3>`;
    html += `<p class="panel-role">${esc(p.role || '')}</p>`;
    html += `<div class="panel-meta">${meta.join('')}</div>`;
    if (locked) {
      html += '<p class="panel-summary">Bu kişi yaşıyor. Biyografik ayrıntılar Aile Modu açılınca görünür.</p>';
    } else {
      html += `<p class="panel-summary">${esc(p.summary || '')}</p>`;
    }
    if (locked) {
      html += `<div class="panel-lock-note">Bu kişi yaşıyor. Doğum tarihi, yeri ve ayrıntılı bilgileri <button type="button" class="link-btn" data-open-privacy>Aile Modu</button> açılınca görünür.</div>`;
    }
    html += '<div class="panel-relations">';
    html += relGroup('Ebeveynler', parents);
    if (partnerButtons) html += `<div class="panel-rel-group"><h4>Eş(ler)</h4><div class="rel-links">${partnerButtons}</div></div>`;
    html += relGroup('Çocuklar', children);
    html += relGroup('Kardeşler', siblings);
    html += '</div>';
    html += '<div class="panel-actions">';
    if (p.story) html += `<a class="btn btn--primary btn--small" href="hayat/${esc(p.story)}.html">Hikâyesini oku</a>`;
    html += `<button type="button" class="btn btn--ghost btn--small" data-person="${esc(p.id)}" data-focus-tree="1">Ağaçta göster</button>`;
    html += '</div>';
    panel.innerHTML = html;
  }

  function selectPerson(id, opts = {}) {
    if (!byId.has(id)) return;
    state.selectedPerson = id;
    buildTree();
    renderPersonPanel();
    if (opts.updateHash !== false) {
      try { history.replaceState(null, '', `#kisi/${id}`); } catch (_) {}
    }
    if (opts.scrollToTree) {
      $('#agac')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  function initTree() {
    treeSvg = $('#tree-svg');
    treeStage = $('#tree-stage');
    if (!treeSvg || !treeStage) return;
    treeSvg.setAttribute('viewBox', `0 0 ${TREE.W} ${TREE.H}`);
    // "slice" sahneyi yükseklikle doldurur; başlangıçta sol (en eski) kuşaklar okunaklı görünür,
    // kullanıcı sağa kaydırarak yeni kuşaklara ilerler. "Tümünü gör" düğmesi hepsini sığdırır.
    treeSvg.setAttribute('preserveAspectRatio', 'xMinYMid slice');
    buildTree();
    treeState.x = 0; treeState.y = 0; treeState.k = 1;
    applyTreeTransform();

    treeSvg.addEventListener('click', evt => {
      const node = evt.target.closest('.node');
      if (!node) return;
      if (treeState.moved > 5) { treeState.moved = 0; return; }
      selectPerson(node.dataset.id);
    });
    treeSvg.addEventListener('keydown', evt => {
      const node = evt.target.closest('.node');
      if (!node) return;
      if (evt.key === 'Enter' || evt.key === ' ') { evt.preventDefault(); selectPerson(node.dataset.id); }
    });

    treeSvg.addEventListener('pointerdown', evt => {
      if (evt.button !== 0 && evt.pointerType === 'mouse') return;
      const ctm = treeSvg.getScreenCTM();
      const node = evt.target.closest('.node');
      treeState.drag = { startX: evt.clientX, startY: evt.clientY, x: treeState.x, y: treeState.y, sx: ctm ? ctm.a : 0.64, sy: ctm ? ctm.d : 0.64, nodeId: node ? node.dataset.id : null };
      treeState.moved = 0;
      try { treeSvg.setPointerCapture(evt.pointerId); } catch (_) {}
    });
    treeSvg.addEventListener('pointermove', evt => {
      const d = treeState.drag;
      if (!d) return;
      const dx = evt.clientX - d.startX;
      const dy = evt.clientY - d.startY;
      treeState.moved = Math.max(treeState.moved, Math.abs(dx) + Math.abs(dy));
      if (treeState.moved <= 3) return;
      treeState.x = d.x + dx / (d.sx || 0.64);
      treeState.y = d.y + dy / (d.sy || 0.64);
      applyTreeTransform();
    });
    const endDrag = evt => {
      if (!treeState.drag) return;
      const d = treeState.drag;
      treeState.drag = null;
      try { if (treeSvg.hasPointerCapture(evt.pointerId)) treeSvg.releasePointerCapture(evt.pointerId); } catch (_) {}
      // Pointer capture nedeniyle click hedefi svg'ye kayabilir; seçimi burada güvenceye al.
      if (treeState.moved <= 5 && d.nodeId) selectPerson(d.nodeId);
      setTimeout(() => { if (!treeState.drag) treeState.moved = 0; }, 80);
    };
    treeSvg.addEventListener('pointerup', endDrag);
    treeSvg.addEventListener('pointercancel', endDrag);

    treeSvg.addEventListener('wheel', evt => {
      evt.preventDefault();
      const pt = treePointFromEvent(evt);
      zoomTreeAt(pt.x, pt.y, evt.deltaY < 0 ? 1.12 : 1 / 1.12);
    }, { passive: false });

    $('#tree-zoom-in')?.addEventListener('click', () => zoomTreeAt(TREE.W / 2, TREE.H / 2, 1.22));
    $('#tree-zoom-out')?.addEventListener('click', () => zoomTreeAt(TREE.W / 2, TREE.H / 2, 1 / 1.22));
    $('#tree-reset')?.addEventListener('click', () => fitTree());

    // Panel event delegation
    $('#person-panel')?.addEventListener('click', evt => {
      const btn = evt.target.closest('[data-person]');
      if (btn) {
        if (btn.dataset.focusTree) {
          // Küçük bir vurgu: ilgili düğümü seç ve ağacı görünür kıl.
          selectPerson(btn.dataset.person);
          $('#tree-stage')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        } else {
          selectPerson(btn.dataset.person);
        }
      }
      if (evt.target.closest('[data-open-privacy]')) openPrivacy();
    });
  }

  /* =========================================================
     AKRABALIK HESAPLAYICI
     ========================================================= */
  const ORDINALS = ['', 'birinci', 'ikinci', 'üçüncü', 'dördüncü', 'beşinci', 'altıncı', 'yedinci', 'sekizinci', 'dokuzuncu', 'onuncu'];

  function cleanName(name) { return String(name).replace(/\s*\(.*?\)\s*/g, ' ').trim(); }
  function possessive(name) {
    const n = cleanName(name);
    const vowels = 'aeıioöuü';
    let last = '';
    for (let i = n.length - 1; i >= 0; i--) { if (vowels.includes(n[i].toLowerCase())) { last = n[i].toLowerCase(); break; } }
    const endsVowel = vowels.includes(n[n.length - 1].toLowerCase());
    const map = { a: 'ı', ı: 'ı', e: 'i', i: 'i', o: 'u', u: 'u', ö: 'ü', ü: 'ü' };
    const v = map[last] || 'i';
    const harmony = { 'ı': 'ın', 'i': 'in', 'u': 'un', 'ü': 'ün' }[v];
    return `'${endsVowel ? 'n' : ''}${harmony}`;
  }

  function ancestorMap(id) {
    const dist = new Map([[id, 0]]);
    const queue = [id];
    for (let i = 0; i < queue.length; i++) {
      const cur = queue[i], d = dist.get(cur);
      for (const par of parentsOf.get(cur) || []) {
        if (!dist.has(par)) { dist.set(par, d + 1); queue.push(par); }
      }
    }
    return dist;
  }

  function termFor(da, db, sexA, sideParentSex = null) {
    // A'nın B'ye göre akrabalık terimi; da = A'dan ortak ataya, db = B'den ortak ataya mesafe.
    // sideParentSex: amca/dayı/hala/teyze ayrımı için B'nin o ortak ataya uzanan ebeveyninin cinsiyeti.
    const f = sexA === 'F';
    if (da === 0) {
      if (db === 1) return f ? 'annesi' : 'babası';
      if (db === 2) return f ? 'büyükannesi' : 'büyükbabası';
      if (db === 3) return f ? 'büyük-büyükannesi' : 'büyük-büyükbabası';
      return `${db}. kuşak ${f ? 'büyükannesi' : 'büyükbabası'}`;
    }
    if (db === 0) {
      if (da === 1) return f ? 'kızı' : 'oğlu';
      if (da === 2) return 'torunu';
      if (da === 3) return 'büyük torunu';
      return `${da}. kuşak torunu`;
    }
    if (da === 1 && db === 1) return f ? 'kız kardeşi' : 'erkek kardeşi';
    if (da === 1 && db === 2) {
      if (sideParentSex === 'M') return f ? 'halası' : 'amcası';
      if (sideParentSex === 'F') return f ? 'teyzesi' : 'dayısı';
      return f ? 'halası/teyzesi' : 'amcası/dayısı';
    }
    if (da === 2 && db === 1) return 'yeğeni';
    if (da === db && da >= 2) {
      const degree = da - 1;
      const ord = ORDINALS[degree] || `${degree}.`;
      return `${ord} derece kuzeni${degree === 1 ? '' : degree === 2 ? ' (torun çocuğu)' : ''}`;
    }
    return `ortak ataları üzerinden akrabası (A: ${da}, B: ${db} kuşak)`;
  }

  function bfsPath(aId, bId, includeSpouses) {
    const prev = new Map([[aId, null]]);
    const rel = new Map();
    const q = [aId];
    for (let i = 0; i < q.length && !prev.has(bId); i++) {
      const cur = q[i];
      const add = (to, label) => {
        if (to == null || prev.has(to)) return;
        prev.set(to, cur); rel.set(to, label); q.push(to);
      };
      for (const par of parentsOf.get(cur) || []) add(par, byId.get(par).sex === 'F' ? 'annesi' : 'babası');
      for (const ch of childrenOf.get(cur) || []) add(ch, byId.get(ch).sex === 'F' ? 'kızı' : 'oğlu');
      if (includeSpouses) for (const sp of spousesOf.get(cur) || []) add(sp, 'eşi');
    }
    if (!prev.has(bId)) return null;
    const steps = [];
    let cur = bId;
    while (cur !== aId) {
      const p = prev.get(cur);
      steps.push({ from: p, to: cur, label: rel.get(cur) });
      cur = p;
    }
    steps.reverse();
    return steps;
  }

  function upChain(id, target) {
    const prev = new Map([[id, null]]);
    const q = [id];
    for (let i = 0; i < q.length; i++) {
      const cur = q[i];
      if (cur === target) break;
      for (const par of parentsOf.get(cur) || []) if (!prev.has(par)) { prev.set(par, cur); q.push(par); }
    }
    if (!prev.has(target)) return null;
    const chain = [];
    let cur = target;
    while (cur !== null) { chain.push(cur); cur = prev.get(cur); }
    chain.reverse();
    return chain;
  }

  const pathName = id => { const p = byId.get(id); return p.anonymized ? p.name : p.short; };

  function bloodPath(aId, bId, ancestorId) {
    const upA = upChain(aId, ancestorId), downB = upChain(bId, ancestorId);
    if (!upA || !downB) return null;
    const steps = [];
    for (let i = 1; i < upA.length; i++) {
      const to = upA[i];
      steps.push(`${byId.get(to).sex === 'F' ? 'annesi' : 'babası'} ${pathName(to)}`);
    }
    const rev = downB.slice().reverse();
    for (let i = 1; i < rev.length; i++) {
      const to = rev[i];
      steps.push(`${byId.get(to).sex === 'F' ? 'kızı' : 'oğlu'} ${pathName(to)}`);
    }
    return `${pathName(aId)} → ` + steps.join(' → ');
  }

  function computeRelation(aId, bId) {
    const A = byId.get(aId), B = byId.get(bId);
    if (!A || !B) return null;
    if (aId === bId) return { sentence: `${A.name} ile aynı kişi.`, path: '', note: '' };
    const ancA = ancestorMap(aId), ancB = ancestorMap(bId);
    const common = [];
    for (const [id, da] of ancA) {
      if (ancB.has(id)) common.push({ id, da, db: ancB.get(id), sum: da + ancB.get(id) });
    }
    const spouse = areSpouses(aId, bId);
    let sentence = '', pathText = '', note = '';
    if (common.length) {
      common.sort((x, y) => x.sum - y.sum || x.da - y.da || x.db - y.db);
      const best = common[0];
      const bestPair = common.filter(c => c.da === best.da && c.db === best.db);
      let sideParentSex = null;
      if (best.da === 1 && best.db === 2) {
        for (const par of parentsOf.get(bId) || []) {
          if ((parentsOf.get(par) || []).includes(best.id)) { sideParentSex = byId.get(par).sex; break; }
        }
      }
      const blood = termFor(best.da, best.db, A.sex, sideParentSex);
      const term = spouse ? `eşi ve ${blood}` : blood;
      sentence = `${A.name}, ${B.name}${possessive(B.name)} ${term}.`;
      const names = bestPair.map(c => byId.get(c.id).name);
      note = `En yakın ortak ata${names.length > 1 ? 'lar' : ''}: ${names.join(', ')}.`;
      const bp = bloodPath(aId, bId, best.id);
      if (bp) pathText = bp;
      else {
        const steps = bfsPath(aId, bId, false);
        if (steps) pathText = `${pathName(aId)} → ` + steps.map(st => `${st.label} ${pathName(st.to)}`).join(' → ');
      }
    } else if (spouse) {
      sentence = `${A.name}, ${B.name}${possessive(B.name)} eşi.`;
      const steps = bfsPath(aId, bId, true);
      if (steps) pathText = `${pathName(aId)} → ` + steps.map(st => `${st.label} ${pathName(st.to)}`).join(' → ');
    } else {
      const steps = bfsPath(aId, bId, true);
      sentence = `${A.name} ile ${B.name} arasında doğrudan kan bağı yok; aile, evlilikler üzerinden bağlanıyor.`;
      if (steps) pathText = `${pathName(aId)} → ` + steps.map(st => `${st.label} ${pathName(st.to)}`).join(' → ');
    }
    return { sentence, path: pathText, note };
  }

  function populateRelationSelects() {
    const a = $('#rel-a'), b = $('#rel-b');
    if (!a || !b) return;
    const prevA = a.value || 'yasayan_1';
    const prevB = b.value || 'yasayan_2';
    const opts = PEOPLE.map(p => `<option value="${esc(p.id)}">${esc(optionLabel(p))}</option>`).join('');
    a.innerHTML = opts; b.innerHTML = opts;
    a.value = byId.has(prevA) ? prevA : PEOPLE[0].id;
    b.value = byId.has(prevB) ? prevB : PEOPLE[PEOPLE.length - 1].id;
    renderRelation();
  }

  function renderRelation() {
    const a = $('#rel-a'), b = $('#rel-b'), out = $('#relation-result');
    if (!a || !b || !out) return;
    const r = computeRelation(a.value, b.value);
    if (!r) { out.innerHTML = ''; return; }
    out.innerHTML = `<div class="rel-big">${esc(r.sentence)}</div>${r.note ? `<div class="rel-extra">${esc(r.note)}</div>` : ''}${r.path ? `<p class="rel-path">${esc(r.path)}</p>` : ''}`;
  }

  function initRelation() {
    populateRelationSelects();
    $('#rel-a')?.addEventListener('change', renderRelation);
    $('#rel-b')?.addEventListener('change', renderRelation);
    $('#rel-swap')?.addEventListener('click', () => {
      const a = $('#rel-a'), b = $('#rel-b');
      const tmp = a.value; a.value = b.value; b.value = tmp;
      renderRelation();
    });
  }

  /* =========================================================
     HARİTA (2B)
     ========================================================= */
  const MAP = { W: 1000, H: 560 };
  const MAP_BOUNDS = {
    overview: { lonMin: 27.6, lonMax: 42.4, latMin: 39.8, latMax: 42.15 },
    detail: { lonMin: 40.05, lonMax: 40.72, latMin: 40.15, latMax: 40.68 }
  };
  const LABEL_OFFSETS = {
    overview: {
      arslandede: [10, -10, 'start'], taht: [10, 16, 'start'], yoncali: [-10, -12, 'end'], bayburt: [10, 18, 'start'],
      akcaabat: [-10, -10, 'end'], rize: [10, -12, 'start'], arhavi: [12, 4, 'start'], istanbul: [10, -10, 'start']
    },
    detail: {
      arslandede: [12, -10, 'start'], taht: [12, 16, 'start'], yoncali: [-12, -10, 'end'], bayburt: [12, 18, 'start']
    }
  };

  function mapProject(lon, lat, b) {
    const x = 18 + ((lon - b.lonMin) / (b.lonMax - b.lonMin)) * (MAP.W - 36);
    const y = 18 + ((b.latMax - lat) / (b.latMax - b.latMin)) * (MAP.H - 36);
    return [x, y];
  }

  function smoothPath(points) {
    if (!points.length) return '';
    if (points.length === 1) return `M ${points[0][0]} ${points[0][1]}`;
    let d = `M ${points[0][0]} ${points[0][1]}`;
    for (let i = 1; i < points.length - 1; i++) {
      const xc = (points[i][0] + points[i + 1][0]) / 2;
      const yc = (points[i][1] + points[i + 1][1]) / 2;
      d += ` Q ${points[i][0]} ${points[i][1]} ${xc} ${yc}`;
    }
    const last = points[points.length - 1];
    d += ` L ${last[0]} ${last[1]}`;
    return d;
  }

  function routePoints(route, b) {
    const ids = [route.from, ...(route.via || []), route.to];
    return ids.map(id => placeById.get(id)).filter(Boolean).map(pl => mapProject(pl.lon, pl.lat, b));
  }

  function placeInBounds(pl, b) {
    return pl.lon >= b.lonMin && pl.lon <= b.lonMax && pl.lat >= b.latMin && pl.lat <= b.latMax;
  }

  function buildMap(mode = 'overview') {
    const svg = $('#map-svg');
    if (!svg) return;
    const b = MAP_BOUNDS[mode] || MAP_BOUNDS.overview;
    svg.setAttribute('viewBox', `0 0 ${MAP.W} ${MAP.H}`);
    svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    let s = '';

    if (mode === 'overview') {
      const coastLatLon = [[27.6, 41.6], [29.0, 41.25], [31.0, 41.15], [33.0, 41.9], [35.0, 42.05], [37.0, 41.25], [39.0, 41.05], [41.0, 41.45], [42.4, 41.55]];
      const coast = coastLatLon.map(([lon, lat]) => mapProject(lon, lat, b));
      const sea = `M ${coast[0][0]} ${coast[0][1]} ` + coast.slice(1).map(p => `L ${p[0]} ${p[1]}`).join(' ') + ` L ${MAP.W} 0 L 0 0 Z`;
      const coastPath = `M ` + coast.map(p => `${p[0]} ${p[1]}`).join(' L ');
      s += `<rect class="map-land" x="0" y="0" width="${MAP.W}" height="${MAP.H}"></rect>`;
      s += `<path class="map-sea" d="${sea}"></path>`;
      s += `<path class="map-coast" d="${coastPath}"></path>`;
      // grid
      for (let lon = 28; lon <= 42; lon += 2) {
        const [x] = mapProject(lon, b.latMin, b);
        s += `<line class="map-grid-line" x1="${x}" y1="0" x2="${x}" y2="${MAP.H}"></line>`;
        s += `<text x="${x + 4}" y="${MAP.H - 8}" fill="rgba(230,220,200,.38)" font-size="9">${lon}°D</text>`;
      }
      for (let lat = 40; lat <= 42; lat += 0.5) {
        const [, y] = mapProject(b.lonMin, lat, b);
        s += `<line class="map-grid-line" x1="0" y1="${y}" x2="${MAP.W}" y2="${y}"></line>`;
        s += `<text x="6" y="${y - 4}" fill="rgba(230,220,200,.38)" font-size="9">${lat}°K</text>`;
      }
      // region labels
      const seaLabel = mapProject(35.4, 41.75, b);
      s += `<text class="map-region-label" x="${seaLabel[0]}" y="${seaLabel[1]}" text-anchor="middle">KARADENİZ</text>`;
      const mtLabel = mapProject(38.2, 40.55, b);
      s += `<text class="map-region-label" x="${mtLabel[0]}" y="${mtLabel[1]}" text-anchor="middle" style="font-size:11px">DOĞU KARADENİZ DAĞLARI</text>`;
      const coruhLabel = mapProject(40.95, 39.98, b);
      s += `<text class="map-region-label" x="${coruhLabel[0]}" y="${coruhLabel[1]}" text-anchor="middle" style="font-size:10px">ÇORUH VADİSİ</text>`;
    } else {
      s += `<rect class="map-land" x="0" y="0" width="${MAP.W}" height="${MAP.H}"></rect>`;
      for (let i = 0; i < 9; i++) {
        const y0 = 40 + i * 62;
        const d = `M -20 ${y0} C 180 ${y0 - 40 - i * 4}, 360 ${y0 + 38}, 560 ${y0 - 12} C 760 ${y0 + 26}, 900 ${y0 + 4}, 1020 ${y0 - 18}`;
        s += `<path class="map-contour" d="${d}"></path>`;
      }
      for (let lon = 40.1; lon <= 40.7; lon += 0.1) {
        const [x] = mapProject(lon, b.latMin, b);
        s += `<line class="map-grid-line" x1="${x}" y1="0" x2="${x}" y2="${MAP.H}"></line>`;
        if (Math.abs((lon * 10) % 2) < 0.01) s += `<text x="${x + 4}" y="${MAP.H - 8}" fill="rgba(230,220,200,.38)" font-size="9">${lon.toFixed(1)}°D</text>`;
      }
      for (let lat = 40.2; lat <= 40.6; lat += 0.1) {
        const [, y] = mapProject(b.lonMin, lat, b);
        s += `<line class="map-grid-line" x1="0" y1="${y}" x2="${MAP.W}" y2="${y}"></line>`;
        if (Math.abs((lat * 10) % 2) < 0.01) s += `<text x="6" y="${y - 4}" fill="rgba(230,220,200,.38)" font-size="9">${lat.toFixed(1)}°K</text>`;
      }
      const titlePt = mapProject(40.07, 40.65, b);
      s += `<text class="map-region-label" x="${titlePt[0] + 6}" y="${titlePt[1]}" style="font-size:11px">BAYBURT YAKIN PLAN</text>`;
      s += `<text x="${MAP.W - 14}" y="${MAP.H - 10}" text-anchor="end" fill="rgba(230,220,200,.35)" font-size="9">Şematik harita · ölçekli değildir</text>`;
    }

    // routes first (under markers)
    for (const r of F.routes) {
      const ids = [r.from, ...(r.via || []), r.to].map(id => placeById.get(id));
      if (mode === 'detail' && !ids.every(pl => placeInBounds(pl, b))) continue;
      const pts = routePoints(r, b);
      const d = smoothPath(pts);
      s += `<path class="map-route map-route--${esc(r.kind)}" d="${d}"></path>`;
      s += `<path class="map-route-flow" d="${d}"></path>`;
    }

    // places
    const BAYBURT_CLUSTER = new Set(['arslandede', 'taht', 'yoncali', 'bayburt']);
    const offsets = LABEL_OFFSETS[mode] || LABEL_OFFSETS.overview;
    for (const pl of PLACES) {
      if (mode === 'overview' && BAYBURT_CLUSTER.has(pl.id)) continue; // tek küme işaretçisi olarak çizilir
      if (!placeInBounds(pl, b)) continue;
      const [x, y] = mapProject(pl.lon, pl.lat, b);
      const isTown = pl.kind === 'İlçe';
      const isCity = pl.kind === 'Şehir';
      const cls = `map-place ${isTown ? 'map-place--town' : isCity ? 'map-place--city' : ''} ${state.selectedPlace === pl.id ? 'is-selected' : ''}`;
      const off = offsets[pl.id] || [10, -10, 'start'];
      const lx = clamp(x + off[0], 8, MAP.W - 8);
      const ly = clamp(y + off[1], 14, MAP.H - 14);
      s += `<g class="${cls}" data-place="${esc(pl.id)}" tabindex="0" role="button" aria-label="${esc(pl.name)} yerini seç">
        <circle class="halo" cx="${x}" cy="${y}" r="15"></circle>
        <circle class="dot-main" cx="${x}" cy="${y}" r="${isCity || isTown ? 5.2 : 4.4}"></circle>
        <text class="map-place-label" x="${lx}" y="${ly}" text-anchor="${off[2]}">${esc(pl.name)}</text>
      </g>`;
    }

    if (mode === 'overview') {
      const bp = placeById.get('bayburt');
      const [x, y] = mapProject(bp.lon, bp.lat, b);
      s += `<g class="map-place map-place--cluster" data-cluster="1" data-place="bayburt" tabindex="0" role="button" aria-label="Bayburt kümesi: Arslandede, Taht, Yoncalı ve Bayburt. Yakın plana geçmek için seçin.">
        <circle class="halo" cx="${x}" cy="${y}" r="21"></circle>
        <circle class="dot-main" cx="${x}" cy="${y}" r="6"></circle>
        <text class="map-place-label" x="${x + 13}" y="${y - 5}" text-anchor="start">Bayburt</text>
        <text class="map-place-label" x="${x + 13}" y="${y + 9}" text-anchor="start" style="font-size:9.5px;opacity:.86">Arslandede · Taht · Yoncalı</text>
      </g>`;
    }

    svg.innerHTML = s;
  }

  function renderPlacePanel() {
    const panel = $('#place-panel');
    if (!panel) return;
    const pl = state.selectedPlace ? placeById.get(state.selectedPlace) : null;
    if (!pl) return;
    const timeline = (pl.timeline || []).map(t => `<li><span class="pt-year">${esc(t.year)}</span><span>${esc(t.title)}<span class="pt-label">${esc(t.label)}</span></span></li>`).join('');
    const src = (pl.sources || []).map(sid => sid === 'Aile' ? '<span class="source-chip source-chip--family">Aile tanıklığı</span>' : `<a class="source-chip" href="#kaynak-${esc(sid)}" title="${esc(sourceById.get(sid)?.title || '')}">${esc(sid)} · ${esc(sourceById.get(sid)?.short || '')}</a>`).join(' ');
    panel.innerHTML = `<p class="eyebrow eyebrow--dark" style="margin-bottom:6px">${esc(pl.subtitle || '')}</p>
      <h3>${esc(pl.name)}</h3>
      <p class="place-ottoman">Osmanlı kayıtlarında: ${esc(pl.ottoman || '—')}</p>
      <p class="place-summary">${esc(pl.summary || '')}</p>
      <ul class="place-timeline">${timeline}</ul>
      <p class="source-line">Kaynaklar: ${src}</p>
      <div class="place-actions">
        ${pl.story ? `<a class="btn btn--primary btn--small" href="hayat/${esc(pl.story)}.html">Hikâyesini oku</a>` : ''}
        <button class="btn btn--ghost btn--small" type="button" data-show-place-tree="${esc(pl.id)}">Aile ağacında ara</button>
      </div>`;
  }

  function selectPlace(id, opts = {}) {
    if (!placeById.has(id)) return;
    state.selectedPlace = id;
    $$('#map-svg .map-place').forEach(g => g.classList.toggle('is-selected', g.dataset.place === id));
    renderPlacePanel();
    if (opts.updateHash !== false) {
      try { history.replaceState(null, '', `#yer/${id}`); } catch (_) {}
    }
  }

  function initMap() {
    const svg = $('#map-svg');
    if (!svg) return;
    buildMap('overview');
    const choosePlace = g => {
      if (!g) return;
      if (g.dataset.cluster) {
        $('#map-tab-detail')?.click();
        selectPlace('bayburt', { updateHash: false });
      } else {
        selectPlace(g.dataset.place);
      }
    };
    svg.addEventListener('click', evt => choosePlace(evt.target.closest('.map-place')));
    svg.addEventListener('keydown', evt => {
      const g = evt.target.closest('.map-place');
      if (!g) return;
      if (evt.key === 'Enter' || evt.key === ' ') { evt.preventDefault(); choosePlace(g); }
    });
    const setTab = mode => {
      const overview = mode === 'overview';
      $('#map-tab-overview')?.classList.toggle('is-active', overview);
      $('#map-tab-detail')?.classList.toggle('is-active', !overview);
      $('#map-tab-overview')?.setAttribute('aria-selected', String(overview));
      $('#map-tab-detail')?.setAttribute('aria-selected', String(!overview));
      const panel = $('#map-panel');
      if (panel) panel.setAttribute('aria-labelledby', overview ? 'map-tab-overview' : 'map-tab-detail');
      buildMap(mode);
    };
    $('#map-tab-overview')?.addEventListener('click', () => setTab('overview'));
    $('#map-tab-detail')?.addEventListener('click', () => setTab('detail'));
    $('#map-select-arslandede')?.addEventListener('click', () => {
      setTab('detail'); selectPlace('arslandede');
      $('#harita')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    $('#place-panel')?.addEventListener('click', evt => {
      const btn = evt.target.closest('[data-show-place-tree]');
      if (!btn) return;
      const plId = btn.dataset.showPlaceTree;
      const candidates = { arslandede: 'hasan_kocak', taht: 'battal_topsakal', yoncali: 'hasan_kocak', akcaabat: 'battal_topsakal', arhavi: 'necip_kocak', rize: 'necip_kocak', istanbul: 'hasan_kocak', bayburt: 'hasan_kocak' };
      const target = candidates[plId];
      selectPerson(byId.has(target) ? target : 'hasan_kocak');
      $('#agac')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  /* =========================================================
     3B KÜRE
     ========================================================= */
  const TURKEY_POLY = [[26.0, 40.0], [26.6, 40.9], [28.0, 41.8], [29.2, 41.2], [31.0, 41.2], [33.0, 42.0], [35.0, 42.0], [36.5, 41.2], [38.5, 41.0], [40.0, 41.0], [41.5, 41.5], [41.5, 41.0], [43.0, 41.0], [44.5, 40.0], [44.0, 39.0], [44.5, 38.0], [44.0, 37.0], [42.0, 37.2], [40.0, 37.0], [38.0, 36.8], [36.5, 36.6], [36.0, 36.0], [35.0, 36.3], [34.0, 36.2], [32.5, 36.0], [30.5, 36.2], [29.0, 36.5], [27.5, 37.0], [27.0, 38.0], [26.2, 39.0], [26.0, 40.0]];
  const globeState = { centerLonBase: 36, centerLatBase: 39, lonOffset: 0, latOffset: 0, zoom: 1.12, dragging: false, last: null, moved: 0, projected: [], message: '', messageAt: 0, visible: true, started: 0 };
  const rad = d => d * Math.PI / 180;
  const deg = r => r * 180 / Math.PI;

  function globeProject(lon, lat, cx, cy, R, lon0, lat0) {
    const lam = rad(lon), phi = rad(lat), lam0 = rad(lon0), phi0 = rad(lat0);
    const cosc = Math.sin(phi0) * Math.sin(phi) + Math.cos(phi0) * Math.cos(phi) * Math.cos(lam - lam0);
    const x = R * Math.cos(phi) * Math.sin(lam - lam0);
    const y = R * (Math.cos(phi0) * Math.sin(phi) - Math.sin(phi0) * Math.cos(phi) * Math.cos(lam - lam0));
    return { x: cx + x, y: cy - y, vis: cosc >= 0, cosc };
  }

  function slerp(a, b, t) {
    const toVec = ([lon, lat]) => [Math.cos(rad(lat)) * Math.cos(rad(lon)), Math.cos(rad(lat)) * Math.sin(rad(lon)), Math.sin(rad(lat))];
    const va = toVec(a), vb = toVec(b);
    const dot = clamp(va[0] * vb[0] + va[1] * vb[1] + va[2] * vb[2], -1, 1);
    const omega = Math.acos(dot);
    if (omega < 1e-6) return a;
    const so = Math.sin(omega);
    const k1 = Math.sin((1 - t) * omega) / so, k2 = Math.sin(t * omega) / so;
    const x = k1 * va[0] + k2 * vb[0], y = k1 * va[1] + k2 * vb[1], z = k1 * va[2] + k2 * vb[2];
    return [deg(Math.atan2(y, x)), deg(Math.asin(clamp(z, -1, 1)))];
  }

  function routeSamples(route) {
    const ids = [route.from, ...(route.via || []), route.to];
    const pts = ids.map(id => placeById.get(id)).filter(Boolean);
    const out = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = [pts[i].lon, pts[i].lat], b = [pts[i + 1].lon, pts[i + 1].lat];
      const n = i === 0 ? 34 : 22;
      for (let j = 0; j < n; j++) {
        if (i > 0 && j === 0) continue;
        out.push({ ll: slerp(a, b, j / n), seg: i, f: j / n });
      }
    }
    const last = pts[pts.length - 1];
    out.push({ ll: [last.lon, last.lat], seg: pts.length - 2, f: 1 });
    return out;
  }

  const GLOBE_ROUTE_SAMPLES = F.routes.map(routeSamples);

  function drawGlobe(now) {
    const canvas = $('#globe-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const W = canvas.clientWidth || 600, H = canvas.clientHeight || 600;
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const t = (now - globeState.started) / 1000;
    const autoLon = prefersReduced ? 0 : Math.sin(t * 0.16) * 13;
    const autoLat = prefersReduced ? 0 : Math.sin(t * 0.11) * 2.0;
    const lon0 = globeState.centerLonBase + autoLon + globeState.lonOffset;
    const lat0 = clamp(globeState.centerLatBase + autoLat + globeState.latOffset, 12, 68);
    const cx = W / 2, cy = H / 2;
    const R = Math.min(W, H) * 0.415 * globeState.zoom;

    // sphere body
    const g = ctx.createRadialGradient(cx - R * 0.36, cy - R * 0.4, R * 0.08, cx, cy, R * 1.05);
    g.addColorStop(0, '#24535f');
    g.addColorStop(0.42, '#163a44');
    g.addColorStop(0.82, '#0c1e25');
    g.addColorStop(1, '#071218');
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = 'rgba(217,179,108,0.28)'; ctx.lineWidth = 1; ctx.stroke();

    // graticule
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, R - 0.5, 0, Math.PI * 2); ctx.clip();
    ctx.strokeStyle = 'rgba(198,220,210,0.12)'; ctx.lineWidth = 0.8;
    for (let lat = -75; lat <= 75; lat += 15) {
      ctx.beginPath(); let pen = false;
      for (let lon = -180; lon <= 180; lon += 4) {
        const p = globeProject(lon, lat, cx, cy, R, lon0, lat0);
        if (p.vis) { if (!pen) { ctx.moveTo(p.x, p.y); pen = true; } else ctx.lineTo(p.x, p.y); } else pen = false;
      }
      ctx.stroke();
    }
    for (let lon = -180; lon <= 180; lon += 15) {
      ctx.beginPath(); let pen = false;
      for (let lat = -80; lat <= 80; lat += 4) {
        const p = globeProject(lon, lat, cx, cy, R, lon0, lat0);
        if (p.vis) { if (!pen) { ctx.moveTo(p.x, p.y); pen = true; } else ctx.lineTo(p.x, p.y); } else pen = false;
      }
      ctx.stroke();
    }

    // Turkey polygon
    const poly = TURKEY_POLY.map(([lon, lat]) => globeProject(lon, lat, cx, cy, R, lon0, lat0));
    if (poly.every(p => p.vis)) {
      ctx.beginPath();
      poly.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
      ctx.closePath();
      ctx.fillStyle = 'rgba(127,154,136,0.34)'; ctx.fill();
      ctx.strokeStyle = 'rgba(223,178,122,0.55)'; ctx.lineWidth = 1.1; ctx.stroke();
    }

    // routes
    F.routes.forEach((route, ri) => {
      const samples = GLOBE_ROUTE_SAMPLES[ri];
      const pts = samples.map(s => ({ ...globeProject(s.ll[0], s.ll[1], cx, cy, R, lon0, lat0), ll: s.ll }));
      ctx.lineWidth = 1.8;
      ctx.setLineDash(route.kind === 'rivayet' ? [5, 5] : []);
      ctx.strokeStyle = route.kind === 'rivayet' ? 'rgba(213,132,132,0.88)' : 'rgba(231,191,132,0.94)';
      let pen = false;
      ctx.beginPath();
      for (const p of pts) {
        if (p.vis) { if (!pen) { ctx.moveTo(p.x, p.y); pen = true; } else ctx.lineTo(p.x, p.y); } else pen = false;
      }
      ctx.stroke(); ctx.setLineDash([]);
      // moving light
      const tt = ((prefersReduced ? 0.25 : t * 0.035) + ri * 0.27) % 1;
      const idx = Math.min(pts.length - 1, Math.floor(tt * (pts.length - 1)));
      const p = pts[idx];
      if (p && p.vis) {
        ctx.beginPath(); ctx.arc(p.x, p.y, 2.6, 0, Math.PI * 2); ctx.fillStyle = route.kind === 'rivayet' ? '#f0b0b0' : '#ffe3b5'; ctx.fill();
        ctx.beginPath(); ctx.arc(p.x, p.y, 6, 0, Math.PI * 2); ctx.strokeStyle = route.kind === 'rivayet' ? 'rgba(213,132,132,0.35)' : 'rgba(255,227,181,0.35)'; ctx.lineWidth = 1; ctx.stroke();
      }
    });

    // places + seyrek, çakışmayı azaltan etiketler
    globeState.projected = [];
    const labels = { istanbul: [-14, 14, 'end'], akcaabat: [-12, -26, 'end'], arhavi: [12, -30, 'start'], bayburt: [16, 18, 'start'] };
    for (const pl of PLACES) {
      const p = globeProject(pl.lon, pl.lat, cx, cy, R, lon0, lat0);
      if (!p.vis) continue;
      globeState.projected.push({ id: pl.id, x: p.x, y: p.y });
      ctx.beginPath(); ctx.arc(p.x, p.y, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = pl.id === state.selectedPlace ? '#fff1dc' : (pl.kind === 'Köy' ? '#e2b477' : pl.kind === 'İlçe' ? '#a9c8b1' : '#8eb8c8');
      ctx.fill();
      if (pl.id === state.selectedPlace) { ctx.beginPath(); ctx.arc(p.x, p.y, 8, 0, Math.PI * 2); ctx.strokeStyle = 'rgba(255,241,220,0.75)'; ctx.lineWidth = 1; ctx.stroke(); }
      if (labels[pl.id]) {
        const [dx, dy, anchor] = labels[pl.id];
        const lx = p.x + dx, ly = p.y + dy;
        // ince bağlantı çizgisi (işaretçi → etiket)
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(lx + (anchor === 'end' ? 3 : -3), ly); ctx.strokeStyle = 'rgba(240,230,210,0.34)'; ctx.lineWidth = 0.8; ctx.stroke();
        ctx.font = '600 11px "Segoe UI", Tahoma, sans-serif';
        ctx.textAlign = anchor === 'end' ? 'right' : 'left'; ctx.textBaseline = 'middle';
        const tx = lx + (anchor === 'end' ? -4 : 4);
        ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(7,18,24,0.92)'; ctx.strokeText(pl.name, tx, ly);
        ctx.fillStyle = '#f2e7d6'; ctx.fillText(pl.name, tx, ly);
        if (pl.id === 'bayburt') {
          ctx.font = '9.5px "Segoe UI", Tahoma, sans-serif'; ctx.fillStyle = 'rgba(232,214,186,0.8)';
          ctx.strokeText('Arslandede · Taht · Yoncalı', tx, ly + 13);
          ctx.fillText('Arslandede · Taht · Yoncalı', tx, ly + 13);
        }
      }
    }
    // "TÜRKİYE" label (işaretçilerin altında, güneyde)
    const tc = globeProject(34.6, 38.3, cx, cy, R, lon0, lat0);
    if (tc.vis) { ctx.font = '600 9px "Segoe UI", Tahoma, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(240,230,210,0.3)'; ctx.fillText('T Ü R K İ Y E', tc.x, tc.y); }
    ctx.restore();

    // terminator/rim light
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.strokeStyle = 'rgba(223,178,122,0.3)'; ctx.lineWidth = 1.2; ctx.stroke();

    const overlay = $('#globe-overlay');
    if (overlay) {
      if (globeState.message && now - globeState.messageAt < 3200) overlay.textContent = globeState.message;
      else overlay.textContent = `Türkiye · ${Math.round(lat0)}°K ${Math.round(((lon0 + 540) % 360) - 180)}°D`;
    }
  }

  function initGlobe() {
    const canvas = $('#globe-canvas');
    if (!canvas) return;
    globeState.started = performance.now();
    const section = $('#kure');
    if ('IntersectionObserver' in window && section) {
      new IntersectionObserver(entries => { globeState.visible = entries[0].isIntersecting; }, { threshold: 0.03 }).observe(section);
    }

    let drag = null;
    canvas.addEventListener('pointerdown', evt => {
      drag = { x: evt.clientX, y: evt.clientY, lon: globeState.lonOffset, lat: globeState.latOffset };
      globeState.moved = 0;
      try { canvas.setPointerCapture(evt.pointerId); } catch (_) {}
    });
    canvas.addEventListener('pointermove', evt => {
      if (!drag) return;
      const dx = evt.clientX - drag.x, dy = evt.clientY - drag.y;
      globeState.moved = Math.max(globeState.moved, Math.abs(dx) + Math.abs(dy));
      globeState.lonOffset = clamp(drag.lon - dx * 0.32, -80, 80);
      globeState.latOffset = clamp(drag.lat + dy * 0.32, -26, 26);
    });
    const end = evt => {
      if (!drag) return;
      drag = null;
      try { if (canvas.hasPointerCapture(evt.pointerId)) canvas.releasePointerCapture(evt.pointerId); } catch (_) {}
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('wheel', evt => {
      evt.preventDefault();
      globeState.zoom = clamp(globeState.zoom * (evt.deltaY < 0 ? 1.07 : 0.94), 0.8, 1.55);
    }, { passive: false });
    canvas.addEventListener('click', evt => {
      if (globeState.moved > 6) { globeState.moved = 0; return; }
      const rect = canvas.getBoundingClientRect();
      const x = evt.clientX - rect.left, y = evt.clientY - rect.top;
      let best = null, bestD = 22;
      for (const p of globeState.projected) {
        const d = Math.hypot(p.x - x, p.y - y);
        if (d < bestD) { bestD = d; best = p.id; }
      }
      if (best) {
        selectPlace(best, { updateHash: false });
        globeState.message = `${placeById.get(best).name} seçildi`;
        globeState.messageAt = performance.now();
      }
    });

    function loop(now) {
      if (globeState.visible) drawGlobe(now);
      requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);
  }

  /* =========================================================
     HİKÂYELER & KAYNAKLAR
     ========================================================= */
  function renderStories() {
    const grid = $('#stories-grid');
    if (!grid) return;
    grid.innerHTML = STORIES.map(s => {
      const cls = (() => {
        const x = (s.evidence || '').toLowerCase();
        if (x.includes('doğrulanmış') || x.includes('resmî')) return 'verified';
        if (x.includes('rivayet') || x.includes('olasılık')) return 'rivayet';
        if (x.includes('aile')) return 'family';
        if (x.includes('çözülemedi')) return 'unresolved';
        return 'context';
      })();
      return `<a class="story-card reveal" href="hayat/${esc(s.slug)}.html">
        <span class="kicker">${esc(s.kicker || '')}</span>
        <h3>${esc(s.title || '')}</h3>
        <p>${esc(s.teaser || '')}</p>
        <span class="card-foot"><span class="tag tag--${cls}">${esc(s.evidence || '')}</span><span class="read-more">Oku →</span></span>
      </a>`;
    }).join('');
  }

  function renderSources() {
    const list = $('#sources-list');
    if (!list) return;
    list.innerHTML = SOURCES.map(s => `<article class="source-item" id="kaynak-${esc(s.id)}">
      <div class="source-id">${esc(s.id)}</div>
      <div><strong>${esc(s.short)} · ${esc(s.title)}</strong><span class="note">${esc(s.note || '')}</span><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">Kaynağı aç ↗</a></div>
    </article>`).join('');
  }

  /* =========================================================
     KEŞİF / REVEAL / MENÜ / MODAL
     ========================================================= */
  let revealObserver = null;
  function observeReveals() {
    const els = $$('.reveal:not(.is-visible)');
    if (!('IntersectionObserver' in window)) { els.forEach(el => el.classList.add('is-visible')); return; }
    if (!revealObserver) {
      revealObserver = new IntersectionObserver(entries => {
        entries.forEach(en => { if (en.isIntersecting) { en.target.classList.add('is-visible'); revealObserver.unobserve(en.target); } });
      }, { rootMargin: '0px 0px -8% 0px', threshold: 0.06 });
    }
    els.forEach(el => revealObserver.observe(el));
  }

  function updatePrivacyUI() {
    const btn = $('#privacy-toggle');
    const label = $('#privacy-label');
    if (btn) btn.classList.toggle('is-unlocked', unlocked);
    if (label) label.textContent = unlocked ? 'Aile Modu açık' : 'Aile Modu';
    const note = $('#tree-privacy-note');
    if (note) {
      if (F.meta.publicBuild) { note.textContent = 'Kamuya açık sürüm · canlı üyeler anonim'; note.classList.add('is-unlocked'); }
      else { note.textContent = unlocked ? 'Aile Modu açık · tarihler görünür' : 'Canlı kişilerin tarihleri gizli'; note.classList.toggle('is-unlocked', unlocked); }
    }
    const lockBtn = $('#privacy-lock');
    if (lockBtn) lockBtn.hidden = !unlocked;
  }

  function refreshPrivacyDependentViews() {
    updatePrivacyUI();
    renderTimeline();
    buildTree();
    renderPersonPanel();
    populateRelationSelects();
  }

  let lastFocus = null;
  function openPrivacy() {
    const modal = $('#privacy-modal');
    if (!modal) return;
    lastFocus = document.activeElement;
    modal.hidden = false;
    const msg = $('#privacy-msg'); if (msg) { msg.textContent = ''; msg.classList.remove('is-ok'); }
    setTimeout(() => $('#privacy-pass')?.focus(), 40);
  }
  function closePrivacy() {
    const modal = $('#privacy-modal');
    if (!modal) return;
    modal.hidden = true;
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  function initPrivacy() {
    updatePrivacyUI();
    const modal = $('#privacy-modal');
    $('#privacy-toggle')?.addEventListener('click', openPrivacy);
    $$('[data-close-privacy]').forEach(el => el.addEventListener('click', closePrivacy));
    document.addEventListener('keydown', evt => { if (evt.key === 'Escape' && modal && !modal.hidden) closePrivacy(); });
    $('#privacy-form')?.addEventListener('submit', evt => {
      evt.preventDefault();
      const val = ($('#privacy-pass')?.value || '').trim();
      const msg = $('#privacy-msg');
      if (val === F.meta.demoPass) {
        unlocked = true;
        try { sessionStorage.setItem(privacyKey, '1'); } catch (_) {}
        if (msg) { msg.textContent = 'Aile Modu açıldı. Canlı kişilerin ayrıntıları artık görünür.'; msg.classList.add('is-ok'); }
        refreshPrivacyDependentViews();
        $('#privacy-pass').value = '';
        setTimeout(closePrivacy, 650);
      } else if (msg) {
        msg.textContent = 'Parola doğru değil. Varsayılan parola için rapor/README notuna bakabilirsiniz.';
        msg.classList.remove('is-ok');
      }
    });
    $('#privacy-lock')?.addEventListener('click', () => {
      unlocked = false;
      try { sessionStorage.removeItem(privacyKey); } catch (_) {}
      refreshPrivacyDependentViews();
      closePrivacy();
    });
    // Dinamik olarak eklenen [data-open-privacy] düğmeleri için delegasyon
    document.addEventListener('click', evt => {
      const opener = evt.target.closest('[data-open-privacy]');
      if (opener && !evt.target.closest('#person-panel')) openPrivacy();
    });
  }

  function initHeader() {
    const burger = $('#nav-burger'), mobile = $('#mobile-nav');
    burger?.addEventListener('click', () => {
      const open = mobile.hasAttribute('hidden');
      if (open) mobile.removeAttribute('hidden'); else mobile.setAttribute('hidden', '');
      burger.setAttribute('aria-expanded', String(open));
      burger.setAttribute('aria-label', open ? 'Menüyü kapat' : 'Menüyü aç');
    });
    mobile?.addEventListener('click', evt => {
      if (evt.target.closest('a')) { mobile.setAttribute('hidden', ''); burger?.setAttribute('aria-expanded', 'false'); }
    });
  }

  function handleHash() {
    const hash = decodeURIComponent(location.hash || '');
    if (hash.startsWith('#kisi/')) {
      const id = hash.slice('#kisi/'.length);
      if (byId.has(id)) setTimeout(() => { selectPerson(id, { updateHash: false }); $('#agac')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 60);
    } else if (hash.startsWith('#yer/')) {
      const id = hash.slice('#yer/'.length);
      if (placeById.has(id)) setTimeout(() => { selectPlace(id, { updateHash: false }); $('#harita')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 60);
    } else if (hash.startsWith('#kaynak-')) {
      setTimeout(() => {
        const el = document.querySelector(hash.replace(/[^#a-zA-Z0-9_-]/g, ''));
        if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); el.classList.add('source-item--highlight'); setTimeout(() => el.classList.remove('source-item--highlight'), 2200); }
      }, 120);
    }
  }

  function renderStats() {
    const set = (sel, v) => { const el = $(sel); if (el) el.textContent = v; };
    set('#stat-people', PEOPLE.length);
    set('#stat-gens', Math.max(...PEOPLE.map(p => p.gen)) + 1);
    set('#stat-places', PLACES.length);
    const ys = F.timeline.map(t => t.year).filter(n => Number.isFinite(n));
    set('#stat-years', Math.max(...ys) - Math.min(...ys));
  }

  /* ---------- Başlat ---------- */
  function init() {
    renderStats();
    initHeader();
    initPrivacy();
    initTimeline();
    initTree();
    initRelation();
    initMap();
    initGlobe();
    renderStories();
    renderSources();
    observeReveals();
    // Sekmeler arka planda kalsa veya kullanıcı hiç kaydırmasa bile içerik görünür olsun.
    setTimeout(() => $$('.reveal:not(.is-visible)').forEach(el => el.classList.add('is-visible')), 1800);
    updatePrivacyUI();
    // Yıl ve tarih gizliliği başlangıçta uygulanır.
    renderTimeline();
    handleHash();
    window.addEventListener('hashchange', handleHash);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
