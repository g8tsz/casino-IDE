#!/usr/bin/env node
/**
 * /audit --live device matrix: top phone CSS viewports via Playwright.
 *
 * Usage:
 *   node device-viewport-audit.mjs <gameRoot> [--url http://127.0.0.1:5176] [--quick] [--out report.json]
 *
 * Requires: playwright installed at stakegames repo root (npm i).
 * Serve frontend first (e.g. npm run preview in client-src).
 */
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

const __dir = path.dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = path.resolve(__dir, "../../../..")
const RESOLUTIONS_PATH = path.join(__dir, "phone-resolutions.json")
const QUICK_VIEWPORTS = [
  { id: "iphone-se", label: "iPhone SE", w: 375, h: 667 },
  { id: "iphone-12", label: "iPhone 12", w: 390, h: 844 },
  { id: "iphone-14-pro-max", label: "iPhone 14 Pro Max", w: 430, h: 932 },
  { id: "pixel-5", label: "Pixel 5", w: 393, h: 851 },
  { id: "pixel-7", label: "Pixel 7", w: 412, h: 915 },
  { id: "galaxy-s8", label: "Galaxy S8", w: 360, h: 740 },
  { id: "galaxy-s20", label: "Galaxy S20", w: 360, h: 800 },
  { id: "galaxy-a51", label: "Galaxy A51", w: 412, h: 914 },
  { id: "iphone-xr", label: "iPhone XR", w: 414, h: 896 },
  { id: "iphone-8-plus", label: "iPhone 8 Plus", w: 414, h: 736 },
  { id: "android-compact-320", label: "Compact 320w", w: 320, h: 568 },
  { id: "popout-s-portrait", label: "Popout S", w: 400, h: 700 },
  { id: "iphone-16-pro-max", label: "iPhone 16 Pro Max", w: 440, h: 956 },
  { id: "pixel-8-pro", label: "Pixel 8 Pro", w: 448, h: 998 },
  { id: "galaxy-s24-ultra", label: "Galaxy S24 Ultra", w: 384, h: 854 },
  { id: "budget-360-640", label: "Budget 360×640", w: 360, h: 640 },
  { id: "android-ultra-tall", label: "Ultra-tall Android", w: 393, h: 895 },
]

function parseArgs(argv) {
  const args = { gameRoot: null, url: "http://127.0.0.1:5176/", quick: false, out: null, timeout: 15000 }
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i]
    if (a === "--url") args.url = argv[++i]
    else if (a === "--quick") args.quick = true
    else if (a === "--out") args.out = argv[++i]
    else if (a === "--timeout") args.timeout = Number(argv[++i]) || args.timeout
    else if (!a.startsWith("-")) args.gameRoot = a
  }
  return args
}

async function loadPlaywright() {
  const pwPath = path.join(REPO_ROOT, "node_modules", "playwright", "index.mjs")
  if (!fs.existsSync(pwPath)) {
    throw new Error(`playwright not found at ${pwPath} — run npm install at repo root`)
  }
  return import(pathToFileURL(pwPath).href)
}

function loadDevices(quick) {
  if (quick) return QUICK_VIEWPORTS
  const all = JSON.parse(fs.readFileSync(RESOLUTIONS_PATH, "utf8"))
  if (all.length < 100) {
    console.warn(`WARN: phone-resolutions.json has ${all.length} entries (expected 100)`)
  }
  return all
}

/** Run layout probes in the page. */
async function probeLayout(page) {
  return page.evaluate(() => {
    const issues = []
    const warns = []

    const winW = window.innerWidth
    const winH = window.innerHeight
    const docW = Math.max(document.documentElement.scrollWidth, document.body?.scrollWidth || 0)
    const docH = Math.max(document.documentElement.scrollHeight, document.body?.scrollHeight || 0)
    if (docW > winW + 2) issues.push(`page horizontal scroll ${docW}px > viewport ${winW}px`)
    if (docH > winH + 2) issues.push(`page vertical scroll ${docH}px > viewport ${winH}px`)

    const board = document.querySelector('[data-qa="board"]') || document.querySelector(".canvas-zone") || document.querySelector("#board") || document.querySelector("#reel-grid") || document.querySelector(".reel-grid")
    if (!board) {
      issues.push("board missing")
    } else {
      const br = board.getBoundingClientRect()
      if (br.width < 40 || br.height < 40) issues.push(`board too small ${Math.round(br.width)}×${Math.round(br.height)}`)
      if (br.bottom < 0 || br.top > winH) issues.push("board off-screen")
      const canvas = board.querySelector("canvas")
      const hasDomGrid = board.matches('[role="grid"]') || board.querySelector(".cell, [role='gridcell'], .symbol-tile")
      if (!canvas && !hasDomGrid) warns.push("canvas not mounted yet")
      else if (canvas) {
        const cr = canvas.getBoundingClientRect()
        if (cr.height < winH * 0.2) warns.push(`canvas short ${Math.round(cr.height)}px`)
      }
    }

    const spin = document.querySelector('[data-qa="spin"]') || document.querySelector(".spin") || document.querySelector("#spin-btn") || document.querySelector(".spin-button")
    if (!spin) {
      issues.push("spin control missing")
    } else {
      const sr = spin.getBoundingClientRect()
      if (sr.width < 1 || sr.height < 1) issues.push("spin control not visible")
      else if (sr.width < 44 || sr.height < 44) warns.push(`spin tap target ${Math.round(sr.width)}×${Math.round(sr.height)} (<44px)`)
      const cx = sr.left + sr.width / 2
      const cy = sr.top + sr.height / 2
      if (cx < 0 || cy < 0 || cx > winW || cy > winH) issues.push("spin center off-screen")
      const visibleW = Math.max(0, Math.min(sr.right, winW) - Math.max(sr.left, 0))
      const visibleH = Math.max(0, Math.min(sr.bottom, winH) - Math.max(sr.top, 0))
      const visibleRatio = (visibleW * visibleH) / Math.max(1, sr.width * sr.height)
      if (visibleRatio < 0.85) issues.push(`spin mostly clipped (${Math.round(visibleRatio * 100)}% visible)`)
      else if (visibleRatio < 1) warns.push(`spin partially clipped (${Math.round(visibleRatio * 100)}% visible)`)
    }

    const bar = document.querySelector(".bonus-bar")
    if (bar) {
      const br = bar.getBoundingClientRect()
      if (br.bottom > winH + 4) issues.push("bonus bar below fold")
      if (br.width > window.innerWidth + 4) issues.push("bonus bar wider than viewport")
    }

    const mascot = document.querySelector(".mascot-wrap")
    if (mascot && bar) {
      const style = getComputedStyle(mascot)
      if (style.display !== "none" && style.visibility !== "hidden") {
        const mr = mascot.getBoundingClientRect()
        const br = bar.getBoundingClientRect()
        if (mr.width < 8 || mr.height < 8) issues.push("mascot not visible")
        else {
          const footGap = Math.abs(mr.bottom - br.top)
          if (footGap > 6) issues.push(`mascot feet off floor (${Math.round(footGap)}px)`)
          else if (footGap > 3) warns.push(`mascot feet slightly off floor (${Math.round(footGap)}px)`)
        }
      }
    }

    const meta = document.querySelector('meta[name="viewport"]')?.getAttribute("content") || ""
    if (!/user-scalable=no/i.test(meta)) warns.push("viewport missing user-scalable=no")
    if (!/maximum-scale=1/i.test(meta)) warns.push("viewport missing maximum-scale=1")

    return { issues, warns }
  })
}

async function main() {
  const args = parseArgs(process.argv)
  const devices = loadDevices(args.quick)
  const { chromium } = await loadPlaywright()

  const consoleErrors = []
  const results = []
  const seen = new Map()

  const browser = await chromium.launch({ headless: true })
  const context = await browser.newContext({ locale: "en-US", deviceScaleFactor: 1 })
  const page = await context.newPage()
  page.on("pageerror", (err) => consoleErrors.push(String(err)))
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text())
  })

  let firstLoad = true
  for (const device of devices) {
    const key = `${device.w}x${device.h}`
    const entry = {
      id: device.id,
      label: device.label,
      w: device.w,
      h: device.h,
      status: "PASS",
      issues: [],
      warns: [],
    }

    try {
      await page.setViewportSize({ width: device.w, height: device.h })
      if (firstLoad) {
        await page.goto(args.url, { waitUntil: "domcontentloaded", timeout: args.timeout })
        await page.waitForSelector('[data-qa="board"], .canvas-zone, #board, #reel-grid, .reel-grid', { timeout: args.timeout })
        await page.waitForSelector('[data-qa="spin"], .spin, #spin-btn, .spin-button', { timeout: args.timeout })
        try {
          await page.waitForSelector(".mascot-wrap", { timeout: 2500 })
        } catch {
          /* mascot optional — cluster slots without a mascot pass layout checks */
        }
        await page.waitForTimeout(900)
        firstLoad = false
      } else {
        await page.waitForTimeout(120)
      }

      const { issues, warns } = await probeLayout(page)
      entry.issues = issues
      entry.warns = warns
      if (issues.length) entry.status = "FAIL"
      else if (warns.length) entry.status = "WARN"
    } catch (err) {
      entry.status = "FAIL"
      entry.issues = [String(err.message || err)]
    }

    results.push(entry)
    const prev = seen.get(key)
    if (!prev || entry.status === "FAIL" || (entry.status === "WARN" && prev.status === "PASS")) {
      seen.set(key, entry)
    }

    const tag = entry.status.padEnd(4)
    const detail = entry.issues[0] || entry.warns[0] || "ok"
    console.log(`${tag} ${device.w}×${device.h} ${device.id} — ${detail}`)
  }

  await browser.close()

  const fails = results.filter((r) => r.status === "FAIL")
  const warns = results.filter((r) => r.status === "WARN")
  const unique = [...seen.values()]
  const uniqueFails = unique.filter((r) => r.status === "FAIL")

  const report = {
    auditedAt: new Date().toISOString(),
    gameRoot: args.gameRoot,
    url: args.url,
    mode: args.quick ? "quick-17" : "phone-top-100",
    deviceCount: devices.length,
    uniqueViewports: unique.length,
    passed: results.filter((r) => r.status === "PASS").length,
    warned: warns.length,
    failed: fails.length,
    uniqueFailed: uniqueFails.length,
    consoleErrors: consoleErrors.slice(0, 20),
    failures: fails.map((r) => ({ id: r.id, viewport: `${r.w}x${r.h}`, issues: r.issues })),
    warnings: warns.slice(0, 30).map((r) => ({ id: r.id, viewport: `${r.w}x${r.h}`, warns: r.warns })),
    uniqueViewportSummary: unique.map((r) => ({
      viewport: `${r.w}x${r.h}`,
      status: r.status,
      sample: r.id,
      issues: r.issues,
      warns: r.warns,
    })),
  }

  const outPath =
    args.out ||
    (args.gameRoot
      ? path.join(path.resolve(args.gameRoot), "audit-device-viewports.json")
      : path.join(process.cwd(), "audit-device-viewports.json"))
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2))

  console.log("")
  console.log(
    `Device audit: ${report.passed} PASS, ${report.warned} WARN, ${report.failed} FAIL` +
      ` (${report.uniqueViewports} unique viewports, ${report.uniqueFailed} unique fails)`,
  )
  console.log(`Report: ${outPath}`)

  if (fails.length) process.exit(1)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
