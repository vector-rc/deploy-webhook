import { spawn } from 'bun'
import { TOML } from "bun";
import fs from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from "util";

interface Command {
	name: string
	description?: string
	path?: string
	script?: string
	logs_path: string
	args: string[]
	auth_token?: string
}

interface Config {
	auth_token: string
	server_port: number
	commands: Command[]
}


const { values, positionals } = parseArgs({
	args: Bun.argv,
	options: {
		config: {
			type: "string",
			short: 'c',
			default: "./config.toml",
		},
		port: {
			type: "string",
			short: 'p',
		},
	},
	strict: true,
	allowPositionals: true,
});

console.log(path.dirname('/home/tmp/logs/ls-files'));

const CONFIG_PATH = values.config || './config.toml';

const config = TOML.parse(await Bun.file(CONFIG_PATH).text()) as Config;

const PORT = Number(values.port) || config.server_port || process.env.PORT || 6034;


const server = Bun.serve({
	port: PORT,

	routes: {
		// Static routes
		'/status': new Response('OK'),
		'/commands': {
			GET: async (req) => {
				const config = TOML.parse(await Bun.file(CONFIG_PATH).text()) as Config;

				const authHeader = req.headers.get('authorization')
				if (!authHeader || authHeader !== `Bearer ${config.auth_token}`) {
					return new Response('Unauthorized', { status: 401 })
				}

				return new Response(JSON.stringify(config.commands.map((c) => ({ name: c.name, description: c.description, args: c.args }))), {
					headers: {
						'Content-Type': 'application/json',
					},
				})
			}
		},
		// Per-HTTP method handlers
		'/:command': {
			POST: async (req) => {
				console.log('POST deploy ')

				const commandName = req.params.command
				const config = TOML.parse(await Bun.file(CONFIG_PATH).text()) as Config;
				const command = config.commands.find((c) => c.name === commandName)

				if (!command) {
					return new Response(`Command ${commandName} not found`, { status: 404 })
				}

				// --- AUTH (Bearer) ---
				const authHeader = req.headers.get('authorization')
				if (!authHeader || authHeader !== `Bearer ${command.auth_token || config.auth_token}`) {
					return new Response('Unauthorized', { status: 401 })
				}
				const body = req.body ? await req.json() : {};

				// --- Ejecutar script ---
				try {
					const args = command.args.map((arg: string) => body.args[arg] || '')

					const logsPath = command.logs_path || path.join(process.cwd(), 'logs')

					await fs.mkdir(logsPath, { recursive: true });

					const file = Bun.file(path.join(logsPath, `${command.name}_${Date.now()}.log`))
					const writer = file.writer();


					if (!command.path) {
						// save logs in path command.logs_path
						Bun.write(`${commandName}.sh`, command.script || '#!/bin/bash\necho "No script provided"')
						command.path = `./${commandName}.sh`
					}

					const child = spawn({
						cmd: ['sh', command.path, ...args],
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
									writer.write(d.text)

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
									writer.write(d.text)
									or()
								}

								if (errDone && outDone) controller.close()
							}

							or()
							er()
						},
					})


					const response = new Response(stream, {
						headers: {
							'Content-Type': 'text/plain',
							'Transfer-Encoding': 'chunked',
						},
					})

					return response
				} catch (err) {
					console.error(err)
					return new Response('Error ejecutando deploy', { status: 500 })
				}
			}
		}
	},
	fetch: async (req) => {
		return new Response('Not Found', { status: 404 })
	},
})

console.log(`🚀 Deploy webhook escuchando en http://${server.hostname}:${server.port}`)
