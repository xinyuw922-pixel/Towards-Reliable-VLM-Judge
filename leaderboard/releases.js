import {benchmarks, views, formats, pairedMetrics, section, values, hasScores} from './metrics.js';

async function getJSON(path) {
  const response = await fetch(path, {cache:'no-cache'});
  if (!response.ok) throw new Error(path+' HTTP '+response.status);
  return response.json();
}

const nonempty = value => typeof value==='string' && value.trim().length>0;

export async function readManifest() {
  const entries = await getJSON('releases.json');
  if (!Array.isArray(entries) || !entries.length) throw new Error('No releases');
  const ids = new Set();
  for (const {id, label, file, source} of entries) {
    if (![id,label,file,source].every(nonempty) || ids.has(id) ||
        !/^[\w-]+$/.test(id) || !/^(?:[\w-]+\/)*[\w.-]+\.json$/.test(file) ||
        (source!==file && new URL(source).protocol!=='https:')) {
      throw new Error('Invalid or duplicate release: '+id);
    }
    ids.add(id);
  }
  return entries;
}

function validScore(key, score) {
  const min = key.startsWith('delta') ? -100 : 0;
  const valid = v => Number.isFinite(v) && v>=min && v<=100;
  if (key!=='ci') return valid(score);
  return Array.isArray(score) && score.length===2 && score.every(valid) && score[0]<=score[1];
}

export function validateModels(data) {
  if (!Array.isArray(data.models) || !data.models.length) throw new Error('Empty release');
  const seen = new Set();
  return data.models.map(row => {
    const id = row.id ?? row.model;
    if (![id,row.model,row.provider].every(nonempty) || seen.has(id)) {
      throw new Error('Missing or duplicate model identity: '+id);
    }
    seen.add(id);
    if (row.C?.vcc != null && !formats.every(mode=>hasScores(row.C[mode],pairedMetrics))) {
      throw new Error('Missing input format for VCC: '+id);
    }
    let reported = false;
    for (const [view, spec] of Object.entries(views)) {
      if (view==='overview') continue; // Derived entirely from other views.
      for (const mode of view==='C' ? formats : ['']) {
        const cells = values(row, view, mode);
        for (const key of spec.columns) {
          const n = cells?.[key];
          if (n == null) continue;
          if (!validScore(key,n) || (key==='ci' && cells.idr==null)) {
            throw new Error(`Unexpected result: ${id}, ${view}, ${key}`);
          }
          reported = true;
        }
      }
    }
    if (!reported) throw new Error('No reported scores: '+id);
    // Keep historical IDs stable for shared links, but omit effort from display names.
    return {...row, id, name:row.model.replace(/ \((Medium|None)\)$/i, '')};
  });
}

export async function readRelease(entry) {
  const models = validateModels(await getJSON(entry.file));
  const modes = formats.filter(mode=>models.some(m=>hasScores(m.C?.[mode], pairedMetrics)));
  const metrics = pairedMetrics.filter(key=>modes.some(mode=>models.some(m=>m.C?.[mode]?.[key]!=null)));
  if (modes.length===2) modes.unshift('both');

  function supported(view) {
    if (view==='C') return modes.length>0;
    const rows = models.map(m=>section(m,view));
    if (view==='overview') {
      return ['A','B','E','gridD'].every(k=>rows.some(row=>row[k]!=null)) &&
        rows.some(row=>hasScores(row,['gridC','splitC']));
    }
    return rows.some(row=>hasScores(row,views[view].columns));
  }
  const available = Object.entries(benchmarks).map(([key,b]) => ({
    key, ...b, views:b.views.filter(supported)
  })).filter(b=>b.views.length);
  return {models, modes, metrics, available};
}
