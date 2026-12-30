;(() => {
  'use strict'
  const { scenarios, validCommand, replay, invariants, evidence, lease, find, retired } = window.Diamondback
  const $ = id => document.getElementById(id)
  const element = (tag, className, text) => {
    const node = document.createElement(tag)
    if (className) node.className = className
    if (text != null) node.textContent = text
    return node
  }
  const icon = id => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    const use = document.createElementNS(svg.namespaceURI, 'use')
    use.setAttribute('href', '#' + id)
    svg.setAttribute('aria-hidden', true)
    svg.append(use)
    return svg
  }
  const pad = value => String(value).padStart(2, '0')
  const phaseNames = { ready: 'Ready', leased: 'Leased', done: 'Done', dead: 'Dead letter' }
  const max = 100
  const invites = {
    crash: ['Kill worker 1 mid-job.', 'Job #101 has three ticks left on its lease. Stop its worker or press Play to see what happens.'],
    expiry: ['Race the deadline.', 'Press Play to send a completion at the exact tick its lease expires.'],
    retry: ['Make the same job fail three times.', 'Press Play to see how the retry limit prevents an endless loop.'],
    clean: ['Watch a clean run.', 'Press Play to see both workers finish the batch. You can interrupt the run with any control.']
  }

  let scenario = 'crash'
  let original = 'crash'
  let script = []
  let rows = []
  let events = []
  let index = 0
  let target = 1
  let filter = 0
  let interval
  let invite = false
  let comparison
  let checks

  function hash() {
    return '#' + (scenario === 'custom' ? 'custom/' + script.join('-') : scenario) + '/' + index
  }

  function loadHash() {
    const parts = location.hash.slice(1).split('/')
    if (parts.length === 2 && Object.hasOwn(scenarios, parts[0]) && /^\d{1,3}$/.test(parts[1])) {
      const pos = Number(parts[1])
      if (pos <= scenarios[parts[0]].length) return start(parts[0], pos)
    }
    if (parts[0] === 'custom' && parts.length === 3 && parts[1].length <= max * 5 && /^\d{1,3}$/.test(parts[2])) {
      const list = parts[1].split('-')
      const pos = Number(parts[2])
      if (list.length <= max && list.every(validCommand) && pos <= list.length) return start('custom', pos, list)
    }
    if (parts[0] !== 'controls' || !rows.length) start('crash')
  }

  function prepare(list) {
    script = list
    rows = replay(script)
    events = rows.map((_, i) => window.describeQueueEvent(rows, i))
  }

  function selectEvent(pos) {
    index = pos
    const command = rows[index].command
    if (command[0] === 'S') $('stale-job').value = command.slice(1)
  }

  function start(name, pos = name === 'crash' ? 2 : 0, list = scenarios[name]) {
    // Fragment navigation can replace the replay while its dialog is open.
    if ($('modal').open) $('modal').close()
    pause()
    original = name === 'custom' ? 'crash' : name
    scenario = name
    target = 1
    filter = 0
    $('stale-job').value = '101'
    prepare(list)
    selectEvent(pos)
    invite = name !== 'custom' && pos === (name === 'crash' ? 2 : 0)
    render(false)
  }

  function transport() {
    const playing = Boolean(interval)
    const end = index === script.length
    $('running').textContent = playing ? 'Playing' : end && scenario === 'custom' ? 'Free play' : end ? 'Finished' : 'Paused'
    $('running').parentElement.classList.toggle('active', playing)
    $('play').querySelector('use').setAttribute('href', playing ? '#pause-icon' : '#play-icon')
    $('play').querySelector('span').textContent = playing ? 'Pause' : end ? 'Replay' : 'Play'
    $('step').disabled = end
    $('back').disabled = !index
    $('progress').textContent = 'Event ' + index + ' / ' + script.length
    $('position').setAttribute('aria-valuetext', 'Event ' + index + ' of ' + script.length)
    $('position').max = script.length
    $('position').value = index
    $('position').style.setProperty('--position', index * 100 / script.length + '%')
    $('scenario').value = scenario
  }

  function pause() {
    clearInterval(interval)
    interval = null
  }

  function seek(pos, autoplay = false) {
    if (!autoplay || pos === script.length) pause()
    const animate = Math.abs(pos - index) === 1
    if (pos !== index) selectEvent(pos)
    invite = false
    render(animate)
  }

  function dispatch(command) {
    pause()
    if (index === max) {
      transport()
      message('Replay full', 'Rewind to an earlier event or reset to record another command. A replay holds up to ' + max + ' events.', 'hint')
      return
    }
    if (command !== script[index]) {
      // Keep the past and replace the unplayed suffix with the visitor's choice.
      scenario = 'custom'
      prepare([...script.slice(0, index), command])
    }
    seek(index + 1)
  }

  function renderWorker(row) {
    const job = lease(row, target)
    const online = row.online[target - 1]
    $('task').textContent = (online ? job ? 'Leased' : 'Online' : 'Offline') + (job ? ' · #' + job.id : ' · No job')
    $('attempt').textContent = job ? 'Attempt ' + job.attempt + ' of 3' : ''
    $('power').classList.toggle('restore', !online)
    $('power').querySelector('span').textContent = online ? 'Kill worker' : 'Restore worker'
    for (const n of [1, 2]) {
      $('worker-' + n).classList.toggle('off', !row.online[n - 1])
      $('worker-' + n).setAttribute('aria-pressed', n === target)
      $('bay-select-' + n).setAttribute('aria-pressed', n === target)
    }
  }

  function renderToken() {
    const id = Number($('stale-job').value)
    const receipt = retired(rows.slice(0, index + 1), id)
    $('token').textContent = receipt
      ? 'Saved receipt · Worker ' + receipt.worker + ' · Attempt ' + receipt.attempt
      : 'Finish, fail or expire #' + id + ' to save its receipt.'
  }

  function renderHistory() {
    const active = document.activeElement.dataset.event
    for (const button of document.querySelectorAll('[data-job]')) {
      button.setAttribute('aria-pressed', filter === Number(button.dataset.job))
    }
    $('job-detail').hidden = !filter
    if (filter) {
      const job = find(rows[index], filter)
      const location = job.phase === 'ready'
        ? 'Ready · Position ' + (rows[index].ready.indexOf(filter) + 1)
        : job.worker ? 'Worker ' + job.worker + ' · Expires at tick ' + job.deadline : phaseNames[job.phase]
      $('job-detail').textContent = '#' + job.id + ' · ' + location + ' · ' + job.attempt + ' of 3 attempts used'
    }
    const log = $('log')
    const fragment = document.createDocumentFragment()
    let focus
    for (let i = index; i >= 0; i--) {
      const row = rows[i]
      const event = events[i]
      if (filter && !event.ids.includes(filter)) continue
      const item = element('li')
      const button = element('button', 'event')
      button.dataset.event = i
      if (index === i) button.setAttribute('aria-current', true)
      if (active === String(i)) focus = button
      const tick = element('span', 'time', pad(row.tick))
      tick.prepend(element('span', 'sr', 'Tick'), icon('clock'))
      const status = !i ? 'Start' : row.accepted ? 'OK' : 'Blocked'
      button.title = 'Go to event ' + i + (i ? ' · ' + row.command : '')
      button.append(element('span', 'sr', 'Event'), element('span', 'index', pad(i)), tick, element('span', 'record', event.title),
        element('span', 'outcome ' + status.toLowerCase(), status))
      button.onclick = () => seek(i)
      item.append(button)
      fragment.append(item)
    }
    log.replaceChildren(fragment)
    log.parentElement.scrollTop = 0
    if (focus) focus.focus({ preventScroll: true })
  }

  function renderChecks() {
    for (const check of checks) {
      let block = $('check-' + check.id)
      if (!block) {
        block = element('details')
        block.id = 'check-' + check.id
        block.append(element('summary'), element('p'))
        $('checks').append(block)
      }
      const summary = block.firstChild
      summary.className = 'check-row' + (check.ok ? '' : ' error')
      summary.replaceChildren(icon(check.ok ? 'circle-check' : 'warning'), check.label,
        element('span', 'sr', check.ok ? 'Passed' : 'Failed'), icon('expand'))
      block.lastChild.textContent = (check.ok ? '' : 'Failed at event ' + check.index + '. ') + check.detail
    }
    const passed = checks.filter(check => check.ok).length
    $('check-total').textContent = passed + '/' + checks.length + ' passed'
    $('check-total').classList.toggle('error', passed < checks.length)
  }

  function message(title, text, tone) {
    $('current').dataset.tone = tone
    $('headline').textContent = title
    $('reason').textContent = text
    const glyph = { blocked: 'shield', good: 'circle-check', hint: 'info', event: 'forward', alert: 'warning' }[tone]
    $('current').querySelector('use').setAttribute('href', '#' + glyph)
  }

  function render(animate) {
    const row = rows[index]
    const prefix = rows.slice(0, index + 1)
    comparison = evidence(prefix, globalThis.QUEUE_TRACES)
    checks = invariants(prefix)
    const event = events[index]
    const counts = window.DiamondbackFloor.render(row, target, animate)
    $('tick').textContent = pad(row.tick)
    $('score').replaceChildren(...Object.entries(phaseNames).map(([phase, title]) => {
      const span = element('span')
      span.append(element('i', phase), title, element('b', null, counts[phase]))
      return span
    }))
    $('summary').textContent = 'Ready order ' + (row.ready.join(', ') || 'empty') + '. ' +
      row.online.map((online, i) => 'Worker ' + (i + 1) + (online ? ' online.' : ' offline.')).join(' ') + ' ' +
      row.jobs.map(j => 'Job ' + j.id + ' ' + phaseNames[j.phase] + (j.worker
        ? ' by worker ' + j.worker + ' until tick ' + j.deadline : '') + '.').join(' ')
    renderWorker(row)
    renderToken()
    renderHistory()
    renderChecks()
    const failure = checks.find(check => !check.ok)
    if (comparison.kind === 'mismatch') {
      pause()
      message('Native trace mismatch', 'Event ' + comparison.index + ' differs from the recorded ' + comparison.name +
        ' run. Playback paused. Open trace details for the comparison.', 'alert')
    } else if (failure) {
      pause()
      message('Check failed at event ' + failure.index, failure.label + '. ' + failure.detail, 'alert')
    } else if (invite) message(...invites[scenario], 'hint')
    else message(event.title, event.text, event.tone)
    $('evidence').className = comparison.kind
    $('evidence').querySelector('span').textContent = {
      custom: 'Free play · No native comparison',
      unavailable: 'Native trace unavailable',
      matched: 'Native trace matched',
      mismatch: 'Native trace mismatch · Trace details'
    }[comparison.kind]
    transport()
    // File URLs may have restricted history access. Export still works offline.
    try { history.replaceState(null, '', hash()) } catch {}
  }

  $('play').onclick = () => {
    if (interval) {
      pause()
      transport()
      return
    }
    interval = setInterval(() => seek(index + 1, true), 1800)
    seek(index === script.length ? 0 : index + 1, true)
  }
  $('step').onclick = () => seek(index + 1)
  $('back').onclick = () => seek(index - 1)
  $('reset').onclick = () => start(original)
  $('scenario').onchange = event => {
    if (Object.hasOwn(scenarios, event.target.value)) start(event.target.value)
  }
  $('position').onpointerdown = () => { pause(); transport() }
  $('position').oninput = event => seek(Number(event.target.value))
  for (const n of [1, 2]) {
    $('worker-' + n).onclick = $('bay-select-' + n).onclick = () => {
      pause()
      target = n
      if (scenario === 'crash' && invite && n === 2) invite = false
      render(false)
    }
  }
  for (const [id, op] of Object.entries({ claim: 'C', ack: 'A', fail: 'F' })) {
    $(id).onclick = () => dispatch(op + target)
  }
  $('power').onclick = () => dispatch((rows[index].online[target - 1] ? 'K' : 'R') + target)
  $('advance').onclick = () => dispatch('T')
  $('expire').onclick = () => dispatch('E')
  $('stale-job').onchange = () => { pause(); transport(); renderToken() }
  $('stale').onclick = () => dispatch('S' + $('stale-job').value)
  for (const button of document.querySelectorAll('[data-job]')) {
    button.onclick = () => { filter = Number(button.dataset.job); renderHistory() }
  }
  window.addEventListener('hashchange', loadHash)

  const heading = text => element('h3', null, text)
  const paragraph = text => element('p', null, text)
  function modal(title, ...content) {
    pause()
    transport()
    $('title').textContent = title
    $('modal-body').replaceChildren(...content)
    $('modal').showModal()
    $('modal').scrollTop = 0
  }
  function explainTrace() {
    const { kind, names, count, name, index: at } = comparison
    if (kind === 'matched') return [
      paragraph('The browser agrees with the recorded native simulator on all ' + count +
        (count === 1 ? ' snapshot' : ' snapshots') + ' through event ' + index +
        '. Matching scenarios include ' + names.join(', ') + '.'),
      paragraph('Every field is compared, including command outcome, tick, worker availability, ready order and all job records.')
    ]
    if (kind === 'unavailable') return [paragraph('The native recording for this sequence is missing. Only the browser checks are available.')]
    if (kind === 'custom') return [
      paragraph('This command sequence goes beyond the recorded examples. Use Share replay for a command to run with the native simulator.')]
    return [
      paragraph('The first difference in the ' + name + ' recording occurs at event ' + at + '.'),
      heading('Browser simulation'), element('pre', null, JSON.stringify(rows[at]) || 'Missing row'),
      heading('Native recording'), element('pre', null, JSON.stringify(globalThis.QUEUE_TRACES[name][at]) || 'Missing row')
    ]
  }
  const limits = 'These are runtime checks on the displayed history. The browser runs JavaScript and does not run the Rattle verifier. A queue receipt cannot guarantee exactly-once effects in another system.'
  $('evidence').onclick = () => modal('Trace details',
    heading($('evidence').querySelector('span').textContent.split(' · Trace')[0]),
    ...explainTrace(), heading('What the checks cover'), paragraph(limits))
  $('help').onclick = () => modal('How it works',
    heading('Try a worker crash'),
    paragraph('Choose Worker crash and kill worker 1. Complete the job on worker 2, then expire the surviving lease. Can the old worker still finish its job after a retry? Press Play to follow the scenario.'),
    heading('Read the conveyor'),
    paragraph('Workers claim the first ready job. The three lights show ticks remaining on its lease. Only +1 tick and Expire lease move time. Pausing freezes playback. The clock never advances on its own.'),
    heading('Resend an old receipt'),
    paragraph('An acknowledgement (ACK) is a receipt for one attempt. When a lease ends, the demo saves its receipt. Replay it to check whether an old or duplicate ACK can change the queue.'),
    heading('Try your own sequence'),
    paragraph('Step through events or rewind with the slider or history. A different action replaces all following events. Reset restores the scenario. Share replay saves your sequence.'),
    heading('Evidence'), paragraph(limits))
  $('close').onclick = () => $('modal').close()
  $('share-button').onclick = () => {
    const input = element('textarea')
    input.setAttribute('aria-label', 'Replay link')
    input.readOnly = true
    input.rows = 2
    const base = location.protocol === 'file:' ? 'https://machatter1.github.io/rattle-queue/' : location.origin + location.pathname
    input.value = base + hash()
    input.onfocus = () => input.select()
    const copy = element('button', 'ink', 'Copy replay link')
    copy.onclick = async () => {
      try {
        await navigator.clipboard.writeText(input.value)
        copy.textContent = 'Link copied'
      } catch {
        input.focus()
        input.select()
        copy.textContent = 'Select Copy in your browser'
      }
    }
    const save = element('button', null, 'Download JSON')
    save.prepend(icon('down'))
    save.onclick = () => {
      const blob = new Blob([JSON.stringify(rows.slice(0, index + 1)) + '\n'], { type: 'application/json' })
      const link = element('a')
      link.href = URL.createObjectURL(blob)
      link.download = 'diamondback-' + scenario + '-' + index + '.json'
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 10000)
    }
    const buttons = element('div', 'badges')
    buttons.append(copy, save)
    const command = 'bazel-bin/simulator/diamondback --trace ' + script.slice(0, index).join(' ')
    modal('Share replay',
      paragraph('This link opens the full sequence paused at event ' + index + '. It contains only the scenario or commands and the playhead position.'), input, buttons,
      heading('Replay locally'),
      paragraph('Download the browser snapshots through this event, including the starting state.'), ...(index ? [
        paragraph('After building the native simulator, run this command and compare the JSON.'),
        element('pre', null, command)
      ] : [paragraph('Step forward at least once to generate a command for the native simulator.')]))
  }

  loadHash()
})()
