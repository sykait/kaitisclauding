export type KaitWindowView = { name: string; util: number; resetAt: number }

export type KaitAccountView = {
  id: string
  label: string
  hasToken: boolean
  /** ready | full | limited | bad-token | no-token | unknown */
  state: string
  windows: KaitWindowView[]
  freeAt: number
  updatedAt: number
}

export type KaitSettingsView = {
  mode: 'switch' | 'wait' | 'off'
  order: string[]
  threshold: number
  returnToPrimary: boolean
  overdrive: boolean
  theme: boolean
  fire: boolean
  autoContinue: boolean
  continueText: string
}

export type KaitView = {
  settings: KaitSettingsView
  accounts: KaitAccountView[]
  /** the account the last main request went on */
  active: string | null
  /** the account light work goes on in overdrive */
  light: string | null
  pausedUntil: number
  pausedFor: string | null
  lastEvent: string
  lastEventAt: number
  now: number
}

declare module 'claude-code' {
  interface PluginState {
    kait: { view: Shaped<KaitView> }
  }
}
