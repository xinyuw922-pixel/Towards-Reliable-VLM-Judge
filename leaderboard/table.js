import {metrics, formats, views, format} from './metrics.js';

export function escapeHTML(value) {
  return String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}
export const icon = name => `<i data-lucide="${name}" aria-hidden="true"></i>`;
export const marks = new Map(Object.entries({
  OpenAI:'openai', Google:'gemini-color', Anthropic:'claude-color', 'Moonshot AI':'kimi-color',
  Qwen:'qwen-color', DeepSeek:'deepseek-color'
}));

export function mark(model) {
  const file = marks.get(model.provider);
  if (!file) return `<span class="fallback" aria-hidden="true">${escapeHTML(model.provider[0])}</span>`;
  return `<img src="marks/${file}.png" alt="" width="24" height="24">`;
}

export const isPaired = state => state.view === 'C' && state.mode === 'both';
export const overviewMetric = key => key==='overall' ? 'Score' : ['A','B','E'].includes(key) ? 'Accuracy' : 'Raw IDR';
const dot = type => `<span class="key-dot ${type}"></span>`;
const pos = n => `style="left:${n}%"`;

// Each row shares a 0 to 100 axis. Two concentric markers represent a tie.
function plot(scores, state) {
  if (isPaired(state)) {
    const {composite: a, split: b} = scores;
    if (a == null && b == null) return '';
    const line = a != null && b != null && a !== b
      ? `<span class="bridge" style="left:${Math.min(a,b)}%;width:${Math.abs(a-b)}%"></span>` : '';
    return line + formats.map(k => scores[k] == null ? '' :
      `<span class="marker ${k} ${a === b ? 'tie' : ''}" ${pos(scores[k])}></span>`).join('');
  }
  const n = scores[state.sort];
  if (n == null) return '';
  if (state.sort === 'idr' && scores.ci) {
    const [a,b] = scores.ci;
    return `<span class="interval" style="left:${a}%;width:${b-a}%"></span><span class="marker split" ${pos(n)}></span>`;
  }
  const delta = state.sort.startsWith('delta');
  return `<span class="bar-value ${state.mode === 'composite' && state.view === 'C' ? 'composite' : 'split'}" style="left:${delta ? 50+Math.min(0,n/2) : 0}%;width:${Math.abs(n)/(delta?2:1)}%"></span>`;
}

function plotHeader(state) {
  const paired = isPaired(state);
  const key = paired ? state.metric : state.sort;
  const shift = key.startsWith('delta');
  const scale = shift ? ['−100','−50','0','50','100'] : ['0','25','50','75','100'];
  return `<th class="graph">
    <div class="plot-label">${paired ? `<label class="pick metric-pick">
      <select id="metric" aria-label="Paired metric">${state.pairedMetrics.map(k => `<option value="${k}" ${key===k?'selected':''}>${metrics[k][0]} (%)</option>`).join('')}</select>
      ${icon('chevron-down')}</label>` : `${metrics[key][0]} (${shift?'pp':'%'})`}
      <button class="info" aria-label="Definition: ${metrics[key][0]}" data-tip="${metrics[key][1]}">${icon('info')}</button>
    </div>
    <div class="axis" aria-hidden="true">${scale.map((s,i)=>`<span ${pos(i*25)}>${s}</span>`).join('')}</div>
  </th>`;
}

function heading(key, state) {
  const [label, tip] = metrics[key];
  if (key === 'ci') return `<th class="number ci" data-tip="${tip}">${label}</th>`;
  const current = key === state.sort;
  const order = current ? `aria-sort="${state.ascending?'ascending':'descending'}"` : '';
  const desc = formats.includes(key) ? metrics[state.metric][0]+ ' · '+tip : tip;
  const detail = state.view==='overview' ? `<small>${overviewMetric(key)} (%)</small>` : '';
  return `<th class="number ${key}" ${order}>
    <button data-sort="${key}" data-tip="${desc}">${formats.includes(key)?dot(key):''}<span>${label}${detail}</span>
      ${icon(current ? state.ascending ? 'arrow-up' : 'arrow-down' : 'arrow-up-down')}
    </button>
  </th>`;
}

function scoreCell(key, scores, state) {
  const value = scores[key];
  const content = state.view==='overview' && value!=null ?
    `<span class="shade" style="--shade:${value/100}">${format(value,key)}</span>` : format(value,key);
  return `<td class="number ${key} ${key===state.sort?'sorted':''}" ${value==null?'aria-label="Not reported"':''}>
    ${content}
  </td>`;
}

function rowHTML({rank, model, scores}, state) {
  const {name, id, provider} = model;
  const checked = state.selection.has(id);
  const disabled = !checked && state.selection.size === 4;
  const nameHTML = escapeHTML(name);
  return `<tr>
    <td class="rank">${rank ?? '–'}</td>
    <th scope="row" class="identity">
      <button data-profile="${escapeHTML(id)}" aria-label="View ${nameHTML} profile">
        ${mark(model)}<span>${nameHTML}<small>${escapeHTML([provider,model.cohort].filter(Boolean).join(' · '))}</small></span>
      </button>
    </th>
    <td class="graph" aria-hidden="true"><div class="plot">${plot(scores,state)}</div></td>
    ${state.columns.map(k => scoreCell(k, scores, state)).join('')}
    <td class="check">
      <label data-tip="${disabled?'Up to four models':checked?'Remove from comparison':'Add to comparison'}">
        <input type="checkbox" value="${escapeHTML(id)}" aria-label="Compare ${nameHTML}" ${checked?'checked':''} ${disabled?'disabled':''}>
      </label>
    </td>
  </tr>`;
}

export function tableHTML(rows, state) {
  if (!rows.length) return `<div class="empty">${icon('search-x')}<strong>No matching models</strong>
    <button class="outline" id="clear-search">Clear search</button></div>`;
  const single = state.columns.length===1 && !isPaired(state);
  return `<div class="scroll"><table data-view="${state.view}" style="--metrics:${state.columns.length}" class="scores ${isPaired(state)?'paired':''} ${state.columns.includes('ci')?'has-ci':''} ${single?'single-metric':''}" aria-label="${views[state.view].name} (% unless marked)">
    <thead><tr>
      <th class="rank">Rank</th><th class="identity">Model</th>
      ${plotHeader(state)}
      ${state.columns.map(k => heading(k,state)).join('')}
      <th class="check"><button data-compare data-tip="Compare models" aria-label="Compare models">${icon('columns-2')}</button></th>
    </tr></thead>
    <tbody>${rows.map(row => rowHTML(row,state)).join('')}</tbody>
  </table></div>`;
}
