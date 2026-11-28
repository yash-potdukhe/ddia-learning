const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const script = fs.readFileSync(path.join(__dirname, '../dist/replication.js'), 'utf8');
const model = vm.runInNewContext(script + '\nreplication');

function play(mode, ...actions) {
  const state = model.start(mode);
  for (const action of actions) {
    assert.equal(model.available(state, action), true, action + ' should be enabled');
    model.act(state, action);
  }
  return state;
}

test('async acknowledges immediately and a follower can return a stale read', () => {
  const state = play('async', 'book', 'read-b');
  assert.equal(model.clientStatus(state, state.writes[0]), 'Acknowledged');
  assert.equal(model.seats(state, 0), 11);
  assert.equal(model.seats(state, 1), 12);
  assert.match(state.events.at(-1), /returned 12/);
});

test('messages apply in order and promotion keeps only the follower log', () => {
  const state = play('async', 'book', 'book', 'deliver', 'crash', 'promote');
  assert.equal(model.bookingStatus(state, state.writes[0]), 'On new leader');
  assert.equal(model.bookingStatus(state, state.writes[1]), 'Missing on new leader');
  assert.equal(model.clientStatus(state, state.writes[1]), 'Acknowledged');
  assert.equal(model.available(state, 'deliver'), false);
  assert.equal(model.available(state, 'read-a'), false);
  model.act(state, 'book');
  assert.equal(model.seats(state, 1), 10);
});

test('sync waits for follower application and blocks new writes without a follower', () => {
  const state = play('sync', 'book');
  assert.equal(model.clientStatus(state, state.writes[0]), 'Waiting');
  model.act(state, 'deliver');
  assert.equal(model.clientStatus(state, state.writes[0]), 'Acknowledged');
  model.act(state, 'crash');
  model.act(state, 'promote');
  assert.equal(model.bookingStatus(state, state.writes[0]), 'On new leader');
  assert.equal(model.available(state, 'book'), false);
  model.act(state, 'book');
  assert.equal(state.writes.length, 1);
});

test('a sync write may survive failover without its client receiving an acknowledgment', () => {
  const state = play('sync', 'book', 'crash', 'deliver', 'promote');
  assert.equal(model.clientStatus(state, state.writes[0]), 'No acknowledgment');
  assert.equal(model.bookingStatus(state, state.writes[0]), 'On new leader');
  assert.equal(model.seats(state, 1), 11);
});
