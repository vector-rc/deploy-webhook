// import { spawn } from 'bun'

const PORT = process.env.PORT || 8000
const TOKEN = process.env.DEPLOY_TOKEN

const server = Bun.serve({
	port: PORT,

	routes: {
		// Static routes
		'/status': new Response('OK'),

		// Per-HTTP method handlers
		'/:script': {
			POST: async (req) => {
				console.log('POST deploy ')

				// --- AUTH (Bearer) ---
				const authHeader = req.headers.get('authorization')
				if (!authHeader || authHeader !== `Bearer ${TOKEN}`) {
					return new Response('Unauthorized', { status: 401 })
				}
				const scriptName = req.params.script
				const body = await req.json()

				// --- Ejecutar script ---
				try {
					const child = spawn({
						cmd: ['sh', `./deploy-${scriptName}.sh`, body.args.$1, body.args.$2],
						stdout: 'pipe',
						stderr: 'pipe',
					})

					const outReader = child.stdout.getReader()
					const errReader = child.stderr.getReader()

					const decoder = new TextDecoder()

					const stream = new ReadableStream({
						start(controller) {
							let errDone = false
							let outDone = false

							async function er() {
								const r = await errReader.read()
								const d = {
									...r,
									type: 'err',
									text: decoder.decode(r.value),
								}
								// console.log(d);

								errDone = r.done
								if (!r.done) {
									controller.enqueue(`[${d.type}]: ${d.text}`)
									er()
								}

								if (errDone && outDone) controller.close()
							}

							async function or() {
								const r = await outReader.read()
								const d = {
									...r,
									type: 'out',
									text: decoder.decode(r.value),
								}
								// console.log(d);

								outDone = r.done
								if (!r.done) {
									controller.enqueue(`[${d.type}]: ${d.text}`)
									or()
								}

								if (errDone && outDone) controller.close()
							}

							or()
							er()
						},
					})

					// El stream que retornamos a la API

					return new Response(stream, {
						headers: {
							'Content-Type': 'text/plain',
							'Transfer-Encoding': 'chunked',
						},
					})
				} catch (err) {
					console.error(err)
					return new Response('Error ejecutando deploy', { status: 500 })
				}
			},
			GET: async (req) => {
				console.log('GET logs docker ')

				// --- AUTH (Bearer) ---
				const authHeader = req.headers.get('authorization')
				if (!authHeader || authHeader !== `Bearer ${TOKEN}`) {
					return new Response('Unauthorized', { status: 401 })
				}
				const scriptName = req.params.script

				// --- Ejecutar script ---
				try {
					const child = spawn({
						cmd: ['docker', `logs`, '-f', 'wad'],
						stdout: 'pipe',
						stderr: 'pipe',
					})

					const outReader = child.stdout.getReader()
					const errReader = child.stderr.getReader()

					const decoder = new TextDecoder()

					const stream = new ReadableStream({
						start(controller) {
							let errDone = false
							let outDone = false

							async function er() {
								const r = await errReader.read()
								const d = {
									...r,
									type: 'err',
									text: decoder.decode(r.value),
								}
								// console.log(d);

								errDone = r.done
								if (!r.done) {
									controller.enqueue(`[${d.type}]: ${d.text}`)
									er()
								}

								if (errDone && outDone) controller.close()
							}

							async function or() {
								const r = await outReader.read()
								const d = {
									...r,
									type: 'out',
									text: decoder.decode(r.value),
								}
								// console.log(d);

								outDone = r.done
								if (!r.done) {
									controller.enqueue(`[${d.type}]: ${d.text}`)
									or()
								}

								if (errDone && outDone) controller.close()
							}

							or()
							er()
						},
					})

					// El stream que retornamos a la API

					return new Response(stream, {
						headers: {
							'Content-Type': 'text/plain',
							'Transfer-Encoding': 'chunked',
						},
					})
				} catch (err) {
					console.error(err)
					return new Response('Error ejecutando deploy', { status: 500 })
				}
			},
		},
		'/:script/logs': {
			GET: async (req) => {
				console.log('GET logs docker ')

				// --- AUTH (Bearer) ---
				const authHeader = req.headers.get('authorization')
				if (!authHeader || authHeader !== `Bearer ${TOKEN}`) {
					return new Response('Unauthorized', { status: 401 })
				}
				const scriptName = req.params.script
				const dockerContainerName = scriptName === 'wearedata' ? 'wad' : 'notionerp'
				const { searchParams } = new URL(req.url)
				const lines = searchParams.get('lines') ?? 100
				// --- Ejecutar script ---
				try {
					const child = spawn({
						cmd: ['docker', `logs`, dockerContainerName, '-n', String(lines)],
						stdout: 'pipe',
						stderr: 'pipe',
					})

					const outReader = child.stdout.getReader()
					const errReader = child.stderr.getReader()

					const decoder = new TextDecoder()

					const stream = new ReadableStream({
						start(controller) {
							let errDone = false
							let outDone = false

							async function er() {
								const r = await errReader.read()
								const d = {
									...r,
									type: 'err',
									text: decoder.decode(r.value),
								}
								// console.log(d);

								errDone = r.done
								if (!r.done) {
									controller.enqueue(`[${d.type}]: ${d.text}`)
									er()
								}

								if (errDone && outDone) controller.close()
							}

							async function or() {
								const r = await outReader.read()
								const d = {
									...r,
									type: 'out',
									text: decoder.decode(r.value),
								}
								// console.log(d);

								outDone = r.done
								if (!r.done) {
									controller.enqueue(`[${d.type}]: ${d.text}`)
									or()
								}

								if (errDone && outDone) controller.close()
							}

							or()
							er()
						},
					})

					// El stream que retornamos a la API

					return new Response(stream, {
						headers: {
							'Content-Type': 'text/plain',
							'Transfer-Encoding': 'chunked',
						},
					})
				} catch (err) {
					console.error(err)
					return new Response('Error ejecutando deploy', { status: 500 })
				}
			},
		},
	},
	fetch: async (req) => {
		return new Response('Not Found', { status: 404 })
	},
})

console.log(`🚀 Deploy webhook escuchando en http://${server.hostname}:${server.port}`)
