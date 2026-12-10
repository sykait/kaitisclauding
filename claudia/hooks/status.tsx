import type { EngineInterface,RenderChildren } from 'claude-code'

import type { ClaudiaView } from '../types'
import * as L from './logic'
import { C } from './palette'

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
