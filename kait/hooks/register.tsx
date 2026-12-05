import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { KaitAccountView, KaitView } from '../types'
import * as L from './logic'
import { MENU_ID, renderMenu, type MenuActions } from './menu'
import { renderStatusLine } from './status'

const THEME_SLUG = 'kait'
const COMMAND = 'kait'
const LIGHT_AGENT = 'hafif'

const LIGHT_PROMPT = `${L.LIGHT_MARKER}
Sen KAIT Overdrive'in hafif işçisisin. Sana verilen küçük ve net görevi hızlı, eksiksiz yap:
dosya bulma ve okuma, kod arama, özetleme, basit ve iyi tanımlı düzenlemeler, komut ve test çalıştırma, belge yazma.
Kapsamı genişletme. İşin bitince ne yaptığını ve bulduklarını kısa ve net raporla.`

const LIGHT_DESCRIPTION =
  'KAIT Overdrive hafif işçisi (ikinci hesapta çalışır). Arama, okuma, özetleme, test çalıştırma ve basit, iyi tanımlı düzenlemeler gibi hafif işler için kullan. Birden fazla hafif işi paralel başlatabilirsin.'

const OVERDRIVE_SECTION = `# KAIT Overdrive is on
Two Claude accounts are working for this session at the same time. You run on the heavy account; the \`kait:${LIGHT_AGENT}\` subagent runs on the second account.
- Delegate light, well-scoped work to \`kait:${LIGHT_AGENT}\` subagents: finding and reading files, searching code, summarizing, running commands and tests, writing docs, simple well-defined edits.
- Launch several of them in parallel when there are independent light tasks.
- Keep the heavy work yourself: architecture, hard debugging, complex code, decisions.
- Give each subagent a precise, self-contained task and the exact files or commands involved.`

const RESUME_NOTE = `KAIT note: the usage limit has reset and this "continue" was sent automatically by the KAIT plugin, not typed by the user.
Your previous message starting with "⏸ KAIT" was KAIT's automatic pause notice, not your own answer: the work it interrupted is NOT done.
Pick up exactly where the conversation stopped: finish the user's last request or the task in progress (re-check the last tool results if needed). Do not ask what to continue.`

const INITIAL_VIEW: KaitView = {
  settings: { ...L.DEFAULTS, order: [...L.DEFAULTS.order] },
  accounts: [],
  active: null,
  light: null,
  pausedUntil: 0,
  pausedFor: null,
  lastEvent: 'Hazır.',
  lastEventAt: 0,
  now: 0,
}

const VIEW = atom({ plugin: 'kait', key: 'view' } as const, INITIAL_VIEW, { shape: 'view-1' })

type Pause = { until: number; forId: string | null; seq: number; cancel: (() => void) | null }

type Runtime = {
  settings: L.Settings
  tokens: Record<string, string>
  usage: Record<string, L.Usage>
  active: string | null
  lightActive: string | null
  pause: Pause
  lastEvent: string
  lastEventAt: number
  kaitDir: string
  configDir: string
  engineAutoContinue: boolean
  loaded: boolean
  themeReady: boolean
  /** when each account last crossed the threshold, so one crossing is told once */
  warned: Record<string, number>
  readyPromise: Promise<void> | null
  /** readings not yet written to the store */
  dirty: boolean
  persistTimer: { cancel: () => void } | null
  viewTimer: { cancel: () => void } | null
}

type Resp = { status: number; ok: boolean; headers: Record<string, string>; text: string }

// One runtime per loaded copy of the module: a reload starts it over, while
// settings and usage come back from the store.
const rt: Runtime = {
  settings: { ...L.DEFAULTS, order: [...L.DEFAULTS.order] },
  tokens: {},
  usage: {},
  active: null,
  lightActive: null,
  pause: { until: 0, forId: null, seq: 0, cancel: null },
  lastEvent: 'Hazır.',
  lastEventAt: 0,
  kaitDir: '',
  configDir: '',
  engineAutoContinue: false,
  loaded: false,
  themeReady: false,
  warned: {},
  readyPromise: null,
  dirty: false,
  persistTimer: null,
  viewTimer: null,
}

const join = (a: string, b: string) => `${a.replace(/[\\/]+$/, '')}/${b}`

// ---------- loading and saving ----------

async function resolveDirs($: EngineInterface) {
  const home = (await $.env.get('USERPROFILE')) ?? (await $.env.get('HOME')) ?? ''
  const kaitHome = await $.env.get('KAIT_HOME')
  const configDir = await $.env.get('CLAUDE_CONFIG_DIR')
  rt.kaitDir = kaitHome && kaitHome.trim() !== '' ? kaitHome : join(home, '.kaitis')
  rt.configDir = configDir && configDir.trim() !== '' ? configDir : join(home, '.claude')
}

async function loadTokens($: EngineInterface) {
  const found: Record<string, string> = {}
  for (const id of L.KNOWN_ACCOUNTS) {
    try {
      const text = await $.fs.read(join(rt.kaitDir, `${id}.txt`))
      const token = typeof text === 'string' ? L.cleanToken(text) : null
      if (token) found[id] = token
    } catch {
      // no file: the account is not set up
    }
  }
  for (const id of Object.keys(found)) {
    const u = rt.usage[id]
    if (rt.tokens[id] !== found[id] && u?.badToken) rt.usage[id] = { ...u, badToken: false }
  }
  rt.tokens = found
}

function mergeUsage(stored: unknown) {
  if (stored === null || typeof stored !== 'object') return
  for (const [id, u] of Object.entries(stored as Record<string, unknown>)) {
    if (u === null || typeof u !== 'object') continue
    const cand = u as L.Usage
    if (typeof cand.updatedAt !== 'number' || cand.windows === null || typeof cand.windows !== 'object') continue
    const mine = rt.usage[id]
    if (!mine || cand.updatedAt > mine.updatedAt) {
      rt.usage[id] = {
        windows: { ...cand.windows },
        limitedUntil: typeof cand.limitedUntil === 'number' ? cand.limitedUntil : 0,
        badToken: cand.badToken === true,
        updatedAt: cand.updatedAt,
      }
    }
  }
}

async function load($: EngineInterface) {
  await resolveDirs($)
  rt.settings = L.normalizeSettings(await $.store.get('settings'))
  mergeUsage(await $.store.get('usage'))
  const last = (await $.store.get('last')) as { active?: unknown; lightActive?: unknown } | undefined
  if (last && typeof last.active === 'string') rt.active = last.active
  if (last && typeof last.lightActive === 'string') rt.lightActive = last.lightActive
  await loadTokens($)
  rt.loaded = true
}

async function readEngineAutoContinue($: EngineInterface) {
  try {
    const rows = await $.config.list()
    rt.engineAutoContinue = rows.find(r => r.key === 'autoContinueAtUsageLimit')?.value === true
  } catch {
    rt.engineAutoContinue = false
  }
}


function ready($: EngineInterface): Promise<void> {
  if (!rt.readyPromise) {
    rt.readyPromise = load($).catch(() => {
      rt.loaded = true
    })
  }
  return rt.readyPromise
}

async function saveSettings($: EngineInterface) {
  await $.store.set('settings', rt.settings)
}

async function persistUsage($: EngineInterface) {
  try {
    const dirty = rt.dirty
    rt.dirty = false
    const mine = rt.usage
    mergeUsage(await $.store.get('usage'))
    // keep our fresher readings over what another session wrote meanwhile
    for (const [id, u] of Object.entries(mine)) if (!rt.usage[id] || rt.usage[id]!.updatedAt <= u.updatedAt) rt.usage[id] = u
    await $.store.set('usage', rt.usage)
    if (dirty) await $.store.set('last', { active: rt.active, lightActive: rt.lightActive, at: Date.now() })
  } catch {
    rt.dirty = true
  }
}

async function flush($: EngineInterface) {
  if (!rt.dirty) return
  rt.persistTimer?.cancel()
  rt.persistTimer = null
  await persistUsage($)
}

function schedulePersist($: EngineInterface) {
  if (rt.persistTimer) return
  rt.persistTimer = $.clock.after(1500, () => {
    rt.persistTimer = null
    void persistUsage($)
  })
}

// ---------- the view the UI draws ----------

function routable(): string[] {
  const withToken = rt.settings.order.filter(id => rt.tokens[id] !== undefined)
  return withToken.length > 0 ? withToken : [L.BASE]
}

function accountViews(now: number): KaitAccountView[] {
  const s = rt.settings
  const ids = Object.keys(rt.tokens).length > 0 ? s.order : [L.BASE, ...s.order]
  return ids.map(id => {
    const u = rt.usage[id]
    const hasToken = id === L.BASE ? true : rt.tokens[id] !== undefined
    let state = 'unknown'
    if (!hasToken) state = 'no-token'
    else if (u?.badToken) state = 'bad-token'
    else if (u && u.limitedUntil > now) state = 'limited'
    else if (u && !L.isAvailable(u, s.threshold, now)) state = 'full'
    else if (u && u.updatedAt > 0) state = 'ready'
    const windows = u
      ? L.sortWindows(Object.keys(u.windows)).map(name => {
          const w = u.windows[name]!
          return { name, util: L.effectiveUtil(w, now), resetAt: w.resetAt }
        })
      : []
    const free = L.freeAt(u, s.threshold, now)
    return { id, label: L.label(id), hasToken, state, windows, freeAt: Number.isFinite(free) ? free : -1, updatedAt: u?.updatedAt ?? 0 }
  })
}

function buildView(now: number): KaitView {
  return {
    settings: { ...rt.settings, order: [...rt.settings.order] },
    accounts: accountViews(now),
    active: rt.active,
    light: rt.settings.overdrive ? rt.lightActive : null,
    pausedUntil: rt.pause.until,
    pausedFor: rt.pause.forId,
    lastEvent: rt.lastEvent,
    lastEventAt: rt.lastEventAt,
    now,
  }
}

async function publish($: EngineInterface) {
  const view = buildView(Date.now())
  await update($, VIEW, () => view)
}

function schedulePublish($: EngineInterface) {
  if (rt.viewTimer) return
  rt.viewTimer = $.clock.after(250, () => {
    rt.viewTimer = null
    void publish($).catch(() => undefined)
  })
}

function event($: EngineInterface, text: string, toast: boolean) {
  rt.lastEvent = text
  rt.lastEventAt = Date.now()
  if (toast) {
    try {
      $.ui.toast(`KAIT ▸ ${text}`)
    } catch {
      // toasts are best effort
    }
  }
  schedulePublish($)
}

// ---------- account routing ----------

function recordReading($: EngineInterface, id: string, res: Resp) {
  const now = Date.now()
  const parsed = L.parseRateHeaders(res.headers)
  if (Object.keys(parsed.windows).length === 0 && !parsed.rejected && res.status !== 429) return
  const retry = Number.parseFloat(res.headers['retry-after'] ?? '')
  const u = L.applyReading(rt.usage[id], parsed, res.status, now, Number.isFinite(retry) ? retry : undefined)
  rt.usage[id] = u
  rt.dirty = true
  if (!L.isAvailable(u, rt.settings.threshold, now)) {
    if (now - (rt.warned[id] ?? 0) > 10 * 60_000) {
      rt.warned[id] = now
      const top = Math.max(0, ...Object.values(u.windows).map(w => L.effectiveUtil(w, now)))
      event($, `${L.label(id)} doldu (%${Math.round(top)}).`, false)
    }
  } else {
    delete rt.warned[id]
  }
  schedulePersist($)
  schedulePublish($)
}

function headersFor(original: Record<string, string>, token: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(original)) {
    if (k.toLowerCase() === 'authorization') continue
    out[k] = v
  }
  out['authorization'] = `Bearer ${token}`
  return out
}

function asResp(r: unknown): Resp | null {
  if (r === null || typeof r !== 'object') return null
  const box = r as { value?: unknown }
  const v = (box.value !== undefined && box.value !== null && typeof box.value === 'object' ? box.value : r) as Partial<Resp>
  if (typeof v.status !== 'number') return null
  return { status: v.status, ok: v.ok === true, headers: v.headers ?? {}, text: v.text ?? '' }
}

function noteActive($: EngineInterface, kind: 'heavy' | 'light', id: string) {
  if (kind === 'heavy') {
    if (rt.active !== null && rt.active !== id) event($, `${L.label(rt.active)} → ${L.label(id)} geçildi.`, true)
    rt.active = id
  } else {
    rt.lightActive = id
  }
  rt.dirty = true
  schedulePublish($)
}

function markBadToken($: EngineInterface, id: string) {
  rt.usage[id] = { ...(rt.usage[id] ?? L.emptyUsage()), badToken: true, updatedAt: Date.now() }
  rt.dirty = true
  event($, `${L.label(id)} kodu reddedildi (401). Yeni kod al: claude setup-token`, true)
  schedulePersist($)
}

// ---------- waiting when every account is full ----------

function anyFree(now: number): boolean {
  const s = rt.settings
  const accounts = routable()
  if (s.mode === 'wait') return L.isAvailable(rt.usage[accounts[0]!], s.threshold, now)
  return accounts.some(id => L.isAvailable(rt.usage[id], s.threshold, now))
}

function schedulePause($: EngineInterface, now: number): number {
  const s = rt.settings
  const ef = L.earliestFree(s, routable(), rt.usage, now)
  const until = (ef ? Math.max(ef.at, now) : now + 30 * 60_000) + 60_000
  if (rt.pause.cancel && Math.abs(rt.pause.until - until) < 90_000) return rt.pause.until
  rt.pause.cancel?.()
  const seq = rt.pause.seq + 1
  const timer = $.clock.after(Math.max(1000, until - now), () => {
    void resume($, seq)
  })
  rt.pause = { until, forId: ef?.id ?? null, seq, cancel: () => timer.cancel() }
  const who = ef ? L.label(ef.id) : 'Hesap'
  event(
    $,
    `Hesaplar dolu. ${who} ${L.fmtClock(until, now)}'de açılıyor (${L.fmtDuration(until - now)}).${s.autoContinue ? ' Sonra kendim devam edeceğim.' : ''}`,
    true,
  )
  return until
}

async function resume($: EngineInterface, seq: number) {
  if (rt.pause.seq !== seq) return
  rt.pause = { until: 0, forId: null, seq, cancel: null }
  const s = rt.settings
  if (!s.autoContinue || s.mode === 'off') {
    event($, 'Limit sıfırlandı. Devam edebilirsin.', true)
    return
  }
  event($, `Limit sıfırlandı. "${s.continueText}" gönderiliyor.`, true)
  try {
    await $.prompt.submit({ text: s.continueText })
  } catch {
    event($, 'Otomatik devam gönderilemedi. "devam et" yazman yeterli.', true)
  }
}

// ---------- theme ----------

async function ensureThemeFile($: EngineInterface): Promise<boolean> {
  try {
    const want = await $.fs.read(join($.plugin.root, 'themes/kait.json'))
    const path = join(rt.configDir, `themes/${THEME_SLUG}.json`)
    let have: unknown = null
    try {
      have = await $.fs.read(path)
    } catch {
      have = null
    }
    if (typeof want === 'string' && have !== want) await $.fs.write(path, want)
    rt.themeReady = true
  } catch {
    rt.themeReady = false
  }
  return rt.themeReady
}

const THEME_VALUE = `custom:${THEME_SLUG}`

/**
 * Claude Code reads its theme from the user's settings.json when it starts, so
 * the theme is switched there: on, it remembers the theme it replaces; off, it
 * puts that one back. A file that is not plain JSON is left alone.
 */
async function applyTheme($: EngineInterface, on: boolean): Promise<'set' | 'same' | 'failed'> {
  const path = join(rt.configDir, 'settings.json')
  let text = ''
  try {
    const t = await $.fs.read(path)
    text = typeof t === 'string' ? t : ''
  } catch {
    text = ''
  }
  let obj: Record<string, unknown> = {}
  if (text.trim() !== '') {
    try {
      const parsed: unknown = JSON.parse(text)
      if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return 'failed'
      obj = parsed as Record<string, unknown>
    } catch {
      return 'failed'
    }
  }
  const current = typeof obj.theme === 'string' ? obj.theme : undefined
  if (on) {
    if (!(await ensureThemeFile($))) return 'failed'
    if (current === THEME_VALUE) return 'same'
    await $.store.set('prevTheme', current ?? null)
    obj.theme = THEME_VALUE
  } else {
    if (current !== THEME_VALUE) return 'same'
    const prev = await $.store.get('prevTheme')
    obj.theme = typeof prev === 'string' && prev !== THEME_VALUE ? prev : 'dark'
  }
  await $.fs.write(path, `${JSON.stringify(obj, null, 2)}
`)
  return 'set'
}

// ---------- the menu's actions ----------

async function changeSettings($: EngineInterface, fn: (s: L.Settings) => void, note: string) {
  const s = { ...rt.settings, order: [...rt.settings.order] }
  fn(s)
  rt.settings = L.normalizeSettings(s)
  await saveSettings($)
  event($, note, false)
  await publish($)
}

async function toggleOverdrive($: EngineInterface) {
  const on = !rt.settings.overdrive
  await changeSettings($, s => void (s.overdrive = on), on ? 'OVERDRIVE açıldı: ağır işler Ultra, hafif işler Pro.' : 'Overdrive kapandı.')
  if (on && routable().length < 2) event($, 'Overdrive için iki hesabın kodu gerekli (ultra.txt ve pro.txt).', true)
}

async function toggleTheme($: EngineInterface) {
  const on = !rt.settings.theme
  const done = await applyTheme($, on)
  await $.store.set('themeApplied', on)
  const note =
    done === 'failed'
      ? 'Tema ayar dosyasına yazılamadı (settings.json düz JSON değil).'
      : on
        ? 'Siyah-kırmızı tema açıldı. Claude yeniden açılınca görünür.'
        : 'Tema kapandı. Claude yeniden açılınca eski temaya döner.'
  await changeSettings($, s => void (s.theme = on), note)
}

async function reloadTokens($: EngineInterface) {
  await loadTokens($)
  const ids = Object.keys(rt.tokens)
  event($, ids.length === 0 ? `Kod bulunamadı: ${rt.kaitDir}` : `${ids.length} hesap kodu okundu: ${ids.map(L.label).join(', ')}.`, false)
  await publish($)
}

async function closeMenu($: EngineInterface) {
  await $.ui.close({ id: MENU_ID })
}

const THRESHOLD_STEPS = [80, 85, 90, 95, 98, 100]

function makeActions($: EngineInterface): MenuActions {
  return {
    cycleMode: () =>
      changeSettings($, s => void (s.mode = s.mode === 'switch' ? 'wait' : s.mode === 'wait' ? 'off' : 'switch'), 'Mod değişti.'),
    swapOrder: () => changeSettings($, s => void s.order.reverse(), 'Hesap sırası değişti.'),
    cycleThreshold: () =>
      changeSettings(
        $,
        s => {
          const i = THRESHOLD_STEPS.indexOf(s.threshold)
          s.threshold = i < 0 ? 95 : THRESHOLD_STEPS[(i + 1) % THRESHOLD_STEPS.length]!
        },
        'Eşik değişti.',
      ),
    toggleReturn: () => changeSettings($, s => void (s.returnToPrimary = !s.returnToPrimary), 'Asıl hesaba dönüş ayarı değişti.'),
    toggleOverdrive: () => toggleOverdrive($),
    toggleTheme: () => toggleTheme($),
    toggleFire: () => changeSettings($, s => void (s.fire = !s.fire), 'Ateş efekti ayarı değişti.'),
    toggleAutoContinue: () => changeSettings($, s => void (s.autoContinue = !s.autoContinue), 'Otomatik devam ayarı değişti.'),
    reloadTokens: () => reloadTokens($),
    close: () => closeMenu($),
  }
}

function statusText(): string {
  const now = Date.now()
  const lines = accountViews(now).map(a => {
    const w = a.windows.map(x => `${L.windowLabel(x.name)} %${Math.round(x.util)}`).join(' · ') || 'veri yok'
    return `${a.id === rt.active ? '▶' : ' '} ${a.label}: ${a.hasToken ? w : 'kod yok'} [${a.state}]`
  })
  const s = rt.settings
  lines.push(`Mod: ${s.mode} · Sıra: ${s.order.map(L.label).join(' → ')} · Eşik: %${s.threshold} · Overdrive: ${s.overdrive ? 'AÇIK' : 'kapalı'}`)
  if (rt.pause.until > now) lines.push(`Bekleniyor: ${L.fmtClock(rt.pause.until, now)} (${L.fmtDuration(rt.pause.until - now)})`)
  return lines.join('\n')
}

async function refresh($: EngineInterface) {
  try {
    mergeUsage(await $.store.get('usage'))
    rt.settings = L.normalizeSettings(await $.store.get('settings'))
    await loadTokens($)
  } catch {
    // next tick
  }
  await publish($).catch(() => undefined)
}

async function startSession($: EngineInterface) {
  await ready($)
  await readEngineAutoContinue($)
  // The theme is on by default: put it in place once, the first time.
  if (rt.settings.theme && (await $.store.get('themeApplied')) !== true) {
    const done = await applyTheme($, true)
    if (done !== 'failed') {
      await $.store.set('themeApplied', true)
      if (done === 'set') event($, 'Siyah-kırmızı tema kuruldu. Claude yeniden açılınca görünür.', true)
    }
  } else if (rt.settings.theme) {
    await ensureThemeFile($)
  }
  try {
    await $.command.register({ name: COMMAND, description: 'KAIT: hesaplar, Overdrive ve ayarlar menüsü' })
  } catch {
    // registered already
  }
  try {
    await $.agent.register({ name: LIGHT_AGENT, description: LIGHT_DESCRIPTION, prompt: LIGHT_PROMPT, model: 'sonnet' })
  } catch {
    // overdrive works without the worker; the model then keeps all work
  }
  $.clock.every(30_000, () => {
    void refresh($)
  })
  await publish($)
}

async function routeRequest(
  $: EngineInterface,
  e: { url: string; init?: { method?: string; headers?: Record<string, string>; body?: unknown } },
  send: (headers: Record<string, string> | null) => Promise<unknown>,
): Promise<unknown> {
  await ready($)
  const s = rt.settings
  const original = e.init?.headers ?? {}
  const hasAuth = Object.keys(original).some(k => k.toLowerCase() === 'authorization')
  const accounts = routable()

  // Nothing to route: the session's own login. Still read its usage.
  if (accounts[0] === L.BASE || !hasAuth) {
    const r = await send(null)
    const res = asResp(r)
    if (res) recordReading($, L.BASE, res)
    return r
  }

  const body = typeof e.init?.body === 'string' ? e.init.body : ''
  const kind: 'heavy' | 'light' = s.overdrive && L.isLightRequest(body) ? 'light' : 'heavy'
  let id = L.pickAccount(s, accounts, rt.usage, Date.now(), { kind, current: kind === 'heavy' ? rt.active : rt.lightActive })
  // Every account past the threshold but the step gate let this through (a
  // subagent racing it): send on the one that frees first.
  if (id === null) id = L.earliestFree(s, accounts, rt.usage, Date.now())?.id ?? accounts[0]!

  const tried = new Set<string>()
  const sendOn = async (target: string) => {
    tried.add(target)
    const token = rt.tokens[target]
    const r = await send(token ? headersFor(original, token) : null)
    return { r, res: asResp(r) }
  }

  let { r, res } = await sendOn(id)
  for (let hop = 0; hop < 4 && res; hop++) {
    if (res.status === 401) {
      markBadToken($, id)
      const alt = accounts.find(a => !tried.has(a) && L.isAvailable(rt.usage[a], s.threshold, Date.now()))
      if (alt) {
        id = alt
        ;({ r, res } = await sendOn(id))
        continue
      }
      // No other account: the session's own login keeps the work going.
      r = await send(null)
      res = asResp(r)
      id = L.BASE
      break
    }
    recordReading($, id, res)
    if (res.status === 429 && s.mode === 'switch') {
      const alt = L.pickAccount(s, accounts.filter(a => !tried.has(a)), rt.usage, Date.now(), { kind, current: null })
      if (!alt) break
      event($, `${L.label(id)} sınırda → istek ${L.label(alt)} ile anında tekrar gönderildi.`, true)
      id = alt
      ;({ r, res } = await sendOn(id))
      continue
    }
    break
  }
  if (res && id !== L.BASE && res.status !== 401) noteActive($, kind, id)
  return r
}

function pauseText(now: number, until: number): string {
  const s = rt.settings
  return `⏸ KAIT: hesaplar %${s.threshold} sınırında. ${L.fmtClock(until, now)}'de (${L.fmtDuration(until - now)} sonra) ${
    s.autoContinue ? 'kaldığım yerden otomatik devam edeceğim.' : 'devam edebilirsin.'
  }`
}

async function gateStep($: EngineInterface): Promise<string | null> {
  await ready($)
  const now = Date.now()
  if (rt.settings.mode === 'off' || anyFree(now)) return null
  const until = schedulePause($, now)
  return pauseText(now, until)
}

async function afterTurn($: EngineInterface, reason: string) {
  await flush($)
  if (reason === 'error' && rt.loaded && rt.settings.mode !== 'off' && !anyFree(Date.now()) && !rt.engineAutoContinue) {
    schedulePause($, Date.now())
  }
}

function dropPendingResume($: EngineInterface) {
  if (rt.pause.cancel && anyFree(Date.now())) {
    rt.pause.cancel()
    rt.pause = { until: 0, forId: null, seq: rt.pause.seq + 1, cancel: null }
    schedulePublish($)
  }
}

async function runCommand($: EngineInterface, args: string) {
  await ready($)
  const arg = args.trim().toLowerCase()
  if (arg === 'overdrive') {
    await toggleOverdrive($)
    return { text: rt.settings.overdrive ? 'KAIT OVERDRIVE açık.' : 'KAIT Overdrive kapalı.', isTextDisplayOnly: true as const }
  }
  if (arg === 'durum' || arg === 'status') return { text: statusText(), isTextDisplayOnly: true as const }
  await publish($)
  await $.ui.open({ id: MENU_ID, title: 'KAIT', focus: true, closeOnEscape: true, rows: 40 })
  return { text: 'KAIT menüsü açıldı.', isTextDisplayOnly: true as const }
}

const overdriveOn = () => rt.settings.overdrive && routable().length >= 2

export const register: Register = on => {
  on('http.fetch', async ($, e, next) => {
    if (next.origin.plugin !== 'engine' || !L.isMessagesRequest(e.url, e.init?.method)) return next(e)
    return routeRequest($, e, headers => (headers ? next({ ...e, init: { ...e.init, headers } }) : next(e))) as ReturnType<typeof next>
  }).catch(($, e, next) => next(e))

  on('turn.step', async function* ($, e, next) {
    const text = await gateStep($)
    if (text === null) return yield* next(e)
    yield { kind: 'text', index: 0, text }
    yield { kind: 'stop', stopReason: 'end_turn', usage: null }
    return { turnId: e.turnId, index: e.index, answer: text, toolUses: [], stopReason: 'end_turn', usage: null }
  })

  on('turn.complete', async ($, e, next) => {
    const r = await next(e)
    await afterTurn($, e.reason)
    return r
  })

  on('prompt.submit', async ($, e, next) => {
    // A prompt the person types while we wait takes over from our pending "devam".
    if (e.origin.kind === 'composer') dropPendingResume($)
    // Our own "devam et" tells the model what happened, out of the person's sight.
    if (e.origin.kind === 'plugin' && e.origin.name === 'kait') return next({ ...e, context: [...(e.context ?? []), RESUME_NOTE] })
    return next(e)
  }).catch(($, e, next) => next(e))

  on('prompt.compose', async ($, e, next) => {
    const r = await next(e)
    if (!overdriveOn()) return r
    return { ...r, sections: [...r.sections, { id: 'kait-overdrive', text: OVERDRIVE_SECTION, scope: 'session' }] }
  })

  on('agent.offer', { agent: `kait:${LIGHT_AGENT}` }, async ($, e, next) => (overdriveOn() ? next(e) : { isOffered: false })).catch(
    ($, e, next) => next(e),
  )

  on('ui.render', { component: 'Pane', requestId: MENU_ID }, async ($, e) => {
    const view = await read($, VIEW)
    return renderMenu($, e, view, makeActions($), rt.kaitDir)
  })

  on('ui.render', { component: 'StatusLine' }, async ($, e, next) => {
    const view = await read($, VIEW)
    const rest = await next(e)
    return renderStatusLine($, e, view, rest)
  }).catch(($, e, next) => next(e))

  on('ui.render', { component: 'Underlay' }, async ($, e, next) => {
    const view = await read($, VIEW)
    if (!view.settings.overdrive || !view.settings.fire) return next(e)
    const tbl = $.ui.resolve(e)
    if (!('Client' in tbl)) return next(e)
    const { Box } = tbl
    return (
      <Box width="100%" height="100%">
        <tbl.Client key="fire" module="./fire.tsx" props={{ mode: 'full' }} width="100%" height="100%" />
      </Box>
    )
  }).catch(($, e, next) => next(e))

  // Overdrive's fire on the main screen, where there is no underlay: a band of
  // embers rising just above the prompt.
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const view = await read($, VIEW)
    if (!view.settings.overdrive || !view.settings.fire || e.viewport?.isFullscreen === true) return next(e)
    const tbl = $.ui.resolve(e)
    if (!('Client' in tbl)) return next(e)
    const props = e.props as { bodyColumns?: number; hasSurvey?: boolean }
    if (props.hasSurvey === true) return next(e)
    const cols = Math.max(20, props.bodyColumns ?? e.viewport?.columns ?? 80)
    return (
      <tbl.Box flexDirection="column">
        <tbl.Client key="band-fire" module="./fire.tsx" props={{ mode: 'band' }} width={cols} height={3} />
      </tbl.Box>
    )
  }).catch(($, e, next) => next(e))

  on('session.end', async ($, e, next) => {
    await flush($).catch(() => undefined)
    return next(e)
  })

  on('session.start', async ($, e, next) => {
    const r = await next(e)
    await startSession($)
    return r
  })

  on('command.run', { command: COMMAND }, async ($, e) => runCommand($, e.args)).catch(() => ({
    text: 'KAIT menüsü açılamadı. /kait durum ile metin olarak bakabilirsin.',
    isTextDisplayOnly: true as const,
  }))
}
