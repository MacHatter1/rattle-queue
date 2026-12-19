'use strict'

// Compare the JS simulator against the compiled Rattle command on longer,
// deterministic histories. These are samples, separate from the four-step sweep.
const {execFileSync} = require('node:child_process')
const {resolve} = require('node:path')
const assert = require('node:assert/strict')
const {replay, invariants} = require('../web/engine.js')
const commands = [
  'C1', 'C2', 'T', 'F1', 'F2', 'E', 'K1', 'K2', 'R1', 'R2', 'S101',
  'S102', 'S103', 'A1', 'A2', 'C1', 'C2', 'F1', 'F2', 'C1', 'C2'
]
const binary = resolve(process.argv[2] || 'bazel-bin/simulator/diamondback')
const count = 256
const length = 64
const seed = 0x445101
let state = seed
function next() {
  state = (Math.imul(1664525, state) + 1013904223) >>> 0
  return commands[Math.floor(state / 4294967296 * commands.length)]
}
let rejected = 0
let dead = 0
for (let i = 0; i < count; i++) {
  const script = Array.from({length}, next)
  const native = JSON.parse(execFileSync(binary, ['--trace', ...script], {timeout: 15000}))
  const browser = replay(script)
  assert.equal(native.length, length + 1, 'incomplete trace')
  assert.equal(browser.length, native.length)
  for (let j = 0; j < native.length; j++) {
    try {
      assert.deepEqual(browser[j], native[j])
    } catch (error) {
      console.error('Replay with', binary, '--trace', ...script.slice(0, j))
      throw error
    }
    if (!native[j].accepted) rejected++
  }
  for (const test of invariants(native)) {
    assert.ok(test.ok, test.label + ' failed after ' + script.slice(0, test.index).join(' '))
  }
  if (native.at(-1).jobs.some(job => job.phase === 'dead')) dead++
}
assert.ok(dead > 0 && rejected > 0, 'The corpus needs both dead letters and rejected commands')
console.log(count, 'seeded histories x', length, 'steps, seed', seed)
console.log(count * (length + 1), 'native snapshots matched, including initial states.')
console.log(rejected, 'commands rejected,', dead, 'histories ended with a dead letter.')
