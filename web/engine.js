// Deterministic browser model of the Diamondback simulator's three-job protocol.
// Snapshots contain only the native trace fields. Explanations are derived later.
;(function (root, build) {
  'use strict'
  const api = build()
  if (typeof module === 'object' && module.exports) module.exports = api
  else root.Diamondback = api
})(globalThis, function () {
  'use strict'
  const ids = Object.freeze([101, 102, 103])
  const scenarios = Object.freeze({
    crash: 'C1 C2 K1 A2 E C2 A2 C2 S101 A2',
    retry: 'C1 F1 C1 A1 C1 A1 C1 F1 C2 F2 S101',
    expiry: 'C1 T T T A1 C2 C1 E S101',
    clean: 'C1 C2 A1 A2 C1 A1'
  })
  const commands = Object.freeze(Object.fromEntries(Object.entries(scenarios).map(
    ([name, line]) => [name, Object.freeze(line.split(' '))]
  )))
  const validCommand = command => typeof command === 'string' && /^(?:[CKRAF][12]|[TE]|S10[123])$/.test(command)
  const same = (a, b) => {
    if (Object.is(a, b)) return true
    if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false
    const keys = Object.keys(a)
    return keys.length === Object.keys(b).length && keys.every(k => Object.hasOwn(b, k) && same(a[k], b[k]))
  }
  const clone = row => ({
    command: row.command, accepted: row.accepted, tick: row.tick,
    online: [...row.online], ready: [...row.ready], jobs: row.jobs.map(job => ({ ...job }))
  })
  const find = (row, id) => row.jobs.find(job => job.id === id)
  const lease = (row, worker) => row.jobs.find(job => job.phase === 'leased' && job.worker === worker)
  const initial = () => ({
    command: '', accepted: true, tick: 0,
    online: [true, true], ready: [...ids],
    jobs: ids.map(id => ({ id, phase: 'ready', attempt: 0, worker: 0, deadline: 0 }))
  })

  function replay(list) {
    if (!Array.isArray(list)) throw new TypeError('Expected an array of command strings')
    const row = initial()
    const saved = new Map()
    const frames = [clone(row)]
    function release(job, complete) {
      saved.set(job.id, { ...job })
      job.phase = complete ? 'done' : job.attempt >= 3 ? 'dead' : 'ready'
      job.worker = job.deadline = 0
      if (job.phase === 'ready') row.ready.push(job.id)
    }
    function acknowledge(token) {
      if (!token) return false
      const job = find(row, token.id)
      if (job.phase !== 'leased' || job.attempt !== token.attempt ||
          job.worker !== token.worker || job.deadline !== token.deadline ||
          row.tick >= token.deadline) return false
      release(job, true)
      return true
    }
    function apply(command) {
      const op = command[0]
      const n = Number(command.slice(1))
      if (op === 'S') return acknowledge(saved.get(n))
      if (op === 'T' || op === 'E') {
        const active = row.jobs.filter(job => job.phase === 'leased')
        if (op === 'E' && !active.length) return false
        const next = op === 'T' ? row.tick + 1 : Math.min(...active.map(job => job.deadline))
        if (next > 0xffffffff) return false
        row.tick = next
        for (const job of active) if (job.deadline <= row.tick) release(job, false)
        return true
      }
      if (op === 'R' || op === 'K') {
        const online = op === 'R'
        if (row.online[n - 1] === online) return false
        row.online[n - 1] = online
        return true
      }
      if (!row.online[n - 1]) return false
      const current = lease(row, n)
      if (op === 'C') {
        if (current || !row.ready.length || row.tick > 0xffffffff - 3) return false
        const job = find(row, row.ready.shift())
        job.phase = 'leased'
        job.attempt++
        job.worker = n
        job.deadline = row.tick + 3
        return true
      }
      if (!current) return false
      if (op === 'A') return acknowledge(current)
      release(current, false)
      return true
    }
    for (const command of list) {
      if (!validCommand(command)) throw new TypeError('Invalid Diamondback command')
      row.command = command
      row.accepted = apply(command)
      frames.push(clone(row))
    }
    return frames
  }

  // Return the most recently retired token for a job, as a copy.
  function retired(rows, id) {
    for (let i = rows.length - 1; i > 0; i--) {
      const before = find(rows[i - 1], id)
      if (before.phase === 'leased' && find(rows[i], id).phase !== 'leased') return { ...before }
    }
    return null
  }

  function evidence(rows, traces) {
    // Compare each shared prefix before a later command can rule it out.
    const recorded = name => Array.isArray(traces?.[name])
    let candidates = Object.keys(commands)
    for (const [index, row] of rows.entries()) {
      if (index) candidates = candidates.filter(name => commands[name][index - 1] === row.command)
      if (!candidates.length) return { kind: 'custom' }
      for (const name of candidates) {
        if (!recorded(name)) continue
        const records = traces[name]
        if (!same(row, records[index])) return { kind: 'mismatch', name, index }
        if (index === commands[name].length && records.length > index + 1) {
          return { kind: 'mismatch', name, index: index + 1 }
        }
      }
    }
    const names = candidates.filter(recorded)
    return names.length ? { kind: 'matched', names, count: rows.length } : { kind: 'unavailable' }
  }

  // Derive the expected command outcome and dispatch order from the prior
  // snapshot alone. A membership check would miss a retry cutting the line.
  function accounting(row, prev) {
    if (!prev) return same(row, initial())
    if (!validCommand(row.command)) return false
    const op = row.command[0]
    const worker = Number(row.command.slice(1))
    const online = prev.online[worker - 1]
    const active = prev.jobs.filter(job => job.phase === 'leased')
    const busy = active.some(job => job.worker === worker)
    const allowed = {
      C: online && !busy && prev.ready.length > 0 && prev.tick <= 0xffffffff - 3,
      A: online && busy, F: online && busy,
      K: online, R: !online,
      T: prev.tick < 0xffffffff, E: active.length > 0, S: false
    }
    if (row.accepted !== allowed[op]) return false
    if (!row.accepted) return true // The ACK check verifies preservation on rejection.

    const tick = op === 'E' ? Math.min(...active.map(job => job.deadline))
      : op === 'T' ? prev.tick + 1 : prev.tick
    const workers = [...prev.online]
    if (op === 'K' || op === 'R') workers[worker - 1] = op === 'R'
    if (row.tick !== tick || !same(row.online, workers)) return false

    const ready = prev.ready.slice(op === 'C' ? 1 : 0)
    // Active jobs retain the job table's ascending ID order on a tie.
    for (const job of active) {
      const failed = op === 'F' && job.worker === worker
      if ((failed || job.deadline <= tick) && job.attempt < 3) ready.push(job.id)
    }
    return same(row.ready, ready) && same(row.jobs.map(job => job.id), ids) &&
      row.jobs.every(job => ['ready', 'leased', 'dead', 'done'].includes(job.phase) &&
        (job.phase === 'ready') === ready.includes(job.id))
  }

  // Each predicate examines the saved history. Passing these runtime checks
  // says nothing about unobserved inputs or external effects of a job.
  function invariants(rows) {
    if (!Array.isArray(rows) || !rows.length) throw new TypeError('Expected at least the initial snapshot')
    const tests = [
      ['accounting', 'Job accounting', 'Each job appears once. Command outcomes agree with the clock, worker availability and FIFO order. Retries join the tail.', accounting],
      ['leases', 'Exclusive leases', 'No worker owns two jobs. A lease keeps its worker, attempt and deadline until release, even if the worker stops.', (row, prev) => {
        const active = new Set()
        return row.jobs.every(job => {
          if (job.phase !== 'leased') return job.worker === 0 && job.deadline === 0
          if (![1, 2].includes(job.worker) || active.has(job.worker) ||
            !(job.deadline > row.tick && job.deadline <= row.tick + 3)) return false
          active.add(job.worker)
          const old = prev && find(prev, job.id)
          if (old?.phase === 'leased') return same(job, old)
          return old?.phase === 'ready' && row.accepted && row.command === 'C' + job.worker && prev.online[job.worker - 1]
        })
      }],
      ['retries', 'Attempt limit', 'Only a new claim increments the attempt. A job can be leased at most three times.', (row, prev) =>
        row.jobs.every(job => {
          const fresh = row.accepted && row.command[0] === 'C' && job.worker === Number(row.command[1])
          const old = prev && find(prev, job.id)
          return Number.isInteger(job.attempt) && job.attempt >= (job.phase === 'ready' ? 0 : 1) &&
            job.attempt <= 3 && job.attempt === (old?.attempt || 0) + Number(fresh) &&
            (!fresh || (old?.phase === 'ready' && job.deadline === row.tick + 3 && prev.ready[0] === job.id))
        })],
      ['acks', 'Stale ACK protection', 'A retired token cannot finish a job. Only an online owner with a current lease can acknowledge it. Rejections leave the queue intact.', (row, prev) => {
        if (!prev) return true
        if (!row.accepted) return same({ ...row, command: prev.command, accepted: prev.accepted }, prev)
        if (row.command[0] === 'S') return false
        const completed = row.jobs.filter(job => job.phase === 'done' && find(prev, job.id)?.phase !== 'done')
        if (row.command[0] !== 'A') return completed.length === 0
        const owner = Number(row.command[1])
        return completed.length === 1 && prev.online[owner - 1] && lease(prev, owner)?.id === completed[0].id
      }],
      ['terminal', 'Dead-letter routing', 'A third failed or expired lease moves to dead letter. Completed and dead-letter jobs stay in their terminal state.', (row, prev) =>
        row.jobs.every(job => {
          const old = prev && find(prev, job.id)
          if (!old) return job.phase === 'ready'
          if (['done', 'dead'].includes(old.phase)) return same(job, old)
          const failed = old.phase === 'leased' && row.accepted &&
            (row.command === 'F' + old.worker || row.tick >= old.deadline)
          if (failed) return job.phase === (old.attempt === 3 ? 'dead' : 'ready')
          return job.phase !== 'dead' && !(old.phase === 'leased' && job.phase === 'ready')
        })]
    ]
    return tests.map(([id, label, detail, predicate]) => {
      const index = rows.findIndex((row, i) => !predicate(row, rows[i - 1]))
      return { id, label, detail, ok: index < 0, index }
    })
  }
  return { scenarios: commands, replay, invariants, evidence, find, lease, retired, validCommand }
})
