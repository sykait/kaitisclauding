import type { EngineInterface, RenderChildren } from 'claude-code'

import type { KaitView } from '../types'
import * as L from './logic'
import { C } from './palette'

/** One KAIT row above whatever the status line already draws. */
export function renderStatusLine($: EngineInterface, e: Parameters<EngineInterface['ui']['resolve']>[0], view: KaitView, rest: RenderChildren) {
  const { Box, Text } = $.ui.resolve(e)
  const now = Date.now()
  const s = view.settings
  const parts: RenderChildren[] = []

  parts.push(
    <Text color={C.red} bold>
      {view.pausedUntil > now ? '⏸ KAIT' : s.overdrive ? '▲▲ KAIT' : '▲ KAIT'}
    </Text>,
  )

  if (s.mode === 'off') {
    parts.push(<Text color={C.dim}> izleme modu</Text>)
  }

  if (view.pausedUntil > now) {
    parts.push(
      <Text color={C.ember}>
        {' '}hesaplar dolu → {L.fmtClock(view.pausedUntil, now)} ({L.fmtDuration(view.pausedUntil - now)})
      </Text>,
    )
  }

  for (const a of view.accounts) {
    if (!a.hasToken && a.id !== L.BASE) continue
    const isActive = a.id === view.active || (view.active === null && a.id === L.BASE)
    const isLight = s.overdrive && a.id === view.light && a.id !== view.active
    const mark = isActive ? '●' : isLight ? '◆' : '○'
    const color = a.state === 'full' || a.state === 'limited' ? C.ember : a.state === 'bad-token' ? C.warn : isActive ? C.text : C.dim
    const windows = a.windows.length === 0 ? ' —' : a.windows.map(w => ` ${L.windowLabel(w.name)} %${Math.round(w.util)}`).join('')
    parts.push(
      <Text color={color}>
        {'  '}
        {mark} {a.label}
        {windows}
        {a.state === 'bad-token' ? ' kod hatalı' : ''}
      </Text>,
    )
  }

  if (s.overdrive) parts.push(<Text color={C.red} bold>{'  '}OVERDRIVE</Text>)

  return (
    <Box flexDirection="column">
      <Box flexDirection="row">{parts}</Box>
      {rest}
    </Box>
  )
}
