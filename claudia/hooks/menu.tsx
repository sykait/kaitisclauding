import type { EngineInterface,RenderChildren } from 'claude-code'

import type { ClaudiaAccountView,ClaudiaPage,ClaudiaView } from '../types'
import * as L from './logic'
import { C } from './palette'
import { logoRows } from './pixel'
import type { Level } from './prompt'
import { fmtTokens } from './status'

export const MENU_ID = 'claudia'

type TextField = 'url' | 'endpoint' | 'modelsUrl' | 'balanceUrl' | 'balancePath'
type JsonField = 'headers' | 'body' | 'modelMap'

export type MenuActions = {
	page: (p: ClaudiaPage) => () => Promise<void>
	cycleMode: () => Promise<void>
	swapOrder: () => Promise<void>
	cycleThreshold: () => Promise<void>
	toggleReturn: () => Promise<void>
	toggleOverdrive: () => Promise<void>
	toggleFire: () => Promise<void>
	toggleAutoContinue: () => Promise<void>
	setContinueText: (text: string) => Promise<void>
	setToken: (id: string,text: string) => Promise<void>
	reloadTokens: () => Promise<void>
	addProvider: (text: string) => Promise<void>
	nextProvider: () => Promise<void>
	useProvider: () => Promise<void>
	cycleFormat: () => Promise<void>
	cycleAuth: () => Promise<void>
	cycleMimic: () => Promise<void>
	toggleStream: () => Promise<void>
	cycleSystemAs: () => Promise<void>
	setUserAgent: (ua: string) => Promise<void>
	setMaxTokens: (v: string) => Promise<void>
	setKey: (key: string) => Promise<void>
	setProvText: (field: TextField,text: string) => Promise<void>
	setProvJson: (field: JsonField,text: string) => Promise<void>
	focusSlot: (slot: 'model' | 'smallModel') => Promise<void>
	filterModels: (text: string) => Promise<void>
	setModel: (model: string) => Promise<void>
	fetchModels: () => Promise<void>
	refreshBalance: () => Promise<void>
	removeProvider: () => Promise<void>
	openProviders: () => Promise<void>
	togglePromptEdit: () => Promise<void>
	openPrompt: () => Promise<void>
	exportPrompt: () => Promise<void>
	toggleSection: (id: string) => Promise<void>
	restoreSections: () => Promise<void>
	setLazy: (level: Level) => Promise<void>
	toggleLazyMap: () => Promise<void>
	toggleLazySubagents: () => Promise<void>
	runSkill: (name: string) => Promise<void>
	copyStats: (surface: string) => Promise<void>
	toggleBand: () => Promise<void>
	toggleStatusLine: () => Promise<void>
	toggleToasts: () => Promise<void>
	openFolder: () => Promise<void>
	openMenu: (p: ClaudiaPage) => Promise<void>
	close: () => Promise<void>
}

const LOGO = logoRows('CLAUDIA')

const MODE_TEXT: Record<string,string> = {
	switch: 'SWITCH ACCOUNTS',
	wait: 'WAIT ONLY',
	off: 'OFF (watch)',
}

const STATE_TEXT: Record<string,string> = {
	ready: 'READY',
	full: 'FULL',
	limited: 'LIMITED',
	'bad-token': 'BAD TOKEN',
	'no-token': 'NO TOKEN',
	unknown: 'NO READING YET',
}

const LAZY_TEXT: Record<string,string> = {
	off: 'normal Claude Code behavior',
	lite: 'builds what was asked, names the smaller option in one line',
	full: 'the smallest complete change (default)',
	ultra: 'also questions the request and pushes back on what is not needed',
}

const TABS: [ClaudiaPage,string,string][] = [
	['accounts','a','Accounts'],
	['providers','p','Providers'],
	['prompt','s','System prompt'],
	['lazy','l','Lazy mode'],
	['general','g','General'],
]

type RenderEvent = Parameters<EngineInterface['ui']['resolve']>[0]

export function renderMenu($: EngineInterface,e: RenderEvent,view: ClaudiaView,act: MenuActions) {
	const tbl = $.ui.resolve(e)
	const { Box,Text,Button,Input } = tbl
	const props = (e as { props?: { bodyColumns?: number } }).props
	const width = Math.max(40,Math.min(110,props?.bodyColumns ?? 72))
	const now = Date.now()
	const s = view.settings
	const st = view.stats
	const rule = (
		<Text color={C.line} wrap="truncate-end">
			{'─'.repeat(width - 2)}
		</Text>
	)
	const paused = view.pausedUntil > now
	const using = view.providers.find(p => p.id === view.activeProv)
	const seq = view.addSeq

	const headline = using
		? { color: C.accent,text: `● PROVIDER: ${using.id}${using.model ? ` · ${using.model}` : ''}` }
		: paused
			? { color: C.warn,text: `⏸ WAITING → ${L.fmtClock(view.pausedUntil,now)} (${L.fmtDuration(view.pausedUntil - now)})` }
			: s.mode === 'off'
				? { color: C.dim,text: '○ WATCH MODE' }
				: { color: C.text,text: `● ACTIVE: ${L.label(view.active ?? view.accounts.find(a => a.hasToken)?.id ?? L.BASE)}` }

	const row = (key: string,hotkey: string,name: string,value: string,onPress: () => Promise<void>,valueColor: string = C.text) => (
		<Box flexDirection="row">
			<Button key={key} hotkey={hotkey} plain onPress={onPress}>
				{name.padEnd(24,' ')}
			</Button>
			<Text color={valueColor} bold>
				{' '}
				{value}
			</Text>
		</Box>
	)
	const field = (key: string,label: string,value: string,placeholder: string,onSubmit: (v: string) => Promise<void>) => (
		<Input key={`${key}-${seq}`} label={`${label.padEnd(16,' ')} `} value={value} placeholder={placeholder} onSubmit={v => void onSubmit(v)} />
	)
	const title = (t: string) => (
		<Text color={C.dim} bold>
			{t}
		</Text>
	)
	const note = (t: string,color: string = C.dim) => <Text color={color}>{`   ${t}`}</Text>
	const onOff = (b: boolean) => (b ? 'ON' : 'OFF')
	const onOffColor = (b: boolean) => (b ? C.accent : C.dim)

	const barWidth = Math.max(8,Math.min(18,Math.floor((width - 40) / 2)))

	const accountRow = (a: ClaudiaAccountView) => {
		const isActive = a.id === view.active || (view.active === null && a.id === L.BASE)
		const isLight = s.overdrive && a.id === view.light && !isActive
		const stateColor = a.state === 'ready' ? C.ok : a.state === 'full' || a.state === 'limited' ? C.warn : a.state === 'bad-token' ? C.err : C.dim
		return (
			<Box flexDirection="column">
				<Box flexDirection="row">
					<Text color={isActive ? C.accent : C.dim} bold>
						{isActive ? '▶ ' : isLight ? '◆ ' : '  '}
					</Text>
					<Text color={isActive ? C.text : C.dim} bold>
						{a.label.padEnd(9)}
					</Text>
					<Text color={stateColor} bold>
						{(STATE_TEXT[a.state] ?? a.state).padEnd(16)}
					</Text>
					<Text color={C.dim}>
						{a.freeAt > now ? `frees ${L.fmtClock(a.freeAt,now)}` : a.updatedAt > 0 ? `updated ${L.fmtClock(a.updatedAt,now)}` : ''}
					</Text>
				</Box>
				{a.id === L.BASE && <Text color={C.dim}>{'     '}Claude Code's own login · add Ultra and Pro tokens below to switch accounts</Text>}
				{a.hasToken &&
					a.windows.map(w => {
						const b = L.bar(w.util,barWidth)
						const hot = w.util >= s.threshold
						return (
							<Box flexDirection="row">
								<Text color={C.dim}>
									{'     '}
									{L.windowLabel(w.name).padEnd(4)}
								</Text>
								<Text color={hot ? C.err : C.accent}>{b.fill}</Text>
								<Text color={C.line}>{b.rest}</Text>
								<Text color={hot ? C.err : C.text}> {String(Math.round(w.util)).padStart(3)}%</Text>
								<Text color={C.dim}>{w.resetAt > now ? `  resets ${L.fmtClock(w.resetAt,now)} (${L.fmtDuration(w.resetAt - now)})` : ''}</Text>
							</Box>
						)
					})}
				{a.id === L.BASE && a.windows.length === 0 && <Text color={C.dim}>{'     '}usage shows after the next reply</Text>}
			</Box>
		)
	}

	const accountsPage = (): RenderChildren[] => [
		s.overdrive && (
			<Box flexDirection="row">
				<Text color={C.accent} bold>
					▲▲ OVERDRIVE ▲▲
				</Text>
				<Text color={C.text}>
					{'  '}heavy work {L.label(s.order[0])} · light work {L.label(s.order[s.order.length - 1])}
				</Text>
			</Box>
		),
		title('ACCOUNTS'),
		...view.accounts.map(accountRow),
		using ? note(`The accounts are not used while a provider is on: ${using.id}`,C.warn) : null,
		field('tok-ultra','Ultra token','','paste sk-ant-oat01-... from claude setup-token · empty removes',v => act.setToken('ultra',v)),
		field('tok-pro','Pro token','','paste sk-ant-oat01-... · empty removes',v => act.setToken('pro',v)),
		rule,
		title('SETTINGS'),
		row('mode','1','Mode',MODE_TEXT[s.mode] ?? s.mode,act.cycleMode,s.mode === 'off' ? C.dim : C.text),
		row('order','2','Order',s.order.map(L.label).join(' → '),act.swapOrder),
		row('threshold','3','Switch threshold',`${s.threshold}%`,act.cycleThreshold,C.accent),
		row('return','4','Return to primary',onOff(s.returnToPrimary),act.toggleReturn),
		row('overdrive','5','OVERDRIVE',onOff(s.overdrive),act.toggleOverdrive,onOffColor(s.overdrive)),
		row('fire','6','Fire effect',onOff(s.fire),act.toggleFire),
		row('auto','7','Auto continue',onOff(s.autoContinue),act.toggleAutoContinue),
		field('cont','Continue text',s.continueText,'sent when a limit resets',act.setContinueText),
		row('tokens','8','Reload tokens',`${view.accounts.filter(a => a.hasToken && a.id !== L.BASE).length} tokens in ${view.dir}`,act.reloadTokens,C.dim),
	]

	const sel = view.providers.find(p => p.id === view.sel)
	const modelValue = (slot: 'model' | 'smallModel',cur: string) => (view.slot === slot && view.filter !== '' ? view.filter : cur)

	const providersPage = (): RenderChildren[] => [
		title('PROVIDERS'),
		...(view.providers.length === 0
			? [note('None yet. Paste a key, or "url key", below.')]
			: view.providers.map(p => (
					<Box flexDirection="row">
						<Text color={p.id === view.activeProv ? C.accent : C.dim} bold>
							{p.id === view.activeProv ? '● ' : p.id === view.sel ? '› ' : '  '}
						</Text>
						<Text color={p.id === view.sel ? C.text : C.dim} bold>
							{p.id.padEnd(12)}
						</Text>
						<Text color={C.dim} wrap="truncate-end">
							{p.format} · {p.url} · {p.models} models{p.balance ? ` · ${p.balance}` : ''}
							{p.hasKey ? '' : ' · no key'}
						</Text>
					</Box>
				))),
		<Input key={`add-${seq}`} label="Add              " placeholder='key, or "url key" (Enter)' submitLabel="add" onSubmit={v => void act.addProvider(v)} />,
		rule,
		sel ? title(`SELECTED: ${sel.id}`) : title('SELECTED: none'),
		row('next','n','Next provider',sel ? sel.id : 'pick one',act.nextProvider,C.dim),
		...(sel
			? [
					row('use','u','Use / stop using',sel.id === view.activeProv ? 'IN USE' : 'not in use',act.useProvider,sel.id === view.activeProv ? C.accent : C.dim),
					row('format','t','Format',sel.format,act.cycleFormat),
					row('auth','k','Key header',sel.auth,act.cycleAuth),
					row('mimic','r','Mimic client',sel.mimic,act.cycleMimic),
					row('stream','w','Stream from provider',onOff(sel.stream),act.toggleStream),
					row('sysas','j','System prompt as',sel.systemAs || 'auto (responses format)',act.cycleSystemAs),
					row('models','f','Fetch models',`${sel.models} models`,act.fetchModels),
					row('balance','b','Refresh balance',sel.balance || '?',act.refreshBalance),
					row('remove','x','Remove',sel.hasKey ? 'has a key' : 'no key',act.removeProvider,C.dim),
					<Input
						key={`model-${sel.id}-${seq}`}
						label="Main model       "
						value={modelValue('model',sel.model)}
						placeholder={sel.format === 'anthropic' ? 'empty: whatever Claude Code asks for' : 'type to filter, Enter'}
						onInput={v => void act.focusSlot('model').then(() => act.filterModels(v))}
						onSubmit={v => void act.focusSlot('model').then(() => act.setModel(v))}
					/>,
					<Input
						key={`small-${sel.id}-${seq}`}
						label="Small model      "
						value={modelValue('smallModel',sel.smallModel)}
						placeholder="for haiku requests, empty: main model"
						onInput={v => void act.focusSlot('smallModel').then(() => act.filterModels(v))}
						onSubmit={v => void act.focusSlot('smallModel').then(() => act.setModel(v))}
					/>,
					...view.matches.map(m => (
						<Button key={`m-${m}`} plain onPress={() => act.setModel(m)}>
							{`   ${view.slot === 'model' ? '▸' : '▹'} ${m}`}
						</Button>
					)),
					field(`max-${sel.id}`,'Max tokens',sel.maxTokens ? String(sel.maxTokens) : '','empty: as Claude Code asks',act.setMaxTokens),
					field(`ua-${sel.id}`,'User-Agent',sel.userAgent,'empty: from the mimic',act.setUserAgent),
					field(`key-${sel.id}`,'New key','','paste, Enter',act.setKey),
					field(`url-${sel.id}`,'URL',sel.baseUrl,'base address',v => act.setProvText('url',v)),
					field(`end-${sel.id}`,'Endpoint',sel.endpoint,'full request URL, {model} replaced; empty: from URL',v => act.setProvText('endpoint',v)),
					field(`murl-${sel.id}`,'Models URL',sel.modelsUrl,'empty: from URL',v => act.setProvText('modelsUrl',v)),
					field(`burl-${sel.id}`,'Balance URL',sel.balanceUrl,'empty: known hosts and relays',v => act.setProvText('balanceUrl',v)),
					field(`bpath-${sel.id}`,'Balance path',sel.balancePath,'dot path in its JSON, e.g. data.balance',v => act.setProvText('balancePath',v)),
					field(`hdr-${sel.id}`,'Headers JSON',sel.headers,'{"x-name": "value", "drop-me": null}',v => act.setProvJson('headers',v)),
					field(`body-${sel.id}`,'Body JSON',sel.body,'{"reasoning_effort": "high", "drop_me": null}',v => act.setProvJson('body',v)),
					field(`map-${sel.id}`,'Model map JSON',sel.modelMap,'{"sonnet": "gpt-5-mini"}',v => act.setProvJson('modelMap',v)),
				]
			: []),
		row('file','e','Open providers.json','every option, read on each request',act.openProviders,C.dim),
	]

	const promptPage = (): RenderChildren[] => [
		title('SYSTEM PROMPT'),
		row('pedit','d','Edited prompt',onOff(s.promptEdit),act.togglePromptEdit,onOffColor(s.promptEdit)),
		row('popen','o','Open the file',`${view.dir}/system-prompt.md`,act.openPrompt,C.dim),
		row('pexport','y','Export again','the old one becomes .bak',act.exportPrompt,C.dim),
		note(`Status : ${view.promptInfo || '?'}`,C.text),
		note('A save takes effect on the next request, no restart.'),
		rule,
		title('SECTIONS · press one to stop or start sending it'),
		...(view.sections.length === 0
			? [note('The list fills after the first request of this session.')]
			: view.sections.map(x => (
					<Button key={`sec-${x.id}`} plain onPress={() => act.toggleSection(x.id)}>
						{`   ${x.off ? '○' : '●'} ${x.id.padEnd(24)} ${x.scope.padEnd(8)} ${String(x.chars).padStart(6)} chars${x.off ? '  not sent' : ''}`}
					</Button>
				))),
		row('restore','c','Send every section',`${s.promptOff.length} turned off`,act.restoreSections,C.dim),
	]

	const levelButton = (level: Level,hotkey: string) => (
		<Button key={`lv-${level}`} hotkey={hotkey} plain onPress={() => act.setLazy(level)}>
			{s.lazy === level ? `[${level}]` : ` ${level} `}
		</Button>
	)

	const lazyPage = (): RenderChildren[] => [
		title('LAZY MODE'),
		<Box flexDirection="row" gap={1}>
			{levelButton('off','1')}
			{levelButton('lite','2')}
			{levelButton('full','3')}
			{levelButton('ultra','4')}
		</Box>,
		note(LAZY_TEXT[s.lazy] ?? ''),
		row('lmap','m','Codebase map',onOff(s.lazyMap),act.toggleLazyMap,onOffColor(s.lazyMap)),
		row('lsub','v','Rules for subagents',onOff(s.lazySubagents),act.toggleLazySubagents,onOffColor(s.lazySubagents)),
		note('Saying "normal mode" alone also turns it off.'),
		rule,
		title('SKILLS · start one in this conversation'),
		row('sk-review','r','Review','the current change: bugs, safety, load, tests, lean',() => act.runSkill('review'),C.dim),
		row('sk-audit','t','Audit','the whole repo, ranked',() => act.runSkill('audit'),C.dim),
		row('sk-debt','d','Debt','every shortcut: comment as a ledger',() => act.runSkill('debt'),C.dim),
		row('sk-help','h','Help','levels, skills and commands',() => act.runSkill('help'),C.dim),
		rule,
		title('THIS SESSION'),
		note(`cost $${st.cost.toFixed(2)} · context ${fmtTokens(st.context)} (${Math.round(st.contextPct)}%) · ${st.turns} turns · agent time ${L.fmtDuration(st.busyMs)}`,C.text),
		row('copy','c','Copy stats','as Markdown',() => act.copyStats(e.surface),C.dim),
	]

	const generalPage = (): RenderChildren[] => [
		title('GENERAL'),
		row('gband','b','Band above the prompt',onOff(s.band),act.toggleBand,onOffColor(s.band)),
		row('gstatus','t','Status line row',onOff(s.statusLine),act.toggleStatusLine,onOffColor(s.statusLine)),
		row('gtoast','o','Toasts',onOff(s.toasts),act.toggleToasts,onOffColor(s.toasts)),
		row('gfolder','f','Open the data folder',view.dir,act.openFolder,C.dim),
		note('Colors follow your Claude Code theme (/theme).'),
		note('Commands : /claudia status · provider <id>|off · model <id> · mode <level> · prompt [on|off] · overdrive'),
	]

	const page =
		view.page === 'providers'
			? providersPage()
			: view.page === 'prompt'
				? promptPage()
				: view.page === 'lazy'
					? lazyPage()
					: view.page === 'general'
						? generalPage()
						: accountsPage()

	return (
		<Box flexDirection="column" paddingX={1}>
			{e.surface === 'terminal' ? (
				<Box flexDirection="column" flexShrink={0}>
					{LOGO.map(l => (
						<Text color={C.accent} wrap="truncate-end">
							{l}
						</Text>
					))}
				</Box>
			) : (
				<Text color={C.accent} bold>
					CLAUDIA
				</Text>
			)}
			<Box flexDirection="row" gap={2}>
				<Text color={headline.color} bold>
					{headline.text}
				</Text>
				<Text color={C.dim} wrap="truncate-end">
					lazy {s.lazy} · ${st.cost.toFixed(2)} · {fmtTokens(st.context)} ctx
				</Text>
			</Box>
			{'Client' in tbl && s.overdrive && !using && <tbl.Client key="embers" module="./fire.tsx" props={{ mode: 'strip' }} width={width - 2} height={1} />}
			<Box flexDirection="row" gap={1}>
				{TABS.map(([key,hotkey,name]) => (
					<Button key={`tab-${key}`} hotkey={hotkey} plain onPress={act.page(key)}>
						{view.page === key ? `[${name}]` : ` ${name} `}
					</Button>
				))}
			</Box>
			{rule}
			<Box flexDirection="column" overflowY="scroll">
				{page}
			</Box>
			{rule}
			<Box flexDirection="row">
				<Text color={C.dim}>LAST EVENT </Text>
				<Text color={C.text} wrap="truncate-end">
					{view.lastEventAt > 0 ? `${L.fmtClock(view.lastEventAt,now)} ` : ''}
					{view.lastEvent}
				</Text>
			</Box>
			<Text color={C.dim}>a/p/s/l/g pages · letters and digits act · scroll for more · Esc closes</Text>
		</Box>
	)
}
