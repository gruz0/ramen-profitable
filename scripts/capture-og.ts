import { chromium } from 'playwright-core'

// Renders the 1200x630 Open Graph image from the running app.
const address = 'http://127.0.0.1:4173/'
const output = 'public/og-image.png'

async function waitForServer() {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    try {
      const response = await fetch(address)
      if (response.ok) return
    } catch {
      // The development server is still starting.
    }
    await Bun.sleep(100)
  }
  throw new Error(`Ramen Profitable did not start at ${address}`)
}

const server = Bun.spawn(['bunx', 'vite', '--host', '127.0.0.1', '--port', '4173', '--strictPort'], {
  stdout: 'ignore',
  stderr: 'inherit',
})

try {
  await waitForServer()
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--no-sandbox'] })
  // Reduced motion stops the floating run card in the hero.
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, reducedMotion: 'reduce' })
  await page.goto(address, { waitUntil: 'networkidle' })
  await page.evaluate(() => document.fonts.ready)
  await page.addStyleTag({
    content: '*, *::before, *::after { animation: none !important; transition: none !important; }',
  })
  await page.screenshot({ path: output })
  await browser.close()
} finally {
  server.kill()
}
