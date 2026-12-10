import type { EngineInterface,RenderChildren } from 'claude-code'

import type { ClaudiaAccountView,ClaudiaPage,ClaudiaView } from '../types'
import * as L from './logic'
import { C } from './palette'
import { logoRows } from './pixel'

export const MENU_ID = 'claudia'

export type MenuActions = {
	page: (p: ClaudiaPage) => () => Promise<void>
	cycleMode: () => Promise<void>
	swapOrder: () => Promise<void>
	cycleThreshold: () => Promise<void>
	toggleReturn: () => Promise<void>
	toggleOverdrive: () => Promise<void>
	toggleFire: () => Promise<void>
	toggleAutoContinue: () => Promise<void>
	reloadTokens: () => Promise<void>
	addProvider: (text: string) => Promise<void>
	nextProvider: () => Promise<void>
	useProvider: () => Promise<void>
	cycleFormat: () => Promise<void>
	cycleAuth: () => Promise<void>
	cycleMimic: () => Promise<void>
	setUserAgent: (ua: string) => Promise<void>
	setMaxTokens: (v: string) => Promise<void>
	setKey: (key: string) => Promise<void>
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
	cycleLazy: () => Promise<void>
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
	unknown: 'NO DATA',
}

const LAZY_TEXT: Record<string,string> = {
	off: 'off',
	lite: 'builds what was asked, names the smaller option in one line',
	full: 'the smallest complete change (default)',
	ultra: 'also questions the request and pushes back on what is not needed',
}

type RenderEvent = Parameters<EngineInterface['ui']['resolve']>[0]

export function renderMenu($: EngineInterface,e: RenderEvent,view: ClaudiaView,act: MenuActions) {
	const tbl = $.ui.resolve(e)
	const { Box,Text,Button,Input } = tbl
	const props = (e as { props?: { bodyColumns?: number } }).props
	const width = Math.max(40,Math.min(96,props?.bodyColumns ?? 72))
	const now = Date.now()
	const s = view.settings
	const rule = <Text color={C.line}>{'─'.repeat(width - 2)}</Text>
	const paused = view.pausedUntil > now
	const using = view.providers.find(p => p.id === view.activeProv)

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
				{name.padEnd(22,' ')}
			</Button>
			<Text color={valueColor} bold>
				{' '}
				{value}
			</Text>
		</Box>
	)
	const title = (t: string) => (
		<Text color={C.dim} bold>
			{t}
		</Text>
	)
	const onOff = (b: boolean) => (b ? 'ON' : 'OFF')

	const tab = (key: ClaudiaPage,hotkey: string,name: string) => (
		<Button key={`tab-${key}`} hotkey={hotkey} plain onPress={act.page(key)}>
			{view.page === key ? `[${name}]` : ` ${name} `}
		</Button>
	)

	const barWidth = Math.max(8,Math.min(18,Math.floor((width - 40) / 2)))

	const accountRow = (a: ClaudiaAccountView) => {
		const isActive = a.id === view.active
		const isLight = s.overdrive && a.id === view.light && !isActive
		const stateColor =
			a.state === 'ready' ? C.ok : a.state === 'full' || a.state === 'limited' ? C.warn : a.state === 'bad-token' ? C.err : C.dim
		const windows = a.windows.length > 0 ? a.windows : [{ name: '5h',util: 0,resetAt: 0 }]
		return (
			<Box flexDirection="column">
				<Box flexDirection="row">
					<Text color={isActive ? C.accent : C.dim} bold>
						{isActive ? '▶ ' : isLight ? '◆ ' : '  '}
					</Text>
					<Text color={isActive ? C.text : C.dim} bold>
						{a.label.padEnd(7)}
					</Text>
					<Text color={stateColor} bold>
						{(STATE_TEXT[a.state] ?? a.state).padEnd(11)}
					</Text>
					<Text color={C.dim}>
						{a.freeAt > now ? `frees ${L.fmtClock(a.freeAt,now)}` : a.updatedAt > 0 ? `updated ${L.fmtClock(a.updatedAt,now)}` : ''}
					</Text>
				</Box>
				{a.hasToken &&
					windows.map(w => {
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
				{!a.hasToken && (
					<Text color={C.dim}>
						{'     '}no token: {view.dir}/{a.id}.txt
					</Text>
				)}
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
		using ? <Text color={C.warn}>The accounts are not used while a provider is on: {using.id}</Text> : null,
		rule,
		title('SETTINGS'),
		row('mode','1','Mode',MODE_TEXT[s.mode] ?? s.mode,act.cycleMode,s.mode === 'off' ? C.dim : C.text),
		row('order','2','Order',s.order.map(L.label).join(' → '),act.swapOrder),
		row('threshold','3','Switch threshold',`${s.threshold}%`,act.cycleThreshold,C.accent),
		row('return','4','Return to primary',onOff(s.returnToPrimary),act.toggleReturn),
		row('overdrive','5','OVERDRIVE',onOff(s.overdrive),act.toggleOverdrive,s.overdrive ? C.accent : C.dim),
		row('fire','6','Fire effect',onOff(s.fire),act.toggleFire),
		row('auto','7','Auto continue',onOff(s.autoContinue),act.toggleAutoContinue),
		row('tokens','8','Reload tokens',`${view.accounts.filter(a => a.hasToken && a.id !== L.BASE).length} tokens`,act.reloadTokens,C.dim),
	]

	const sel = view.providers.find(p => p.id === view.sel)
	const fieldValue = (slot: 'model' | 'smallModel',cur: string) => (view.slot === slot && view.filter !== '' ? view.filter : cur)

	const providersPage = (): RenderChildren[] => [
		title('PROVIDERS'),
		...(view.providers.length === 0
			? [<Text color={C.dim}>None yet. Paste a key, or "url key", below.</Text>]
			: view.providers.map(p => (
					<Box flexDirection="row">
						<Text color={p.id === view.activeProv ? C.accent : C.dim} bold>
							{p.id === view.activeProv ? '● ' : p.id === view.sel ? '› ' : '  '}
						</Text>
						<Text color={p.id === view.sel ? C.text : C.dim} bold>
							{p.id.padEnd(12)}
						</Text>
						<Text color={C.dim}>
							{p.format} · {p.url} · {p.models} models{p.balance ? ` · ${p.balance}` : ''}
							{p.hasKey ? '' : ' · no key'}
						</Text>
					</Box>
				))),
		<Input
			key={`add-${view.addSeq}`}
			label="Add "
			placeholder='key, or "url key" (Enter)'
			submitLabel="add"
			onSubmit={v => void act.addProvider(v)}
		/>,
		rule,
		sel ? title(`SELECTED: ${sel.id}`) : title('SELECTED: none'),
		row('next','n','Next provider',sel ? sel.id : 'pick',act.nextProvider,C.dim),
		...(sel
			? [
					row('use','u','Use / stop using',sel.id === view.activeProv ? 'IN USE' : 'not in use',act.useProvider,sel.id === view.activeProv ? C.accent : C.dim),
					row('format','t','Format',sel.format,act.cycleFormat),
					row('auth','k','Key header',sel.auth,act.cycleAuth),
					row('mimic','r','Mimic client',sel.mimic,act.cycleMimic),
					row('models','f','Fetch models',`${sel.models} models`,act.fetchModels),
					row('balance','b','Refresh balance',sel.balance || '?',act.refreshBalance),
					row('remove','x','Remove',sel.hasKey ? 'has a key' : 'no key',act.removeProvider,C.dim),
					<Input
						key={`model-${sel.id}-${view.addSeq}`}
						label="Main model   "
						value={fieldValue('model',sel.model)}
						placeholder={sel.format === 'anthropic' ? 'empty: whatever Claude Code asks for' : 'type to filter, Enter'}
						onInput={v => void act.focusSlot('model').then(() => act.filterModels(v))}
						onSubmit={v => void act.focusSlot('model').then(() => act.setModel(v))}
					/>,
					<Input
						key={`small-${sel.id}-${view.addSeq}`}
						label="Small model  "
						value={fieldValue('smallModel',sel.smallModel)}
						placeholder="for haiku requests, empty: main model"
						onInput={v => void act.focusSlot('smallModel').then(() => act.filterModels(v))}
						onSubmit={v => void act.focusSlot('smallModel').then(() => act.setModel(v))}
					/>,
					...view.matches.map(m => (
						<Button key={`m-${m}`} plain onPress={() => act.setModel(m)}>
							{`   ${view.slot === 'model' ? '▸' : '▹'} ${m}`}
						</Button>
					)),
					<Input key={`ua-${sel.id}-${view.addSeq}`} label="User-Agent   " value={sel.userAgent} placeholder="empty: from the mimic" onSubmit={v => void act.setUserAgent(v)} />,
					<Input
						key={`max-${sel.id}-${view.addSeq}`}
						label="Max tokens   "
						value={sel.maxTokens ? String(sel.maxTokens) : ''}
						placeholder="empty: as Claude Code asks"
						onSubmit={v => void act.setMaxTokens(v)}
					/>,
					<Input key={`key-${sel.id}-${view.addSeq}`} label="New key      " placeholder="paste, Enter" onSubmit={v => void act.setKey(v)} />,
				]
			: []),
		row('file','e','Open providers.json','headers, body, endpoints',act.openProviders,C.dim),
	]

	const promptPage = (): RenderChildren[] => [
		title('SYSTEM PROMPT'),
		row('pedit','d','Edited prompt',onOff(s.promptEdit),act.togglePromptEdit,s.promptEdit ? C.accent : C.dim),
		row('popen','o','Open the file',`${view.dir}/system-prompt.md`,act.openPrompt,C.dim),
		row('pexport','y','Export again','the old one becomes .bak',act.exportPrompt,C.dim),
		<Text color={C.text}>   Status : {view.promptInfo || '?'}</Text>,
		<Text color={C.dim}>   A save takes effect on the next request, no restart.</Text>,
		rule,
		title('LAZY MODE'),
		row('lazy','l','Level',s.lazy,act.cycleLazy,s.lazy === 'off' ? C.dim : C.accent),
		<Text color={C.dim}>   {LAZY_TEXT[s.lazy] ?? ''}</Text>,
		<Text color={C.dim}>   Skills : /claudia:review · /claudia:audit · /claudia:debt · /claudia:help</Text>,
	]

	return (
		<Box flexDirection="column" paddingX={1}>
			<Box flexDirection="row" gap={2}>
				<Box flexDirection="column">
					{LOGO.map(l => (
						<Text color={C.accent}>{l}</Text>
					))}
				</Box>
				<Box flexDirection="column">
					<Text color={C.dim}>accounts · providers · system prompt</Text>
					<Text color={C.dim}>/claudia</Text>
					<Text color={headline.color} bold>
						{headline.text}
					</Text>
				</Box>
			</Box>
			{'Client' in tbl && s.overdrive && !using && <tbl.Client key="embers" module="./fire.tsx" props={{ mode: 'strip' }} width={width - 2} height={1} />}
			<Box flexDirection="row" gap={1}>
				{tab('accounts','a','Accounts')}
				{tab('providers','p','Providers')}
				{tab('prompt','s','System prompt & mode')}
			</Box>
			{rule}
			{view.page === 'providers' ? providersPage() : view.page === 'prompt' ? promptPage() : accountsPage()}
			{rule}
			<Box flexDirection="row">
				<Text color={C.dim}>LAST EVENT </Text>
				<Text color={C.text}>
					{view.lastEventAt > 0 ? `${L.fmtClock(view.lastEventAt,now)} ` : ''}
					{view.lastEvent}
				</Text>
			</Box>
			<Text color={C.dim}>a/p/s pages · letters and digits change settings · Esc closes</Text>
		</Box>
	)
}
