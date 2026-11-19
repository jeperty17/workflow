#!/usr/bin/env node
// design-lint: measures small visual inconsistencies with Playwright, driven by a per-project JSON config.
// Usage: node design-lint.mjs --config <project>/.loop/lint.json [--screens a,b] [--widths 1440] --out <ledger.md>
// Config keys: see the project's lint.json. Every check can be silenced per screen ("skip": ["check-id"]) or
// by selector ("ignore": {"check-id": [".css-selector"]}). Check ids are the keys of CHECKS below.
import { chromium } from 'playwright'
import fs from 'node:fs'

const args = Object.fromEntries(process.argv.slice(2).reduce((a, x, i, all) => (x.startsWith('--') ? [...a, [x.slice(2), all[i + 1]]] : a), []))
if (!args.config || !args.out) { console.error('need --config and --out'); process.exit(2) }
const cfg = JSON.parse(fs.readFileSync(args.config, 'utf8'))
// baseUrl "." means the config's own folder, so the bundled fixture runs on any machine
if (cfg.baseUrl === '.') cfg.baseUrl = new URL('.', `file://${fs.realpathSync(args.config)}`).href.slice(0, -1)
const tol = { px: 2, iconY: 1.5, gap: 2, gutter: 64, tall: 96, contrast: 4.5, contrastLarge: 3, tap: 44, ...cfg.tolerances }
const widths = (args.widths ? args.widths.split(',').map(Number) : cfg.widths) || [375, 1280, 1440, 1920]
let screens = cfg.screens
if (args.screens) screens = screens.filter((s) => args.screens.split(',').includes(s.name))
const T0 = Date.now()
const CHECKS = {
  'same-look': 'Same thing, different look', 'frame': 'Page frame differs', 'columns': 'Column alignment', 'spacing': 'Uneven spacing',
  'icon-centre': 'Icon not vertically centred', 'menu-icons': 'Menu icons/colours missing', 'fill-width': 'Not filling the width',
  'tall-box': 'Box taller than content', 'text-fit': 'Cut off or wrapping text', 'case': 'Capitals and known names',
  'popup': 'Popup hidden or off-screen', 'colour': 'Faint or off-palette colour', 'hover': 'No hover state', 'fixed': 'Should stay fixed',
  'phone': 'Phone (375px)', 'sibling-align': 'Like items not lined up across sibling cards',
}

// ---------- in-page helpers (injected as source into every page; serialisable, no closures) ----------
const PAGE_LIB = String.raw`
window.__L = (() => {
  const L = {}
  L.vis = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 1 && r.height > 1 && !e.closest('[class*=sr-only],[class*=visually-hidden]') && s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0 }
  L.hiddenText = (n) => { if (n.parentElement.closest('[class*=sr-only],[class*=visually-hidden]')) return true; for (let x = n.parentElement; x && x !== document.body; x = x.parentElement) { const r = x.getBoundingClientRect(); if (r.width <= 1 || r.height <= 1) return true } return false }
  // icons are inline svg, or empty <span role=presentation> drawn with a CSS mask (this app's lucide icons)
  L.isIcon = (e) => e.tagName === 'svg' || (e.getAttribute('role') === 'presentation' && e.children.length === 0 && !e.textContent.trim() && getComputedStyle(e).maskImage !== 'none')
  L.icons = (root) => [...root.querySelectorAll('svg,[role=presentation]')].filter((e) => L.isIcon(e) && !(e.tagName === 'svg' && e.parentElement.closest('svg')))
  L.R = (e) => e.getBoundingClientRect()
  L.name = (e) => (e.getAttribute('aria-label') || e.textContent || '').replace(/\s+/g, ' ').trim()
  L.desc = (e) => { const c = String(e.getAttribute('class') || '').split(/\s+/).filter(Boolean).slice(0, 2).join('.'); return e.tagName.toLowerCase() + (c ? '.' + c : '') }
  L.px = (v) => parseFloat(v) || 0
  L.round = (n) => Math.round(n * 10) / 10
  L.skip = (e, check, ignore) => (ignore[check] || []).concat(ignore['*'] || []).some((s) => e.closest(s))
  // colours -> [r,g,b,a]
  L.col = (s) => {
    const n = (s.match(/-?[\d.]+%?/g) || []).map((x) => (x.endsWith('%') ? parseFloat(x) / 100 : parseFloat(x)))
    if (s.startsWith('color(')) return [n[0] * 255, n[1] * 255, n[2] * 255, n.length > 3 ? n[3] : 1]
    return [n[0] || 0, n[1] || 0, n[2] || 0, n.length > 3 ? n[3] : 1]
  }
  L.hex = (c) => '#' + c.slice(0, 3).map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')
  L.lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]) }
  L.blend = (top, bot) => { const a = top[3]; return [0, 1, 2].map((i) => top[i] * a + bot[i] * (1 - a)).concat(1) }
  // background actually seen behind an element (null when a gradient/image is involved)
  L.bgOf = (e) => { const layers = []; for (let x = e; x; x = x.parentElement) { const s = getComputedStyle(x); if (s.backgroundImage !== 'none') return null; const c = L.col(s.backgroundColor); if (c[3] > 0) layers.push(c); if (c[3] >= 1) break } let b = [255, 255, 255, 1]; for (const c of layers.reverse()) b = L.blend(c, b); return b }
  L.opacity = (e) => { let o = 1; for (let x = e; x; x = x.parentElement) o *= +getComputedStyle(x).opacity; return o }
  // rects of the real content (text, svg, img, form controls) inside an element
  L.leaves = (root) => {
    const out = [], w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT)
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      if (n.nodeType === 3) { if (!n.textContent.trim() || L.hiddenText(n)) continue; const g = document.createRange(); g.selectNodeContents(n); const r = g.getBoundingClientRect(); if (r.width > 0) out.push(r) }
      else if (/^(svg|img|input|canvas|video)$/i.test(n.tagName) || L.isIcon(n)) { const r = n.getBoundingClientRect(); if (r.width > 0 && L.vis(n)) out.push(r) }
    }
    return out
  }
  L.union = (rs) => rs.length ? { left: Math.min(...rs.map((r) => r.left)), right: Math.max(...rs.map((r) => r.right)), top: Math.min(...rs.map((r) => r.top)), bottom: Math.max(...rs.map((r) => r.bottom)) } : null
  // a visible box that looks like a card/table wrapper: a border, a tint, or a table
  L.isBox = (e) => { if (e.tagName === 'TABLE') return true; const s = getComputedStyle(e); return (L.px(s.borderTopWidth) > 0 && s.borderTopStyle !== 'none') || (L.col(s.backgroundColor)[3] > 0.5 && s.boxShadow !== 'none') }
  L.boxes = (main) => { const out = []; for (const e of main.querySelectorAll('*')) { if (out.length > 40) break; const r = L.R(e); if (r.width >= main.clientWidth * 0.4 && r.height >= 80 && L.vis(e) && L.isBox(e) && !e.closest('header')) out.push(e) } return out }
  // flatten display:contents wrappers so grid cells line up with their header cells
  L.cellsOf = (row) => [...row.children].flatMap((c) => getComputedStyle(c).display === 'contents' ? L.cellsOf(c) : [c])
  L.lines = (e) => { let max = 0; const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); for (let n = w.nextNode(); n; n = w.nextNode()) { if (!n.textContent.trim() || L.hiddenText(n)) continue; const g = document.createRange(); g.selectNodeContents(n); max = Math.max(max, new Set([...g.getClientRects()].filter((r) => r.width > 1).map((r) => Math.round(r.top / 4))).size) } return max }
  L.titleCase = (t) => {
    const small = new Set(['a', 'an', 'and', 'as', 'at', 'by', 'for', 'from', 'in', 'of', 'on', 'or', 'per', 'the', 'to', 'vs', 'with', 'via', 'into'])
    const words = t.split(/\s+/).filter((w) => /^[A-Za-z]/.test(w)); const bad = []
    words.forEach((w, i) => { if (/^[a-z]/.test(w) && !(small.has(w) && i > 0)) bad.push(w) })
    return bad
  }
  return L
})()
`

// ---------- the per-state scan: runs inside the page, returns findings + records for cross-screen comparison ----------
function scan(o) {
  const L = window.__L, F = [], rec = { sigs: [], frame: null, boxes: [] }
  const add = (check, key, text, values, group) => F.push({ check, key, text, values, group })
  const main = document.querySelector(o.main) || document.body
  const title = main.querySelector(o.title) || document.querySelector(o.title)
  const ign = o.ignore || {}, on = (c) => !o.skip.includes(c)
  const inView = (e) => L.vis(e) && !e.closest('[hidden],[aria-hidden=true]')
  const all = [...document.querySelectorAll('body *')].filter((e) => !/^(script|style|path|g|circle|rect|line|polyline|use)$/i.test(e.tagName))
  const nameOf = (e) => L.name(e).replace(/\d+/g, '').replace(/\s+/g, ' ').trim()

  // 1. same-look records (compared across screens in Node)
  if (on('same-look') && o.collectSigs) {
    const sel = 'button,a[href],[role=button],[role=tab],h1,th,[role=columnheader],input[type=search],.ds-search,[class*=pill],[class*=badge],[class*=chip]'
    for (const e of main.ownerDocument.querySelectorAll(sel)) {
      if (!inView(e) || L.skip(e, 'same-look', ign) || e.disabled || e.matches('[aria-current],[aria-selected=true],[aria-pressed=true],[aria-expanded=true]')) continue
      const s = getComputedStyle(e), svg = L.icons(e)[0], txt = nameOf(e), vtxt = (e.innerText || '').trim(), cls = String(e.getAttribute('class') || '')
      const groups = []
      const nm = L.name(e)
      if (/^(button|a)$/i.test(e.tagName) || e.getAttribute('role') === 'tab') { if (txt && txt.length <= 30 && !/\d/.test(nm)) groups.push('name:' + (e.getAttribute('role') || e.tagName.toLowerCase()) + ':' + txt) }
      let kind = null
      if (e.tagName === 'H1') kind = 'page title'
      else if (/^th$/i.test(e.tagName) || e.getAttribute('role') === 'columnheader' || /-th$/.test(cls)) kind = 'table header'
      else if (e.matches('.ds-search') || (e.matches('input[type=search]') && !e.closest('.ds-search') && (L.col(s.backgroundColor)[3] > 0 || L.px(s.borderTopWidth) > 0))) kind = 'search field'
      else if (/^button$/i.test(e.tagName) && vtxt && L.col(s.backgroundColor)[3] === 1 && L.lum(L.col(s.backgroundColor)) < 0.15) kind = 'primary button' // dark filled button
      else if (e.getAttribute('aria-haspopup') && !e.getAttribute('aria-label') && vtxt) kind = 'dropdown trigger'
      else if (/^button$/i.test(e.tagName) && !vtxt && svg) kind = 'icon button'
      else if (!/^(button|a)$/i.test(e.tagName) && /(^|[\s_-])(pill|badge|chip)(\s|$)/.test(cls) && !e.querySelector('[class*=chip],[class*=pill]') && txt && !/^[\d.,+\s]+$/.test(txt)) kind = 'badge'
      if (kind) groups.push('kind:' + kind)
      if (!groups.length) continue
      const textual = kind !== 'icon button'
      const p = { height: L.round(L.R(e).height), radius: s.borderTopLeftRadius, fontSize: s.fontSize, fontWeight: s.fontWeight, color: s.color, background: (() => { const b = L.bgOf(e); return b ? L.hex(b) : s.backgroundColor })(), border: L.px(s.borderTopWidth) > 0 && L.col(s.borderTopColor)[3] > 0 ? s.borderTopWidth + ' ' + s.borderTopColor : 'none' }
      if (kind === 'badge') { delete p.color; delete p.background; delete p.border }
      if (textual && kind !== 'page title' && kind !== 'table header') { p.paddingLeft = s.paddingLeft; p.paddingRight = s.paddingRight } else if (kind === 'icon button') p.width = L.round(L.R(e).width)
      if (svg) p.iconSize = L.round(L.R(svg).width)
      for (const g of groups) rec.sigs.push({ group: g, props: p, desc: L.desc(e) })
    }
  }

  // page frame: where the title and the first content box start
  const boxes = L.boxes(main), box = boxes.sort((a, b) => L.R(b).width - L.R(a).width)[0], fc = o.frameContent && main.querySelector(o.frameContent)
  const tbl = main.querySelector('table,[role=table],[role=grid]') || (o.grids || []).map((g) => main.querySelector(g.head)).find(Boolean), tabs = main.querySelector('[role=tablist]')
  const mr = L.R(main), tr = title && L.R(title), br = L.union(boxes.map(L.R)), fr = fc && L.R(fc), tbr = tbl && L.vis(tbl) ? L.R(tbl) : null, tabr = tabs && L.R(tabs)
  rec.frame = { titleLeft: tr && L.round(tr.left), titleTop: tr && L.round(tr.top), contentLeft: fr && L.round(fr.left), contentTop: fr && L.round(fr.top), tableLeft: tbr && L.round(tbr.left), tableTop: tbr && L.round(tbr.top), tabsLeft: tabr && L.round(tabr.left), tabsTop: tabr && L.round(tabr.top), contentRight: br && L.round(br.right), contentWidth: br && L.round(br.right - br.left), mainLeft: L.round(mr.left), mainRight: L.round(mr.left + main.clientWidth), mainWidth: L.round(main.clientWidth) }

  // 2. column alignment (real tables + configured div grids)
  if (on('columns')) {
    const tables = [...main.querySelectorAll('table,[role=table],[role=grid]')].filter(inView).map((t) => {
      const heads = [...t.querySelectorAll('th,[role=columnheader]')]
      const row = (t.querySelector('tbody tr,[role=row]:has([role=cell],[role=gridcell])') )
      return { t, heads, rows: [...t.querySelectorAll('tbody tr,[role=row]')].filter((r) => r.querySelector('td,[role=cell],[role=gridcell]') && !r.querySelector('th[scope=col],[role=columnheader]')).slice(0, 6), cell: (r) => [...r.children].filter((c) => c.matches('td,th,[role=cell],[role=gridcell],[role=rowheader]')) } // body rows may start with a <th scope=row>
    })
    const grids = (o.grids || []).flatMap((g) => [...main.querySelectorAll(g.head)].filter(inView).map((h) => ({ t: h, heads: L.cellsOf(h), rows: [...main.querySelectorAll(g.row)].filter(inView).slice(0, 6), cell: L.cellsOf })))
    for (const { t, heads, rows, cell } of [...tables, ...grids]) {
      if (L.skip(t, 'columns', ign)) continue
      heads.forEach((h, i) => {
        if (i === 0) return
        const hu = L.union(L.leaves(h)); if (!hu) return
        const bad = []; let n = 0
        for (const r of rows) {
          const c = cell(r)[i]; if (!c) continue; const cu = L.union(L.leaves(c)); if (!cu) continue; n++
          const dl = cu.left - hu.left, dr = cu.right - hu.right, dc = (cu.left + cu.right) / 2 - (hu.left + hu.right) / 2
          if (Math.min(Math.abs(dl), Math.abs(dr), Math.abs(dc)) > o.tol.px) bad.push({ dl, dc })
        }
        if (n && bad.length >= Math.ceil(n / 2)) add('columns', L.desc(t) + '|' + nameOf(h), 'Column "' + nameOf(h) + '" header does not line up with its cells', 'header centre ' + L.round((hu.left + hu.right) / 2) + 'px vs cells ' + L.round(((hu.left + hu.right) / 2) + bad[0].dc) + 'px (left edges differ ' + L.round(Math.abs(bad[0].dl)) + 'px)')
      })
    }
  }

  // 3. uneven spacing between siblings in a row of 3+ items
  if (on('spacing')) {
    for (const e of main.querySelectorAll('*')) {
      const s = getComputedStyle(e); if (!/flex|grid/.test(s.display) || (s.flexDirection || '').startsWith('column') || /space|stretch/.test(s.justifyContent) || e.children.length < 3 || e.children.length > 14 || !inView(e) || L.skip(e, 'spacing', ign)) continue
      const kids = [...e.children].filter((k) => L.vis(k) && getComputedStyle(k).position !== 'absolute')
      if (kids.length < 3) continue
      const rs = kids.map(L.R); if (Math.max(...rs.map((r) => r.top)) - Math.min(...rs.map((r) => r.top)) > Math.max(...rs.map((r) => r.height)) * 0.6) continue // wrapped / not one row
      const gaps = rs.slice(1).map((r, i) => r.left - rs[i].right); if (gaps.some((g) => g < -1)) continue
      if (Math.max(...gaps) > 48 || Math.max(...gaps) - Math.min(...gaps) <= o.tol.gap) continue
      add('spacing', L.desc(e) + '|' + gaps.map(Math.round).join(','), 'Uneven gaps between items in ' + L.desc(e), 'gaps ' + gaps.map((g) => L.round(g) + 'px').join(', '))
    }
  }

  // 4. icon next to text must share a vertical centre (beside a multi-line block: the block's centre)
  if (on('icon-centre')) {
    for (const v of L.icons(document)) {
      const r = L.R(v); if (r.width > 40 || r.width < 6 || !L.vis(v) || L.skip(v, 'icon-centre', ign)) continue
      // nearest text beside the icon (within 24px, same row band): a one-line text, or a multi-line block that is an item of the same flex/grid row.
      // Icons inside running text (a paragraph, a non-flex host) are skipped on purpose; silence an intentional top-aligned icon with the screen's "skip".
      let host = v.parentElement, best = null
      for (let up = 0; up < 2 && host && host !== main && !best; up++, host = host.parentElement) {
        const w = document.createTreeWalker(host, NodeFilter.SHOW_TEXT)
        for (let n = w.nextNode(); n; n = w.nextNode()) {
          const pe = n.parentElement
          if (!n.textContent.trim() || L.hiddenText(n) || v.contains(n) || pe.closest('select,option,[role=listbox]') || getComputedStyle(pe).position === 'absolute') continue
          const g = document.createRange(); g.selectNodeContents(n); const q = [...g.getClientRects()].filter((x) => x.width > 1)
          if (!q.length) continue
          let sib = n; while (sib.parentNode !== host) sib = sib.parentNode
          const block = sib.nodeType === 1 && L.R(sib).height > q[0].height * 1.5 // text sits in a multi-line block
          if (block ? !/flex|grid/.test(getComputedStyle(host).display) || sib.contains(v) : q.length !== 1) continue // block: only a row item beside the icon; without this an inline icon in a paragraph would fire
          const rect = block ? L.R(sib) : q[0], gap = Math.max(rect.left - r.right, r.left - rect.right)
          if (gap > 24 || rect.top >= r.bottom || rect.bottom <= r.top) continue
          if (!best || gap < best.gap) best = { rect, gap, host, block }
        }
      }
      if (!best) continue
      const u = best.rect, dy = (r.top + r.bottom) / 2 - (u.top + u.bottom) / 2
      if (Math.abs(dy) > o.tol.iconY) add('icon-centre', L.desc(best.host) + '|' + L.name(best.host).slice(0, 30), 'Icon not centred with its text in "' + L.name(best.host).slice(0, 30) + '"', 'icon centre ' + L.round((r.top + r.bottom) / 2) + 'px vs text ' + (best.block ? 'block ' : '') + L.round((u.top + u.bottom) / 2) + 'px (' + L.round(dy) + 'px off)')
    }
  }

  // 6/7. width and tall boxes
  if (on('tall-box')) {
    for (const b of boxes) {
      const r = L.R(b); if (r.height < 160 || L.skip(b, 'tall-box', ign) || b.scrollHeight > b.clientHeight + 4) continue
      const u = L.union(L.leaves(b).filter((q) => q.bottom <= r.bottom + 1)); if (!u) continue
      const s = getComputedStyle(b), empty = r.bottom - L.px(s.paddingBottom) - L.px(s.borderBottomWidth) - u.bottom
      if (empty > o.tol.tall) add('tall-box', L.desc(b), 'Box ' + L.desc(b) + ' is taller than its content', 'bottom gap ' + L.round(empty) + 'px (limit ' + o.tol.tall + 'px)')
    }
  }
  if (on('fill-width') && br && innerWidth >= 1280) {
    const pad = br.left - mr.left, gutter = (mr.left + main.clientWidth) - br.right - pad
    if (gutter > o.tol.gutter) add('fill-width', 'gutter', 'Content leaves an empty gutter on the right', 'right gutter ' + L.round(gutter) + 'px beyond page padding ' + L.round(pad) + 'px (limit ' + o.tol.gutter + 'px)')
  }

  // 8. cut-off and wrapping text
  if (on('text-fit')) {
    for (const e of all) {
      if (!inView(e) || L.skip(e, 'text-fit', ign) || !e.textContent.trim() || e.children.length > 3 || e.textContent.length > 120 || L.R(e).width <= 1) continue
      const s = getComputedStyle(e)
      if (e.scrollWidth > e.clientWidth + 1 && /hidden|clip/.test(s.overflowX) && e.clientWidth > 0 && !e.closest('[title],[aria-label]') && !e.getAttribute('title')) add('text-fit', L.desc(e) + '|' + L.name(e).slice(0, 30), 'Text is cut off with no tooltip: "' + L.name(e).slice(0, 40) + '"', 'text ' + e.scrollWidth + 'px in a ' + e.clientWidth + 'px box')
      if (e.children.length === 0 && /^\S{6,30}$/.test(e.textContent.trim()) && L.lines(e) > 1) add('text-fit', 'split|' + L.desc(e), 'Single token breaks across lines: "' + e.textContent.trim() + '"', 'box ' + L.round(L.R(e).width) + 'px wide, ' + L.lines(e) + ' lines')
      if (e.matches('button,[role=tab],th,[role=columnheader]') && L.name(e).length < 30 && L.lines(e) > 1 && !/^icon/.test(e.tagName)) add('text-fit', 'wrap|' + L.desc(e) + '|' + nameOf(e), '"' + L.name(e) + '" wraps to ' + L.lines(e) + ' lines', 'box ' + L.round(L.R(e).width) + 'px wide, ' + L.round(L.R(e).height) + 'px tall')
    }
  }

  // 9. Title Case and known names
  if (on('case')) {
    const sel = 'h1,h2,h3,th,[role=columnheader],[role=tab],button:not([role=tab]),[role=menuitem],[role=option]'
    for (const e of main.querySelectorAll(sel)) {
      if (!inView(e) || L.skip(e, 'case', ign) || e.closest('td,[role=cell],li:not([role]),.at-row,.at-group-head,p')) continue
      if (e.matches('button') && /\d/.test(L.name(e))) continue
      const t = (e.innerText || '').replace(/\d+/g, '').replace(/[^\w\s'&/-]/g, ' ').replace(/\s+/g, ' ').trim()
      if (e.getAttribute('aria-label') && e.getAttribute('aria-label') !== e.textContent.trim()) continue
      if (!t || t.split(' ').length > 5 || t.length < 3) continue
      const bad = o.caseRule === 'title' ? L.titleCase(t) : []
      if (bad.length) add('case', 'case|' + t, 'Not Title Case in ' + (e.matches('h1,h2,h3') ? 'headings' : e.matches('th,[role=columnheader]') ? 'table headers' : e.matches('[role=tab]') ? 'tab labels' : e.matches('[role=menuitem],[role=option]') ? 'menu options' : 'button labels'), '"' + t + '"', 'case')
    }
    const body = main.innerText + ' ' + document.querySelector('nav')?.innerText
    for (const k of o.knownNames || []) { const m = (body.match(new RegExp('\\b' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'gi')) || []).filter((x) => x !== k); if (m.length) add('case', 'known|' + k, 'Known name "' + k + '" written differently', 'found ' + [...new Set(m)].join(', ')) }
  }

  // 11. contrast + off-palette
  if (on('colour')) {
    const seen = new Set(), pal = new Set(o.palette)
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      const e = n.parentElement; if (!n.textContent.trim() || !e || !inView(e) || L.hiddenText(n) || /^(script|style|noscript)$/i.test(e.tagName) || L.skip(e, 'colour', ign) || e.closest('button:disabled,[aria-disabled=true],[disabled]')) continue
      const s = getComputedStyle(e), fg = L.col(s.color), bg = L.bgOf(e); if (!bg) continue
      fg[3] *= L.opacity(e); const f = L.blend(fg, bg), ratio = (Math.max(L.lum(f), L.lum(bg)) + 0.05) / (Math.min(L.lum(f), L.lum(bg)) + 0.05)
      const size = L.px(s.fontSize), large = size >= 24 || (size >= 18.66 && +s.fontWeight >= 700), need = large ? o.tol.contrastLarge : o.tol.contrast
      const key = L.hex(f) + L.hex(bg) + size
      if (ratio < need && !seen.has(key)) { seen.add(key); add('colour', 'contrast|' + key, 'Low contrast text "' + n.textContent.trim().slice(0, 30) + '" (' + L.desc(e) + ')', 'contrast ' + L.round(ratio) + ':1 vs ' + need + ':1 (' + L.hex(f) + ' on ' + L.hex(bg) + ', ' + size + 'px)') }
      const fh = L.hex(L.col(s.color)); if (pal.size && !pal.has(fh) && !seen.has('p' + fh)) { seen.add('p' + fh); add('colour', 'pal|' + fh, 'Text colour ' + fh + ' is not in the :root palette (' + L.desc(e) + ')', 'e.g. "' + n.textContent.trim().slice(0, 24) + '" in ' + L.desc(e)) }
    }
    if (pal.size) for (const e of main.querySelectorAll('*')) { const c = L.col(getComputedStyle(e).backgroundColor); if (c[3] < 0.5 || !inView(e)) continue; const h = L.hex(c); if (!pal.has(h) && !seen.has('b' + h) && !L.skip(e, 'colour', ign)) { seen.add('b' + h); add('colour', 'palbg|' + h, 'Background ' + h + ' is not in the :root palette (' + L.desc(e) + ')', 'on ' + L.desc(e)) } }
  }

  // 14. phone
  if (on('phone') && innerWidth <= 480) {
    const de = document.documentElement
    if (de.scrollWidth > innerWidth + 1) add('phone', 'hscroll', 'Page scrolls sideways on a phone', 'page ' + de.scrollWidth + 'px vs screen ' + innerWidth + 'px')
    const seen = new Set()
    for (const e of document.querySelectorAll('button,a[href],[role=tab],[role=button],input:not([type=hidden]),select,textarea')) {
      if (!inView(e) || L.skip(e, 'phone', ign) || e.closest('p,td,[role=cell]')) continue
      const r = L.R(e); if (r.width >= o.tol.tap && r.height >= o.tol.tap) continue
      const k = L.desc(e) + '|' + nameOf(e).slice(0, 24); if (seen.has(k)) continue; seen.add(k)
      add('phone', 'tap|' + L.desc(e), 'Tap target under 44px on ' + L.desc(e), '"' + nameOf(e).slice(0, 24) + '" ' + L.round(r.width) + 'x' + L.round(r.height) + 'px (min ' + o.tol.tap + 'px)', 'tap')
    }
    const ts = [], w = document.createTreeWalker(main, NodeFilter.SHOW_TEXT)
    for (let n = w.nextNode(); n && ts.length < 300; n = w.nextNode()) if (n.textContent.trim() && inView(n.parentElement) && !L.hiddenText(n)) { const g = document.createRange(); g.selectNodeContents(n); const r = g.getBoundingClientRect(); if (r.width > 0 && r.left >= 0 && r.right <= innerWidth + 1 && !n.parentElement.closest('[style*=overflow],table')) ts.push({ r, e: n.parentElement, t: n.textContent.trim() }) }
    let overlaps = 0
    for (let i = 0; i < ts.length; i++) for (let j = i + 1; j < ts.length && overlaps < 4; j++) {
      const a = ts[i], b = ts[j]; if (a.e === b.e || a.e.contains(b.e) || b.e.contains(a.e)) continue
      const ox = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left), oy = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top)
      if (ox > 4 && oy > 4 && ox * oy > 0.3 * Math.min(a.r.width * a.r.height, b.r.width * b.r.height)) overlaps++, add('phone', 'overlap|' + a.t.slice(0, 20) + b.t.slice(0, 20), 'Text overlaps: "' + a.t.slice(0, 24) + '" and "' + b.t.slice(0, 24) + '"', 'overlap ' + L.round(ox) + 'x' + L.round(oy) + 'px')
    }
  }

  // 15. like items line up across sibling cards: in a row of same-shape siblings, progress bars/meters share one top edge
  if (on('sibling-align')) {
    const mq = 'progress,meter,[role=progressbar],[class*=progress],[class*=bar],[class*=meter]', sig = (e) => e.tagName + '.' + [...e.classList].sort().join('.')
    const barsOf = (c) => [...c.querySelectorAll(mq)].filter((b) => inView(b) && (b.matches('progress,meter,[role=progressbar]') || !b.textContent.trim()) && !((a) => a && a !== c && c.contains(a))(b.parentElement.closest(mq))) // outermost only: a bar's fill is not a second bar
    for (const e of main.querySelectorAll('*')) {
      if (e.children.length < 2 || e.children.length > 24 || !e.querySelector(mq) || L.skip(e, 'sibling-align', ign)) continue
      const by = {}; for (const k of e.children) if (L.vis(k)) (by[sig(k)] ??= []).push(k)
      for (const kids of Object.values(by)) {
        kids.sort((a, b) => L.R(a).top - L.R(b).top)
        for (let i = 0, row = []; i < kids.length; i++) { // split into visual rows by top edge
          row.push(kids[i]); if (i + 1 < kids.length && L.R(kids[i + 1]).top - L.R(kids[i]).top <= o.tol.px) continue
          const cards = row.splice(0), bars = cards.map(barsOf); if (cards.length < 2 || !bars[0].length || bars.some((b) => b.length !== bars[0].length)) continue
          for (let j = 0; j < bars[0].length; j++) {
            const tops = bars.map((b) => L.R(b[j]).top), lo = Math.min(...tops), hi = Math.max(...tops); if (hi - lo <= o.tol.px) continue
            const low = cards[tops.indexOf(hi)], t = low.querySelector('h1,h2,h3,h4,h5,h6,[class*=title]'), nm = L.name(t || low).slice(0, 30)
            add('sibling-align', L.desc(e) + '|' + nm, 'Progress bars not aligned across "' + nm + '" row', 'top ' + L.round(lo) + 'px vs ' + L.round(hi) + 'px (' + L.round(hi - lo) + 'px off)'); break
          }
        }
      }
    }
  }
  return { F, rec }
}

// ---------- popups: click each popup trigger, check position, menu icons, dialog title case ----------
function inspectPopup(o) {
  const L = window.__L, F = [], add = (check, key, text, values) => F.push({ check, key, text, values })
  const pops = [...document.querySelectorAll('[role=menu],[role=listbox],[role=dialog],[data-radix-popper-content-wrapper]')].filter(L.vis)
  const p = pops[pops.length - 1]; if (!p) return { F, none: true }
  const r = L.R(p), vw = innerWidth, vh = innerHeight
  if (r.left < -1 || r.top < -1 || r.right > vw + 1 || r.bottom > vh + 1) add('popup', 'off|' + L.desc(p) + '|' + o.trigger, 'Popup from "' + o.trigger + '" runs off the screen', 'popup ' + [r.left, r.top, r.right, r.bottom].map(Math.round).join(',') + ' in a ' + vw + 'x' + vh + ' viewport')
  const cx = Math.min(Math.max(r.left + r.width / 2, 1), vw - 1), cy = Math.min(Math.max(r.top + Math.min(r.height / 2, 40), 1), vh - 1), top = document.elementFromPoint(cx, cy)
  if (top && !p.contains(top)) add('popup', 'hid|' + L.desc(p) + '|' + o.trigger, 'Popup from "' + o.trigger + '" is covered by another element', 'topmost at its centre is ' + L.desc(top))
  const items = [...p.querySelectorAll('[role=menuitem],[role=option],[role=menuitemradio],[role=menuitemcheckbox],li')].filter((e) => L.vis(e) && L.name(e))
  const leafItems = items.filter((e) => !items.some((o2) => o2 !== e && o2.contains(e))) // outermost items
  const hasMark = (e) => !!e.querySelector('svg,img,[role=presentation],[class*=swatch],[class*=dot],[class*=avatar]') || [...e.querySelectorAll('span,i')].some((s) => { const q = L.R(s); return q.width > 0 && q.width <= 20 && q.height <= 20 && s.children.length === 0 && !s.textContent.trim() })
  const picked = (e) => e.matches('[aria-checked=true],[aria-selected=true],[aria-current],[class*=selected],[class*=active],[class*=checked]')
  const withMark = leafItems.filter((e) => hasMark(e) && !picked(e))
  if (leafItems.length >= 3 && withMark.length && withMark.length < leafItems.length - leafItems.filter(picked).length) {
    const missing = leafItems.filter((e) => !hasMark(e) && !picked(e)).map(L.name)
    if (missing.length !== 1 || !/^(any|all|none)\b/i.test(missing[0])) // "Any status" style reset rows are expected bare
      add('menu-icons', 'menu|' + o.trigger, 'Menu from "' + o.trigger + '" has icons/swatches on some options only', withMark.length + ' of ' + leafItems.length + ' have one; missing on: ' + missing.slice(0, 4).join(', '))
  }
  for (const h of p.querySelectorAll('h1,h2,h3,[role=heading]')) { const bad = o.caseRule === 'title' ? L.titleCase(L.name(h)) : []; if (bad.length && L.name(h).split(' ').length <= 5) add('case', 'case|' + L.name(h), 'Not Title Case in dialog titles', '"' + L.name(h) + '"', 'case') }
  return { F }
}

const hoverSig = (e) => { const s = getComputedStyle(e); return [s.backgroundColor, s.color, s.boxShadow, s.opacity, s.borderTopColor, s.textDecorationLine, s.transform, s.filter, s.outlineWidth].join('|') }

// ---------- Node side ----------
const store = new Map() // check|key -> finding
const screensSeen = []
function record(f, screen, w) {
  // findings with a group (case, tap targets) merge into one row that lists examples
  const id = f.group ? f.check + '|' + f.group + '|' + f.text : f.check + '|' + f.key, cur = store.get(id) || { ...f, screens: new Set(), widths: new Set(), ex: new Set() }
  if (f.group) { cur.ex.add(f.values); cur.values = [...cur.ex].slice(0, 8).join('; ') + (cur.ex.size > 8 ? ' (+' + (cur.ex.size - 8) + ' more)' : '') }
  if (!f.group) { cur.byW ??= new Map(); if (!cur.byW.has(f.values)) cur.byW.set(f.values, w) }
  cur.screens.add(screen); cur.widths.add(w); store.set(id, cur)
}
const sel = (page, s) => {
  if (s.startsWith('label:')) return page.getByLabel(s.slice(6))
  if (s.startsWith('text:')) return page.getByText(s.slice(5), { exact: false }).first()
  if (s.startsWith('role:')) { const [r, n] = s.slice(5).split('|'); return page.getByRole(r, n ? { name: new RegExp(n) } : {}).first() }
  return page.locator(s).first()
}
async function steps(page, list, user) {
  for (const st of list || []) {
    if (st.goto) await page.goto(cfg.baseUrl + st.goto, { waitUntil: 'domcontentloaded' })
    if (st.fill) await sel(page, st.fill).fill(String(st.value).replace('{email}', user.email).replace('{password}', user.password))
    if (st.click) await sel(page, st.click).click()
    if (st.wait) await page.waitForTimeout(st.wait)
    if (st.waitFor) await page.waitForSelector(st.waitFor, { timeout: 8000 }).catch(() => {})
  }
}
async function login(browser, userKey) {
  if (!cfg.login) return undefined
  const user = cfg.users[userKey], ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } }), page = await ctx.newPage()
  await page.goto(cfg.baseUrl + (cfg.login.path || '/'), { waitUntil: 'domcontentloaded' })
  await steps(page, cfg.login.steps, user)
  await page.waitForTimeout(cfg.login.wait ?? 1500)
  const state = await ctx.storageState(); await ctx.close(); return state
}
async function sidebar(page, want) { // want: 'open' | 'collapsed'; returns false when no sidebar toggle exists
  const sb = cfg.sidebar; if (!sb) return false
  const c = page.locator(sb.collapse).first(), e = page.locator(sb.expand).first()
  if (want === 'collapsed' && await c.isVisible().catch(() => false)) { await c.click(); await page.waitForTimeout(700); return true }
  if (want === 'open' && await e.isVisible().catch(() => false)) { await e.click(); await page.waitForTimeout(700) }
  return await c.isVisible().catch(() => false) || want === 'collapsed' && await e.isVisible().catch(() => false)
}

const runs = [] // {screen, w, state, rec}
const palette = []
async function lintScreen(browser, states, s, w) {
  const ctx = await browser.newContext({ storageState: states[s.user || 'engineer'], viewport: { width: w, height: cfg.height || 900 }, hasTouch: w <= 480 })
  const page = await ctx.newPage()
  const issues = []
  try {
    await page.goto(cfg.baseUrl + s.path, { waitUntil: 'domcontentloaded' })
    await page.addScriptTag({ content: PAGE_LIB })
    await page.waitForSelector(cfg.main || 'main', { timeout: 10000 })
    await page.waitForTimeout(cfg.settle ?? 1200)
    await steps(page, s.setup)
    await page.waitForTimeout(600)
    const o = { main: s.main || cfg.main || 'main', title: cfg.title || 'h1', caseRule: cfg.caseRule, knownNames: cfg.knownNames, ignore: { ...(cfg.ignore || {}), ...(s.ignore || {}) }, skip: [...(cfg.skip || []), ...(s.skip || [])], tol, grids: cfg.grids, frameContent: s.content || cfg.groups?.[s.group]?.content, palette, collectSigs: true }
    // A screen whose setup opens a modal (it covers the sidebar toggle) sets "sidebar": false and is
    // linted as it stands; "main" on a screen names the box to scan instead of the page's main (a dialog).
    if (s.sidebar !== false) await sidebar(page, 'open')
    const hasSb = s.sidebar !== false && cfg.sidebar && await page.locator(cfg.sidebar.collapse).first().isVisible().catch(() => false)
    for (const state of hasSb ? ['open', 'collapsed'] : ['open']) {
      if (state === 'collapsed') { await sidebar(page, 'collapsed') }
      const { F, rec } = await page.evaluate(`(${scan.toString()})(${JSON.stringify({ ...o, collectSigs: state === 'open' })})`)
      F.forEach((f) => record(f, s.name, w)); runs.push({ screen: s.name, group: s.group, w, state, rec })
      if (state === 'open') {
        // 10 popups
        if (!o.skip.includes('popup') || !o.skip.includes('menu-icons')) {
          const trig = page.locator('main [aria-haspopup]:not([aria-haspopup=false]), header [aria-haspopup]:not([aria-haspopup=false])')
          const n = Math.min(await trig.count(), cfg.maxPopups ?? 8)
          for (let i = 0; i < n; i++) {
            const t = trig.nth(i); if (!await t.isVisible().catch(() => false)) continue
            const name = (await t.getAttribute('aria-label') || await t.innerText().catch(() => '') || 'trigger').replace(/\s+/g, ' ').slice(0, 30), url = page.url()
            await t.click({ timeout: 2000 }).catch(() => {}); await page.waitForTimeout(350)
            if (page.url() === url) { const r = await page.evaluate(`(${inspectPopup.toString()})(${JSON.stringify({ trigger: name, caseRule: cfg.caseRule })})`); r.F.filter((f) => !o.skip.includes(f.check)).forEach((f) => record(f, s.name, w)) }
            else await page.goBack().catch(() => {})
            await page.keyboard.press('Escape'); await page.waitForTimeout(150)
          }
        }
        // 12 hover (desktop only)
        if (w >= 1280 && w === (cfg.hoverWidth || 1440) && !o.skip.includes('hover')) {
          const els = page.locator('main button:not([disabled]):not([aria-current]):not([aria-selected=true]):not([aria-pressed=true]):not([aria-checked=true]), main a[href], nav button:not([disabled]):not([aria-current])'), cnt = Math.min(await els.count(), 120), seen = new Set(); let done = 0
          for (let i = 0; i < cnt && done < (cfg.maxHover ?? 20); i++) {
            const e = els.nth(i), k = await e.evaluate((x) => x.tagName + (x.getAttribute('class') || '') + (x.getAttribute('aria-label') || x.textContent || '').slice(0, 20).replace(/\d+/g, ''))
            if (seen.has(k) || !await e.isVisible().catch(() => false)) continue
            if (await e.evaluate((x, ign) => ign.some((q) => x.closest(q)), (cfg.ignore?.hover || [])).catch(() => false)) continue
            seen.add(k); done++
            await page.mouse.move(1, 1); await page.waitForTimeout(60)
            const before = await e.evaluate(hoverSig).catch(() => null)
            await e.hover({ timeout: 1500 }).catch(() => {}); await page.waitForTimeout(450)
            const after = await e.evaluate(hoverSig).catch(() => null)
            if (before && before === after) {
              const info = await e.evaluate((x) => ({ d: x.tagName.toLowerCase() + '.' + String(x.getAttribute('class') || '').split(/\s+/).filter(Boolean).slice(0, 2).join('.'), n: (x.getAttribute('aria-label') || x.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 30) }))
              record({ check: 'hover', key: info.d, text: 'No hover change on ' + info.d + ' (e.g. "' + info.n + '")', values: 'background, colour, shadow, opacity, border all identical on hover' }, s.name, w)
            }
          }
          await page.mouse.move(1, 1)
        }
        // 13 fixed header and sidebar
        if (w >= 1280 && w === (cfg.hoverWidth || 1440) && !o.skip.includes('fixed')) {
          const r = await page.evaluate(({ m, t, nav }) => {
            const main = document.querySelector(m), h = document.querySelector(t), nv = document.querySelector(nav); if (!main || !h) return null
            let sc = [main, ...main.querySelectorAll('*')].find((e) => e.scrollHeight > e.clientHeight + 40 && /auto|scroll/.test(getComputedStyle(e).overflowY)) || document.scrollingElement
            const pos = () => ({ h: h.getBoundingClientRect().top, n: nv ? nv.getBoundingClientRect().top : 0, nh: nv ? nv.getBoundingClientRect().height : 0 })
            const a = pos(); sc.scrollTop = sc.scrollHeight; const b = pos(), scrolled = sc.scrollTop > 20; sc.scrollTop = 0; return { a, b, scrolled }
          }, { m: o.main, t: o.title, nav: cfg.sidebar?.nav || 'nav' })
          if (r && r.scrolled) {
            if (Math.abs(r.a.h - r.b.h) > 1) record({ check: 'fixed', key: 'title', text: 'Page title scrolls away with the content', values: 'title top ' + Math.round(r.a.h) + 'px before scrolling vs ' + Math.round(r.b.h) + 'px at the bottom' }, s.name, w)
            if (Math.abs(r.a.n - r.b.n) > 1) record({ check: 'fixed', key: 'sidebar', text: 'Sidebar scrolls away with the content', values: 'sidebar top ' + Math.round(r.a.n) + 'px vs ' + Math.round(r.b.n) + 'px' }, s.name, w)
          }
        }
      }
    }
  } catch (err) { issues.push(s.name + '@' + w + ': ' + String(err.message).split('\n')[0]) }
  await ctx.close(); return issues
}

// cross-screen comparisons
const num = (v) => (/^-?[\d.]+(px)?$/.test(String(v)) ? parseFloat(v) : null)
function compare() {
  const near = (a, b) => (num(a) !== null && num(b) !== null ? Math.abs(num(a) - num(b)) <= 1 : a === b)
  // 1. same look: group -> prop -> value -> screens
  for (const w of widths.filter((w) => w >= (cfg.sameLookMinWidth ?? 1280))) {
    const groups = new Map()
    for (const r of runs.filter((r) => r.w === w && r.state === 'open'))
      for (const sg of r.rec.sigs) { const g = groups.get(sg.group) || new Map(); groups.set(sg.group, g); for (const [p, v] of Object.entries(sg.props)) { const pm = g.get(p) || []; g.set(p, pm); pm.push({ v, screen: r.screen, desc: sg.desc }) } }
    for (const [group, props] of groups) for (const [p, list] of props) {
      const clusters = []
      for (const it of list) { const c = clusters.find((c) => near(c.v, it.v)); c ? c.items.push(it) : clusters.push({ v: it.v, items: [it] }) }
      if (clusters.length < 2 || (cfg.ignoreProps || []).includes(p)) continue
      const major = clusters.sort((a, b) => b.items.length - a.items.length)
      const scr = (c) => [...new Set(c.items.map((i) => i.screen))]
      const nameGroup = group.startsWith('name:'), screensAll = new Set(list.map((i) => i.screen))
      if (nameGroup && screensAll.size < 2) continue
      const vals = major.slice(0, 3).map((c) => p + ' ' + c.v + ' (' + scr(c).slice(0, 3).join(', ') + (c.items[0].desc ? '; ' + c.items[0].desc : '') + ')').join(' vs ')
      for (const c of major.slice(1)) for (const sc of scr(c)) record({ check: 'same-look', key: group + '|' + p + '|' + major.map((c) => c.v).sort().join('/'), text: (nameGroup ? '"' + group.split(':').pop() + '" ' + group.split(':')[1] : group.slice(5) + 's') + ' differ in ' + p, values: vals }, sc, w)
    }
  }
  // frame: siblings of one group must start content at the same x/y
  const groups = [...new Set(screens.map((s) => s.group).filter(Boolean))]
  for (const g of groups) for (const w of widths) for (const state of ['open', 'collapsed']) {
    const rs = runs.filter((r) => r.group === g && r.w === w && r.state === state && r.rec.frame)
    for (const m of cfg.frameMetrics || ['titleLeft', 'titleTop', 'contentLeft', 'contentTop', 'tableLeft', 'tableTop', 'tabsLeft', 'tabsTop']) {
      const vs = rs.filter((r) => r.rec.frame[m] != null); if (vs.length < 2) continue
      const lo = vs.reduce((a, b) => (a.rec.frame[m] <= b.rec.frame[m] ? a : b)), hi = vs.reduce((a, b) => (a.rec.frame[m] >= b.rec.frame[m] ? a : b))
      if (hi.rec.frame[m] - lo.rec.frame[m] > tol.px) for (const r of [lo, hi]) record({ check: 'frame', key: g + '|' + m, text: 'Sibling screens "' + g + '" start at different ' + m.replace(/([A-Z])/g, ' $1').toLowerCase(), values: m + ' ' + lo.rec.frame[m] + 'px on ' + lo.screen + ' vs ' + hi.rec.frame[m] + 'px on ' + hi.screen }, r.screen, w)
    }
  }
  // 6. collapsed sidebar must hand its width to the content
  for (const o of runs.filter((r) => r.state === 'open' && r.rec.frame?.contentWidth && r.w >= 1280)) {
    const c = runs.find((r) => r.state === 'collapsed' && r.screen === o.screen && r.w === o.w); if (!c?.rec.frame?.contentWidth) continue
    const sk = screens.find((s) => s.name === o.screen).skip || []; if (sk.includes('fill-width') || (cfg.skip || []).includes('fill-width')) continue
    const delta = c.rec.frame.mainWidth - o.rec.frame.mainWidth, grew = c.rec.frame.contentWidth - o.rec.frame.contentWidth
    if (delta > 40 && grew >= 0 && grew < delta - 8) // grew < 0 means the layout reflowed (e.g. a side panel appeared), not a width bug
     record({ check: 'fill-width', key: 'collapse|' + o.screen, text: 'Content does not grow when the sidebar collapses', values: 'main grew ' + Math.round(delta) + 'px but content only ' + Math.round(grew) + 'px (' + o.rec.frame.contentWidth + 'px to ' + c.rec.frame.contentWidth + 'px)' }, o.screen, o.w)
  }
}

// ---------- main ----------
const browser = await chromium.launch()
// palette from :root custom properties (read once from the first screen)
const states = {}
for (const u of [...new Set(screens.map((s) => s.user || 'engineer'))]) states[u] = await login(browser, u)
{
  const ctx = await browser.newContext({ storageState: states[screens[0].user || 'engineer'] }), pg = await ctx.newPage()
  await pg.goto(cfg.baseUrl + screens[0].path, { waitUntil: 'domcontentloaded' }); await pg.waitForTimeout(1500)
  palette.push(...await pg.evaluate((extra) => {
    const out = new Set(['#ffffff', '#000000', ...extra]), probe = document.createElement('i'); document.body.append(probe)
    const hex = (s) => { probe.style.color = ''; probe.style.color = s; if (!probe.style.color) return null; const m = getComputedStyle(probe).color.match(/-?[\d.]+/g).map(Number); const sr = getComputedStyle(probe).color.startsWith('color(') ? 255 : 1; return '#' + m.slice(0, 3).map((v) => Math.round(v * sr).toString(16).padStart(2, '0')).join('') }
    const walk = (rules) => { for (const r of rules) { if (r.cssRules && !r.selectorText) walk(r.cssRules); if (r.selectorText && /^(:root|html|body)$/.test(r.selectorText.trim())) for (const p of r.style) if (p.startsWith('--')) { const v = r.style.getPropertyValue(p).trim(); const h = v && !/^var\(/.test(v) ? hex(v) : null; if (h) out.add(h) } } }
    for (const sh of document.styleSheets) { try { walk(sh.cssRules) } catch { /* cross-origin sheet */ } }
    const rs = getComputedStyle(document.documentElement); for (const p of rs) if (p.startsWith('--')) { const h = hex(rs.getPropertyValue(p).trim()); if (h) out.add(h) }
    probe.remove(); return [...out]
  }, cfg.paletteExtra || []))
  await ctx.close()
}
const jobs = screens.flatMap((s) => widths.map((w) => [s, w])), errors = []
let next = 0
await Promise.all(Array.from({ length: cfg.concurrency || 4 }, async () => { while (next < jobs.length) { const [s, w] = jobs[next++]; errors.push(...await lintScreen(browser, states, s, w)); process.stderr.write('.') } }))
process.stderr.write('\n')
compare(); await browser.close()

// ---------- ledger ----------
const esc = (t) => String(t).replace(/\|/g, '\\|').replace(/\n/g, ' ')
const head = '| Finding | Source | Screen | Width | Values | Status |\n|---|---|---|---|---|---|\n'
let existing = fs.existsSync(args.out) ? fs.readFileSync(args.out, 'utf8') : ''
const fresh = []
const vals = (f) => (f.byW && f.byW.size > 1 ? [...f.byW].slice(0, 3).map(([v, w]) => v + ' @' + w + 'px').join(' ; ') : f.values)
const counts = Object.fromEntries(Object.keys(CHECKS).map((k) => [k, 0]))
for (const f of [...store.values()].sort((a, b) => a.check.localeCompare(b.check))) {
  const row = `| ${esc(f.text)} | design-lint | ${esc([...f.screens].join(', '))} | ${[...f.widths].sort((a, b) => a - b).join(', ')} | ${esc(vals(f))} | open |`
  counts[f.check]++
  if (!existing.includes(`| ${esc(f.text)} | design-lint | ${esc([...f.screens].join(', '))} |`)) fresh.push(row)
}
if (!existing) existing = head
fs.writeFileSync(args.out, existing.replace(/\n*$/, '\n') + (fresh.length ? fresh.join('\n') + '\n' : ''))
console.log(`design-lint: ${store.size} findings (${fresh.length} new rows) on ${screens.length} screens x ${widths.length} widths in ${Math.round((Date.now() - T0) / 1000)}s`)
for (const [k, v] of Object.entries(counts)) console.log(`  ${String(v).padStart(3)}  ${k}: ${CHECKS[k]}`)
if (errors.length) console.log('Could not lint:\n  ' + errors.join('\n  '))
