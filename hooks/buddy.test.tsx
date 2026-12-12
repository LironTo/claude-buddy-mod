import { expect, mock, test } from 'claude-code/testing'

const BAND = {
  plugin: 'ascii-buddy',
  component: 'AbovePrompt',
  surface: 'terminal',
  props: { hasSurvey: false, isWorking: true, maxRows: 10, bodyColumns: 80 },
} as const

const CALLS = [
  [{ tool: 'Read', file_path: '/a/b.ts' }, /reading/],
  [{ tool: 'Edit', file_path: '/a/b.ts', old_string: 'a', new_string: 'b' }, /coding/],
  [{ tool: 'Grep', pattern: 'foo' }, /searching/],
  [{ tool: 'Bash', command: 'ls' }, /running a command/],
  [{ tool: 'Bash', command: 'git status' }, /git things/],
  [{ tool: 'Bash', command: 'npm test' }, /running tests/],
  [{ tool: 'WebSearch', query: 'waves' }, /surfing/],
  [{ tool: 'Agent', description: 'x', prompt: 'y' }, /minions/],
] as const

test('the band draws every tool mood, across its frames', async ($, on) => {
  let tick = 0
  let release = () => {}
  let reached = () => {}

  on('command.register', () => ({ value: { command: 'buddy' } }))
  // The timer never fires: the test sets the tick itself
  on('clock.every', () => new Promise<never>(() => {}))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  // The engine's tick, played by the test
  on('state.get', ($, e, next) =>
    e.plugin === 'ascii-buddy' && e.key === 'frame' ? { value: { value: tick, version: 1 } } : next(e),
  )
  // Each call stays open until the test releases it, so the band shows its mood
  on('tool.call', async () => {
    reached()
    await new Promise<void>(r => (release = r))
    return { result: {} }
  })

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  for (const [call, title] of CALLS) {
    const isReached = new Promise<void>(r => (reached = r))
    const running = $.tool.call(call as never)
    await isReached
    for (tick = 0; tick < 60; tick += 7) {
      const ui = await $.ui.mount(BAND as never)
      expect((await ui.find({ type: 'Text', text: title }))?.text).toMatch(title)
      await ui.unmount()
    }
    release()
    await running
  }
})


// A session on `now`, the band drawn at `tick` with `maxRows` rows to fill
const drawAt = async ($: never, on: never, now: number, tick: number, maxRows: number) => {
  const t$ = $ as Parameters<Parameters<typeof test>[1]>[0]
  const tOn = on as Parameters<Parameters<typeof test>[1]>[1]
  mock.clock(tOn, { now })
  tOn('command.register', () => ({ value: { command: 'buddy' } }))
  tOn('session.start', (_, e) => ({ cwd: e.cwd }))
  tOn('state.get', ($, e, next) =>
    e.plugin === 'ascii-buddy' && e.key === 'frame' ? { value: { value: tick, version: 1 } } : next(e),
  )
  await t$.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  return t$.ui.mount({ ...BAND, props: { ...BAND.props, maxRows } } as never)
}

test('in December Clawd naps in a Santa hat beside a tree, in the snow', async ($, on) => {
  const ui = await drawAt($ as never, on as never, Date.UTC(2026, 11, 20, 12), 0, 10)
  expect(await ui.find({ type: 'Text', text: '▄▄▄▄▄' })).toBeDefined() // the hat
  expect(await ui.find({ type: 'Text', text: '▟█▙' })).toBeDefined() // the tree
  expect(await ui.find({ type: 'Text', text: /white Christmas/ })).toBeDefined()
  await ui.unmount()
})

test('the hat stays on in a band of four rows', async ($, on) => {
  const ui = await drawAt($ as never, on as never, Date.UTC(2027, 0, 3, 12), 0, 4)
  expect(await ui.find({ type: 'Text', text: '▄▄▄▄▄' })).toBeDefined()
  await ui.unmount()
})

test('in July Clawd is his usual self', async ($, on) => {
  const ui = await drawAt($ as never, on as never, Date.UTC(2026, 6, 14, 12), 0, 10)
  expect(await ui.find({ type: 'Text', text: '▄▄▄▄▄' })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: '▟█▙' })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: /next idea/ })).toBeDefined()
  await ui.unmount()
})
