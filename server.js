import express from 'express'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'

const root = resolve(process.env.SOUKAI_DIR || '../Suokai', 'packages/server/src')
const { createSoukaiServer } = await import(pathToFileURL(resolve(root, 'index.js')))
const { loadConfig } = await import(pathToFileURL(resolve(root, 'config.js')))
const stack = createSoukaiServer({ ...loadConfig(), serveDemo: false })
stack.app.use(express.static('dist'))
const { port } = await stack.listen(Number(process.env.PORT || 8080), process.env.HOST || '127.0.0.1')
console.log('WORLD OF TELETANKS · Soukai · http://localhost:' + port)
