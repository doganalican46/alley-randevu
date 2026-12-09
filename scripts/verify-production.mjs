import process from 'node:process'
import { URL } from 'node:url'

const baseUrl = process.env.PRODUCTION_URL ?? 'https://alley-randevu.netlify.app'
const checks = [
  ['/', 'text/html'],
  ['/login', 'text/html'],
  ['/register', 'text/html'],
  ['/platform', 'text/html'],
  ['/b/alley-barber', 'text/html'],
  ['/b/alley-barber/book', 'text/html'],
  ['/manifest.webmanifest', 'application/manifest+json'],
  ['/sw.js', 'application/javascript']
]

let failed = false
for (const [path, expectedType] of checks) {
  const response = await globalThis.fetch(new URL(path, baseUrl), { redirect: 'manual' })
  const contentType = response.headers.get('content-type') ?? ''
  const passed = response.ok && contentType.includes(expectedType)
  globalThis.console.log(`${passed ? 'OK' : 'FAIL'} ${path} ${response.status} ${contentType}`)
  if (!passed) failed = true
}

const homeResponse = await globalThis.fetch(new URL('/', baseUrl))
const requiredHeaders = [
  ['content-security-policy', "default-src 'self'"],
  ['x-content-type-options', 'nosniff'],
  ['referrer-policy', 'strict-origin-when-cross-origin']
]
for (const [header, expectedValue] of requiredHeaders) {
  const value = homeResponse.headers.get(header) ?? ''
  const passed = value.toLowerCase().includes(expectedValue.toLowerCase())
  globalThis.console.log(`${passed ? 'OK' : 'FAIL'} header ${header} ${value || 'missing'}`)
  if (!passed) failed = true
}

if (failed) process.exitCode = 1
