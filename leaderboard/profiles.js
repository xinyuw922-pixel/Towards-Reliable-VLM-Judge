import {metrics, formats, views, benchmarks, section, format, pairedMetrics} from './metrics.js';
import {escapeHTML as esc, icon, mark} from './table.js';

export function guideHTML(release, available) {
  return `<article class="method">
    <p>${esc(release.label)} · Scores are percentages. Ranks refer to one metric and one evaluation protocol. Models with the same value share a rank.</p>
    <h3>Trajectory evidence</h3>
    <p>Full shows a successful trajectory. NoCue removes a presentation cue without changing the outcome. CF is a counterfactual failure paired with Full.</p>
    <p>Composite presents a single storyboard. Split presents the frames separately. The difference (Δ) is measured in percentage points, using the displayed scores.</p>
    <h3>Metrics</h3>
    <dl>${['overall','idr','jacc','active','vcc','cf','ci'].map(k => `<dt>${metrics[k][0]}</dt><dd>${metrics[k][1]}</dd>`).join('')}</dl>
    ${available.map(b => `<h3>${b.label}</h3>${b.views.map(key => {
      const v = views[key];
      return `<p><strong>${v.title} · ${v.support}</strong>${v.note}</p>`;
    }).join('')}`).join('')}
    <div class="references">
      <a href="${esc(release.source)}" target="_blank" rel="noreferrer">${release.source===release.file?'Results JSON':'Source'} ${icon('arrow-up-right')}</a>
      <a href="../#examples">Trajectory examples ${icon('arrow-up-right')}</a>
      <a href="../#benchmark">Exam browser ${icon('arrow-up-right')}</a>
    </div>
  </article>`;
}

function standings(all, key, read, score) {
  if (key==='ci') return '<td colspan="2"></td>';
  const scores = all.map(read).filter(Number.isFinite).sort((a,b)=>b-a);
  const mid = Math.floor(scores.length/2);
  const median = scores.length%2 ? scores[mid] : (scores[mid-1]+scores[mid])/2;
  const rank = scores.indexOf(score)+1;
  return `<td class="median">${format(median,key)}</td><td class="standing">${rank} <span>/ ${scores.length}</span></td>`;
}

function metricRow(all, models, label, key, read) {
  const numbers = models.map(read);
  if (numbers.every(n => n == null)) return '';
  const numeric = numbers.filter(Number.isFinite);
  const high = Math.max(...numeric);
  const highlight = !key.startsWith('delta') && numeric.length>0 && high !== Math.min(...numeric);
  return `<tr><th scope="row">${label}</th>${numbers.map(n => {
    if (n == null) return '<td class="missing" aria-label="Not reported">–</td>';
    const fill = key === 'ci' || key.startsWith('delta') ? '' :
      `<div class="gauge"><span style="width:${n}%"></span></div>`;
    return `<td class="${highlight && n===high?'best':''}">${format(n,key)}${fill}</td>`;
  }).join('')}${models.length===1 ? standings(all,key,read,numbers[0]) : ''}</tr>`;
}

function group(all, models, key, heading) {
  const v = views[key];
  const rows = [];
  const add = (label, metric, read) => rows.push(metricRow(all,models,label,metric,read));
  if (key === 'overview') {
    add('Overall Score', 'overall', m => section(m,key).overall);
  } else if (key === 'C') {
    for (const k of pairedMetrics) {
      for (const mode of formats) {
        add(`${metrics[k][0]} · ${metrics[mode][0]}`, k, m=>m.C?.[mode]?.[k]);
      }
    }
    add('VCC', 'vcc', m=>m.C?.vcc);
  } else {
    for (const k of v.columns) {
      const label = k === 'ci' ? 'Raw IDR · 95% CI' :
        k.startsWith('delta') ? 'Δ '+k.at(-1)+' framing (pp)' : metrics[k][0];
      add(label, k, m => section(m,key)?.[k]);
    }
  }
  if (!rows.some(Boolean)) return '';
  const title = [heading, v.title, v.name].join(' · ');
  return `<tbody><tr class="subhead"><th colspan="${models.length===1?4:models.length+1}" scope="rowgroup"><span>${title}</span></th></tr>${rows.join('')}</tbody>`;
}

export function profileHTML(all, selected, view) {
  const single = selected.length===1;
  const order = Object.values(benchmarks).flatMap(b => b.views.map(v => [v,b.label]));
  order.sort(([a],[b]) => Number(b===view)-Number(a===view));
  const next = all.filter(m => !selected.includes(m));
  const add = selected.length >= 4 || !next.length ? '' :
    `<label class="pick add-model">${icon('plus')} Add model
      <select aria-label="Add model" id="add">
        <option value="">Add model</option>${next.map(m=>`<option value="${esc(m.id)}">${esc(m.name)}</option>`).join('')}
      </select></label>`;
  return `<div class="compare-tools">
      <span>Scores (%) · ${single ? esc(selected[0].provider) : selected.length+' of 4 models'}</span>${add}
    </div>
    <div class="comparison-scroll" tabindex="0" role="region" aria-label="Model scores">
      <table class="profiles ${single?'single':''}" style="--columns:${selected.length}" aria-label="Scores by model">
        <thead><tr><th scope="col">Metric</th>${selected.map(m =>
          `<th scope="col"><div class="model-name">${mark(m)}${selected.length > 1 ?
            `<button class="remove" data-remove="${esc(m.id)}" aria-label="Remove ${esc(m.name)}" data-tip="Remove model">${icon('x')}</button>` : ''}</div>
          ${esc(m.name)}</th>`).join('')}
          ${single?'<th scope="col" class="median">Median</th><th scope="col" class="standing">Rank</th>':''}</tr></thead>
        ${order.map(([k,b])=>group(all,selected,k,b)).join('')}
      </table>
    </div>
    <div class="matrix-note">
      <span>${single?'Median and rank include all models reporting that metric.':'– Not reported'}</span>
      <div id="columns" hidden>
        <button class="icon" data-step="-1" aria-label="Previous model">${icon('chevron-left')}</button>
        <span aria-live="polite"></span>
        <button class="icon" data-step="1" aria-label="Next model">${icon('chevron-right')}</button>
      </div>
    </div>`;
}
