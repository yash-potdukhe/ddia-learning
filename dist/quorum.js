// A fixed set of home replicas stores one item and one new version. Network
// deliveries are explicit so the learner controls exactly which replies count.
const quorum = (() => {
  const names = ['A', 'B', 'C'];
  const initial = { version: 1, seats: 12 };
  const update = { version: 2, seats: 11 };

  function start() {
    return {
      r: 1, w: 2, write: null, read: null,
      nodes: names.map(name => ({ name, online: true, value: initial })),
      events: ['All three replicas start with version 1. Send a write to create version 2.']
    };
  }

  function minimumOverlap(n, r, w) {
    return Math.max(0, r + w - n);
  }

  function can(state, action, index) {
    const node = state.nodes[index];
    switch (action) {
      case 'send': return !state.write;
      case 'deliver': return Boolean(state.write && node?.online && !state.write.delivered.includes(index));
      case 'read': return state.read?.status !== 'waiting';
      case 'reply': return Boolean(node?.online && state.read?.status === 'waiting' &&
        !state.read.replies.some(reply => reply.index === index));
      case 'timeout-write': return state.write?.status === 'waiting';
      case 'timeout-read': return state.read?.status === 'waiting';
      case 'repair': return Boolean(repairable(state).length);
      default: return false;
    }
  }

  function setThreshold(state, kind, count) {
    if (!Number.isInteger(count) || count < 1 || count > names.length) return;
    if (kind === 'r' && state.read?.status !== 'waiting') state.r = count;
    if (kind === 'w' && !state.write) state.w = count;
  }

  function repairable(state) {
    if (state.read?.status !== 'success') return [];
    return state.read.replies.map(reply => state.nodes[reply.index]).filter(node =>
      node.online && node.value.version < state.read.result.version
    );
  }

  function act(state, action, index) {
    if (action === 'toggle' && state.nodes[index]) {
      const node = state.nodes[index];
      node.online = !node.online;
      state.events.push('Replica ' + node.name + (node.online ?
        ' is back online. Its stored version is unchanged.' : ' went offline with its stored version intact.'));
      return;
    }
    if (!can(state, action, index)) return;
    const node = state.nodes[index];
    switch (action) {
      case 'send':
        state.write = { status: 'waiting', acknowledgments: [], delivered: [] };
        state.events.push('The client sent version 2 to all three replicas. Deliver the write to replicas to get acknowledgments.');
        break;
      case 'deliver':
        node.value = update;
        state.write.delivered.push(index);
        if (state.write.status === 'waiting') {
          state.write.acknowledgments.push(node.name);
          if (state.write.acknowledgments.length === state.w) state.write.status = 'success';
        }
        state.events.push('Replica ' + node.name + ' stored v2. ' + (state.write.status === 'timeout' ?
          'The client’s write already timed out.' : state.write.status === 'success' ?
            'The write threshold is satisfied.' : 'The client is still waiting for enough acknowledgments.'));
        break;
      case 'read':
        state.read = { status: 'waiting', threshold: state.r, afterWrite: state.write?.status === 'success', replies: [] };
        state.events.push('The client requested a read and is waiting for ' + state.r + (state.r === 1 ? ' reply.' : ' replies.'));
        break;
      case 'reply': {
        const read = state.read;
        read.replies.push({ index, value: node.value });
        if (read.replies.length === read.threshold) {
          read.status = 'success';
          read.result = read.replies.reduce((newest, reply) =>
            reply.value.version > newest.version ? reply.value : newest, initial);
        }
        state.events.push('Replica ' + node.name + ' replied with v' + node.value.version + '. ' +
          (read.status === 'success' ? 'The client returned v' + read.result.version + ' (' + read.result.seats +
            ' seats).' : 'The client is waiting for more replies.'));
        break;
      }
      case 'timeout-write':
        state.write.status = 'timeout';
        state.events.push('The write timed out. Any replicas that already accepted it keep their copy.');
        break;
      case 'timeout-read':
        state.read.status = 'timeout';
        state.events.push('The read timed out before enough replicas replied. The client returned no value.');
        break;
      case 'repair': {
        const nodes = repairable(state);
        nodes.forEach(replica => { replica.value = state.read.result; });
        state.events.push('Read repair updated ' + nodes.map(replica => replica.name).join(', ') +
          '. Only stale replicas that replied to this read were considered.');
        break;
      }
    }
  }

  return { start, minimumOverlap, can, setThreshold, act };
})();

const quorumQuestions = [
  {
    setup: 'Three replicas start at v1. A and B acknowledge v2. The next read requires one reply and C answers first.',
    prompt: 'What does the client return?',
    choices: ['v2, because the write succeeded', 'v1, because only C replied', 'No value, because C did not acknowledge'],
    answer: 1,
    why: 'The successful write used {A, B}. The completed read used {C}. These sets are disjoint, so the read only sees C’s old copy.'
  },
  {
    setup: 'A system has five home replicas. A finished write received acknowledgments from exactly three of them.',
    prompt: 'What is the smallest R that forces a later successful read to overlap the write?',
    choices: ['2', '4', '3'],
    answer: 2,
    why: 'There are two replicas outside the write set. A read can use both and still miss the write. A third read reply must come from the write set.'
  },
  {
    setup: 'Three replicas use R = 2 and W = 2. A stores v2, B and C are offline, and the write times out. B later comes back with v1.',
    prompt: 'What can a read from A and B observe?',
    choices: ['It can return v2 even though the write timed out', 'It must return v1 because the write timed out', 'Both replicas must have rolled back to v1'],
    answer: 0,
    why: 'A timeout tells the client it lacked two acknowledgments. It does not undo the copy at A. In this model the read sees v2 and v1, then returns v2.'
  },
  {
    setup: 'A product team requires writes to acknowledge when only one of three home replicas is reachable.',
    prompt: 'Can fixed home-replica thresholds guarantee overlap and let both reads and writes succeed with one reachable replica?',
    choices: ['Yes, use R = 1 and W = 1', 'No. One reachable replica forces R = W = 1, which can leave the sets disjoint', 'Yes, let each client retry until the same replica answers'],
    answer: 1,
    why: 'R = W = 1 permits both operations with one responder. A write can use A and a later read can use B, so those acknowledgments alone cannot guarantee overlap.'
  },
  {
    setup: 'Two buyers concurrently read one seat available. Each writes a snapshot with zero seats to two of the three replicas.',
    prompt: 'What does quorum overlap establish about the rule that only one buyer can win?',
    choices: ['One buyer must lose because both writes touched the same replica', 'Both buyers are safe as long as the count ends at zero', 'Overlap alone does not enforce the rule'],
    answer: 2,
    why: 'An overlapping replica can accept both writes. The system still needs an atomic conditional update or another coordination mechanism to enforce a single winner.'
  }
];


const quorumReview = {
  id: 'replication-quorums',
  title: 'Leaderless quorums',
  recall: 'A service has five home replicas. A finished write used W = 2. What is the smallest R that guarantees overlap? What happens if only three replicas can respond?',
  why: 'A read needs R = 4. Three replicas are outside the two that acknowledged, so a read using only three can miss the write. With only three reachable, an R = 4 read cannot finish. This assumes a fixed home replica set and says nothing about whether concurrent writes preserve an invariant.'
};
