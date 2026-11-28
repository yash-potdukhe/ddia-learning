const main = document.querySelector('#main');
const storageKey = 'systems-lab-progress-v1';
const day = 86_400_000;
const reviewTopics = [...lessons, quorumReview];
const stages = ['Experiment', 'Understand', 'Check', 'Teach back'];
const checkOrders = [[1,0,2],[0,2,1],[2,1,0]];
let canSave = true;
let progress = { records: {}, last: 'replication' };
try {
  const saved = JSON.parse(localStorage.getItem(storageKey) || 'null');
  if (saved && saved.records && typeof saved.records === 'object') progress = saved;
  localStorage.setItem(storageKey, JSON.stringify(progress));
} catch { canSave = false; }

let active = lessons.find(lesson => lesson.id === progress.last) || lessons[5];
let view = 'lab';
let stage = 0;
let lab = freshLab();
let reviewId = null;
let revealed = false;

function freshLab() {
  return {
    scenario:0, step:-1, prediction:null, submitted:false, check:null, checked:false,
    replica: replication.start(), replicaView: 'sandbox', replicaAnswers: {}, replicaScored: false,
    quorumState: quorum.start(), quorumPage: 'explore', quorumAnswers: {}, quorumScored: false
  };
}

function save() {
  try { localStorage.setItem(storageKey, JSON.stringify(progress)); }
  catch { canSave = false; }
  updateChrome();
}

function record(id = active.id) {
  return progress.records[id] ||= {};
}

function escapeHtml(value) {
  return String(value).replaceAll('&','&amp;').replaceAll('<','&lt;')
    .replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
}

function completed() {
  return lessons.filter(lesson => progress.records[lesson.id]?.complete).length;
}

function dueReviews() {
  return reviewTopics.filter(lesson => {
    const item = progress.records[lesson.id];
    return item?.complete && item.due <= Date.now();
  });
}

function updateChrome() {
  const count = completed();
  document.querySelector('#rail-count').textContent = count + ' of ' + lessons.length + ' labs completed';
  document.querySelector('#rail-caption').textContent = 'Progress on this browser';
  document.querySelector('#meter-fill').style.width = (100 * count / lessons.length) + '%';
  document.querySelector('#due').textContent = dueReviews().length || '';
  document.querySelector('#storage-status').innerHTML = canSave ? '<i></i> Progress saved here' : 'Progress lasts this session';
  for (const button of document.querySelectorAll('.tabs [data-view]')) {
    if (button.dataset.view === view) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  }
  document.querySelector('#rail-items').innerHTML = groups.map((group, groupIndex) =>
    '<section class="rail-group"><h2>' + group + '</h2>' +
    lessons.map((lesson,index) => lesson.group === groupIndex ?
      '<button data-lesson="' + lesson.id + '"' + (active === lesson && view === 'lab' ? ' aria-current="page"' : '') +
      '><span class="index">' + String(index + 1).padStart(2,'0') + '</span><span>' + lesson.title +
      '</span><span aria-label="' + (progress.records[lesson.id]?.complete ? 'Completed">✓' : 'Incomplete">') + '</span></button>' : '').join('') +
    '</section>').join('');
}

function heading(title, subtitle, label, tag = '') {
  return '<div class="heading"><div><div class="eyebrow">' + label +
    '</div><h1>' + title + '</h1><p>' + subtitle + '</p></div>' + (tag ? '<span class="pill">' + tag + '</span>' : '') + '</div>';
}

function choice(text, index, selected, action, submitted, correct, showOutcome = submitted, groupId = null) {
  const wasSelected = selected === index;
  const outcome = wasSelected && showOutcome ? (index === correct ? ' good' : ' bad') : '';
  return '<button class="choice' + outcome + '" data-action="' + action + '" data-value="' + index +
    '"' + (groupId === null ? '' : ' data-id="' + groupId + '"') + ' aria-pressed="' + wasSelected +
    '"' + (submitted ? ' disabled' : '') + '><span class="letter" aria-hidden="true">' +
    'ABC'[index] + '</span>' + escapeHtml(text) + '</button>';
}

function workbench() {
  const scenario = active.scenarios[lab.scenario];
  const events = scenario[2];
  const event = events[lab.step];
  const isInitial = lab.step < 0;
  const nodes = active.nodes.map((node, index) => {
    const value = index === 0 ? (isInitial ? 'Ready' : 'Running') : (event?.[index - 1] ?? (active.id === 'replication' ? '12 seats' : 'Standby'));
    const icon = ['⌘','▤','▥'][index];
    return (index ? '<span class="wire' + (event?.[2] === index ? ' live' : '') + '" aria-hidden="true"></span>' : '') +
      '<div class="node' + (event?.[2] === index ? ' active' : '') + '"><span class="node-icon" aria-hidden="true">' + icon +
      '</span><strong>' + escapeHtml(node) + '</strong><code>' + escapeHtml(value) + '</code></div>';
  }).join('');
  const canvas = '<section class="card canvas" aria-label="System simulation"><div class="canvas-head"><span><i class="lab-indicator"></i> SYSTEM SIMULATOR</span><span>' +
    escapeHtml(scenario[0]) + '</span></div><div class="diagram">' + nodes + '</div><div class="trace" aria-live="polite"><span class="eyebrow">' +
    (isInitial ? 'READY TO RUN' : 'EVENT ' + (lab.step + 1) + ' / ' + events.length + ' · ' + escapeHtml(event[3].toUpperCase())) +
    '</span><p>' + escapeHtml(event?.[4] ?? scenario[1]) + '</p></div><div class="canvas-foot">' +
    '<button data-action="back-step"' + (lab.step < 0 ? ' disabled' : '') + '>Previous</button><div class="dots" aria-hidden="true">' +
    events.map((_, index) => '<span class="' + (lab.step === index ? 'current' : '') + '"></span>').join('') +
    '</div><button data-action="step"' + (isInitial || lab.step === events.length - 1 ? ' disabled' : '') + '>Next event</button></div></section>';
  const outcomeVisible = lab.step >= 2;
  const options = active.options.map((option,index) =>
    choice(option,index,lab.prediction,'predict',lab.submitted,active.correct,outcomeVisible)).join('');
  const result = events[Math.min(2, events.length - 1)];
  const feedback = outcomeVisible ? '<p class="feedback" role="status"><strong>' +
    (lab.scenario ? 'Compare the new outcome.' : lab.prediction === null ? 'Here’s what happened.' : lab.prediction === active.correct ? 'Prediction confirmed.' : 'The trace tells a different story.') +
    '</strong> ' + escapeHtml(result[4]) + '</p>' : '';
  const sidebar = '<section class="card side"><span class="eyebrow">' + (lab.scenario ? 'COMPARE THE OUTCOME' : 'MAKE A PREDICTION') +
    '</span><h2>' + (lab.scenario ? escapeHtml(scenario[0]) : 'What happens next?') + '</h2><p>' +
    escapeHtml(lab.scenario ? scenario[1] : active.setup) + '</p>' +
    (lab.scenario ? '' : '<p><strong>' + escapeHtml(active.question) + '</strong></p><div class="choices">' + options + '</div>') +
    feedback + (lab.submitted ? (outcomeVisible ? '<button class="primary" data-action="stage" data-value="1">Understand why</button>' :
    '<button class="primary" data-action="step">Advance the trace</button>') + '<button class="text-button" data-action="reset">Reset simulation</button>' :
    '<button class="primary" data-action="run"' + (!lab.scenario && lab.prediction === null ? ' disabled' : '') + '>Run simulation</button>' +
    (lab.scenario ? '' : '<button class="text-button" data-action="run">Run without a prediction</button>')) + '</section>';
  const other = active.scenarios[lab.scenario ? 0 : 1];
  return '<div class="labgrid">' + canvas + sidebar + '</div><div class="card experiment"><div><strong>' +
    (lab.scenario ? 'Return to the original setup' : 'Change one thing') + '</strong><p>' + escapeHtml(other[1]) +
    '</p></div><button class="secondary" data-action="scenario">' + escapeHtml(other[0]) + '</button></div>';
}

function explanation() {
  return '<article class="card article"><span class="eyebrow">THE MECHANISM</span><h2>' + active.title +
    '</h2><p>' + escapeHtml(active.why) + '</p><h3>Where the trade-off shows up</h3><p>' + escapeHtml(active.trade) +
    '</p><details><summary>Map this back to the book</summary><p>Explore the broader topic in chapter ' + active.chapter +
    ' of the second edition. <a href="https://www.oreilly.com/library/view/designing-data-intensive-applications/9781098119058/ch' +
    String(active.chapter).padStart(2,'0') + '.html" target="_blank" rel="noopener">Open chapter reference</a></p></details>' +
    '<button class="primary" data-action="stage" data-value="2">Try the concept check</button></article>';
}

function check() {
  const [question,...answers] = active.check;
  const order = checkOrders[lessons.indexOf(active) % checkOrders.length];
  const success = lab.checked && lab.check === 0;
  return '<section class="card article"><span class="eyebrow">APPLY IT SOMEWHERE NEW</span><h2>' + escapeHtml(question) +
    '</h2><div class="choices">' + order.map((answer, position) =>
      choice(answers[answer],position,order.indexOf(lab.check),'choose-check',lab.checked,order.indexOf(0))).join('') +
    '</div>' + (lab.checked ? '<p class="feedback" role="status"><strong>' + (success ? 'Correct. ' : 'The best answer is ') +
      '</strong>' + escapeHtml(answers[0]) + '</p>' : '') + '<div class="actions">' +
    (success ? '<button class="primary" data-action="stage" data-value="3">Teach it back</button>' : lab.checked ?
      '<button class="primary" data-action="retry-check">Try again</button><button class="secondary" data-action="stage" data-value="1">Revisit the explanation</button>' :
      '<button class="primary" data-action="submit-check"' + (lab.check === null ? ' disabled' : '') + '>Check my answer</button>') + '</div></section>';
}

function teachBack() {
  const item = progress.records[active.id] || {};
  const next = lessons[lessons.indexOf(active) + 1];
  return '<section class="card article"><span class="eyebrow">RETRIEVE FROM MEMORY</span><h2>' + escapeHtml(active.recall) +
    '</h2><p>Write a few sentences from memory. Then compare your reasoning with the explanation.</p><label for="notes">Your explanation</label>' +
    '<textarea id="notes" placeholder="What happened, and why?">' + escapeHtml(item.note || '') + '</textarea>' +
    '<p class="saved-note">' + (canSave ? 'Your draft stays in this browser.' : 'Your draft lasts for this session.') + '</p>' +
    '<details><summary>Compare with the explanation</summary><p>' + escapeHtml(active.why) + '</p></details><div class="actions">' +
    (item.complete ? '<span role="status">Completed · review scheduled</span>' :
      '<button class="primary" data-action="complete"' + (item.passed && (item.note || '').trim() ? '' : ' disabled') + '>Complete lab</button>') +
    (item.complete ? (next ? '<button class="primary" data-lesson="' + next.id + '">Continue to ' + next.title + '</button>' :
      '<button class="primary" data-view="path">Open learning path</button>') : '<button class="secondary" data-action="stage" data-value="2">Open concept check</button>') +
    '</div>' + (!item.complete && !item.passed ? '<p class="saved-note">Pass the concept check to complete this lab.</p>' : '') + '</section>';
}

function experimentView() {
  if (active.id !== 'replication') return workbench();
  if (lab.replicaView === 'challenge') return replicationChallengeView();
  if (lab.replicaView === 'guided') {
    return '<div class="replica-example">' + replicationButton('sandbox', 'Back to sandbox', true, 'text-button') +
      '</div>' + workbench();
  }
  return replicationWorkbench();
}

function labView() {
  const replicationLesson = active.id === 'replication';
  const isQuorum = replicationLesson && lab.replicaView === 'quorum';
  const topics = replicationLesson ? '<nav class="quorum-tabs quorum-topics" aria-label="Chapter 6 topics">' +
    '<button class="secondary" data-action="replica-sandbox"' + (isQuorum ? '' : ' aria-current="page"') + '>Single leader</button>' +
    '<button class="secondary" data-action="quorum-open"' + (isQuorum ? ' aria-current="page"' : '') + '>Leaderless quorums</button></nav>' : '';
  const header = '<div class="crumb"><button data-view="path">Learning path</button><span aria-hidden="true">/</span><b>' +
    groups[active.group] + '</b></div>' + heading(active.title, active.subtitle, 'DDIA PRACTICE LAB', replicationLesson ? 'CHAPTER 6' : '~6 MIN');
  if (isQuorum) return header + topics + quorumView();

  return header + topics + '<nav class="stagebar" aria-label="Lesson stages">' + stages.map((label,index) =>
    '<button data-action="stage" data-value="' + index + '"' + (stage === index ? ' aria-current="step"' : '') +
    '><span>' + String(index + 1).padStart(2,'0') + '</span>' + label + '</button>').join('') +
    '</nav>' + [experimentView, explanation, check, teachBack][stage]();
}

function pathView() {
  return heading('Learning path','Follow a write from disk to replicas, then see how committed data powers other systems. Every lab is open.','DDIA PRACTICE LAB',completed() + ' / ' + lessons.length + ' COMPLETE') +
    groups.map((group,index) => '<section class="path-group"><h2>' + group + '</h2><div class="path-grid">' +
      lessons.filter(lesson => lesson.group === index).map(lesson => '<button class="card path-item" data-lesson="' +
        lesson.id + '"><small>DDIA 2e · Chapter ' + lesson.chapter + (progress.records[lesson.id]?.complete ? ' · Completed' : '') +
        '</small><strong>' + lesson.title + '</strong><small>' + lesson.subtitle + '</small></button>').join('') + '</div></section>').join('');
}

function formatDate(timestamp) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(timestamp);
}

function reviewView() {
  const header = heading('Review','Retrieve each idea from memory. Revisit it sooner when it feels shaky.','RETRIEVAL PRACTICE');
  const lesson = reviewTopics.find(item => item.id === reviewId);
  if (lesson) {
    return header + '<section class="card article"><span class="eyebrow">' + lesson.title.toUpperCase() +
      '</span><h2>' + escapeHtml(lesson.recall) + '</h2><p>Say the answer out loud, then compare.</p>' +
      (revealed ? '<p class="feedback">' + escapeHtml(lesson.why) + '</p><div class="actions"><button class="secondary" data-action="rate" data-value="0">Needs practice</button><button class="primary" data-action="rate" data-value="1">Got it</button></div>' :
      '<button class="primary" data-action="reveal">Reveal explanation</button>') + '</section>';
  }
  const finished = reviewTopics.filter(item => progress.records[item.id]?.complete)
    .sort((a,b) => progress.records[a.id].due - progress.records[b.id].due);
  return header + '<section class="card article"><h2>' + dueReviews().length + ' due now</h2><p>' +
    (finished.length ? 'You can practice any completed lab early.' : 'Complete a lab to add it here. The first review is scheduled for tomorrow.') +
    '</p>' + (finished.length ? finished.map(item => '<div class="review-item"><div><strong>' + item.title +
      '</strong><small>' + (progress.records[item.id].due <= Date.now() ? 'Due now' : 'Next review ' + formatDate(progress.records[item.id].due)) +
      '</small></div><button class="secondary" data-action="open-review" data-id="' + item.id + '">Practice</button></div>').join('') :
      '<button class="primary" data-view="lab">Return to lab</button>') + '</section>';
}

function render(focus) {
  main.innerHTML = { lab:labView, path:pathView, review:reviewView }[view]();
  updateChrome();
  if (focus) (document.querySelector(focus + ':not(:disabled)') || main).focus({ preventScroll:true });
}

function navigate() {
  render();
  window.scrollTo(0,0);
  main.focus({ preventScroll:true });
}

document.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  const { action, value, lesson, view: requestedView, id } = button.dataset;
  if (requestedView) {
    view = requestedView;
    reviewId = null;
    navigate();
    return;
  }
  if (lesson) {
    active = lessons.find(item => item.id === lesson);
    if (!active) return;
    progress.last = lesson;
    view = 'lab';
    stage = 0;
    lab = freshLab();
    save();
    navigate();
    return;
  }
  if (!action) return;
  if (action === 'stage') {
    stage = Number(value);
    render('[data-action="stage"][data-value="' + value + '"]');
    return;
  }
  if (action.startsWith('quorum-')) {
    if (active.id === 'replication' && (stage === 0 || action === 'quorum-open')) handleQuorumAction(action.slice(7), value, id);
    return;
  }
  if (action.startsWith('replica-')) {
    if (active.id === 'replication' && (stage === 0 || action === 'replica-sandbox')) handleReplicationAction(action.slice(8), value, id);
    return;
  }
  const events = active.scenarios[lab.scenario][2];
  let focus = '[data-action="' + action + '"]' + (value === undefined ? '' : '[data-value="' + value + '"]');
  switch (action) {
    case 'predict': lab.prediction = Number(value); break;
    case 'run': lab.submitted = true; lab.step = 0; focus = '[data-action="step"]'; break;
    case 'step':
      lab.step = Math.min(lab.step + 1, events.length - 1);
      if (lab.step === events.length - 1) focus = '[data-action="back-step"]';
      break;
    case 'back-step':
      lab.step = Math.max(lab.step - 1, -1);
      if (lab.step === -1) lab.submitted = false;
      break;
    case 'scenario': lab = { ...lab, scenario: lab.scenario ? 0 : 1, step:-1, prediction:null, submitted:false }; break;
    case 'reset': lab = { ...lab, step:-1, prediction:null, submitted:false }; focus = '.choice'; break;
    case 'choose-check': lab.check = checkOrders[lessons.indexOf(active) % checkOrders.length][Number(value)]; break;
    case 'submit-check':
      lab.checked = true;
      if (lab.check === 0) { record().passed = true; save(); }
      focus = '.actions button';
      break;
    case 'retry-check': lab.checked = false; lab.check = null; focus = '.choice'; break;
    case 'complete': {
      const item = record();
      if (!item.passed || !(item.note || '').trim()) return;
      Object.assign(item,{ complete:true, due:Date.now() + day, interval:0 });
      save();
      focus = '.actions button';
      break;
    }
    case 'open-review': reviewId = id; revealed = false; focus = '[data-action="reveal"]'; break;
    case 'reveal': revealed = true; focus = '[data-action="rate"]'; break;
    case 'rate': {
      const item = record(reviewId);
      item.interval = value === '1' ? Math.min(item.interval + 1, 3) : 0;
      item.due = Date.now() + [1,3,7,14][item.interval] * day;
      reviewId = null;
      save();
      focus = '[data-action="open-review"]';
      break;
    }
    default: return;
  }
  render(focus);
});

main.addEventListener('input', event => {
  if (event.target.id === 'quorum-notes') {
    record(quorumReview.id).note = event.target.value;
    save();
    return;
  }
  if (event.target.id !== 'notes') return;
  const item = record();
  item.note = event.target.value;
  save();
  const button = main.querySelector('[data-action="complete"]');
  if (button) button.disabled = !item.passed || !item.note.trim();
});

render();
