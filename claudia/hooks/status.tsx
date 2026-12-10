import type { EngineInterface,RenderChildren } from 'claude-code'

import type { ClaudiaView } from '../types'
import * as L from './logic'
import type { MenuActions } from './menu'
import { C } from './palette'
import { LEVELS } from './prompt'

/** One Claudia row above whatever the status line already draws. */
export function renderStatusLine($: EngineInterface,e: Parameters<EngineInterface['ui']['resolve']>[0],view: ClaudiaView,rest: RenderChildren) {
	const { Box,Text } = $.ui.resolve(e)
	const now = Date.now()
	const s = view.settings
	const parts: RenderChildren[] = []
	const using = view.providers.find(p => p.id === view.activeProv)

	parts.push(
		<Text color={C.accent} bold>
			{view.pausedUntil > now && !using ? '⏸ Claudia' : s.overdrive && !using ? '▲▲ Claudia' : '▲ Claudia'}
		</Text>,
	)

	if (using) {
		parts.push(
			<Text color={C.text}>
				{'  '}● {using.id}
				{using.model ? ` · ${using.model}` : ''}
				{using.balance ? ` · ${using.balance}` : ''}
			</Text>,
		)
	} else {
		if (s.mode === 'off') parts.push(<Text color={C.dim}> watch mode</Text>)
		if (view.pausedUntil > now) {
			parts.push(
				<Text color={C.warn}>
					{' '}accounts full → {L.fmtClock(view.pausedUntil,now)} ({L.fmtDuration(view.pausedUntil - now)})
				</Text>,
			)
		}
		for (const a of view.accounts) {
			if (!a.hasToken && a.id !== L.BASE) continue
			const isActive = a.id === view.active || (view.active === null && a.id === L.BASE)
			const isLight = s.overdrive && a.id === view.light && a.id !== view.active
			const mark = isActive ? '●' : isLight ? '◆' : '○'
			const color = a.state === 'full' || a.state === 'limited' ? C.warn : a.state === 'bad-token' ? C.err : isActive ? C.text : C.dim
			const windows = a.windows.length === 0 ? ' —' : a.windows.map(w => ` ${L.windowLabel(w.name)} ${Math.round(w.util)}%`).join('')
			parts.push(
				<Text color={color}>
					{'  '}
					{mark} {a.label}
					{windows}
					{a.state === 'bad-token' ? ' bad token' : ''}
				</Text>,
			)
		}
		if (s.overdrive) parts.push(<Text color={C.accent} bold>{'  '}OVERDRIVE</Text>)
	}

	if (s.lazy !== 'off') parts.push(<Text color={C.dim}>{'  '}lazy:{s.lazy}</Text>)
	if (s.promptEdit) parts.push(<Text color={C.dim}>{'  '}prompt:edited</Text>)

	return (
		<Box flexDirection="column">
			<Box flexDirection="row">{parts}</Box>
			{rest}
		</Box>
	)
}

export const fmtTokens = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : n >= 1000 ? `${Math.round(n / 1000)}k` : String(n))

/** The row above the prompt: lazy mode's level, the session's figures, the skills and the menu. */
export function renderBand($: EngineInterface,e: Parameters<EngineInterface['ui']['resolve']>[0],view: ClaudiaView,act: MenuActions,cols: number) {
	const { Box,Text,Button } = $.ui.resolve(e)
	const s = view.settings
	const st = view.stats
	const using = view.providers.find(p => p.id === view.activeProv)
	// a graphical surface draws Buttons wider than their cells: a width in cells would wrap there
	const width = e.surface === 'terminal' ? cols : undefined
	return (
		<Box flexDirection="row" gap={2} width={width}>
			<Box flexDirection="row" gap={1}>
				<Text color={s.lazy === 'off' ? C.dim : C.accent}>● lazy</Text>
				{LEVELS.map(level =>
					level === s.lazy ? (
						<Button key={`band-${level}`} variant="primary" label={level} onPress={() => act.setLazy(level)} />
					) : (
						<Button key={`band-${level}`} plain dimColor label={level} onPress={() => act.setLazy(level)} />
					),
				)}
			</Box>
			<Text color={C.text}>${st.cost.toFixed(2)}</Text>
			<Text color={C.dim}>
				{fmtTokens(st.context)} ctx · {st.turns} {st.turns === 1 ? 'turn' : 'turns'} · {L.fmtDuration(st.busyMs)}
			</Text>
			{using ? <Text color={C.accent}>{using.id}</Text> : null}
			<Box flexGrow={1} />
			<Button key="band-review" plain label="Review" onPress={() => act.runSkill('review')} />
			<Button key="band-audit" plain label="Audit" onPress={() => act.runSkill('audit')} />
			<Button key="band-menu" plain label="Claudia" onPress={() => act.openMenu('lazy')} />
		</Box>
	)
}
