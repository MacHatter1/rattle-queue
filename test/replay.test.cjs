'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const {replay, scenarios, evidence, invariants} = require('../web/engine.js')
require('../web/traces.js')

test('the browser agrees on every field of all 40 native snapshots', () => {
  let n = 0
  for (const [name, list] of Object.entries(scenarios)) {
    const actual = replay(list)
    assert.deepEqual(actual, QUEUE_TRACES[name])
    assert.ok(invariants(actual).every(t => t.ok))
    n += actual.length
  }
  assert.equal(n, 40)
})

test('a stale ACK cannot win even with the same worker, deadline and job', () => {
  const rows = replay('C1 F1 C1 A1 C1 A1 C1 S101 A1 S101'.split(' '))
  const job = n => rows[n].jobs[0]
  assert.equal(job(1).deadline, job(7).deadline)
  assert.equal(job(1).worker, job(7).worker)
  assert.equal(job(7).attempt, 2)
  assert.equal(rows[8].accepted, false)
  assert.deepEqual(job(7), job(8))
  assert.equal(job(9).phase, 'done')
  assert.equal(rows[10].accepted, false)
})

test('each invariant has a negative control', () => {
  const cases = {
    accounting: rows => rows[0].ready.push(101),
    leases: rows => { rows[2].jobs[0].worker = 2 },
    retries: rows => { rows[1].jobs[0].attempt = 2 },
    acks: rows => { rows[9].accepted = true },
    terminal: rows => { rows[6].jobs[1].phase = 'ready' }
  }
  for (const [id, mutate] of Object.entries(cases)) {
    const rows = replay(scenarios.crash)
    mutate(rows)
    const test = invariants(rows).find(t => t.id === id)
    assert.ok(!test.ok && test.index >= 0, id)
  }
})

test('three failures exhaust the attempt budget and the job cannot be reclaimed', () => {
  const rows = replay([...scenarios.retry, 'C1', 'C2', 'E', 'S101'])
  const final = rows.at(-1)
  assert.equal(final.jobs[0].phase, 'dead')
  assert.equal(final.jobs[0].attempt, 3)
  assert.equal(final.ready.length, 0)
  assert.ok(rows.slice(-4).every(row => !row.accepted))
})

test('revisit each of the 15⁴ possible four-command histories', () => {
  const alphabet = 'C1 C2 T E K1 K2 R1 R2 A1 A2 F1 F2 S101 S102 S103'.split(' ')
  for (let index = 0; index < alphabet.length ** 4; index++) {
    const list = [0,1,2,3].map(i => alphabet[Math.floor(index / alphabet.length ** i) % alphabet.length])
    const checks = invariants(replay(list))
    assert.ok(checks.every(item => item.ok), list.join(' '))
  }
})

test('incomplete or altered evidence cannot count as a native match', () => {
  const rows = replay(scenarios.clean)
  const bad = structuredClone(QUEUE_TRACES)
  bad.clean.at(-1).tick++
  assert.equal(evidence(rows, QUEUE_TRACES).kind, 'matched')
  assert.equal(evidence(rows, bad).kind, 'mismatch')
  assert.equal(evidence(rows, {}).kind, 'unavailable')
  assert.equal(evidence(replay(['K2']), QUEUE_TRACES).kind, 'custom')
})
