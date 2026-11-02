export type Mood =
  | 'sleeping'
  | 'brainstorming'
  | 'coding'
  | 'reading'
  | 'searching'
  | 'running'
  | 'testing'
  | 'git'
  | 'delegating'
  | 'surfing'
  | 'gamedev'
  | 'asking'
  | 'panicking'
  | 'dancing'

export type Activity = { mood: Mood; detail: string }

declare module 'claude-code' {
  interface PluginState {
    'ascii-buddy': {
      activity: Shaped<Activity>
      frame: number
      moodStart: number
      isHidden: boolean
    }
  }
}
