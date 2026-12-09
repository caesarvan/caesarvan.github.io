import {mountOverview} from './overview.js?v=20261209-navigation';
import {mountLifeOverview} from './life-overview.js?v=20261209-navigation';
import {mountPulse} from './pulse.js?v=20261209-navigation';
import {mountMotion} from './motion.js?v=20261105-colour';
const $=s=>document.querySelector(s),main=$('#main');
let modules = [], mounted = [], frameCleanup = () => {};
const sidebar = $('.sidebar'), shell = $('.shell'), menuToggle = $('#menu-toggle');
const narrow = matchMedia('(max-width: 900px)');
const catalog = $('#catalog'), search = $('#space-search'), catalogToggle = $('#catalog-toggle');
let drawerOpen = false, catalogOrigin;

const groups={all:'全部领域',personal:'协作与成长',life:'生活与财务',files:'资料与收藏',more:'关于我'};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

function route(){try{return location.hash.startsWith('#/')?decodeURIComponent(location.hash.slice(2)).split('?')[0]:'home'}catch{return 'home'}}
function moduleGroups(items) {
  return [...new Set(items.map(m => m.group))].map(group => ({
    title: groups[group] || group,
    items: items.filter(m => m.group === group),
  }));
}

const moduleTitle = id => modules.find(m => m.id === id)?.title;
const availability = m => m.availability === 'unavailable' ? '待同步' : '';
const badge = m => availability(m) ? '<span class="nav-status">待同步</span>' : '';

function renderNav() {
  const link = m => `<a href="#/${esc(m.id)}" class="nav-item" style="--nav-color:${esc(m.color)}"><span class="nav-icon" aria-hidden="true">${esc(m.icon)}</span><span class="nav-label">${esc(m.title)}</span>${badge(m)}</a>`;
  $('#navigation').innerHTML = link({id:'home', icon:'▦', color:'#c0e77b', title:'生活总览'}) +
    moduleGroups(modules).map(({title, items}) => `<div class="nav-section">${esc(title)}</div>${items.map(link).join('')}`).join('');
}

function locateActive() {
  const active = $('.nav-item.active');
  if (!active || sidebar.inert) return;
  const item = active.getBoundingClientRect(), panel = sidebar.getBoundingClientRect();
  if (item.top < panel.top + 6) sidebar.scrollTop += item.top - panel.top - 6;
  if (item.bottom > panel.bottom - 6) sidebar.scrollTop += item.bottom - panel.bottom + 6;
}

function updateLocation(id) {
  for (const link of sidebar.querySelectorAll('.nav-item')) {
    const current = link.hash === `#/${id}`;
    link.classList.toggle('active', current);
    if (current) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  const title = moduleTitle(id) || '导航';
  const current = $('#breadcrumb-current');
  current.hidden = id === 'home';
  current.textContent = title;
  $('#mobile-current').textContent = id === 'home' ? 'Life OS' : title;
  locateActive();
}

function setDrawer(open, restore = true) {
  drawerOpen = open && narrow.matches;
  document.body.classList.toggle('menu-open', drawerOpen);
  menuToggle.setAttribute('aria-expanded', String(drawerOpen));
  menuToggle.setAttribute('aria-label', drawerOpen ? '关闭导航' : '展开导航');
  if (drawerOpen) {
    sidebar.inert = false;
    sidebar.setAttribute('role', 'dialog');
    sidebar.setAttribute('aria-modal', 'true');
    sidebar.setAttribute('aria-label', '导航');
    locateActive();
    ($('.nav-item.active') || $('#menu-close')).focus({preventScroll:true});
    shell.inert = true;
    $('.skip').inert = true;
  } else {
    shell.inert = false;
    $('.skip').inert = false;
    if (restore) (narrow.matches ? menuToggle : $('.nav-item.active') || $('.brand')).focus({preventScroll:true});
    sidebar.inert = narrow.matches;
    for (const attr of ['role', 'aria-modal', 'aria-label']) sidebar.removeAttribute(attr);
    locateActive();
  }
}

function renderCatalog() {
  const terms = search.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const shown = modules.filter(m => {
    const text = [m.title, m.description, groups[m.group], availability(m), m.id].join(' ').toLowerCase();
    return terms.every(term => text.includes(term));
  });
  $('#catalog-list').innerHTML = shown.length
    ? moduleGroups(shown).map(({title, items}) => `<section class="catalog-group"><h3>${esc(title)}</h3><ul>${items.map(m => `<li><a href="#/${esc(m.id)}" class="catalog-result" style="--color:${esc(m.color)}"><span class="catalog-icon" aria-hidden="true">${esc(m.icon)}</span><span><strong>${esc(m.title)}</strong><span class="catalog-description">${esc(m.description)}</span></span>${badge(m)}</a></li>`).join('')}</ul></section>`).join('')
    : '<p class="catalog-empty">没有匹配的模块。</p>';
  $('#catalog-status').textContent = `显示 ${shown.length} 个模块`;
  $('#catalog-list').scrollTop = 0;
}

function openCatalog(origin = document.activeElement) {
  if (!modules.length || drawerOpen || catalog.open) return;
  catalogOrigin = origin;
  search.value = '';
  renderCatalog();
  catalog.showModal();
  document.body.classList.add('catalog-open');
  search.focus();
}

function closeCatalog(restore = true) {
  if (!catalog.open) return;
  catalog.close();
  document.body.classList.remove('catalog-open');
  if (restore) {
    const origin = catalogOrigin;
    if (origin?.isConnected && origin.getClientRects().length && origin !== document.body) origin.focus({preventScroll:true});
    else catalogToggle.focus({preventScroll:true});
  }
}

function shortcut(event, origin) {
  const target = event.target;
  if (event.defaultPrevented || event.isComposing || event.repeat || drawerOpen || catalog.open ||
      target?.isContentEditable || target?.closest?.('input, textarea, select, [role="textbox"], [role="combobox"]')) return;
  const slash = event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey;
  const command = event.key.toLowerCase() === 'k' && event.ctrlKey !== event.metaKey && !event.altKey && !event.shiftKey;
  if (modules.length && (slash || command)) {
    event.preventDefault();
    openCatalog(origin);
  }
}

catalogToggle.addEventListener('click', () => openCatalog(catalogToggle));
$('#catalog-close').addEventListener('click', () => closeCatalog());
search.addEventListener('input', renderCatalog);
catalog.addEventListener('cancel', event => { event.preventDefault(); closeCatalog(); });
catalog.addEventListener('click', event => {
  if (event.target === catalog) closeCatalog();
  const result = event.target.closest('.catalog-result');
  if (result && event.button === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
    closeCatalog();
  }
});
catalog.addEventListener('keydown', event => {
  if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  if (event.key === 'Escape') {
    event.preventDefault();
    closeCatalog();
    return;
  }
  const results = Array.from(catalog.querySelectorAll('.catalog-result'));
  const index = results.indexOf(document.activeElement);
  if (event.key === 'Enter' && event.target === search && results.length) {
    event.preventDefault();
    results[0].click();
  }
  if ((event.target === search || index >= 0) && ['ArrowDown','ArrowUp'].includes(event.key) && results.length) {
    event.preventDefault();
    if (event.key === 'ArrowUp' && index === 0) search.focus();
    else results[event.key === 'ArrowDown' ? (index + 1) % results.length : index < 0 ? results.length - 1 : index - 1].focus();
  }
});

function syncTheme(frame){try{frame.contentWindow.postMessage({type:'life-hub:theme',theme:document.documentElement.dataset.theme},location.origin)}catch{}}
function attachFrame(frame){
  let timer;
  const fail=()=>{if(!frame.isConnected)return;$('#frame-status').innerHTML='页面尚未完成载入。<button id="frame-retry" type="button">重试</button>，也可独立打开。';$('#frame-status').hidden=false};
  let frameDocument;
  const frameShortcut = event => shortcut(event, frameDocument?.activeElement === frameDocument?.body ? catalogToggle : frameDocument?.activeElement);
  const loaded = () => {
    clearTimeout(timer);
    $('#frame-status').hidden = true;
    syncTheme(frame);
    frameDocument?.removeEventListener('keydown', frameShortcut);
    frameDocument = frame.contentDocument;
    frameDocument?.addEventListener('keydown', frameShortcut);
  };
  frame.addEventListener('load',loaded);timer=setTimeout(fail,20000);
  const receive=e=>{
    if(e.origin!==location.origin||e.source!==frame.contentWindow||!e.data||typeof e.data!=='object')return;
    if(e.data.type==='life-hub:height'&&Number.isFinite(e.data.height))frame.style.height=`${Math.min(100000,Math.max(500,e.data.height))}px`;
    if(e.data.type==='life-hub:location'&&route()==='profile'&&['index.html','about.html','projects.html','awards.html','contact.html','work.html'].includes(e.data.path)){const url=new URL('./pages/profile/'+e.data.path,location.href);const params=new URLSearchParams({page:e.data.path,lang:e.data.lang==='en'?'en':'zh'});url.searchParams.set('lang',params.get('lang'));if(typeof e.data.hash==='string'&&e.data.hash.startsWith('#')&&e.data.hash.length<500){url.hash=e.data.hash;params.set('section',e.data.hash.slice(1))}$('.module-toolbar .open').href=url.href;history.replaceState(null,'',`#/profile?${params}`)}
    if(e.data.type==='life-hub:navigate'&&(e.data.module==='home'||modules.some(m=>m.id===e.data.module)))location.hash=`#/${e.data.module}`;
  };
  addEventListener('message',receive);
  frameCleanup=()=>{clearTimeout(timer);removeEventListener('message',receive);frame.removeEventListener('load',loaded);frameDocument?.removeEventListener('keydown', frameShortcut)};
}
function renderHome() {
  document.title = 'Life OS · 生活总览';
  main.className = 'overview-main';
  const shortcuts = ['finance-unified','data-status','family','household-budget','travel'];
  const views = ['personal','life','files'].filter(group => modules.some(m => m.group === group));
  main.innerHTML = `
    <section class="welcome">
      <div class="welcome-copy">
        <h1>生活总览</h1>
        <div class="welcome-links">${shortcuts.filter(moduleTitle).map(id => `<a href="#/${id}">${esc(moduleTitle(id))} <span aria-hidden="true">↗</span></a>`).join('')}</div>
      </div>
      <div class="welcome-art" aria-hidden="true"><span class="art-orbit"></span><span class="art-orbit second"></span><span class="art-disc"></span><span class="art-star">✳</span></div>
    </section>
    <div id="pulse-dashboard"></div>
    <div class="view-toolbar">
      <h2>精选摘要</h2>
      <div class="view-switch" role="group" aria-label="首页摘要范围">${['all', ...views].map(group => `<button type="button" data-view="${group}" aria-pressed="${group === 'all'}">${group === 'all' ? '全部' : groups[group]}</button>`).join('')}</div>
      <button type="button" id="home-catalog">全部模块 <span aria-hidden="true">↗</span></button>
    </div>
    <div id="life-overview-data" data-home-group="personal" ${views.includes('personal') ? '' : 'hidden'}></div>
    <section id="financial-section" data-home-group="life" ${views.includes('life') ? '' : 'hidden'} aria-labelledby="finance-heading">
      <h2 id="finance-heading">${groups.life}</h2>
      <div id="overview-data"></div>
      <div id="collection-overview"></div>
    </section>
    <section id="files-section" data-home-group="files" ${views.includes('files') ? '' : 'hidden'} aria-labelledby="files-heading">
      <h2 id="files-heading">${groups.files}</h2><div id="files-overview"></div>
    </section>`;
  mounted = [
    mountPulse($('#pulse-dashboard'), {modules}),
    mountOverview($('#overview-data'), {modules, filesContainer:$('#files-overview')}),
  ];
  if (views.includes('personal')) mounted.push(mountLifeOverview($('#life-overview-data'), {modules:modules.filter(m => m.group === 'personal'), heading:groups.personal}));
  if (views.includes('life')) mounted.push(mountLifeOverview($('#collection-overview'), {modules:modules.filter(m => m.group === 'life'), heading:'设备、项目与文化'}));
  $('#home-catalog').addEventListener('click', event => openCatalog(event.currentTarget));
}

function render() {
  mounted.forEach(view => view.destroy());
  mounted = [];
  frameCleanup();
  frameCleanup = () => {};
  const id = route();
  updateLocation(id);
  if (id === 'home') { renderHome(); return; }
  const m = modules.find(m => m.id === id);
  main.className = 'module-main';
  if (!m) {
    document.title = '未找到这个领域 · Life OS';
    main.innerHTML = '<h1>未找到这个领域</h1><p><a class="open" href="#/home">返回生活总览</a></p>';
    return;
  }
  document.title = `${m.title} · Life OS`;
  const direct=new URL(m.href,location.href);if(id==='profile'){const params=new URLSearchParams(location.hash.split('?')[1]||'');const page=params.get('page');if(['index.html','about.html','projects.html','awards.html','contact.html','work.html'].includes(page))direct.pathname=direct.pathname.replace(/[^/]+$/,page);const lang=params.get('lang');if(lang==='en'||lang==='zh')direct.searchParams.set('lang',lang);if(params.get('section'))direct.hash=params.get('section')}const embed=new URL(direct);embed.searchParams.set('embed','1');embed.searchParams.set('theme',document.documentElement.dataset.theme||'light');
  main.innerHTML=`<div class="module-toolbar"><a class="back" href="#/home">← 生活总览</a>${({finance:['webank','investment'],webank:['finance','investment'],investment:['finance','webank'],travel:['finance']}[id]||[]).map(key=>`<a class="related-link" href="#/${key}">${esc(moduleTitle(key))} →</a>`).join('')}<a class="open" target="_blank" rel="noopener" href="${esc(direct.href)}">独立打开 ↗</a></div>`+(m.type==='page'?`<div id="frame-status" class="frame-status" role="status">正在载入${esc(m.title)}…</div><div class="frame-wrap"><iframe title="${esc(m.title)}" src="${esc(embed.href)}" sandbox="allow-scripts allow-forms allow-same-origin allow-downloads allow-popups"></iframe></div>`:`<section class="external"><h1>${esc(m.title)}</h1><p>${esc(m.externalNote||m.description)}</p><a class="open" href="${esc(direct.href)}" target="_blank" rel="noopener">打开网站 ↗</a></section>`);
  const frame=$('iframe');if(frame)attachFrame(frame);
}
document.addEventListener('click', event => {
  const view = event.target.closest('[data-view]');
  if (view) {
    for (const section of main.querySelectorAll('[data-home-group]')) {
      section.hidden = !modules.some(m => m.group === section.dataset.homeGroup) ||
        (view.dataset.view !== 'all' && view.dataset.view !== section.dataset.homeGroup);
    }
    for (const button of main.querySelectorAll('[data-view]')) button.setAttribute('aria-pressed', String(button === view));
  }
  if (event.target.closest('.skip')) { event.preventDefault(); main.focus(); main.scrollIntoView(); }
  if (event.target.closest('#frame-retry')) { const frame = $('iframe'); frame.src = frame.src; }
  if (event.target.closest('.menu-scrim, #menu-close') || (drawerOpen && event.target.closest('.sidebar a'))) setDrawer(false);
});
addEventListener('hashchange', () => {
  if (drawerOpen) setDrawer(false);
  if (catalog.open) closeCatalog();
  render();
  scrollTo({top:0, behavior:'instant'});
});
menuToggle.addEventListener('click', () => setDrawer(!drawerOpen));
narrow.addEventListener('change', () => {
  const focus = document.activeElement;
  const hiddenHeaderControl = focus?.closest('.shell > header') && !focus.getClientRects().length;
  setDrawer(false, drawerOpen || sidebar.contains(focus) || focus === menuToggle || hiddenHeaderControl);
});
setDrawer(false, false);
document.addEventListener('keydown', event => {
  if (!drawerOpen) { shortcut(event); return; }
  if (event.key === 'Escape') { event.preventDefault(); setDrawer(false); }
  if (event.key === 'Tab') {
    const targets = Array.from(sidebar.querySelectorAll('a[href], button:not(:disabled)'));
    const first = targets[0], last = targets.at(-1), focused = document.activeElement;
    if (event.shiftKey && (focused === first || !sidebar.contains(focused))) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && (focused === last || !sidebar.contains(focused))) { event.preventDefault(); first?.focus(); }
  }
});
$('#theme').addEventListener('click',()=>{const theme=document.documentElement.dataset.theme==='dark'?'light':'dark';document.documentElement.dataset.theme=theme;$('#theme').setAttribute('aria-label',theme==='dark'?'切换浅色主题':'切换深色主题');try{localStorage.setItem('life-hub-theme',theme)}catch{}const frame=$('iframe');if(frame)syncTheme(frame)});
try{document.documentElement.dataset.theme=localStorage.getItem('life-hub-theme')||'light'}catch{}
$('#theme').setAttribute('aria-label',document.documentElement.dataset.theme==='dark'?'切换浅色主题':'切换深色主题');
$('#today').textContent=new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',month:'long',day:'numeric',weekday:'short'}).format(new Date());
mountMotion(main);
try{const r=await fetch('./modules.json');if(!r.ok)throw Error('领域登记表暂时无法读取');const registry=await r.json();if(registry.version!==1||!Array.isArray(registry.modules))throw Error('领域登记表格式无效');
  modules = registry.modules.filter(m => m.enabled).sort((a,b) => a.order - b.order);
  modules = moduleGroups(modules).flatMap(group => group.items);
  renderNav();
  catalogToggle.disabled = false;
  render()}catch(e){main.innerHTML=`<h1>生活空间暂时无法载入</h1><p>${esc(e.message)}</p><button class="open" onclick="location.reload()">重新载入</button>`}
