import { expect, test } from 'claude-code/testing'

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
