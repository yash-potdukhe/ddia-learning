function quorumButton(action, label, { enabled = true, value, id, kind = 'secondary' } = {}) {
  return '<button class="' + kind + '" data-action="quorum-' + action + '"' +
    (value === undefined ? '' : ' data-value="' + value + '"') +
    (id === undefined ? '' : ' data-id="' + id + '"') + (enabled ? '' : ' disabled') + '>' + label + '</button>';
}

function quorumView() {
  const page = lab.quorumPage;
  const pages = { explore: quorumExplore, explain: quorumExplain, apply: quorumApply };
  return '<nav class="stagebar quorum-stagebar" aria-label="Quorum lesson stages">' +
    [['explore', 'Experiment'], ['explain', 'Understand'], ['apply', 'Apply']].map(([id, label], index) =>
      '<button data-action="quorum-page" data-value="' + id + '"' + (page === id ? ' aria-current="step"' : '') +
      '><span>' + String(index + 1).padStart(2, '0') + '</span>' + label + '</button>').join('') +
    '</nav><div class="quorum-heading"><h2>Leaderless quorums</h2><p>Get a seat count from replicas that can disagree.</p></div>' + pages[page]();
}

function quorumExplore() {
  const state = lab.quorumState;
  const overlap = quorum.minimumOverlap(state.nodes.length, state.r, state.w);
  const operation = (label, current, names, needed) => '<p><strong>' + label + '</strong> · ' +
    (current ? { waiting: 'Waiting', timeout: 'Timed out', success: 'Succeeded' }[current.status] : 'Ready') +
    ' <span class="quorum-count">' + names.length + ' / ' + needed + '</span>' +
    (names.length ? ' · ' + names.join(', ') : '') + '</p>';
  const threshold = (id, label, enabled) => '<div class="quorum-threshold" role="group" aria-label="' + label + '"><strong>' + label +
    '</strong><div class="replica-modes">' + [1, 2, 3].map(n => '<button data-action="quorum-threshold" data-id="' + id +
      '" data-value="' + n + '" aria-pressed="' + (state[id] === n) + '"' + (enabled ? '' : ' disabled') + '>' + n +
      '</button>').join('') + '</div></div>';
  const nodeCard = (node, index) => '<section class="quorum-node' + (node.online ? '' : ' quorum-offline') +
    '" aria-label="Replica ' + node.name + '"><div class="quorum-node-top"><strong>Replica ' + node.name +
    '</strong><span>' + (node.online ? 'Online' : 'Offline') + '</span></div><p><b>v' + node.value.version + '</b> · ' +
    node.value.seats + ' seats</p><div class="quorum-node-actions">' +
    quorumButton('deliver', 'Deliver write to ' + node.name, { enabled: quorum.can(state, 'deliver', index), id: index }) +
    quorumButton('reply', 'Reply from ' + node.name, { enabled: quorum.can(state, 'reply', index), id: index }) +
    quorumButton('toggle', node.online ? 'Take ' + node.name + ' offline' : 'Bring ' + node.name + ' online', { id: index }) +
    '</div></section>';
  const writeNames = state.write?.acknowledgments ?? [];
  const readNames = state.read?.replies.map(reply => state.nodes[reply.index].name) ?? [];
  const readRows = state.read?.replies.map(reply => '<li>Replica ' + state.nodes[reply.index].name + ' returned <strong>v' +
    reply.value.version + '</strong> · ' + reply.value.seats + ' seats</li>').join('') ?? '';
  const shared = state.read?.afterWrite ? readNames.filter(name => writeNames.includes(name)) : [];
  const receipt = state.read?.status === 'success' ?
    '<p class="feedback"><strong>Client returned v' + state.read.result.version + ' · ' + state.read.result.seats + ' seats.</strong> ' +
    (state.read.afterWrite ? (shared.length ? 'The read included write acknowledger' + (shared.length > 1 ? 's ' : ' ') +
      shared.join(', ') + '.' : 'This read used none of the replicas that acknowledged the write.') :
      'The read started before a successful write acknowledgment was established.') + '</p>' : '';
  const controls = '<section class="card side quorum-controls"><h3>Run an experiment</h3><p>Send one update to the seat count. You decide which messages arrive first.</p>' +
    '<div class="quorum-thresholds">' + threshold('w', 'Write W', !state.write) +
    threshold('r', 'Read R', state.read?.status !== 'waiting') + '</div><p>Minimum overlap · <strong>' + overlap +
    '</strong> of 3 replicas</p><div class="quorum-operations">' +
    quorumButton('send', 'Send write', { enabled: quorum.can(state, 'send'), kind: 'primary' }) +
    quorumButton('read', 'Start read', { enabled: quorum.can(state, 'read'), kind: 'primary' }) +
    quorumButton('timeout-write', 'Time out write', { enabled: quorum.can(state, 'timeout-write') }) +
    quorumButton('timeout-read', 'Time out read', { enabled: quorum.can(state, 'timeout-read') }) +
    '</div>' + quorumButton('reset', 'Reset experiment', { kind: 'text-button' }) + '</section>';

  return '<div class="labgrid quorum-grid"><section class="card canvas" aria-label="Three-replica simulator"><div class="canvas-head">' +
    '<span><i class="lab-indicator"></i> HOME REPLICAS</span><span>N = 3</span></div><div class="quorum-nodes">' +
    state.nodes.map(nodeCard).join('') + '</div><div class="trace" role="status"><p>' + escapeHtml(state.events.at(-1)) +
    '</p></div></section>' + controls + '</div><section class="card article quorum-receipts"><h3>Client receipts</h3>' +
    operation('Write acknowledgments', state.write, writeNames, state.w) +
    operation('Read replies', state.read, readNames, state.read?.threshold ?? state.r) +
    (readRows ? '<ul>' + readRows + '</ul>' : '') + receipt +
    (quorum.can(state, 'repair') ? quorumButton('repair', 'Repair stale replies') : '') +
    '<details id="quorum-history"' + (lab.quorumHistoryOpen ? ' open' : '') + '><summary>Event history (' + (state.events.length - 1) +
    ')</summary><ol>' + state.events.slice(1).reverse().map(event => '<li>' + escapeHtml(event) + '</li>').join('') +
    '</ol></details></section><section class="card article quorum-receipts"><details id="quorum-guide"' +
    (lab.quorumGuideOpen ? ' open' : '') + '><summary>Try a stale read, then make it harder to miss the write</summary>' +
    '<ol><li>Start fresh with <strong>W = 2, R = 1</strong>. Send the write and deliver it to A and B only.</li>' +
    '<li>Start a read. Before choosing a replica, predict what the client would see if C were the only reply. Then reply from C.</li>' +
    '<li>Change to <strong>R = 2</strong>. Start another read and reply from C and then A. Compare the two replies. Try read repair and see which replica changes.</li>' +
    '<li>Take A and B offline. Start another R = 2 read, reply from C, then time it out. Which guarantee did you keep, and what did it cost?</li></ol></details>' +
    quorumButton('page', 'Understand what happened', { value: 'explain' }) + '</section>';
}

function quorumExplain() {
  return '<article class="card article quorum-explain"><h3>Start with the replies the client actually used</h3>' +
    '<p><strong>N</strong> is the number of home replicas for this item. <strong>W</strong> is how many confirmations a write waits for. ' +
    '<strong>R</strong> is how many replies a read waits for. The client sends requests to several nodes. Any online replica can reply without an elected leader for this operation.</p>' +
    '<h3>Why R + W &gt; N forces an overlap</h3><p>If exactly W replicas acknowledged, only N − W are outside that set. ' +
    'A read can miss the entire set if its R replies fit among those N − W replicas. When R &gt; N − W, at least one read reply must come from the write set.</p>' +
    '<p>With three replicas, a write acknowledged by A and B can be missed by a read of C alone. A two-reply read needs A or B. ' +
    'In this run, the greatest returned version identifies the newer snapshot. The formula tells you which reply sets can overlap. Choosing the returned value is a separate step.</p>' +
    '<h3>What waiting buys and costs</h3><div class="replica-table"><table><thead><tr><th scope="col">R / W</th>' +
    '<th scope="col">Fewer replies for</th><th scope="col">With only two reachable</th></tr></thead><tbody>' +
    '<tr><th scope="row">1 / 3</th><td>Reads</td><td>Reads can finish. Writes wait or time out.</td></tr>' +
    '<tr><th scope="row">2 / 2</th><td>Neither side</td><td>Both can finish.</td></tr>' +
    '<tr><th scope="row">3 / 1</th><td>Writes</td><td>Writes can finish. Reads wait or time out.</td></tr>' +
    '</tbody></table></div><p>All three pairs guarantee overlap on three fixed replicas when both operations finish. ' +
    'Waiting for additional replies can also put slower replicas on the critical path. A timed-out write may have reached a subset of replicas, so clients still need a safe way to retry or look it up.</p>' +
    '<h3>Repair a copy, then ask what you still don’t know</h3><p>After a read sees two versions, read repair can send the newer version to a stale respondent. ' +
    'It cannot repair a copy that was never inspected. Background anti-entropy compares replicas even when clients never request a key. ' +
    'In some systems, hinted handoff stores a temporary copy on a substitute node. A read and write can then count different node sets, so the fixed-set overlap proof no longer applies.</p>' +
    '<h3>Why overlap doesn’t prevent double booking</h3><p>Imagine two buyers both see one seat and both write a snapshot with zero seats. ' +
    'An overlapping replica can receive both versions. Choosing one by timestamp can discard a change and still leave both buyers with success responses. ' +
    'Preventing two winners requires an atomic reservation operation or coordination around ownership. This sandbox uses one write and a known version order so you can isolate the quorum behavior.</p>' +
    '<p>For a production design that makes a different availability trade-off, read the <a href="https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf" ' +
    'target="_blank" rel="noopener">Dynamo paper</a>.</p>' +
    quorumButton('page', 'Try new scenarios', { value: 'apply', kind: 'primary' }) + '</article>';
}

function quorumApply() {
  const answers = lab.quorumAnswers;
  const scored = lab.quorumScored;
  const item = progress.records[quorumReview.id] ?? {};
  const score = quorumQuestions.filter((question, index) => question.answer === answers[index]).length;
  return '<section class="card article quorum-explain"><h3>Reason through a new case</h3><p>' +
    (item.complete ? 'You’ve passed this set. A new recall question is available in Review. ' : '') +
    'Make a prediction for each case, then compare your reasoning.</p>' +
    quorumQuestions.map((question, index) => '<section class="replica-question"><h4>Case ' + (index + 1) +
    '</h4><p>' + question.setup + '</p><strong>' + question.prompt + '</strong><div class="choices">' +
    question.choices.map((answer, option) => choice(answer, option, answers[index], 'quorum-answer', scored, question.answer, scored, index)).join('') +
    '</div>' + (scored ? '<p class="feedback"><strong>' + (question.answer === answers[index] ? 'Correct.' :
      'Best answer · ' + question.choices[question.answer] + '.') + '</strong> ' + question.why + '</p>' : '') + '</section>').join('') +
    (scored ? '<p role="status"><strong>' + score + ' of ' + quorumQuestions.length + ' correct</strong></p>' : '') +
    '<div class="actions">' + (scored ? quorumButton('retry', 'Try again') : quorumButton('score', 'Check predictions', {
      kind: 'primary', enabled: Object.keys(answers).length === quorumQuestions.length })) + '</div></section>' +
    '<section class="card article quorum-receipts"><h3>Design review</h3><p>Your seat-count display must survive one replica outage. ' +
    'The reservation endpoint must never sell the last seat twice. Propose a policy for each, explain the cost under failure, and describe a test that could prove your design wrong.</p>' +
    '<label for="quorum-notes">Your reasoning</label><textarea id="quorum-notes">' + escapeHtml(item.note ?? '') + '</textarea>' +
    '<details><summary>Compare with a worked answer</summary><p>A display can use R = W = 2 on three home replicas so both operations can finish with two healthy nodes. ' +
    'If stale display data is acceptable, R = 1 lets one remaining replica answer, but a two-replica write still waits. Handle reservations separately with an atomic condition on the last seat. ' +
    'With two simultaneous requests and one seat, require that at most one request reports success. Repeat with a timeout and a retry, then verify that the same request identity cannot allocate a second seat.</p></details></section>';
}

function handleQuorumAction(action, value, id) {
  let focus = '[data-action="quorum-' + action + '"]';
  lab.quorumHistoryOpen = main.querySelector('#quorum-history')?.open ?? lab.quorumHistoryOpen;
  lab.quorumGuideOpen = main.querySelector('#quorum-guide')?.open ?? lab.quorumGuideOpen;
  const state = lab.quorumState;

  switch (action) {
    case 'open':
      stage = 0;
      lab.replicaView = 'quorum';
      navigate();
      return;
    case 'page':
      lab.quorumPage = value;
      render();
      const stageButton = main.querySelector('.quorum-stagebar [aria-current="step"]');
      stageButton.scrollIntoView({ block: 'nearest' });
      stageButton.focus({ preventScroll: true });
      return;
    case 'threshold':
      quorum.setThreshold(state, id, Number(value));
      focus += '[data-id="' + id + '"][data-value="' + value + '"]';
      break;
    case 'reset':
      lab.quorumState = quorum.start();
      lab.quorumHistoryOpen = false;
      focus = '[data-action="quorum-send"]';
      break;
    case 'answer':
      lab.quorumAnswers[id] = Number(value);
      focus += '[data-id="' + id + '"][data-value="' + value + '"]';
      break;
    case 'score': {
      if (Object.keys(lab.quorumAnswers).length !== quorumQuestions.length) return;
      lab.quorumScored = true;
      if (quorumQuestions.every((question, index) => question.answer === lab.quorumAnswers[index])) {
        const item = record(quorumReview.id);
        if (!item.complete) Object.assign(item, { complete: true, due: Date.now() + day, interval: 0 });
        save();
      }
      focus = '[data-action="quorum-retry"]';
      break;
    }
    case 'retry':
      lab.quorumAnswers = {};
      lab.quorumScored = false;
      focus = '[data-action="quorum-answer"]';
      break;
    default:
      quorum.act(state, action, Number(id));
      if (id !== undefined) focus += '[data-id="' + id + '"]';
      if (!quorum.can(state, action, Number(id)) && action !== 'toggle') {
        focus = ':is([data-action="quorum-deliver"], [data-action="quorum-reply"], [data-action="quorum-read"], [data-action="quorum-timeout-read"])';
      }
  }
  render(focus);
}
