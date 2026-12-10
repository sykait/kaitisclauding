export type ClaudiaWindowView = { name: string; util: number; resetAt: number }

export type ClaudiaAccountView = {
	id: string
	label: string
	hasToken: boolean
	/** ready | full | limited | bad-token | no-token | unknown */
	state: string
	windows: ClaudiaWindowView[]
	freeAt: number
	updatedAt: number
}

export type ClaudiaSettingsView = {
	mode: 'switch' | 'wait' | 'off'
	order: string[]
	threshold: number
	returnToPrimary: boolean
	overdrive: boolean
	fire: boolean
	autoContinue: boolean
	continueText: string
	lazy: 'off' | 'lite' | 'full' | 'ultra'
	promptEdit: boolean
}

export type ClaudiaProvView = {
	id: string
	format: string
	url: string
	auth: string
	mimic: string
	userAgent: string
	model: string
	smallModel: string
	models: number
	balance: string
	hasKey: boolean
	maxTokens: number
}

export type ClaudiaPage = 'accounts' | 'providers' | 'prompt'

export type ClaudiaView = {
	settings: ClaudiaSettingsView
	accounts: ClaudiaAccountView[]
	/** the account the last main request went on */
	active: string | null
	/** the account light work goes on in overdrive */
	light: string | null
	pausedUntil: number
	pausedFor: string | null
	lastEvent: string
	lastEventAt: number
	now: number
	page: ClaudiaPage
	providers: ClaudiaProvView[]
	/** the provider every model request goes to, null for the Claude accounts */
	activeProv: string | null
	/** the provider the menu edits */
	sel: string | null
	/** the model field the list under it fills */
	slot: 'model' | 'smallModel'
	filter: string
	matches: string[]
	/** bumped to empty the menu's input fields */
	addSeq: number
	dir: string
	promptInfo: string
}

declare module 'claude-code' {
	interface PluginState {
		claudia: { view: Shaped<ClaudiaView> }
	}
}
