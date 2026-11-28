// Two-node teaching model. Delivering a log entry both durably stores and
// applies it on the follower. The original leader cannot rejoin this run.
const replication = (() => {
  const capacity = 12;
  const nodeNames = ['Node A', 'Node B'];

  function start(mode = 'async') {
    return {
      mode,
      primary: 0,
      crashed: false,
      writes: [],
      events: ['Both nodes start with 12 seats. Book a seat to create a log entry.']
    };
  }

  function seats(state, node) {
    return capacity - state.writes.filter(write =>
      node === 0 ? write.origin === 0 : write.copied || write.origin === 1
    ).length;
  }

  function inFlight(state) {
    return state.primary === 0
      ? state.writes.filter(write => write.origin === 0 && !write.copied)
      : [];
  }

  function available(state, action) {
    switch (action) {
      case 'book':
        return (state.primary === 1 || !state.crashed) &&
          (state.primary === 0 || state.mode === 'async') &&
          seats(state, state.primary) > 0;
      case 'deliver': return inFlight(state).length > 0;
      case 'crash': return !state.crashed;
      case 'promote': return state.crashed && state.primary === 0;
      case 'read-a': return !state.crashed;
      case 'read-b': return true;
      default: return false;
    }
  }

  function act(state, action) {
    if (!available(state, action)) return;
    let event;
    switch (action) {
      case 'book': {
        const write = {
          id: state.writes.length + 1,
          origin: state.primary,
          acknowledged: state.mode === 'async',
          copied: false
        };
        state.writes.push(write);
        event = nodeNames[state.primary] + ' stored booking #' + write.id + '. ' +
          (write.acknowledged ? 'The client got an acknowledgment.' : 'The client is waiting for Node B to apply it.');
        break;
      }
      case 'deliver': {
        const [write] = inFlight(state);
        write.copied = true;
        write.acknowledged ||= state.mode === 'sync' && !state.crashed;
        event = 'Node B stored and applied booking #' + write.id + '. ' +
          (state.mode === 'async' ? 'The client already received its acknowledgment.' :
            state.crashed ? 'Node A is down, so the client still has no acknowledgment.' :
            'Node A received confirmation and acknowledged the client.');
        break;
      }
      case 'crash': {
        state.crashed = true;
        const pending = inFlight(state).length;
        event = 'Node A crashed. ' + (pending ?
          'You can deliver the messages already in flight, or promote Node B first.' :
          'No replication messages are pending. Promote Node B to resume service.');
        break;
      }
      case 'promote': {
        const missing = inFlight(state).map(write => '#' + write.id);
        state.primary = 1;
        event = 'Node B became the leader. ' +
          (missing.length ? 'Missing from its log: ' + missing.join(', ') + '.' : 'All submitted bookings are in its log.') +
          (state.mode === 'sync' ? ' New synchronous writes now need a replacement follower.' : '');
        break;
      }
      case 'read-a':
      case 'read-b': {
        const node = action === 'read-a' ? 0 : 1;
        event = 'Read from ' + nodeNames[node] + ' returned ' + seats(state, node) + ' available seats.';
        break;
      }
    }
    state.events.push(event);
  }

  function clientStatus(state, write) {
    if (write.acknowledged) return 'Acknowledged';
    return state.crashed ? 'No acknowledgment' : 'Waiting';
  }

  function bookingStatus(state, write) {
    if (state.primary === 1) {
      return write.origin === 1 || write.copied ? 'On new leader' : 'Missing on new leader';
    }
    return write.copied ? 'On both nodes' : 'Only on Node A';
  }

  return { start, seats, inFlight, available, act, clientStatus, bookingStatus };
})();

const replicationChallenge = [
  {
    situation: 'In async mode, Node A acknowledges two bookings. Node B applies only the first. Node A crashes and Node B is promoted immediately.',
    question: 'Which bookings are on the new leader?',
    answers: ['Both bookings', 'Only the first booking', 'Neither booking'],
    correct: 1,
    why: 'Node B starts from its own log. Only the first booking made it there, even though the client received two acknowledgments.'
  },
  {
    situation: 'In sync mode, Node A crashes before Node B applies a booking. The message in flight reaches Node B before promotion.',
    question: 'What does the client know before it checks the new leader?',
    answers: ['The booking certainly failed', 'An acknowledgment will come from Node A', 'It received no acknowledgment, but the booking may exist'],
    correct: 2,
    why: 'Node B can persist the in-flight entry even after Node A crashes. Without an acknowledgment, the client needs to look up the booking or retry safely.'
  },
  {
    situation: 'Node B was promoted in sync mode. It has no follower, and the system still requires one follower confirmation per write.',
    question: 'What has to happen before this setup can acknowledge a new booking?',
    answers: ['Provide a follower that can confirm the write', 'Read the seat count from Node B twice', 'Wait for Node B to reread its own log'],
    correct: 0,
    why: 'The remaining node cannot provide a second durable copy by itself. The policy keeps the guarantee at the cost of write availability.'
  }
];
