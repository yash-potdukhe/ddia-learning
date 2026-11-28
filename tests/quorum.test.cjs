const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const script = fs.readFileSync(path.join(__dirname, '../dist/quorum.js'), 'utf8');
const model = vm.runInNewContext(script + '\nquorum');

function act(state, action, index) {
  assert.equal(model.can(state, action, index), true, action + ' should be enabled');
  model.act(state, action, index);
}

test('a disjoint read returns v1 and an overlapping read observes v2', () => {
  const state = model.start();
  act(state, 'send');
  act(state, 'deliver', 0);
  act(state, 'deliver', 1);
  assert.equal(state.write.status, 'success');
  act(state, 'read');
  act(state, 'reply', 2);
  assert.equal(state.read.result.version, 1);
  model.setThreshold(state, 'r', 2);
  act(state, 'read');
  act(state, 'reply', 2);
  act(state, 'reply', 0);
  assert.equal(state.read.result.version, 2);
  act(state, 'repair');
  assert.equal(state.nodes[2].value.version, 2);
  assert.equal(state.read.replies[0].value.version, 1);
});

test('offline replicas cannot respond and fewer than R replies produce no result', () => {
  const state = model.start();
  model.setThreshold(state, 'r', 2);
  model.act(state, 'toggle', 0);
  model.act(state, 'toggle', 1);
  act(state, 'read');
  model.setThreshold(state, 'r', 1);
  assert.equal(state.r, 2);
  assert.equal(model.can(state, 'reply', 0), false);
  act(state, 'reply', 2);
  assert.equal(model.can(state, 'reply', 2), false);
  act(state, 'timeout-read');
  assert.equal(state.read.status, 'timeout');
  assert.equal(state.read.result, undefined);
  assert.equal(model.can(state, 'repair'), false);
});

test('a timed-out write can leave an observable version, and late deliveries do not change the outcome', () => {
  const state = model.start();
  act(state, 'send');
  model.setThreshold(state, 'w', 1);
  assert.equal(state.w, 2);
  act(state, 'deliver', 0);
  act(state, 'timeout-write');
  model.setThreshold(state, 'r', 2);
  act(state, 'read');
  act(state, 'reply', 0);
  act(state, 'reply', 1);
  assert.equal(state.read.afterWrite, false);
  assert.equal(state.read.result.version, 2);
  act(state, 'deliver', 1);
  assert.equal(state.write.status, 'timeout');
  assert.equal(state.write.acknowledgments.length, 1);
});

test('repair only updates stale online respondents and does not count as a write acknowledgment', () => {
  const state = model.start();
  act(state, 'send');
  act(state, 'deliver', 0);
  model.setThreshold(state, 'r', 2);
  act(state, 'read');
  act(state, 'reply', 0);
  act(state, 'reply', 1);
  model.act(state, 'toggle', 1);
  assert.equal(model.can(state, 'repair'), false);
  model.act(state, 'toggle', 1);
  act(state, 'repair');
  assert.equal(state.nodes[1].value.version, 2);
  assert.equal(state.nodes[2].value.version, 1);
  assert.equal(state.write.status, 'waiting');
  assert.equal(state.write.acknowledgments.length, 1);
  act(state, 'deliver', 1);
  assert.equal(state.write.status, 'success');
  assert.equal(model.can(state, 'deliver', 1), false);
});

test('the minimum-overlap formula matches all responder sets up to five replicas', () => {
  for (let n = 1; n <= 5; n++) {
    const subsetCount = 2 ** n;
    const masks = Array.from({ length: subsetCount }, (_, index) => index);
    const count = mask => mask.toString(2).split('1').length - 1;
    for (let r = 1; r <= n; r++) {
      for (let w = 1; w <= n; w++) {
        const reads = masks.filter(mask => count(mask) === r);
        const writes = masks.filter(mask => count(mask) === w);
        const actual = Math.min(...reads.flatMap(read => writes.map(write => count(read & write))));
        assert.equal(model.minimumOverlap(n, r, w), actual, 'N=' + n + ', R=' + r + ', W=' + w);
      }
    }
  }
});
