// A small parcel sorter. All geometry is local. Job coordinates come from
// the displayed snapshot, even when the visitor rewinds to an older event.
;(() => {
  'use strict'
  const { lease } = window.Diamondback
  const svg = document.querySelector('#sorter')
  const mobile = matchMedia('(max-width: 560px)')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const at = (x, y) => 'translate(' + x + ' ' + y + ')'

  function belt(points) {
    return `
    <g fill="none" stroke-linejoin="round">
      <path d="${points}" stroke="#0c121b" stroke-width="54" transform="translate(0 10)"/>
      <path d="${points}" stroke="#35455a" stroke-width="52" transform="translate(0 6)"/>
      <path d="${points}" stroke="#8195ad" stroke-width="52"/>
      <path d="${points}" stroke="#263445" stroke-width="46"/>
      <path d="${points}" stroke="#46576c" stroke-dasharray="10 3" stroke-width="39"/>
      <path d="${points}" stroke="#6d7f95" stroke-dasharray="1 12" stroke-width="39"/>
      <path d="${points}" stroke="#c9d6e4" stroke-dasharray="4 109" stroke-width="49" opacity=".5"/>
    </g>`
  }

  function bench(n, y) {
    return `
      <g id="bay${n}" class="bay bay${n}" transform="${at(mobile.matches ? (n === 1 ? 140 : 420) : 434, y)}">
        <rect class="halo" x="-128" y="-73" width="256" height="148" rx="18"/>
        <path fill="#0a111c" d="M-117 14h235v38l-23 16H-117z"/>
        <path fill="#64778e" d="M-117 11h235v32l-23 15H-117z"/>
        <path fill="#334358" d="M-117 23H94v34h-211z"/>
        <path fill="#192637" d="M94 25l24-13v30L94 57z"/>
        <path stroke="#9aa9b8" stroke-width="2" fill="#54647a" d="M-117 26l25-45h210L95 26z"/>
        <path fill="#2d394a" d="M-106 20l17-31H105L89 20z"/>
        <path fill="url(#caution)" d="M-113 27H90v4h-203z"/>
        <rect x="-109" y="36" width="193" height="18" rx="4" fill="#131d2c"/>
        <g class="robot">
          <path d="M-82 20V1h66v19" fill="#26303e" stroke="#111a25" stroke-width="3"/>
          <path d="M-69 15V-3h41v18z" fill="var(--body)"/>
          <path d="M-65 10h34" stroke="var(--shade)" stroke-width="5"/>
          <path d="M-72-29v-11" stroke="#ced8e2" stroke-width="3.5" stroke-linecap="round"/>
          <circle class="beacon" cx="-72" cy="-42" r="5" fill="var(--light)" stroke="#101a29" stroke-width="2"/>
          <path fill="var(--cap)" stroke="#101823" stroke-width="2" d="M-89-34l10-6H-8l-8 7z"/>
          <path fill="var(--shade)" stroke="#111925" stroke-width="2" stroke-linejoin="round" d="M-23-32l15-7v35L-21 4z"/>
          <rect x="-93" y="-34" width="76" height="40" rx="9" fill="var(--body)" stroke="#111925" stroke-width="2.5"/>
          <rect x="-86" y="-28" width="62" height="28" rx="6" fill="#11202b" stroke="var(--cap)" stroke-width="1.5"/>
          <path fill="#23374a" d="M-81-23h32l-14 19h-18z"/>
          <g class="eyes" fill="var(--light)">
            <rect x="-67" y="-21" width="7" height="14" rx="3.5"/>
            <rect x="-46" y="-21" width="7" height="14" rx="3.5"/>
          </g>
          <g class="cross" stroke="#ff8263" stroke-width="3.4" stroke-linecap="round">
            <path d="M-70-19l10 10m-10 0 10-10M-48-19l10 10m-10 0 10-10"/>
          </g>
          <path stroke="#131b28" stroke-width="4" d="M-98-23v18M-12-22v15"/>
          <rect x="-101" y="-19" width="6" height="12" rx="2" fill="var(--body)"/>
          <rect x="-15" y="-19" width="6" height="12" rx="2" fill="var(--body)"/>
          <path d="M-82 12h18v8h-18zM-44 12h18v8h-18z" fill="var(--body)" stroke="#111925" stroke-width="2"/>
        </g>
        <g class="idle-slot" stroke="var(--body)" fill="none" stroke-width="1.5" opacity=".65">
          <path d="M4 14l14-20h72L75 14z" stroke-dasharray="5 4"/>
          <path d="M30 4h28m-9-5 9 5-13 5"/>
        </g>
        <text x="-106" y="-51" class="station">Worker ${n}</text>
        <text x="102" y="-51" text-anchor="end" class="substation" id="state${n}"></text>
        <text x="-99" y="50" class="timer" id="time${n}"></text>
        <g id="meter${n}">
          ${[0, 1, 2].map(i => '<rect x="' + (10 + 23 * i) + '" y="41" width="19" height="8" rx="2"/>').join('')}
        </g>
      </g>`
  }

  function terminal(phase, title, y) {
    const glyph = phase === 'done' ? 'M-14 30l8 8 17-18' : 'M-11 20l19 18m-19 0 19-18'
    return `<g class="${phase}-bin" transform="${at(772, y)}">
      <text x="-61" y="-54" class="station">${title}</text>
      <path fill="#0a121f" d="M-73-18H72v64L48 63H-73z"/>
      <path fill="#46566b" stroke="#8196af" stroke-width="1.5" d="M-70-14l20-23H69L48-14z"/>
      <path fill="#152433" d="M-57-19l11-12H56L45-19z"/>
      <path fill="#273445" d="M-70-14H48v67H-70z"/>
      <path fill="#364456" d="M48-14l21-23v68L48 53z"/>
      <path fill="#1f2b3c" stroke="#5e7286" d="M-64-7H42v54H-64z"/>
      <path fill="var(--bin)" d="M-70-14H48v7H-70z"/>
      <path fill="var(--bin)" opacity=".62" d="M48-14l21-23v7L48-7z"/>
      <path d="M54-8l10-10M54 0l10-10M54 8 64-2" stroke="#6a798b" stroke-width="2.5"/>
      <rect x="-58" width="94" y="1" height="39" rx="5" fill="#101b26"/>
      <g transform="translate(-21 -8)" stroke="var(--bin)" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="4"><path d="${glyph}"/></g>
      <text id="${phase}Count" x="10" y="30" class="bin-total" text-anchor="middle">0</text>
    </g>`
  }

  // A job travels between a FIFO slot, one exclusive lease, and a terminal bin.
  function parcel(id) {
    return `<g id="parcel${id}" class="parcel">
      <path fill="#0b111c" opacity=".5" d="M-32 1h66l-9 9h-63z"/>
      <path fill="#c07832" stroke="#412c27" stroke-width="2" d="M20-34L32-45v34L20 0z"/>
      <path fill="#ffda91" stroke="#483129" stroke-width="1.5" stroke-linejoin="round" d="M-33-34l12-11h53L20-34z"/>
      <rect x="-33" y="-34" width="53" height="34" rx="1.5" fill="#f0aa54" stroke="#503621" stroke-width="1.6"/>
      <path fill="#b77630" d="M-14-34H0v10h-14z"/>
      <path fill="#ce9146" d="M-14-34l12-11H12L0-34z"/>
      <path d="M-27-39h18m14 0h21" stroke="#a16b38" stroke-width="1"/>
      <path d="M-28-5h8m-8-3h3" stroke="#8a551f" stroke-width="1.5"/>
      <rect x="-28" y="-25" width="43" height="19" rx="2.5" fill="#fff1c8"/>
      <text x="-6.5" y="-10" class="parcel-num" text-anchor="middle">${id}</text>
    </g>`
  }

  const background = `
    <defs>
      <pattern id="floorGrid" width="56" height="28" patternUnits="userSpaceOnUse">
        <path d="M0 14 28 0l28 14-28 14z" fill="none" stroke="#273445" stroke-width="1"/>
        <circle cx="28" cy="0" r="1.8" fill="#4a5969"/>
      </pattern>
      <pattern id="caution" width="12" height="5" patternUnits="userSpaceOnUse" patternTransform="skewX(-35)">
        <path fill="#1d2837" d="M0 0h6v5H0z"/><path fill="#8594a6" d="M6 0h6v5H6z"/>
      </pattern>
    </defs>
    <rect width="100%" height="100%" fill="url(#floorGrid)" opacity=".69"/>
  `

  function desktop() {
    return `
    <g stroke="#536478" stroke-width="1.5" fill="none">
      <path d="M18 30V18h12M18 324v12h12M862 30V18h-12m12 306v12h-12"/>
    </g>
    ${belt('M42 188H206L311 99H765')}
    ${belt('M186 188H206L311 273H765')}
    <path d="M638 101l22 86-22 87" fill="none" stroke="#182434" stroke-width="27" stroke-linejoin="round"/>
    <path d="M638 101l22 86-22 87" fill="none" stroke="#536476" stroke-linecap="round" stroke-width="15"/>
    <path d="M638 101l22 86-22 87" fill="none" stroke="#233140" stroke-dasharray="5 5" stroke-width="12"/>
    <g transform="translate(632 183)">
      <rect x="-30" y="-18" width="85" height="42" rx="7" fill="#162232" stroke="#4a5a6c" stroke-width="2"/>
      <path d="M-13-7l10 10-10 10m20-20L17 3 7 13m20-20L37 3 27 13" fill="none" stroke="#8294a6" stroke-width="4" stroke-linejoin="round"/>
    </g>
    <g fill="none" stroke="#bbc7d4" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M251 137l12 1-2 12M251 219l12 11-12 1M579 90l9 9-9 9m17-18 9 9-9 9M579 264l9 9-9 9m17-18 9 9-9 9"/>
    </g>
    <g class="ready-bin">
      <path fill="#324257" stroke="#76869b" d="M31 156h184v10H31zM31 211h189v13H31z"/>
      <path d="M38 215h10m6 0h10m6 0h10M186 215h10m6 0h10" stroke="#9aabbc" stroke-width="3"/>
      <path fill="#36465a" stroke="#8291a2" d="M30 155h9v64h-9z"/>
      <text x="36" y="121" class="station">Ready</text>
      <g transform="translate(108 105)">
        <rect width="30" height="22" rx="5" fill="#2a394c" stroke="#566982"/>
        <text id="readyCount" x="15" y="16" text-anchor="middle">1</text>
      </g>
      <text x="36" y="259" class="deque" id="queueLabel"></text>
    </g>
    ${terminal('done', 'Done', 103)}
    ${terminal('dead', 'Dead letter', 273)}
    ${bench(1, 91)}
    ${bench(2, 263)}
  `
  }

  function drawer(phase, title, x) {
    const glyph = phase === 'done' ? 'M-99 2l8 8 15-18' : 'M-96-6l15 15m-15 0 15-15'
    return `<g transform="${at(x, 302)}" class="${phase}-bin">
      <path d="M-121-18l9-10H121V21l-10 11H-121z" fill="#394a5f" stroke="#7892ac" stroke-width="1.5"/>
      <path d="M-121-18H111l10-10h-233z" fill="var(--bin)"/>
      <path d="M-121-18H111V32H-121z" fill="#253446"/>
      <path d="M-115-12H104V25H-115z" fill="#101b26"/>
      <path d="${glyph}" fill="none" stroke="var(--bin)" stroke-width="4" stroke-linecap="round"/>
      <text x="-60" y="13" class="station">${title}</text>
      <text id="${phase}Count" x="82" y="14" class="bin-total" text-anchor="middle">0</text>
    </g>`
  }

  // A second layout keeps station labels and targets usable at phone widths.
  function compact() {
    return `
      ${belt('M140 302V130L196 57H364L420 130V302')}
      <path fill="#334257" stroke="#8295aa" stroke-width="1.4" d="M163 22h231v10H163zM163 79h234v11H163z"/>
      <path d="M178 84h10m7 0h10m6 0h10M356 84h10m7 0h10" stroke="#9aabbc" stroke-width="3"/>
      <text x="20" y="59" class="station">Ready</text>
      <g transform="translate(104 35)">
        <rect width="33" height="30" rx="5" fill="#2a394c" stroke="#566982"/>
        <text id="readyCount" x="16" y="22" text-anchor="middle">1</text>
      </g>
      <text x="410" y="58" class="deque" id="queueLabel"></text>
      ${drawer('done', 'Done', 140)}
      ${drawer('dead', 'Dead letter', 420)}
      ${bench(1, 185)}
      ${bench(2, 185)}
    `
  }

  function layout() {
    svg.setAttribute('viewBox', mobile.matches ? '0 0 560 348' : '0 0 880 354')
    svg.innerHTML = background + (mobile.matches ? compact() : desktop()) + [101, 102, 103].map(parcel).join('')
  }
  function position(row, job) {
    if (mobile.matches) {
      if (job.phase === 'leased') return { x: job.worker === 1 ? 185 : 465, y: 197, scale: 1.04 }
      if (job.phase === 'ready') return { x: 349 - 70 * row.ready.indexOf(job.id), y: 69, scale: 1 }
      return { x: job.phase === 'done' ? 140 : 420, y: 302, scale: 0 }
    }
    if (job.phase === 'leased') return { x: 479, y: job.worker === 1 ? 103 : 275, scale: 1.04 }
    if (job.phase === 'ready') return { x: 188 - 57 * row.ready.indexOf(job.id), y: 196, scale: .85 }
    return { x: 768, y: job.phase === 'done' ? 88 : 258, scale: 0 }
  }

  const coords = loc => 'translate(' + loc.x + 'px, ' + loc.y + 'px) scale(' + loc.scale + ')'
  function animate(box, before, after) {
    const start = coords(before)
    const finish = coords(after)
    for (const animation of box.getAnimations()) animation.cancel()
    if (start === finish || reduced.matches) return
    const fromBay = before.x === 479
    const toBay = after.x === 479
    const frames = [{ transform: start }]
    if (!mobile.matches && (fromBay || toBay)) {
      const bay = fromBay ? before : after
      const bin = fromBay ? after : before
      const middle = { x: bin.x < 300 ? 316 : 647, y: bay.y, scale: .92 }
      frames.push({ transform: coords(middle) })
    }
    frames.push({ transform: finish })
    box.animate(frames, { duration: 420, easing: 'cubic-bezier(.22,.61,.36,1)' })
  }

  let prior = null
  let selectedWorker = 1
  layout()
  mobile.addEventListener('change', () => {
    layout()
    if (prior) render(prior, selectedWorker, false)
  })
  const node = id => document.getElementById(id)
  function render(row, selected, step) {
    const counts = { leased: 0, done: 0, ready: 0, dead: 0 }
    for (const job of row.jobs) {
      counts[job.phase]++
      const box = node('parcel' + job.id)
      const loc = position(row, job)
      box.setAttribute('transform', at(loc.x, loc.y) + ' scale(' + loc.scale + ')')
      if (prior && prior !== row && step && typeof box.animate === 'function') {
        const last = prior.jobs.find(j => j.id === job.id)
        animate(box, position(prior, last), loc)
      } else if (!step && box.getAnimations) {
        for (const animation of box.getAnimations()) animation.cancel()
      }
    }
    const previous = prior
    prior = row
    selectedWorker = selected
    for (const phase of ['ready', 'done', 'dead']) node(phase + 'Count').textContent = counts[phase]
    node('queueLabel').textContent = row.ready.length ? 'Next #' + row.ready[0] + (mobile.matches ? '' : ' →') : 'Queue empty'
    for (const worker of [1, 2]) {
      const active = lease(row, worker)
      const online = row.online[worker - 1]
      const left = active ? active.deadline - row.tick : 0
      const bay = node('bay' + worker)
      if (step && previous && previous.online[worker - 1] !== online && !reduced.matches) {
        const robot = bay.querySelector('.robot')
        const movement = online ? ['translateY(4px)', 'translateY(-4px)', 'none']
          : ['translateX(-5px)', 'translateX(4px)', 'translateX(-2px)', 'none']
        robot.animate?.({ transform: movement }, { duration: 285, easing: 'ease-out' })
      }
      bay.classList.toggle('off', !online)
      bay.classList.toggle('selected', worker === selected)
      node('state' + worker).textContent = !online ? 'Offline' : active ? 'Leased' : 'Idle'
      node('time' + worker).textContent = active ? left + (left === 1 ? ' tick' : ' ticks') + (mobile.matches ? '' : ' left') : 'No lease'
      for (const [i, bar] of Array.from(node('meter' + worker).children).entries()) {
        bar.setAttribute('fill', left > i ? 'var(--light)' : '#41546c')
      }
    }
    return counts
  }
  window.DiamondbackFloor = { render }
})()
