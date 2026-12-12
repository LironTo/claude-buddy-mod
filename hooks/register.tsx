import { atom, read, update } from 'claude-code'
import type { Register, StateDollar } from 'claude-code'

import type { Activity, Mood } from '../types'

// ---------------------------------------------------------------------------
// State the band draws from
// ---------------------------------------------------------------------------


const activity = atom(
  { plugin: 'ascii-buddy', key: 'activity' } as const,
  { mood: 'sleeping', detail: '' } as Activity,
  { shape: 'activity-1' },
)
const frame = atom({ plugin: 'ascii-buddy', key: 'frame' } as const, 0)
// The tick the current mood began on, so each animation starts from its first frame
const moodStart = atom({ plugin: 'ascii-buddy', key: 'moodStart' } as const, 0)
const isHidden = atom({ plugin: 'ascii-buddy', key: 'isHidden' } as const, false)

const TICK_MS = 100
const FRAME_WRAP = 1_000_000
const DANCE_MS = 15000
const PANIC_MS = 2500
const QUIP_EVERY = 40 // ticks per quip (~4s)
const BLINK_EVERY = 45 // ticks between blinks (~4.5s)
const BLINK_TICKS = 2
const ART_WIDTH = 26
const ORANGE = '#D97757'

// ---------------------------------------------------------------------------
// The holiday season: December 1 to January 6. Clawd wears a Santa hat, snow
// falls around him, a tree keeps him company while he naps, his minions are
// elves and his quips turn festive.
// ---------------------------------------------------------------------------

const RED = '#D42426'
const WHITE = '#F4F4F4'
const GREEN = '#2E9E4F'
const GOLD = '#F2C744'
const BROWN = '#8B5A2B'
const SNOW = '#CFE3FF'

const isHolidaySeason = (ms: number) => {
  const date = new Date(ms)
  return date.getMonth() === 11 || (date.getMonth() === 0 && date.getDate() <= 6)
}

// ---------------------------------------------------------------------------
// Clawd: the sprite, posed per frame
//
//    ▐▛███▜▌      head (the notches are the eyes)
//   ▝▜█████▛▘     body and arms
//     ▘▘ ▝▝       legs
// ---------------------------------------------------------------------------

const HEAD = {
  open: '▐▛███▜▌',
  closed: '▐█████▌',
  left: '▐▛██▜█▌',
  right: '▐█▛██▜▌',
  wide: '▐▀███▀▌',
  happy: '▐▄███▄▌',
} as const

// [left of head, right of head, left of body, right of body]
const ARMS = {
  out: [' ', ' ', '▝', '▘'],
  up: ['▝', '▘', ' ', ' '],
  leftUp: ['▝', ' ', ' ', '▘'],
  rightUp: [' ', '▘', '▝', ' '],
} as const

const LEGS = {
  base: ' ▘▘ ▝▝ ',
  spread: '▘▘   ▝▝',
  walkA: ' ▘▘  ▝▝',
  walkB: '▘▘  ▝▝ ',
} as const

type Pose = {
  eyes: keyof typeof HEAD
  arms: keyof typeof ARMS
  legs: keyof typeof LEGS
  x: number // columns from the left edge
  jump: boolean // Clawd one row higher, `floor` beneath
  top: string // props on the row above Clawd
  side: [string, string, string] // props right of Clawd, per row
  sideIsClawd: boolean // side props drawn in Clawd's orange
  dust: string // drawn left of the legs, in place of the padding
  floor: string // the row beneath a jumping Clawd
  hold: number // ticks this pose stays on screen
}

type Row = { lead: string; art: string; side: string; isSideOrange: boolean }

const pose = (o: Partial<Pose>): Pose => ({
  eyes: 'open',
  arms: 'out',
  legs: 'base',
  x: 1,
  jump: false,
  top: '',
  side: ['', '', ''],
  sideIsClawd: false,
  dust: '',
  floor: '',
  hold: 2,
  ...o,
})

const seq = (n: number, f: (i: number) => Pose): Pose[] => Array.from({ length: n }, (_, i) => f(i))

// `text` with `ch` written at column `col`, padded with spaces
const put = (text: string, col: number, ch: string) =>
  text.padEnd(col).slice(0, col) + ch + text.slice(col + ch.length)

const draw = (p: Pose): Row[] => {
  const arms = ARMS[p.arms]
  const pad = ' '.repeat(p.x)
  const head = `${arms[0]}${HEAD[p.eyes]}${arms[1]}`
  const body = `${arms[2]}▜█████▛${arms[3]}`
  const legs = ` ${LEGS[p.legs]} `
  const row = (lead: string, art: string, side: string): Row => ({
    lead,
    art,
    side,
    isSideOrange: p.sideIsClawd,
  })
  const legLead = p.dust === '' ? pad : p.dust.padStart(p.x).slice(-p.x)

  if (p.jump) {
    return [
      row(pad, head, p.side[0]),
      row(pad, body, p.side[1]),
      row(pad, legs, p.side[2]),
      row('', '', p.floor),
    ]
  }
  return [
    row('', '', p.top),
    row(pad, head, p.side[0]),
    row(pad, body, p.side[1]),
    row(legLead, legs, p.side[2]),
  ]
}

// Two z's drifting up and to the right, half a cycle apart
const Z_PATH: ([row: 'side' | 'top', col: number, ch: string] | null)[] = [
  ['side', 1, 'z'],
  ['side', 2, 'z'],
  ['top', 13, 'Z'],
  ['top', 14, 'Z'],
  ['top', 15, 'z'],
  null,
]

const sleeping = seq(Z_PATH.length, i => {
  let top = ''
  let side = ''
  for (const step of [Z_PATH[i], Z_PATH[(i + 3) % Z_PATH.length]]) {
    if (step === null || step === undefined) continue
    const [where, col, ch] = step
    if (where === 'top') top = put(top, col, ch)
    else side = put(side, col, ch)
  }
  return pose({ eyes: 'closed', top, side: [side, '', ''], hold: 4 })
})

const CODE_SYMBOLS = [';', '{', '}', '</>']
const SCREENS = ['>_ ', '{} ', ';; ', '</>']
const coding = seq(12, i =>
  pose({
    eyes: 'right',
    arms: i % 2 === 0 ? 'leftUp' : 'rightUp',
    top: ' '.repeat(11 + (i % 3)) + CODE_SYMBOLS[Math.floor(i / 3) % 4],
    side: [' ┌───┐', ` │${SCREENS[Math.floor(i / 3) % 4]}│`, ' └───┘'],
  }),
)

const searching = [
  ...seq(7, x => pose({ x, eyes: 'right', legs: x % 2 ? 'walkB' : 'walkA', side: ['', ' -O', ''] })),
  pose({ x: 6, eyes: 'right', side: [' ?', ' -O', ''], hold: 8 }),
  pose({ x: 6, eyes: 'left', side: ['', ' -O', ''], hold: 4 }),
  ...seq(6, i => {
    const x = 5 - i
    return pose({ x, eyes: 'left', legs: x % 2 ? 'walkB' : 'walkA', side: ['', ' -O', ''] })
  }),
  pose({ x: 0, eyes: 'right', side: ['', ' -O', ''], hold: 4 }),
]

const DUST = '~~ ~  '.repeat(3)
const running = seq(6, i =>
  pose({
    x: 4,
    eyes: 'right',
    arms: i % 2 === 0 ? 'leftUp' : 'rightUp',
    legs: i % 2 === 0 ? 'walkA' : 'walkB',
    dust: DUST.slice(i, i + 4),
    side: [i % 3 === 0 ? ' ,' : '', '', ''],
  }),
)

const GIT_TRUNK = ['  *', '  *-', '  *--', '  *--*', '  *--*-', '  *--*--', '  *--*--*']
const GIT_BRANCH = ['      \\', '      \\-', '      \\--', '      \\--*']
const git = [
  ...GIT_TRUNK.map(t => pose({ eyes: 'right', side: [t, '', ''] })),
  ...GIT_BRANCH.map(b => pose({ eyes: 'right', side: [GIT_TRUNK.at(-1)!, b, ''] })),
  pose({ eyes: 'happy', arms: 'up', side: [GIT_TRUNK.at(-1)!, GIT_BRANCH.at(-1)!, ''], hold: 10 }),
]

const delegating = [2, 3, 4, 5, 4, 3].map((o, i) =>
  pose({
    eyes: i === 3 ? 'happy' : 'right',
    arms: i % 2 === 0 ? 'rightUp' : 'out',
    sideIsClawd: true,
    side: ['', `${' '.repeat(o)}▐▛▜▌  ▐▛▜▌`, `${' '.repeat(o + 1)}${i % 2 ? '▝▘    ▝▘' : '▘▝    ▘▝'}`],
    hold: 3,
  }),
)

const WAVE = '~~~~^'.repeat(8)
const surfing = seq(20, i => {
  const x = [1, 2, 3, 2][Math.floor(i / 5) % 4]!
  return pose({
    jump: true,
    x,
    eyes: x === 3 ? 'happy' : 'right',
    arms: x === 3 ? 'up' : 'out',
    floor: ` ${WAVE.slice(i % 5, (i % 5) + 16)}`,
    hold: 1,
  })
})

const CONTROLLER = '  [+ ::]'
const gamedev = [
  pose({ eyes: 'right', side: ['', CONTROLLER, ''], hold: 4 }),
  pose({ eyes: 'wide', arms: 'leftUp', side: ['  pew', CONTROLLER, ''], hold: 3 }),
  ...seq(6, k => pose({ eyes: 'right', arms: 'rightUp', side: [`${' '.repeat(6 + k)}-`, CONTROLLER, ''], hold: 1 })),
  pose({ eyes: 'happy', arms: 'up', side: ['  +1UP', CONTROLLER, ''], hold: 6 }),
]

const panicking = [0, 1, 2, 1, 0, 1, 2, 1].map((x, i) =>
  pose({
    x,
    eyes: 'wide',
    arms: 'up',
    legs: x === 2 ? 'spread' : 'base',
    top: Math.floor(i / 2) % 2 === 0 ? '          !!' : '            ?!',
    hold: 1,
  }),
)

const POSES: Record<Mood, Pose[]> = {
  sleeping,
  brainstorming: [
    pose({ eyes: 'left', hold: 4 }),
    pose({ eyes: 'right', top: '          .', hold: 4 }),
    pose({ eyes: 'left', top: '          . o', hold: 4 }),
    pose({ eyes: 'right', top: '          . o O', hold: 4 }),
    pose({ eyes: 'left', top: '          . o O [ ]', hold: 3 }),
    pose({ eyes: 'wide', arms: 'up', top: '          . o O [*]', side: ['  !', '', ''], hold: 7 }),
  ],
  coding,
  reading: [
    pose({ eyes: 'left', side: ['', ' [=|=]', ''], hold: 4 }),
    pose({ eyes: 'open', side: ['', ' [=|=]', ''], hold: 3 }),
    pose({ eyes: 'right', side: ['', ' [=|=]', ''], hold: 4 }),
    pose({ eyes: 'right', side: ['', ' [=/=]', ''], hold: 1 }),
    pose({ eyes: 'open', side: ['', ' [=-=]', ''], hold: 1 }),
    pose({ eyes: 'left', side: ['', ' [=\\=]', ''], hold: 1 }),
  ],
  searching,
  running,
  testing: [
    pose({ eyes: 'right', side: ['  [ ]', '  [ ]', '  [ ]'], hold: 6 }),
    pose({ eyes: 'right', side: ['  [✓]', '  [ ]', '  [ ]'], hold: 6 }),
    pose({ eyes: 'right', side: ['  [✓]', '  [✓]', '  [ ]'], hold: 6 }),
    pose({ eyes: 'happy', arms: 'up', side: ['  [✓]', '  [✓]', '  [✓]'], hold: 4 }),
    pose({ eyes: 'happy', arms: 'out', side: ['  [✓]', '  [✓]', '  [✓]'], hold: 3 }),
    pose({ eyes: 'happy', arms: 'up', side: ['  [✓]', '  [✓]', '  [✓]'], hold: 5 }),
  ],
  git,
  delegating,
  surfing,
  gamedev,
  asking: [
    pose({ arms: 'rightUp', top: '           ?', hold: 3 }),
    pose({ arms: 'out', top: '            ?', hold: 3 }),
    pose({ arms: 'rightUp', top: '           ?', hold: 3 }),
    pose({ arms: 'out', eyes: 'left', top: '            ?', hold: 3 }),
    pose({ arms: 'rightUp', eyes: 'right', top: '           ??', hold: 5 }),
  ],
  panicking,
  dancing: [
    pose({ x: 1, eyes: 'happy', arms: 'leftUp', legs: 'spread', top: '  ♪' }),
    pose({ x: 1, eyes: 'happy', arms: 'up', top: '   ♪' }),
    pose({ x: 2, eyes: 'happy', arms: 'up', jump: true, side: ['  ♫', '', ''] }),
    pose({ x: 3, eyes: 'happy', arms: 'rightUp', legs: 'spread', top: '            ♪' }),
    pose({ x: 3, eyes: 'happy', arms: 'up', top: '             ♪' }),
    pose({ x: 2, eyes: 'happy', arms: 'up', jump: true, side: ['   ♫', '', ''] }),
  ],
}

// One entry per tick: each pose repeated for its `hold`
const FRAMES = Object.fromEntries(
  Object.entries(POSES).map(([mood, poses]) => [mood, poses.flatMap(p => Array<Pose>(p.hold).fill(p))]),
) as Record<Mood, Pose[]>

const BLINKS = new Set<Pose['eyes']>(['open', 'left', 'right'])

const TITLE: Record<Mood, string> = {
  sleeping: 'napping',
  brainstorming: 'brainstorming',
  coding: 'coding',
  reading: 'reading',
  searching: 'searching',
  running: 'running a command',
  testing: 'running tests',
  git: 'doing git things',
  delegating: 'summoning minions',
  surfing: 'surfing the web',
  gamedev: 'poking Unity',
  asking: 'asking you something',
  panicking: 'panicking',
  dancing: 'dancing',
}

const QUIPS: Record<Mood, string[]> = {
  sleeping: ['waiting for your next idea', 'dreaming of clean diffs', 'zzz... type something...'],
  brainstorming: ['big brain time', 'connecting the dots', 'hmm... hmmm... HMMM', 'thinking very hard'],
  coding: ['semicolons go brrr', 'typing at 10,000 WPM', 'it compiles in my head', 'artisanal hand-crafted code'],
  reading: ['reading the fine print', 'speed-reading the docs', 'so THAT is what it does'],
  searching: ['where did I put that...', 'it is around here somewhere', 'grep grep grep'],
  running: ['gotta go fast', 'shell yeah', 'executing with confidence'],
  testing: ['please be green', 'testing my luck', 'red, green, refactor'],
  git: ['committing to the bit', 'branching out', 'no force pushes, promise'],
  delegating: ['go forth, little agents', 'many hands, light work', 'minions, assemble'],
  surfing: ['catching a wave of results', 'cowabunga', 'the internet is big'],
  gamedev: ['press F to compile', 'tweaking the jelly', 'one more playtest'],
  asking: ['your call, boss', 'need a human here', 'help me choose'],
  panicking: ['THAT was not supposed to happen', 'everything is fine', 'recalculating...'],
  dancing: ['task done! victory dance!', 'ship it!', 'no bugs were harmed', 'nailed it'],
}

const HOLIDAY_QUIPS: Record<Mood, string[]> = {
  sleeping: ['dreaming of a white Christmas', 'waiting up for Santa', 'all is calm, all is bright'],
  brainstorming: ['making a list, checking it twice', 'visions of sugarplums', 'thinking festive thoughts'],
  coding: ['wrapping the code with a bow', 'deck the halls with semicolons', "hand-made in Santa's workshop"],
  reading: ['reading the wish list', 'naughty or nice? checking the docs', "'twas the night before deploy"],
  searching: ['looking for the hidden presents', 'where did the elves put that...', 'following the star'],
  running: ['dashing through the shell', 'on Dasher, on Dancer, on Bash!', 'sleigh-speed execution'],
  testing: ['checking it twice', 'nice list: all green please', 'no coal in these tests'],
  git: ['committing to the holiday spirit', 'branching like a Christmas tree', 'no force pushes on Christmas'],
  delegating: ['elves, to the workshop!', 'many elves, light work', "Santa's little helpers"],
  surfing: ['sleigh-riding the web', 'catching a wave of snow', 'checking the North Pole wiki'],
  gamedev: ['a new toy from the workshop', 'press F to gift-wrap', 'one more playtest before Christmas'],
  asking: ['what do you want for Christmas?', 'your call, Santa', 'naughty or nice? you decide'],
  panicking: ['the reindeer got loose!', 'all is NOT calm', 'Grinch-level bug detected'],
  dancing: ['jingle all the way!', 'ho ho ho, ship it!', 'rocking around the code tree', 'merry commits!'],
}

// ---------------------------------------------------------------------------
// The drawing as cells, so the holiday props can be laid over Clawd in colour
// ---------------------------------------------------------------------------

type Cell = { ch: string; color?: string; bg?: string; isArt?: boolean }
type Line = Cell[]

const cells = (text: string, style: Omit<Cell, 'ch'> = {}): Cell[] => Array.from(text, ch => ({ ch, ...style }))

const toLine = (row: Row, sideColor: string): Line => [
  ...cells(row.lead),
  ...cells(row.art, { color: ORANGE, isArt: true }),
  ...cells(row.side, { color: row.isSideOrange ? sideColor : undefined }),
]

// `line` with `put` written from column `col`, padded with spaces
const stamp = (line: Line, col: number, put: Cell[]): Line => {
  const out = [...line]
  while (out.length < col + put.length) out.push({ ch: ' ' })
  put.forEach((cell, i) => (out[col + i] = cell))
  return out
}

// Sits on the head's five middle columns: red with a white brim, the tip
// flopping right to a white pompom
const HAT: Cell[] = [
  ...cells('▄▄▄▄▄', { color: WHITE, bg: RED }),
  { ch: '▀', color: RED },
  { ch: '●', color: WHITE },
]

// A little tree right of a napping Clawd, its star and baubles twinkling;
// rows from the one above Clawd's head
const TREE_COL = 17
const tree = (tick: number): [row: number, col: number, put: Cell[]][] => {
  const isLit = Math.floor(tick / 5) % 2 === 0
  const bauble = (color: string): Cell => ({ ch: '•', color, bg: GREEN })
  return [
    [0, 2, [{ ch: isLit ? '*' : '+', color: GOLD }]],
    [1, 1, cells('▟█▙', { color: GREEN })],
    [2, 0, [{ ch: '▟', color: GREEN }, bauble(isLit ? RED : GOLD), { ch: '█', color: GREEN }, bauble(isLit ? GOLD : RED), { ch: '▙', color: GREEN }]],
    [3, 2, [{ ch: '█', color: BROWN }]],
  ]
}

// [column, phase, ticks per row]: a light snowfall over the whole drawing
const FLAKES = [
  [0, 0, 5],
  [4, 3, 7],
  [9, 1, 6],
  [13, 4, 5],
  [17, 2, 8],
  [21, 5, 6],
  [24, 1, 7],
] as const

// Flakes fall through the empty cells only: never over Clawd or his props
const snowOn = (lines: Line[], tick: number): Line[] => {
  const out = lines.map(line => [...line])
  for (const [col, phase, speed] of FLAKES) {
    const step = Math.floor(tick / speed) + phase
    const row = step % (out.length + 2)
    const at = col + (Math.floor(step / 2) % 2)
    const line = out[row]
    if (line === undefined || at >= ART_WIDTH - 1) continue
    while (line.length <= at) line.push({ ch: ' ' })
    if (line[at]!.ch === ' ' && line[at]!.isArt !== true) line[at] = { ch: step % 3 === 0 ? '*' : '·', color: SNOW }
  }
  return out
}

// Clawd's drawing as lines: plain, or dressed for the season. `isTall` gives
// the hat a row of its own, so a jumping Clawd keeps it on.
const dress = (p: Pose, tick: number, holiday: { isOn: boolean; isTall: boolean; hasTree: boolean }): Line[] => {
  const { isOn: isHoliday, isTall, hasTree } = holiday
  const rows = draw(p).map(row => toLine(row, isHoliday ? GREEN : ORANGE))
  if (!isHoliday) return rows

  const hatAt = p.x + 2
  let lines: Line[]
  let headRow: number
  if (p.jump) {
    lines = isTall ? [stamp([], hatAt, HAT), ...rows] : rows
    headRow = isTall ? 1 : 0
  } else if (isTall) {
    lines = [rows[0]!, stamp([], hatAt, HAT), ...rows.slice(1)]
    headRow = 2
  } else {
    lines = [stamp(rows[0]!, hatAt, HAT), ...rows.slice(1)]
    headRow = 1
  }

  if (hasTree && !p.jump) {
    for (const [row, col, put] of tree(tick)) {
      const at = headRow - 1 + row
      if (lines[at] !== undefined) lines[at] = stamp(lines[at]!, TREE_COL + col, put)
    }
  }
  return snowOn(lines, tick)
}

// Runs of cells in one style, each a span of text
const spans = (line: Line) => {
  const out: { text: string; color?: string; bg?: string }[] = []
  for (const cell of line) {
    const last = out.at(-1)
    if (last !== undefined && last.color === cell.color && last.bg === cell.bg) last.text += cell.ch
    else out.push({ text: cell.ch, color: cell.color, bg: cell.bg })
  }
  return out
}

// ---------------------------------------------------------------------------
// Which mood a tool call is
// ---------------------------------------------------------------------------

const short = (text: string, max = 48) => {
  const one = text.replace(/\s+/g, ' ').trim()
  return one.length > max ? `${one.slice(0, max - 1)}…` : one
}

const baseName = (path: string) => path.split(/[\\/]/).pop() ?? path

const field = (e: object, name: string): string => {
  const value = (e as Record<string, unknown>)[name]
  return typeof value === 'string' ? value : ''
}

const moodOfTool = (tool: string, e: object): Activity => {
  const file = baseName(field(e, 'file_path') || field(e, 'notebook_path') || field(e, 'path'))

  if (/^mcp__unity/i.test(tool)) {
    if (/Script|Edit/i.test(tool)) return { mood: 'coding', detail: file || 'a Unity script' }
    return { mood: 'gamedev', detail: tool.replace(/^mcp__unity-mcp__Unity_/, '') }
  }

  switch (tool) {
    case 'Edit':
    case 'Write':
    case 'NotebookEdit':
      return { mood: 'coding', detail: file }
    case 'Read':
      return { mood: 'reading', detail: file }
    case 'Grep':
    case 'Glob':
    case 'LSP':
      return { mood: 'searching', detail: short(field(e, 'pattern') || field(e, 'query')) }
    case 'WebSearch':
    case 'WebFetch':
      return { mood: 'surfing', detail: short(field(e, 'query') || field(e, 'url')) }
    case 'Agent':
    case 'Task':
      return { mood: 'delegating', detail: short(field(e, 'description')) }
    case 'AskUserQuestion':
      return { mood: 'asking', detail: '' }
    case 'TodoWrite':
    case 'EnterPlanMode':
    case 'ExitPlanMode':
    case 'Skill':
      return { mood: 'brainstorming', detail: short(field(e, 'skill')) }
    case 'Bash':
    case 'PowerShell': {
      const command = field(e, 'command')
      if (/\b(test|tests|jest|vitest|pytest|mocha|xunit|nunit)\b/i.test(command)) {
        return { mood: 'testing', detail: short(command) }
      }
      if (/^\s*(git|gh)\b/.test(command)) return { mood: 'git', detail: short(command) }
      return { mood: 'running', detail: short(command) }
    }
    default:
      return { mood: 'brainstorming', detail: '' }
  }
}

// ---------------------------------------------------------------------------
// The mod
// ---------------------------------------------------------------------------

// Switch mood; a new mood restarts its animation from the first frame,
// the same mood (Read after Read) carries on where it was
const setMood = async ($: StateDollar, next: Activity) => {
  const was = await read($, activity)
  if (was.mood !== next.mood) {
    const tick = await read($, frame)
    await update($, moodStart, () => tick)
  }
  await update($, activity, () => next)
}

export const register: Register = on => {
  let inFlight = 0
  let token = 0 // bumps on every mood change; stale timers check it
  let isHoliday = false // read from the clock at session start and each turn

  on('session.start', async ($, e, next) => {
    isHoliday = isHolidaySeason(await $.clock.now())

    await $.command.register({
      name: 'buddy',
      description: 'Show or hide the animated ASCII Claude above the prompt',
    })

    $.clock.every(TICK_MS, () => {
      void (async () => {
        if (await read($, isHidden)) return
        await update($, frame, n => (n + 1) % FRAME_WRAP)
      })()
    })

    return next(e)
  })

  on('command.run', { command: 'buddy' }, async $ => {
    const wasHidden = await read($, isHidden)
    await update($, isHidden, () => !wasHidden)
    return { text: wasHidden ? 'Claude buddy is back. (^o^)/' : 'Claude buddy is hiding. (-_-) zzz' }
  })

  on('turn.start', async ($, e, next) => {
    isHoliday = isHolidaySeason(await $.clock.now())
    inFlight = 0
    token += 1
    await setMood($, { mood: 'brainstorming', detail: '' })
    return next(e)
  })

  on('tool.call', async ($, e, next) => {
    const tool = String(e.tool)
    inFlight += 1
    token += 1
    await setMood($, moodOfTool(tool, e))

    const ran = await next(e)
    inFlight = Math.max(0, inFlight - 1)

    const hasFailed = ran.deny === undefined && ran.isError === true
    if (hasFailed) {
      const mine = ++token
      await setMood($, { mood: 'panicking', detail: tool })
      $.clock.after(PANIC_MS, () => {
        if (token !== mine) return
        void setMood($, { mood: 'brainstorming', detail: '' })
      })
    } else if (inFlight === 0) {
      token += 1
      await setMood($, { mood: 'brainstorming', detail: '' })
    }

    return ran
  }).catch(($, e, next) => next(e)) // a buddy never blocks a tool

  on('turn.complete', async ($, e, next) => {
    inFlight = 0
    const mine = ++token
    await setMood($, { mood: 'dancing', detail: '' })
    $.clock.after(DANCE_MS, () => {
      if (token !== mine) return
      void setMood($, { mood: 'sleeping', detail: '' })
    })
    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey || (await read($, isHidden))) return next(e)

    const { Box, Text } = $.ui.resolve(e)
    const now = await read($, activity)
    const global = await read($, frame)
    const tick = global - (await read($, moodStart))
    const local = ((tick % FRAME_WRAP) + FRAME_WRAP) % FRAME_WRAP
    const frames = FRAMES[now.mood]
    const current = frames[local % frames.length] ?? frames[0]!
    const isBlinking = BLINKS.has(current.eyes) && local % BLINK_EVERY >= BLINK_EVERY - BLINK_TICKS
    const isTall = isHoliday && e.props.maxRows >= 5
    const art = dress(isBlinking ? { ...current, eyes: 'closed' } : current, global, {
      isOn: isHoliday,
      isTall,
      hasTree: now.mood === 'sleeping',
    })
    const quips = (isHoliday ? HOLIDAY_QUIPS : QUIPS)[now.mood]
    const quip = quips[Math.floor(local / QUIP_EVERY) % quips.length] ?? ''
    const title = `Claude is ${TITLE[now.mood]}`

    // Not enough room for the full drawing: one line.
    if (e.props.maxRows < 4 || e.props.bodyColumns < 30) {
      return (
        <Text wrap="truncate-end">
          <Text color={ORANGE}>{HEAD.open} </Text>
          <Text bold>{title}</Text>
          {now.detail !== '' && <Text dimColor> · {now.detail}</Text>}
        </Text>
      )
    }

    return (
      <Box flexDirection="row">
        <Box flexDirection="column" width={ART_WIDTH} flexShrink={0}>
          {art.map((line, i) => (
            <Text key={`r${i}`} wrap="truncate-end">
              {line.length === 0
                ? ' '
                : spans(line).map((span, j) => (
                    <Text key={`s${j}`} color={span.color} backgroundColor={span.bg}>
                      {span.text}
                    </Text>
                  ))}
            </Text>
          ))}
        </Box>
        <Box flexDirection="column" flexGrow={1}>
          <Text> </Text>
          {isTall && <Text> </Text>}
          <Text wrap="truncate-end">
            <Text bold color={ORANGE}>{title}</Text>
            {now.detail !== '' && <Text dimColor> · {now.detail}</Text>}
          </Text>
          <Text dimColor italic wrap="truncate-end">
            {quip}
          </Text>
        </Box>
      </Box>
    )
  })
}
