import type { EngineInterface } from 'claude-code'

import type { KaitAccountView, KaitView } from '../types'
import * as L from './logic'
import { C } from './palette'
import { makeLogo } from './pixel'

export const MENU_ID = 'kait'

export type MenuActions = {
  cycleMode: () => Promise<void>
  swapOrder: () => Promise<void>
  cycleThreshold: () => Promise<void>
  toggleReturn: () => Promise<void>
  toggleOverdrive: () => Promise<void>
  toggleTheme: () => Promise<void>
  toggleFire: () => Promise<void>
  toggleAutoContinue: () => Promise<void>
  reloadTokens: () => Promise<void>
  close: () => Promise<void>
}

const LOGO = makeLogo('KAIT')

const MODE_TEXT: Record<string, string> = {
  switch: 'HESAP DEĞİŞTİR',
  wait: 'SADECE BEKLE',
  off: 'KAPALI (izle)',
}

const STATE_TEXT: Record<string, string> = {
  ready: 'HAZIR',
  full: 'DOLU',
  limited: 'SINIRDA',
  'bad-token': 'KOD HATALI',
  'no-token': 'KOD YOK',
  unknown: 'VERİ YOK',
}

type RenderEvent = Parameters<EngineInterface['ui']['resolve']>[0]

export function renderMenu($: EngineInterface, e: RenderEvent, view: KaitView, act: MenuActions, kaitDir: string) {
  const tbl = $.ui.resolve(e)
  const { Box, Text, Button } = tbl
  const props = (e as { props?: { bodyColumns?: number } }).props
  const width = Math.max(40, Math.min(96, props?.bodyColumns ?? 72))
  const now = Date.now()
  const s = view.settings
  const rule = <Text color={C.line}>{'─'.repeat(width - 2)}</Text>
  const paused = view.pausedUntil > now

  const headline = paused
    ? { color: C.ember, text: `⏸ BEKLİYOR → ${L.fmtClock(view.pausedUntil, now)} (${L.fmtDuration(view.pausedUntil - now)})` }
    : s.mode === 'off'
      ? { color: C.dim, text: '○ İZLEME MODU' }
      : { color: C.text, text: `● AKTİF: ${L.label(view.active ?? view.accounts.find(a => a.hasToken)?.id ?? L.BASE)}` }

  const barWidth = Math.max(8, Math.min(18, Math.floor((width - 40) / 2)))

  const accountRow = (a: KaitAccountView) => {
    const isActive = a.id === view.active
    const isLight = s.overdrive && a.id === view.light && !isActive
    const stateColor =
      a.state === 'ready' ? C.text : a.state === 'full' || a.state === 'limited' ? C.ember : a.state === 'bad-token' ? C.warn : C.dim
    const windows = a.windows.length > 0 ? a.windows : [{ name: '5h', util: 0, resetAt: 0 }]
    return (
      <Box flexDirection="column">
        <Box flexDirection="row">
          <Text color={isActive ? C.red : isLight ? C.ember : C.dim} bold>
            {isActive ? '▶ ' : isLight ? '◆ ' : '  '}
          </Text>
          <Text color={isActive ? C.text : C.dim} bold>
            {a.label.padEnd(7)}
          </Text>
          <Text color={stateColor} bold>
            {(STATE_TEXT[a.state] ?? a.state).padEnd(11)}
          </Text>
          <Text color={C.dim}>
            {a.freeAt > now ? `açılış ${L.fmtClock(a.freeAt, now)}` : a.updatedAt > 0 ? `güncel ${L.fmtClock(a.updatedAt, now)}` : ''}
          </Text>
        </Box>
        {a.hasToken &&
          windows.map(w => {
            const b = L.bar(w.util, barWidth)
            const hot = w.util >= s.threshold
            return (
              <Box flexDirection="row">
                <Text color={C.dim}>{'     '}{L.windowLabel(w.name).padEnd(4)}</Text>
                <Text color={hot ? C.hot : C.red}>{b.fill}</Text>
                <Text color={C.barEmpty}>{b.rest}</Text>
                <Text color={hot ? C.hot : C.text}> %{String(Math.round(w.util)).padStart(3)}</Text>
                <Text color={C.dim}>{w.resetAt > now ? `  sıfırlanma ${L.fmtClock(w.resetAt, now)} (${L.fmtDuration(w.resetAt - now)})` : ''}</Text>
              </Box>
            )
          })}
        {!a.hasToken && (
          <Text color={C.dim}>
            {'     '}kod yok: {kaitDir}\{a.id}.txt
          </Text>
        )}
      </Box>
    )
  }

  const row = (key: string, hotkey: string, name: string, value: string, onPress: () => Promise<void>, valueColor: string = C.text) => (
    <Box flexDirection="row">
      <Button key={key} hotkey={hotkey} plain onPress={onPress}>
        {name.padEnd(20, ' ')}
      </Button>
      <Text color={valueColor} bold>
        {' '}
        {value}
      </Text>
    </Box>
  )

  const onOff = (b: boolean) => (b ? 'AÇIK' : 'KAPALI')

  return (
    <Box flexDirection="column" paddingX={1}>
      <Box flexDirection="row" gap={2}>
        {'Raster' in tbl ? (
          <tbl.Raster key="logo" columns={LOGO.columns} rows={LOGO.rows} cells={LOGO.cells} />
        ) : (
          <Text color={C.red} bold>
            KAIT
          </Text>
        )}
        <Box flexDirection="column">
          <Text color={C.red} bold>
            ÇİFT HESAP MOTORU
          </Text>
          <Text color={C.dim}>Ultra + Pro · /kait</Text>
          <Text color={headline.color} bold>
            {headline.text}
          </Text>
        </Box>
      </Box>
      {'Client' in tbl && <tbl.Client key="embers" module="./fire.tsx" props={{ mode: 'strip' }} width={width - 2} height={1} />}
      {s.overdrive && (
        <Box flexDirection="row">
          <Text color={C.hot} bold>
            ▲▲ OVERDRIVE ▲▲
          </Text>
          <Text color={C.text}>{'  '}ağır işler {L.label(s.order[0])} · hafif işler {L.label(s.order[s.order.length - 1])}</Text>
        </Box>
      )}
      {rule}
      <Text color={C.dim} bold>
        HESAPLAR
      </Text>
      {view.accounts.map(accountRow)}
      {rule}
      <Text color={C.dim} bold>
        AYARLAR
      </Text>
      {row('mode', '1', 'Mod', MODE_TEXT[s.mode] ?? s.mode, act.cycleMode, s.mode === 'off' ? C.dim : C.text)}
      {row('order', '2', 'Sıra', s.order.map(L.label).join(' → '), act.swapOrder)}
      {row('threshold', '3', 'Geçiş eşiği', `%${s.threshold}`, act.cycleThreshold, C.red)}
      {row('return', '4', 'Asıl hesaba dön', onOff(s.returnToPrimary), act.toggleReturn)}
      {row('overdrive', '5', 'OVERDRIVE', onOff(s.overdrive), act.toggleOverdrive, s.overdrive ? C.hot : C.dim)}
      {row('theme', '6', 'Siyah-kırmızı tema', onOff(s.theme), act.toggleTheme)}
      {row('fire', '7', 'Ateş efekti', onOff(s.fire), act.toggleFire)}
      {row('auto', '8', 'Otomatik devam', onOff(s.autoContinue), act.toggleAutoContinue)}
      {row('tokens', '9', 'Kodları yeniden oku', `${view.accounts.filter(a => a.hasToken && a.id !== L.BASE).length} kod`, act.reloadTokens, C.dim)}
      {rule}
      <Box flexDirection="row">
        <Text color={C.dim}>SON OLAY </Text>
        <Text color={C.text}>{view.lastEventAt > 0 ? `${L.fmtClock(view.lastEventAt, now)} ` : ''}{view.lastEvent}</Text>
      </Box>
      <Text color={C.dim}>1-9 ayarı değiştirir · Esc kapatır</Text>
    </Box>
  )
}
