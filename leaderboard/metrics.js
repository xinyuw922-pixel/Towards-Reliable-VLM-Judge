// All measurements use percentages. Differences are in percentage points.
export const metrics = {
  overall: ['Overall', 'Leaderboard score: each task contributes 20%. Task C averages Composite and Split raw IDR. All six scores are required.'],
  idr: ['Raw IDR', 'Percentage of matched Full/CF pairs where the model accepts Full and rejects the counterfactual.'],
  jacc: ['JAcc', 'Acceptance of successful Full trajectories under neutral framing, using the paper’s eligibility rules.'],
  active: ['Active', 'Percentage of eligible groups where the model accepts the successful Full trajectory.'],
  vcc: ['VCC', 'Verdict agreement between Composite and Split. Consistent answers can still be wrong.'],
  cf: ['CF rejection', 'Percentage of counterfactual failures the model correctly rejects.'],
  ci: ['95% CI', 'Group bootstrap confidence interval for raw IDR.'],
  accuracy: ['Accuracy', 'Percentage of correct judgments across individual questions.'],
  A: ['Task A', 'Action-conditioned next-state accuracy.'],
  B: ['Task B', 'Structured scene parsing accuracy, including output-format errors.'],
  C: ['Task C', 'Trajectory judgment accuracy.'],
  D: ['Task D', 'Reference-based judgment accuracy.'],
  E: ['Task E', 'State tracking accuracy at trajectory checkpoints.'],
  gridC: ['C · Composite', 'Raw IDR for one trajectory storyboard.'],
  splitC: ['C · Split', 'Raw IDR when the same frames are shown separately.'],
  gridD: ['Task D', 'Raw IDR for a reference-aided query.'],
  deltaC: ['Δ C', 'Task C accuracy under alternative framing minus neutral accuracy, in percentage points.'],
  deltaD: ['Δ D', 'Task D accuracy under alternative framing minus neutral accuracy, in percentage points.'],
  delta: ['Δ (pp)', 'Split minus Composite, in percentage points.'],
  composite: ['Composite', 'One image contains the trajectory storyboard.'],
  split: ['Split', 'The same frames are presented as separate images.']
};

export const pairedMetrics = ['idr', 'jacc', 'active'];
export const formats = ['composite', 'split'];
export const benchmarks = {
  grid: {label: 'MiniGrid', icon: 'grid-2x2', views: ['overview', 'A', 'B', 'C', 'D', 'E']},
  world: {label: 'MiniWorld', icon: 'box', views: ['world']},
  habitat: {label: 'Habitat', icon: 'house', views: ['habitat.C', 'habitat.D', 'habitat']},
  scale: {label: 'Scale-2', icon: 'layers', views: ['scaleC', 'scaleD']}
};

const scaleMetrics = ['idr', 'active', 'cf', 'ci'];
const habitatMetrics = ['idr', 'accuracy', 'active', 'cf', 'ci'];
export const views = {
  overview: {
    title: 'All Tasks', name: 'MiniGrid overview', columns: ['overall', 'A', 'B', 'gridC', 'splitC', 'gridD', 'E'],
    support: 'Five tasks · 1,202 questions',
    note: 'Overall weights each task equally (20%). A, B and E use accuracy. C and D use raw IDR, with Composite and Split each contributing 10% to Overall.'
  },
  A: {
    title: 'Task A', name: 'Next-state prediction', columns: ['accuracy'],
    support: '103 questions',
    note: 'Given the current observation and an action, the model chooses the correct next observation.'
  },
  B: {
    title: 'Task B', name: 'Scene parsing', columns: ['accuracy'],
    support: '144 questions',
    note: 'The model describes the visible scene in a structured response. Output-format errors count as incorrect.'
  },
  C: {
    title: 'Task C', name: 'Trajectory judgment', columns: [...pairedMetrics, 'vcc'],
    support: '18 groups · 486 questions per format',
    note: 'Full, NoCue and CF trajectories in KeyCorridor, MultiRoom and RedBlueDoor. VCC measures agreement across formats, not correctness.'
  },
  D: {
    title: 'Task D', name: 'Reference judgment', columns: ['idr', 'active', 'ci'],
    support: '12 groups · 144 questions',
    note: 'A successful reference precedes the query. Strict scoring counts invalid and truncated verdicts as incorrect. Composite only.'
  },
  E: {
    title: 'Task E', name: 'State tracking', columns: ['accuracy'],
    support: '325 questions',
    note: 'The model answers questions about the state at specific points in a trajectory.'
  },
  world: {
    title: 'Tasks A / C / D', name: 'Composite accuracy', columns: ['C', 'deltaC', 'D', 'deltaD', 'A'],
    support: '80 / 84 / 50 base questions',
    note: 'Task scores are accuracies. Framing shifts (Δ) are changes from neutral to alternative prompts, in percentage points.'
  },
  'habitat.C': {
    title: 'Task C', name: 'Trajectory judgment', columns: habitatMetrics,
    support: '100 pairs · 200 questions',
    note: 'Habitat-Sim / HSSD. Accuracy is computed per question; raw IDR requires both judgments in a pair to be correct.'
  },
  'habitat.D': {
    title: 'Task D', name: 'Reference judgment', columns: habitatMetrics,
    support: '100 pairs · 200 questions',
    note: 'Habitat-Sim / HSSD. Reference-aided judgments on the same underlying query groups as Task C.'
  },
  habitat: {
    title: 'Tasks A / C / D', name: 'Accuracy', columns: ['A', 'C', 'D'],
    support: '150 / 200 / 200 questions',
    note: 'Habitat-Sim / HSSD. Task A tests unpaired transitions. Tasks C and D report accuracy on individual questions.'
  },
  scaleC: {
    title: 'Task C', name: 'Explicit mission', columns: scaleMetrics,
    support: '442 groups · 1,326 questions',
    note: 'Expanded MiniGrid evaluation with the mission stated explicitly. Intervals are computed over groups.'
  },
  scaleD: {
    title: 'Task D', name: 'Mission-matched reference', columns: scaleMetrics,
    support: '432 groups · 1,296 questions',
    note: 'Expanded MiniGrid evaluation with a reference matched to the mission. Intervals are computed over groups.'
  }
};

export function section(model, view) {
  if (view === 'overview') {
    const scores = {A:model.A, B:model.B, E:model.E, gridC:model.C?.composite?.idr,
      splitC:model.C?.split?.idr, gridD:model.D?.idr};
    const {A, B, E, gridC, splitC, gridD} = scores;
    // Rank at display precision so equal displayed scores share a rank.
    if (!Object.values(scores).every(Number.isFinite)) return {...scores, overall:null};
    const mean = (A + B + (gridC + splitC) / 2 + gridD + E) / 5;
    return {...scores, overall:Math.round(Number(mean.toFixed(8)) * 10) / 10};
  }
  if (['A','B','E'].includes(view)) return {accuracy:model[view]};
  if (view === 'habitat') {
    const h = model.habitat;
    return h && {A: h.A, C: h.C?.accuracy, D: h.D?.accuracy};
  }
  return view.split('.').reduce((row, key) => row?.[key], model);
}

export function values(model, view, mode, metric) {
  const row = section(model, view);
  if (view !== 'C' || !row) return row;
  if (mode !== 'both') return row[mode] && {...row[mode], vcc: row.vcc};
  const composite = row.composite?.[metric];
  const split = row.split?.[metric];
  const delta = composite != null && split != null ? +(split - composite).toFixed(2) : null;
  return {composite, split, delta, vcc: row.vcc};
}

export function format(n, key) {
  if (n == null) return '–';
  if (key === 'ci') return n.map(x => x.toFixed(1)).join(' – ');
  return (key.startsWith('delta') && n > 0 ? '+' : '') + n.toFixed(1);
}

export function hasScores(row, keys) {
  return keys.some(key => Number.isFinite(row?.[key]));
}

// Rank the entire cohort first, so filtering cannot promote a model to #1.
export function rankModels(models, state) {
  const {view, mode, metric, sort, ascending} = state;
  const rows = models.map(model => ({model, scores: values(model, view, mode, metric)}))
    .filter(({scores}) => hasScores(scores, view==='C' && mode==='both' ? formats : views[view].columns));
  rows.sort((a, b) => (b.scores[sort] ?? -Infinity) - (a.scores[sort] ?? -Infinity));
  let rank;
  rows.forEach((row, index) => {
    if (!index || row.scores[sort] !== rows[index - 1].scores[sort]) rank = index + 1;
    row.rank = row.scores[sort] == null ? null : rank;
  });
  if (ascending) rows.sort((a,b) => (b.rank ?? -1) - (a.rank ?? -1));
  return rows;
}
