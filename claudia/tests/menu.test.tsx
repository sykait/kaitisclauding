import { expect,mock,test } from 'claude-code/testing'

const PANE = {
	plugin: 'claudia',
	component: 'Pane',
	requestId: 'claudia',
	props: { title: 'Claudia',isFocused: true,bodyColumns: 72,placement: 'dock',scroll: { offset: 0,bodyRows: 40 },view: {} },
} as const

test('the menu adds a provider, fetches its models, picks one and uses it, on every surface',async ($,on) => {
	mock.clock(on,{ now: Date.UTC(2026,11,10) })
	mock.store(on)
	mock.env(on,{ CLAUDIA_HOME: '/home/me/.claudia',OS: 'Windows_NT' })
	const files: Record<string,string> = {}
	const asked: string[] = []
	// the kit hands hooks the path as the platform spells it
	const conf = () => JSON.parse(Object.entries(files).find(([k]) => k.replace(/\\/g,'/').endsWith('/home/me/.claudia/providers.json'))?.[1] ?? 'null')
	on('fs.exists',($,e) => ({ value: e.path in files }))
	on('fs.read',($,e) => (e.path in files ? { value: files[e.path]! } : { deny: 'ENOENT' }))
	on('fs.write',($,e) => {
		files[e.path] = e.text
		return { value: undefined }
	})
	on('session.id',() => ({ value: 'sid-1' }))
	on('ui.toast',() => ({ value: undefined }))
	on('ui.invalidate',() => ({ value: undefined }))
	on('http.fetch',($,e) => {
		asked.push(`${e.url} ${e.init?.headers?.authorization ?? ''}`)
		const text = e.url.endsWith('/models') ? JSON.stringify({ data: [{ id: 'gpt-b' },{ id: 'gpt-a' }] }) : JSON.stringify({ data: { total_credits: 5,total_usage: 1.5 } })
		return { value: { status: 200,ok: true,headers: {},text } }
	})

	for (const surface of ['terminal','desktop'] as const) {
		const ui = await $.ui.mount({ ...PANE,surface })
		expect((await ui.find({ type: 'Text',text: /^ACCOUNTS$/ }))?.text).toBe('ACCOUNTS')

		await ui.press({ key: 'tab-providers' })
		if (surface === 'terminal') {
			expect((await ui.find({ type: 'Text',text: /None yet/ }))?.text).toContain('None yet')
			await ui.input({ key: 'add-0',text: 'sk-or-v1-secret' })
		}
		expect(conf().providers[0]).toMatchObject({ id: 'openrouter',format: 'openai',key: 'sk-or-v1-secret',models: ['gpt-a','gpt-b'] })
		expect(asked).toContain('https://openrouter.ai/api/v1/models Bearer sk-or-v1-secret')
		expect((await ui.find({ type: 'Text',text: /2 models · \$3\.50/ }))?.text).toContain('openrouter.ai/api/v1')

		await ui.press({ key: 'm-gpt-b' })
		await ui.press({ key: 'use' })
		expect([conf().active,conf().providers[0].model]).toEqual(['openrouter','gpt-b'])
		expect((await ui.find({ type: 'Text',text: /PROVIDER: openrouter · gpt-b/ }))?.text).toBe('● PROVIDER: openrouter · gpt-b')

		await ui.press({ key: 'use' })
		expect(conf().active).toBe(null)

		await ui.press({ key: 'tab-prompt' })
		expect((await ui.find({ type: 'Text',text: /^LAZY MODE$/ }))?.text).toBe('LAZY MODE')
		await ui.press({ key: 'lazy' })
		expect((await ui.find({ type: 'Text',text: /^ ultra$/ }))?.text).toBe(' ultra')
		for (let i = 0; i < 3; i++) await ui.press({ key: 'lazy' })
		expect((await ui.find({ type: 'Text',text: /^ full$/ }))?.text).toBe(' full')
		await ui.press({ key: 'tab-accounts' })
		await ui.unmount()
	}
})
