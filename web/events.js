// Describe an observed transition. Only engine.js decides the next state.
;(() => {
  'use strict'
  const { lease, find, retired } = window.Diamondback
  const names = ids => ids.map(id => '#' + id).join(' and ')

  function describe(rows, i) {
    const row = rows[i]
    const prev = rows[i - 1]
    const op = row.command[0]
    const n = Number(row.command.slice(1))
    const ids = []
    const event = (title, text, tone = 'event') => ({ ids, title, text, tone })
    const blocked = (title, text) => event(title, text, 'blocked')
    if (!prev) {
      ids.push(...row.ready)
      return event('Three jobs queued', 'Jobs #101, #102 and #103 are ready. Claim a job to start its three-tick lease.')
    }
    if (op === 'S') {
      ids.push(n)
      const old = retired(rows.slice(0, i), n)
      const job = find(row, n)
      if (row.accepted) return blocked('Unexpected ACK accepted', 'A retired receipt should never finish a job. Inspect the checks below.')
      if (!old) return blocked('No old ACK for #' + n, 'Complete, fail or expire a lease for this job to save its receipt for replay.')
      const receipt = 'This receipt belongs to worker ' + old.worker + ' on attempt ' + old.attempt + '. '
      if (job.phase === 'done') return blocked('Duplicate ACK blocked for #' + n, receipt + 'The job was already complete.')
      const reason = job.phase === 'leased'
        ? 'Only worker ' + job.worker + ' on attempt ' + job.attempt + ' can finish this job.'
        : job.phase === 'dead' ? 'A job in dead letter cannot be completed.' : 'The job is back in the queue without an active lease.'
      return blocked('Stale ACK blocked for #' + n, receipt + reason)
    }
    if (op === 'T' || op === 'E') {
      if (!row.accepted) return blocked('No lease to expire', 'Claim a job first. Expire lease jumps to the earliest active deadline.')
      const expired = prev.jobs.filter(job => job.phase === 'leased' && job.deadline <= row.tick)
      if (!expired.length) {
        const active = prev.jobs.filter(job => job.phase === 'leased')
        const next = Math.min(...active.map(job => job.deadline))
        return event('Clock advanced to tick ' + row.tick, active.length
          ? 'No lease expired. The next deadline is tick ' + next + '.'
          : 'No jobs are leased. Time passes without dispatching a job.')
      }
      ids.push(...expired.map(job => job.id))
      const dead = ids.filter(id => find(row, id).phase === 'dead')
      const ready = ids.filter(id => find(row, id).phase === 'ready')
      const text = []
      if (ready.length) text.push(names(ready) + ' returned to the back of the queue' + (ready.length > 1 ? ' in job ID order.' : '.'))
      if (dead.length) text.push(names(dead) + ' moved to dead letter after three attempts.')
      return event((ids.length === 1 ? 'Lease expired for ' : 'Leases expired for ') + names(ids), text.join(' '), 'hint')
    }
    const online = prev.online[n - 1]
    const job = lease(op === 'C' ? row : prev, n)
    const worker = 'Worker ' + n
    if (job) ids.push(job.id)
    if (!row.accepted) {
      if (op === 'R') return blocked(worker + ' is already online', 'Restoring a running worker has no effect.')
      if (!online) return blocked(worker + ' is offline', 'Restore the worker before sending a command. The queue has not changed.')
      if (op === 'C' && job) return blocked(worker + ' already owns #' + job.id, 'A worker can hold one lease at a time. Complete, fail or expire it first.')
      if (op === 'C') return blocked('No job ready to claim', 'Leased, completed and dead-letter jobs are unavailable. The queue has not changed.')
      return blocked(worker + ' has no lease', 'This command needs an active lease. A receipt stops working at its deadline.')
    }
    if (op === 'K') return event(worker + ' stopped', job
      ? 'Job #' + job.id + ' stays leased until tick ' + job.deadline + '. ' + (job.attempt === 3
        ? 'Expiry sends this final attempt to dead letter.' : 'Expire the lease to return it to the queue.')
      : 'No job was in progress. Restore this worker to let it claim work again.', 'hint')
    if (op === 'R') return event(worker + ' restored', job
      ? 'The original lease for #' + job.id + ' is still valid until tick ' + job.deadline + '.'
      : 'This worker can now claim the next ready job.', 'good')
    if (op === 'C') return event(worker + ' claimed #' + job.id,
      'Attempt ' + job.attempt + ' of 3. Only this worker can complete the job before tick ' + job.deadline + '.')
    if (op === 'A') return event(worker + ' completed #' + job.id,
      row.jobs.every(item => item.phase === 'done')
        ? 'All three jobs are complete. Try replaying a receipt to test duplicate protection.'
        : 'The receipt matched the active lease. The queue keeps the completed job on record.', 'good')
    if (find(row, job.id).phase === 'dead') return event('Job #' + job.id + ' moved to dead letter',
      'Attempt 3 failed. The queue keeps the job for inspection and will never lease it again.', 'hint')
    return event(worker + ' failed #' + job.id,
      'Attempt ' + job.attempt + ' failed. Job #' + job.id + ' is at the back of the queue for another try.', 'hint')
  }
  window.describeQueueEvent = describe
})()
