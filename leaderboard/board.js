import {benchmarks, views, metrics, formats, pairedMetrics, rankModels, format, values} from './metrics.js';
import {escapeHTML as esc, icon, mark, tableHTML, isPaired, overviewMetric} from './table.js';
import {guideHTML, profileHTML} from './profiles.js';
import {readManifest, readRelease} from './releases.js';

const $ = selector => document.querySelector(selector);
const params = new URLSearchParams(location.search);
const pageSize = 25;
const state = {
  benchmark: 'grid', view: 'overview', mode: 'both', metric: 'idr', sort: 'overall',
  ascending: false, page: 1, selection: new Set()
};
let releases, release, models, filtered, available, modes, comparison = [];
const oneOf = (options, value) => options.includes(value) ? value : options[0];
const modelByID = id => models.find(m => m.id === id);
const panel = $('#panel');

function configure(view) {
  state.view = view;
  state.sort = isPaired(state) ? 'split' : views[view].columns[0];
  prepareColumns();
  state.page = 1;
  state.ascending = false;
}

// A release may cover only some tasks, metrics or input formats.
function prepareColumns() {
  const scores = models.map(m => values(m, state.view, state.mode, state.metric));
  const keys = isPaired(state) ? [...formats, 'delta', 'vcc'] : views[state.view].columns;
  state.columns = keys.filter(k => scores.some(row => row?.[k] != null));
  if (!state.columns.includes(state.sort)) state.sort = state.columns[0];
}

function syncLink() {
  const p = new URLSearchParams();
  p.set('release',release.id);
  p.set('view',state.view);
  if (state.view==='C') {
    p.set('mode',state.mode);
    if (isPaired(state)) p.set('metric',state.metric);
  }
  p.set('sort',state.sort);
  if (state.ascending) p.set('order','asc');
  if ($('#search').value) p.set('q',$('#search').value);
  if (state.page>1) p.set('page',state.page);
  for (const id of state.selection) p.append('selected',id);
  for (const m of comparison) p.append('profile',m.id);
  if (location.search !== '?'+p) history.replaceState(null, '', '?'+p);
}

function pick(id, label, items, current) {
  const options = items.map(([key, text]) =>
    `<option value="${esc(key)}" ${key===current?'selected':''}>${esc(text)}</option>`);
  return `<label class="pick">${esc(items.find(([key])=>key===current)[1])}${icon('chevron-down')}
    <select id="${id}" aria-label="${label}">${options.join('')}</select></label>`;
}

async function start() {
  releases = await readManifest();
  const wanted = params.get('release');
  release = wanted ? releases.find(r=>r.id===wanted) : releases[0];
  if (!release) throw new Error('Unknown release: '+wanted);
  ({models, modes, metrics:state.pairedMetrics, available} = await readRelease(release));
  // Old shared links identify the individual task by its sort column.
  const requested = params.get('view')==='local' ? oneOf(['A','B','E'],params.get('sort')) : params.get('view');
  const tab = available.find(b=>b.views.includes(requested)) || available[0];
  state.benchmark = tab.key;
  state.mode = oneOf(modes,params.get('mode'));
  state.metric = oneOf(state.pairedMetrics,params.get('metric'));
  configure(oneOf(tab.views,requested));
  if (state.columns.includes(params.get('sort')) && params.get('sort')!=='ci') state.sort=params.get('sort');
  state.ascending = params.get('order')==='asc';
  state.page = Math.max(1,parseInt(params.get('page'),10)||1);
  state.selection = new Set(params.getAll('selected').filter(modelByID).slice(0,4));
  $('#search').value = params.get('q') || '';

  $('#release').innerHTML = icon('calendar-days') + (releases.length > 1 ?
    pick('edition','Results release',releases.map(r=>[r.id,r.label]),release.id) : esc(release.label));
  $('#json').href = release.file;
  $('#actions').hidden = false;
  $('#results').hidden = false;
  $('#summary').innerHTML = [
    ['cpu',models.length,'model'], ['layers',new Set(models.map(m=>m.provider)).size,'provider'],
    ['boxes',new Set(available.map(b=>b.key==='scale'?'grid':b.key)).size,'environment']
  ].map(([i,n,label])=>`<span>${icon(i)}${n} ${label}${n===1?'':'s'}</span>`).join('');
  $('#tabs').innerHTML = available.map(b=>`<button data-tab="${b.key}">${icon(b.icon)}${b.label}</button>`).join('');
  const grid = available.find(b=>b.key==='grid');
  if (grid) $('#task-tabs').innerHTML = grid.views.map(key=>
    `<button data-task="${key}">${views[key].title}</button>`).join('');
  controls();
  render();
  const initial = [...new Set(params.getAll('profile'))].map(modelByID).filter(Boolean).slice(0,4);
  if (initial.length) profiles(initial);
}

function controls() {
  for (const button of document.querySelectorAll('[data-tab]')) {
    button.setAttribute('aria-pressed',button.dataset.tab===state.benchmark);
  }
  const tab = available.find(b=>b.key===state.benchmark);
  const v = views[state.view];
  $('#task-tabs').hidden = tab.key!=='grid';
  if (tab.key==='grid') {
    for (const button of $('#task-tabs').children) {
      button.setAttribute('aria-pressed',button.dataset.task===state.view);
    }
    $('#task').innerHTML = `${v.name}<small>${v.support}</small>`;
  } else {
    const options = tab.views.map(key=>[key,views[key].title+' · '+views[key].name]);
    $('#task').innerHTML = options.length===1 ? options[0][1] : pick('task-select','Task',options,state.view);
  }
  $('#evidence').hidden = state.view !== 'C';
  $('#evidence').innerHTML = modes.map(mode =>
    `<button data-mode="${mode}" aria-pressed="${state.mode===mode}">${mode==='both'?'Both':metrics[mode][0]}</button>`).join('');
  $('#note').innerHTML = tab.key==='grid' && state.view!=='overview' ? v.note : `<strong>${v.support}</strong> ${v.note}`;
  if (tab.key==='grid' && ['overview','D'].includes(state.view)) {
    const revised = release.id==='2026-12-31-cue';
    const target = revised ? releases[0].id : '2026-12-31-cue';
    if (!releases.some(entry=>entry.id===target)) return;
    const link = document.createElement('a');
    link.href = '?release='+target+'&view='+state.view;
    link.textContent = revised ? 'Original leaderboard' : 'D-R Memory retest (4 models)';
    const explanation = revised
      ? ' D-R cue v1: 24 Memory questions retested with a starting-room cue for both trajectories. NoCue retains its original masked frames. All other responses are unchanged. '
      : ' ';
    $('#note').append(explanation,link);
  }
}

function render() {
  const ranked = rankModels(models,state);
  const query = $('#search').value.trim().toLowerCase();
  filtered = ranked.filter(({model:m})=>[m.name,m.provider,m.cohort ?? ''].some(s=>s.toLowerCase().includes(query)));
  const pages = Math.ceil(filtered.length/pageSize);
  state.page = Math.min(state.page, pages || 1);
  const offset = (state.page-1)*pageSize;
  const scroll = $('.scroll')?.scrollLeft || 0;
  $('#ranking').innerHTML = tableHTML(filtered.slice(offset,offset+pageSize),state);
  if ($('.scroll')) $('.scroll').scrollLeft=scroll;
  const count = pages>1 ? `${offset+1}–${Math.min(offset+pageSize,filtered.length)} of ${filtered.length}` :
    query ? `${filtered.length} of ${ranked.length}` : ranked.length;
  const label = metrics[state.sort][0];
  let sortLabel = isPaired(state) && state.sort!=='vcc' ?
    (state.sort==='delta' ? metrics[state.metric][0]+' '+label : label+' '+metrics[state.metric][0]) : label;
  if (state.view==='overview') {
    const task = ['gridC','splitC'].includes(state.sort) ? 'Task '+label : label;
    sortLabel = state.sort==='overall' ? 'Overall Score' : `${task} · ${overviewMetric(state.sort)}`;
    $('#task small').textContent = 'Ranked by '+sortLabel;
  }
  $('#count').textContent = count+(ranked.length===1?' model':' models')+' · Ranked by '+sortLabel;
  $('#pages').hidden = pages <= 1;
  $('#pages').innerHTML = `<button class="icon" data-page="-1" aria-label="Previous page" ${state.page===1?'disabled':''}>${icon('chevron-left')}</button>
    ${state.page} / ${pages}
    <button class="icon" data-page="1" aria-label="Next page" ${state.page===pages?'disabled':''}>${icon('chevron-right')}</button>`;
  $('#csv').disabled = !filtered.length;
  selectionBar();
}

function selectionBar() {
  const chosen = [...state.selection].map(modelByID);
  $('#compare span').textContent = chosen.length ? 'Compare ('+chosen.length+')' : 'Compare';
  $('#compare').disabled = !chosen.length && !filtered.length;
  $('#selection').hidden = !chosen.length;
  $('#chips').innerHTML = chosen.map(m=>`<button data-deselect="${esc(m.id)}" aria-label="Deselect ${esc(m.name)}">${mark(m)}<span>${esc(m.name)}</span>${icon('x')}</button>`).join('');
  document.querySelectorAll('#ranking input').forEach(box=>{
    box.checked=state.selection.has(box.value);
    box.disabled=!box.checked && chosen.length>=4;
    box.parentElement.dataset.tip = box.disabled?'Up to four models':box.checked?'Remove from comparison':'Add to comparison';
  });
  lucide.createIcons();
  syncLink();
}

$('#tabs').onclick = event => {
  const button = event.target.closest('[data-tab]');
  if (!button || button.dataset.tab===state.benchmark) return;
  state.benchmark = button.dataset.tab;
  configure(available.find(b=>b.key===state.benchmark).views[0]);
  controls();
  render();
};
function changeTask(view) {
  configure(view);
  controls();
  render();
}
$('#task-tabs').onclick = event => {
  const task = event.target.closest('[data-task]')?.dataset.task;
  if (task && task!==state.view) changeTask(task);
};
$('#task').onchange = event => {
  changeTask(event.target.value);
  $('#task-select').focus({preventScroll:true});
};
$('#release').onchange = event => {
  const url = new URL(location.href);
  url.searchParams.set('release',event.target.value);
  const query = $('#search').value.trim().toLowerCase();
  if (models.some(m=>m.cohort?.toLowerCase()===query)) url.searchParams.delete('q');
  location.assign(url);
};
$('#evidence').onclick = event => {
  const mode = event.target.dataset.mode;
  if (!mode || mode===state.mode) return;
  if (!isPaired(state) && pairedMetrics.includes(state.sort)) state.metric=state.sort;
  const previous = state.mode;
  state.mode = mode;
  if (state.sort!=='vcc') state.sort = isPaired(state) ? previous : state.metric;
  prepareColumns();
  state.page = 1;
  controls();
  render();
  $('button[data-mode="'+mode+'"]').focus({preventScroll:true});
};
$('#search').oninput = () => {state.page=1; render();};
$('#selection').onclick = event => {
  const button=event.target.closest('button');
  if (!button) return;
  if (button.id==='clear') state.selection.clear();
  else state.selection.delete(button.dataset.deselect);
  selectionBar();
};
$('#ranking').onchange = event => {
  const target=event.target;
  if (target.id==='metric') {
    state.metric = target.value;
    if (state.sort==='vcc') state.sort='split';
    prepareColumns();
    state.page=1;
    render();
    $('#metric').focus({preventScroll:true});
  } else if (target.type==='checkbox') {
    if (target.checked) state.selection.add(target.value);
    else state.selection.delete(target.value);
    selectionBar();
  }
};
$('#ranking').onclick = event => {
  const button=event.target.closest('button');
  if (!button) return;
  if (button.id==='clear-search') {
    $('#search').value='';
    $('#search').focus();
    render();
  }
  if (button.dataset.profile) profiles([modelByID(button.dataset.profile)]);
  if (button.hasAttribute('data-compare')) $('#compare').click();
  if (button.dataset.sort) {
    const key=button.dataset.sort;
    state.ascending=state.sort===key && !state.ascending;
    state.sort=key;
    state.page=1;
    render();
    $('button[data-sort="'+key+'"]').focus({preventScroll:true});
  }
};
$('#pages').onclick = event => {
  const step = event.target.closest('button')?.dataset.page;
  if (!step) return;
  state.page+=Number(step);
  render();
  $('.toolbar').scrollIntoView({block:'start'});
};

function showPanel(title, html, guide=false) {
  $('#panel-title').textContent=title;
  $('#share-panel').hidden=guide;
  panel.classList.toggle('reading',guide);
  $('#content').innerHTML=html;
  lucide.createIcons();
  if (!panel.open) panel.showModal();
  panel.scrollTop=0;
}
function updateColumns() {
  const area = $('.comparison-scroll');
  if (!area) return;
  const nav = $('#columns');
  nav.hidden = comparison.length<2 || area.scrollWidth <= area.clientWidth + 1;
  if (nav.hidden) return;
  const first = area.querySelector('thead th');
  const width = first.nextElementSibling.getBoundingClientRect().width;
  const count = Math.round((area.clientWidth-first.offsetWidth) / width);
  const start = Math.min(Math.max(0, Math.round(area.scrollLeft / width)), comparison.length-count);
  const range = `${start+1}–${start+count} / ${comparison.length}`;
  if (nav.querySelector('span').textContent !== range) nav.querySelector('span').textContent = range;
  nav.querySelector('[data-step="-1"]').disabled = area.scrollLeft < 1;
  nav.querySelector('[data-step="1"]').disabled = area.scrollLeft + area.clientWidth >= area.scrollWidth - 1;
}
function profiles(list, edited=false) {
  const added = edited && list.length > comparison.length;
  comparison=list;
  showPanel(list.length===1 ? 'Model profile' : 'Model comparison',profileHTML(models,list,state.view));
  const area = $('.comparison-scroll');
  area.onscroll = updateColumns;
  if (added) area.scrollLeft = area.scrollWidth;
  updateColumns();
  if (edited) {
    state.selection = new Set(list.map(m=>m.id));
    selectionBar();
  } else syncLink();
}
$('#compare').onclick = () => {
  const first = [...filtered].sort((a,b)=>(a.rank??Infinity)-(b.rank??Infinity)).slice(0,2).map(r=>r.model);
  profiles(state.selection.size ? [...state.selection].map(modelByID) : first);
};
$('#content').onchange = event => {
  if (event.target.id==='add' && event.target.value) {
    profiles([...comparison,modelByID(event.target.value)],true);
    $('#add')?.focus();
  }
};
$('#content').onclick = event => {
  const id=event.target.closest('[data-remove]')?.dataset.remove;
  if (id) profiles(comparison.filter(m=>m.id!==id),true);
  const step = event.target.closest('[data-step]')?.dataset.step;
  if (step) {
    const area = $('.comparison-scroll');
    const width = area.querySelector('thead th:nth-child(2)').getBoundingClientRect().width;
    area.scrollLeft = (Math.round(area.scrollLeft / width) + Number(step)) * width;
  }
};
panel.onclose = () => {
  comparison=[];
  syncLink();
};
panel.onclick = event => {
  const rect = panel.getBoundingClientRect();
  if (event.target===panel && (event.clientX<rect.left || event.clientX>rect.right ||
    event.clientY<rect.top || event.clientY>rect.bottom)) panel.close();
};
$('#guide').onclick = () => showPanel('Metrics & protocol',guideHTML(release,available),true);

$('#csv').onclick = () => {
  const keys=state.columns;
  const details = isPaired(state) ? metrics[state.metric][0] : state.view==='C' ? state.mode : '';
  const lines = [
    ['Release','Benchmark','View','Breakdown','Rank','Model','Provider','Cohort',...keys.map(k=>metrics[k][0])],
    ...filtered.map(({model,rank,scores})=>[release.label,benchmarks[state.benchmark].label,state.view,details,
      rank,model.name,model.provider,model.cohort ?? release.label,...keys.map(k=>k==='ci' && scores[k] ? format(scores[k],k) : scores[k])])
  ];
  const quote = value => {
    const safe = typeof value==='string' && /^[\s]*[=+@-]/.test(value) ? "'"+value : String(value??'');
    return '"'+safe.replaceAll('"','""')+'"';
  };
  const csv=lines.map(line=>line.map(quote).join(',')).join('\r\n');
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
  link.download=`vlm-${release.id}-${state.view}.csv`;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),2000);
  $('#exports').hidePopover();
};

const menu=$('#exports');
menu.addEventListener('beforetoggle', event=>{
  if (event.newState==='open') {
    const rect=$('#download').getBoundingClientRect();
    menu.style.top=rect.bottom+6+'px';
    menu.style.right=Math.max(12,innerWidth-rect.right)+'px';
  }
});
$('#json').onclick=()=>menu.hidePopover();

let toastTimer;
$('#share').onclick=$('#share-panel').onclick=async()=>{
  try {
    await navigator.clipboard.writeText(location.href);
    const toast=$('#toast');
    toast.textContent='Link copied';
    toast.showPopover();
    clearTimeout(toastTimer);
    toastTimer=setTimeout(()=>toast.hidePopover(),1900);
  } catch {
    window.prompt('View link',location.href);
  }
};

const hint=$('#hint');
function tooltip(event) {
  const anchor=event.target.closest('[data-tip]');
  if (!anchor || (event.type==='pointerover' && event.pointerType==='touch')) return;
  if (event.type==='focusin' && (!event.target.matches(':focus-visible') || anchor.matches(':hover'))) return;
  hint.textContent=anchor.dataset.tip;
  hint.showPopover();
  const box=anchor.getBoundingClientRect();
  const x=box.left+(box.width-hint.offsetWidth)/2;
  hint.style.left=Math.max(8,Math.min(x,innerWidth-hint.offsetWidth-8))+'px';
  hint.style.top=(box.top>hint.offsetHeight+12 ? box.top-hint.offsetHeight-7 : box.bottom+7)+'px';
}
document.addEventListener('pointerover',tooltip);
document.addEventListener('focusin',tooltip);
for (const type of ['pointerout','focusout','pointerdown','scroll','keydown']) {
  document.addEventListener(type,()=>hint.hidePopover(),true);
}
window.addEventListener('resize',()=>{menu.hidePopover();hint.hidePopover();updateColumns();});
$('#retry').onclick=()=>location.reload();
start().catch(err=>{
  console.error(err);
  $('#summary').textContent='';
  $('#actions').hidden=true;
  $('#results').hidden=true;
  $('#error').hidden=false;
  $('#message').textContent= releases && !release ? 'Release not found.' : 'Could not load this release.';
  $('#latest').hidden = !params.has('release');
});
