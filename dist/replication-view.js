function replicationButton(action, label, enabled = true, className = 'secondary') {
  return '<button class="' + className + '" data-action="replica-' + action + '"' +
    (enabled ? '' : ' disabled') + '>' + label + '</button>';
}

function replicationWorkbench() {
  const state = lab.replica;
  const pending = replication.inFlight(state).length;
  const action = (id, label, className) => replicationButton(id, label, replication.available(state, id), className);
  const position = state.primary === 1 ? 'Node B is now the leader.' :
    state.crashed ? 'Leader offline. Node B can still serve reads.' :
      'Node A is the leader. Node B follows its log.';
  const node = (index, role, offline = false) => '<div class="replica-node' +
    (offline ? ' replica-offline' : '') + '"><span>' + role + '</span><strong>Node ' + 'AB'[index] +
    '</strong><code>' + (offline ? 'Offline' : replication.seats(state, index) + ' seats available') + '</code></div>';
  const mode = (id, label) => '<button data-action="replica-mode" data-value="' + id + '" aria-pressed="' +
    (state.mode === id) + '">' + label + '</button>';
  const ledger = state.writes.length ? '<div class="replica-table"><table><thead><tr>' +
    '<th scope="col">Booking</th><th scope="col">Client</th><th scope="col">Data location</th></tr></thead><tbody>' +
    state.writes.map(write => '<tr><th scope="row">#' + write.id + '</th><td>' +
      replication.clientStatus(state, write) + '</td><td>' + replication.bookingStatus(state, write) + '</td></tr>').join('') +
    '</tbody></table></div>' : '<p>Book a seat to see where the write is stored and when the client hears back.</p>';
  const timeline = '<details' + (lab.replicaTimelineOpen ? ' open' : '') + ' id="replica-timeline">' +
    '<summary>Event history (' + (state.events.length - 1) + ')</summary><ol>' +
    state.events.slice(1).reverse().map(event => '<li>' + escapeHtml(event) + '</li>').join('') + '</ol></details>';

  return '<div class="labgrid replica-grid"><section class="card canvas" aria-label="Replication simulator">' +
    '<div class="canvas-head"><span><i class="lab-indicator"></i> REPLICATION SANDBOX</span><span>' + pending + ' in flight</span></div>' +
    '<div class="replica-nodes">' + node(0, state.primary === 0 ? 'Leader' : 'Former leader', state.crashed) +
    '<span class="replica-link" aria-hidden="true">' + (pending ? '···' : '—') + '</span>' +
    node(1, state.primary === 1 ? 'Leader' : 'Follower') + '</div><div class="trace" role="status" aria-atomic="true">' +
    '<span class="eyebrow">' + position + '</span><p>' + escapeHtml(state.events.at(-1)) + '</p></div></section>' +
    '<section class="card side replica-controls"><h2>Try a booking</h2><div class="replica-modes" role="group" aria-label="Acknowledgment policy">' +
    mode('async', 'Async') + mode('sync', 'Sync') + '</div><p>' +
    (state.mode === 'async' ? 'The leader acknowledges as soon as it stores the write.' :
      'The leader acknowledges after the follower stores and applies the write.') +
    ' Switching modes starts a new run.</p><div class="replica-buttons">' +
    action('book', 'Book a seat', 'primary') + action('deliver', 'Deliver next message', 'primary') +
    action('read-a', 'Read Node A') + action('read-b', 'Read Node B') +
    action('crash', 'Crash Node A') + action('promote', 'Promote Node B') +
    '</div>' + replicationButton('reset', 'Reset run', true, 'text-button') + '</section></div>' +
    '<section class="card article replica-ledger"><h2>Booking ledger</h2>' + ledger + timeline +
    '<details><summary>What this model assumes</summary><p>Two nodes, one ordered replication stream, and one failover. A delivery combines storing and applying the entry. ' +
    'A real follower can store an entry before queries can see it. When Node B takes over, it keeps its own log and the former leader stays offline. ' +
    'Compare the model with <a href="https://www.postgresql.org/docs/current/warm-standby.html" target="_blank" rel="noopener">PostgreSQL’s standby documentation</a>.</p></details></section>' +
    '<div class="card experiment"><div><strong>Check your reasoning</strong><p>Predict which bookings survive three new scenarios.</p></div>' +
    replicationButton('challenge', 'Open failover challenge') + '</div>' +
    '<div class="replica-example">' + replicationButton('guided', 'Walk through the original example', true, 'text-button') + '</div>';
}

function replicationChallengeView() {
  const saved = progress.records.replication?.replicationChallenge;
  const scored = lab.replicaScored;
  const correctCount = replicationChallenge.filter((item, index) => item.correct === lab.replicaAnswers[index]).length;
  return '<section class="card article replica-challenge"><h2>Failover challenge</h2><p>' +
    (saved ? 'You’ve passed this challenge on this browser. ' : '') + 'Predict each outcome before checking your answers.</p>' +
    replicationChallenge.map((item, index) => '<section class="replica-question"><h3>Scenario ' + (index + 1) +
      '</h3><p>' + item.situation + '</p><strong>' + item.question + '</strong><div class="choices">' +
      item.answers.map((answer, option) => choice(answer, option, lab.replicaAnswers[index], 'replica-answer',
        scored, item.correct, scored, index)).join('') +
      '</div>' + (scored ? '<p class="feedback"><strong>' + (item.correct === lab.replicaAnswers[index] ? 'Correct. ' : 'Best answer: ') +
        (item.correct === lab.replicaAnswers[index] ? '' : item.answers[item.correct] + '. ') + '</strong>' + item.why + '</p>' : '') +
      '</section>').join('') +
    (scored ? '<p role="status"><strong>' + correctCount + ' of ' + replicationChallenge.length + ' correct</strong></p>' : '') +
    '<div class="actions">' + (scored ? replicationButton('retry', 'Try again') :
      replicationButton('score', 'Check predictions', Object.keys(lab.replicaAnswers).length === replicationChallenge.length, 'primary')) +
    replicationButton('sandbox', 'Back to sandbox') + '</div></section>';
}

function handleReplicationAction(action, value, id) {
  let focus = '[data-action="replica-' + action + '"]';
  lab.replicaTimelineOpen = main.querySelector('#replica-timeline')?.open ?? lab.replicaTimelineOpen;

  switch (action) {
    case 'sandbox':
    case 'guided':
    case 'challenge':
      stage = 0;
      lab.replicaView = action;
      navigate();
      return;
    case 'mode':
      if (lab.replica.mode !== value) {
        lab.replica = replication.start(value);
        lab.replicaTimelineOpen = false;
      }
      focus += '[data-value="' + value + '"]';
      break;
    case 'reset':
      lab.replica = replication.start(lab.replica.mode);
      lab.replicaTimelineOpen = false;
      focus = '[data-action="replica-book"]';
      break;
    case 'answer':
      lab.replicaAnswers[id] = Number(value);
      focus += '[data-id="' + id + '"][data-value="' + value + '"]';
      break;
    case 'score':
      if (Object.keys(lab.replicaAnswers).length !== replicationChallenge.length) return;
      lab.replicaScored = true;
      if (replicationChallenge.every((item, index) => item.correct === lab.replicaAnswers[index])) {
        record().replicationChallenge = true;
        save();
      }
      focus = '[data-action="replica-retry"]';
      break;
    case 'retry':
      lab.replicaScored = false;
      lab.replicaAnswers = {};
      focus = '[data-action="replica-answer"]';
      break;
    default:
      replication.act(lab.replica, action);
      if (!replication.available(lab.replica, action)) {
        const next = ['promote', 'book', 'read-b'].find(item => replication.available(lab.replica, item));
        focus = '[data-action="replica-' + next + '"]';
      }
  }
  render(focus);
}
