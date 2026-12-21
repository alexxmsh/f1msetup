
import { chromium } from 'playwright-core'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import assert from 'node:assert/strict'

const root = path.resolve(process.argv[2] || '.')

const types = {
    '.html': 'text/html',
    '.js': 'text/javascript',
    '.mjs': 'text/javascript',
    '.webp': 'image/webp',
    '.css': 'text/css',
    '.json': 'application/json',
    '.png': 'image/png',
    '.svg': 'image/svg+xml',
    '.woff2': 'font/woff2',
    '.ico': 'image/x-icon'
}

// HTML and JSON-LD metadata
const html = await readFile(
    path.join(root, 'index.html'),
    'utf8'
)

const metadataMatch = html.match(
    /<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/i
)

assert.ok(metadataMatch, 'Missing JSON-LD metadata')

const metadata = JSON.parse(metadataMatch[1])

assert.equal(metadata['@type'], 'WebApplication')
assert.equal(metadata.offers.price, 0)
assert.equal(metadata.url, 'https://alexxmsh.github.io/f1msetup/')

// Application version
const versionElement = html.match(
    /<div\b[^>]*\bid\s*=\s*["']app-version["'][^>]*>([\s\S]*?)<\/div>/i
)

assert.ok(
    versionElement,
    'Missing #app-version in index.html'
)

const versionText = versionElement[1]
    .replace(/<[^>]*>/g, ' ')
    .trim()

const version = versionText.match(
    /\bv\s*(\d+(?:\.\d+)+)\b/i
)

assert.ok(
    version,
    'Missing application version in #app-version'
)

assert.equal(
    metadata.softwareVersion,
    version[1],
    'Application version does not match JSON-LD metadata'
)

console.log(`Application version ${version[1]} OK`)

// SEO validation
assert.match(
    html,
    /<title>F1 Manager 2024 Setup Calculator \| F1M24 Setup<\/title>/
)

assert.match(
    html,
    /<link rel="canonical" href="https:\/\/alexxmsh.github.io\/f1msetup\/">/
)

console.log('SEO metadata OK')

// Manifest and service worker
const manifest = JSON.parse(
    await readFile(path.join(root, 'manifest.json'), 'utf8')
)

const worker = await readFile(
    path.join(root, 'service-worker.js'),
    'utf8'
)

const assetsMatch = worker.match(
    /const\s+assets\s*=\s*(\[[\s\S]*?\])/
)

assert.ok(
    assetsMatch,
    'Missing assets array in service-worker.js'
)

const assets = JSON.parse(assetsMatch[1])

// Validate cached assets
for (const asset of assets) {
    assert.ok(
        (await readFile(path.join(root, asset))).length,
        `Missing or empty asset: ${asset}`
    )
}

console.log('Service worker assets OK')

// Validate manifest icons and screenshots
for (const item of [
    ...manifest.icons,
    ...(manifest.screenshots || [])
]) {
    const data = await readFile(path.join(root, item.src))

    assert.equal(
        data.readUInt32BE(16) + 'x' + data.readUInt32BE(20),
        item.sizes,
        `Invalid image dimensions: ${item.src}`
    )
}

// Require only application icons to be cached.
// Manifest screenshots are not required for offline operation.
for (const item of manifest.icons) {
    assert.ok(
        assets.includes(item.src),
        `Icon not cached: ${item.src}`
    )
}

console.log('Manifest icons and screenshots OK')

// Local HTTP server
let simulateUpdate = false

const server = createServer(async (req, res) => {
    try {
        const pathname = new URL(
            req.url,
            'http://localhost'
        ).pathname

        if (!pathname.startsWith('/f1msetup/')) {
            throw Error('Not found')
        }

        const file = path.resolve(
            root,
            pathname.slice('/f1msetup/'.length) || 'index.html'
        )

        if (!file.startsWith(root + path.sep)) {
            throw Error('Not found')
        }

        res.setHeader(
            'content-type',
            types[path.extname(file)] || 'application/octet-stream'
        )

        if (
            simulateUpdate &&
            path.basename(file) === 'service-worker.js'
        ) {
            res.end(
                worker.replace(
                    /const cacheName = prefix \+ "([^"]+)"/,
                    'const cacheName = prefix + "$1-test-update"'
                )
            )
        } else {
            res.end(await readFile(file))
        }
    } catch {
        res.statusCode = 404
        res.end()
    }
})

await new Promise(resolve =>
    server.listen(0, '127.0.0.1', resolve)
)

const origin = 'http://127.0.0.1:' + server.address().port

let browser

try {
    browser = await chromium.launch({
        channel: 'chrome'
    })

    const ctx = await browser.newContext({
        locale: 'de-DE',
        viewport: {
            width: 390,
            height: 844
        },
        hasTouch: true
    })

    const p = await ctx.newPage()
    const errors = []

    p.on('pageerror', e => errors.push(e.message))

    // Application loading
    await p.goto(origin + '/f1msetup/')

    await p.waitForFunction(
        () => navigator.serviceWorker.controller
    )

    console.log('Application loading OK')

    // PWA identity
    const cdp = await ctx.newCDPSession(p)
    const { appId } = await cdp.send('Page.getAppId')

    assert.equal(appId, origin + '/index.html')

    console.log('PWA identity OK')

    // Automatic language detection
    assert.equal(await p.inputValue('#language'), 'de')

    console.log('Automatic language detection OK')

    // Setup calculator
    await p.selectOption('#preset-select', { index: 1 })

    await p.evaluate(() => {
        for (const d of drivers) {
            d.feedbackButtons.forEach((v, i) =>
                d.setJudgment(v, 'ggggo'[i])
            )

            d.calcBtn.click()
        }
    })

    assert.deepEqual(
        await p.evaluate(() => drivers.map(d => d.validCount)),
        [49, 49]
    )

    console.log('Setup calculator OK')

    // Cache validation
    const cacheCount = await p.evaluate(async () => {
        const c = await caches.open((await caches.keys())[0])
        return (await c.keys()).length
    })

    assert.equal(cacheCount, assets.length)

    console.log('Cache validation OK')

    // Offline functionality
    await ctx.setOffline(true)
    await p.reload()

    assert.deepEqual(
        await p.evaluate(() => drivers.map(d => d.validCount)),
        [49, 49]
    )

    console.log('Offline Setup calculator OK')

    // Offline Upgrades calculator
    await p.goto(origin + '/f1msetup/development.html')
    await p.waitForSelector('#field-budget')

    for (let i = 0; i < 3; i++) {
        await p.click('[data-action=next]')
    }

    await p.waitForSelector('.results-stage')

    console.log('Offline Upgrades calculator OK')

    // Offline privacy policy
    await p.goto(origin + '/f1msetup/privacy.html')

    assert.match(await p.title(), /Privacy policy/)

    console.log('Offline privacy policy OK')

    // Service worker update
    await ctx.setOffline(false)
    await p.goto(origin + '/f1msetup/')

    simulateUpdate = true

    await p.evaluate(async () => {
        const registration = await navigator.serviceWorker.ready
        await registration.update()
    })

    await p.waitForFunction(
        () => !document.getElementById('update-notice').hidden
    )

    assert.match(
        await p.locator('#update-notice').textContent(),
        /Update verfügbar/
    )

    console.log('Service worker update OK')

    // JavaScript runtime errors
    assert.deepEqual(
        errors,
        [],
        'Unexpected JavaScript runtime errors'
    )

    console.log('JavaScript runtime OK')

    console.log(
        'All smoke tests passed successfully'
    )

} finally {
    try {
        if (browser) {
            await browser.close()
        }
    } finally {
        server.close()
    }
}
