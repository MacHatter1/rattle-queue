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

test('the FIFO keeps waiting jobs ahead of retries and orders simultaneous expirations by ID', () => {
  for (const [commands, order] of [
    [[], [101, 102, 103]],
    [['C2', 'F2'], [102, 103, 101]],
    [['C1', 'C2', 'E'], [103, 101, 102]],
    [['C2', 'C1', 'T', 'T', 'T'], [103, 101, 102]],
    [['C1', 'T', 'C2', 'E'], [103, 101]]
  ]) {
    const rows = replay(commands)
    assert.deepEqual(rows.at(-1).ready, order)
    assert.ok(invariants(rows).every(check => check.ok))
    rows.at(-1).ready.reverse()
    assert.equal(invariants(rows).find(check => check.id === 'accounting').index, commands.length)
  }
})

test('accounting checks command outcomes and rejects successful no-ops', () => {
  for (const words of ['C1', 'C1 F1', 'C1 E', 'T', 'K2', 'K1 R1']) {
    const rows = replay(words.split(' '))
    const command = rows.at(-1).command
    rows[rows.length - 1] = { ...rows.at(-2), command, accepted: true }
    assert.equal(invariants(rows).find(check => check.id === 'accounting').index, rows.length - 1, words)
  }
  for (const words of ['E', 'R2', 'F1', 'A2', 'C1 C1', 'K2 C2', 'C1 K1 F1', 'C1 C2 A1 A2 C1 A1 C2']) {
    const rows = replay(words.split(' '))
    assert.equal(rows.at(-1).accepted, false)
    rows.at(-1).accepted = true
    assert.equal(invariants(rows).find(check => check.id === 'accounting').index, rows.length - 1, words)
  }
  const rejectedTick = replay(['T'])
  rejectedTick[1] = { ...rejectedTick[0], command: 'T', accepted: false }
  assert.equal(invariants(rejectedTick).find(check => check.id === 'accounting').index, 1)
})

test('a live lease keeps its worker, attempt and deadline until release', () => {
  for (const [field, value] of [['worker', 2], ['attempt', 2], ['deadline', 4]]) {
    const rows = replay(['C1', 'T', 'A1'])
    rows[2].jobs[0][field] = value
    if (field === 'worker') rows[3].command = 'A2'
    const check = invariants(rows).find(t => t.id === 'leases')
    assert.equal(check.index, 2, field)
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

test('a custom branch retains mismatches only in its recorded prefix', () => {
  const bad = structuredClone(QUEUE_TRACES)
  bad.crash[3].tick = 84
  const rows = replay(['C1', 'C2', 'K1', 'T'])
  assert.deepEqual(evidence(rows, bad), { kind: 'mismatch', name: 'crash', index: 3 })
  assert.equal(evidence(rows.slice(0, 3), bad).kind, 'matched')
  assert.equal(evidence(replay(['C1', 'C2', 'T']), bad).kind, 'custom')
  assert.equal(evidence(rows, QUEUE_TRACES).kind, 'custom')
})

test('shared prefixes report the earliest mismatch across recordings', () => {
  const bad = structuredClone(QUEUE_TRACES)
  bad.crash[2].tick++
  bad.clean[1].tick++
  assert.deepEqual(evidence(replay(['C1', 'C2']), bad), { kind: 'mismatch', name: 'clean', index: 1 })
})
