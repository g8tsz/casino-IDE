/* Casino Studio layers runtime. Copied into a game as frontend/layers/layers.js with the game's settings in front of it
   (window.STUDIO_LAYERS = {...}). It needs nothing else and fetches nothing from the web.
   It gives the game:
   - a moving background behind everything (far / mid / near layers, particles or a looping video);
   - text colours and fonts as CSS variables: --sl-label, --sl-number, --sl-win, --sl-title, --sl-outline,
     --sl-font-title, --sl-font-numbers, --sl-font-labels; and classes .sl-title, .sl-number, .sl-label, .sl-win;
   - symbol animation classes: .sl-idle-<name>, .sl-land-<name>, .sl-win-<name>, and STUDIO.symbol(id) for the picture;
   - STUDIO.board(el, grid) to draw a symbol board into an element (for DOM games), STUDIO.boardSpec for canvas games;
   - STUDIO.showWin(multiplier, formatAmount, isMax) for the big / huge / mega / max win celebration with a count-up;
   - STUDIO.music.play("base" | "bonus"), STUDIO.music.stop(), STUDIO.sound("spin"), STUDIO.setMuted(bool).
   The game stays in charge of its rules and the RGS: this file only draws and plays what it is told to. */
(function () {
  "use strict"
  var L = window.STUDIO_LAYERS || {}
  var url = window.STUDIO_LAYERS_URL || function (f) { return "layers/" + f }
  var muted = false
  var S = window.STUDIO = window.STUDIO || {}
  var get = function (o, k, d) { return o && o[k] != null ? o[k] : d }

  // ---------- styles ----------
  var C = L.colors || {}, F = (L.fonts || {}).files || {}
  var css = ":root{--sl-label:" + get(C, "label", "#ddd") + ";--sl-number:" + get(C, "number", "#fff") + ";--sl-win:" + get(C, "win", "#ffd24a") +
    ";--sl-title:" + get(C, "title", "#fff") + ";--sl-outline:" + get(C, "outline", "#000") + ";--sl-outline-w:" + get(C, "outlineWidth", 2) + "px;" +
    "--sl-grad-to:" + get(C, "gradientTo", get(C, "win", "#ffd24a")) + "}\n"
  var fallback = get(L.fonts, "fallback", "system-ui, sans-serif")
  ;["title", "numbers", "labels"].forEach(function (k) {
    if (F[k]) css += "@font-face{font-family:'sl-" + k + "';src:url('" + url(F[k]) + "');font-display:block}\n"
    css += ":root{--sl-font-" + k + ":" + (F[k] ? "'sl-" + k + "'," : "") + fallback + "}\n"
  })
  var stroke = "paint-order:stroke fill;-webkit-text-stroke:var(--sl-outline-w) var(--sl-outline);text-shadow:0 2px 0 var(--sl-outline)"
  css += ".sl-title{font-family:var(--sl-font-title);color:var(--sl-title);" + stroke + "}" +
    ".sl-number{font-family:var(--sl-font-numbers);color:var(--sl-number);font-weight:" + get(L.fonts, "numberWeight", 800) + ";font-variant-numeric:tabular-nums}" +
    ".sl-label{font-family:var(--sl-font-labels);color:var(--sl-label)}" +
    ".sl-win{font-family:var(--sl-font-numbers);color:var(--sl-win);font-weight:900;" + stroke + "}" +
    (C.gradient ? ".sl-win,.sl-title{background:linear-gradient(180deg,var(--sl-win),var(--sl-grad-to));-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent}" : "") + "\n"
  // Background and particles sit behind the game.
  css += "#sl-bg{position:fixed;inset:0;z-index:-1;overflow:hidden;pointer-events:none;background:" + get(L.background, "color", "#000") + "}" +
    "#sl-bg .sl-l{position:absolute;inset:-6%;background-size:cover;background-position:center;will-change:transform}" +
    "#sl-bg video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}#sl-bg canvas{position:absolute;inset:0;width:100%;height:100%}" +
    "@keyframes sl-drift{0%,100%{transform:translateX(-2.5%)}50%{transform:translateX(2.5%)}}" +
    "@keyframes sl-zoom{0%,100%{transform:scale(1)}50%{transform:scale(1.08)}}" +
    "@keyframes sl-sway{0%,100%{transform:rotate(-0.6deg) translateY(0)}50%{transform:rotate(0.6deg) translateY(-1%)}}\n"
  // Symbol animations.
  css += "@keyframes sl-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-5%)}}" +
    "@keyframes sl-breathe{0%,100%{transform:scale(1)}50%{transform:scale(1.05)}}" +
    "@keyframes sl-shine{0%,80%,100%{filter:brightness(1)}88%{filter:brightness(1.6)}}" +
    "@keyframes sl-swayS{0%,100%{transform:rotate(-3deg)}50%{transform:rotate(3deg)}}" +
    "@keyframes sl-bounce{0%{transform:translateY(-30%)}60%{transform:translateY(6%)}100%{transform:translateY(0)}}" +
    "@keyframes sl-drop{0%{transform:translateY(-120%);opacity:0}100%{transform:translateY(0);opacity:1}}" +
    "@keyframes sl-squash{0%{transform:scale(1.2,0.8)}60%{transform:scale(0.95,1.05)}100%{transform:scale(1)}}" +
    "@keyframes sl-flash{0%{filter:brightness(2.2)}100%{filter:brightness(1)}}" +
    "@keyframes sl-pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.14)}}" +
    "@keyframes sl-glow{0%,100%{filter:drop-shadow(0 0 0 var(--sl-win))}50%{filter:drop-shadow(0 0 12px var(--sl-win)) brightness(1.25)}}" +
    "@keyframes sl-shake{0%,100%{transform:translateX(0)}25%{transform:translateX(-6%)}75%{transform:translateX(6%)}}" +
    "@keyframes sl-spin{0%{transform:rotateY(0)}100%{transform:rotateY(360deg)}}" +
    "@keyframes sl-burst{0%{transform:scale(1);opacity:1}60%{transform:scale(1.35);opacity:1;filter:brightness(2)}100%{transform:scale(0.2);opacity:0}}" +
    ".sl-idle-bob{animation:sl-bob 2.4s ease-in-out infinite}.sl-idle-breathe{animation:sl-breathe 2.8s ease-in-out infinite}.sl-idle-shine{animation:sl-shine 3.5s linear infinite}.sl-idle-sway{animation:sl-swayS 3s ease-in-out infinite}" +
    ".sl-land-bounce{animation:sl-bounce .35s ease-out}.sl-land-drop{animation:sl-drop .3s ease-in}.sl-land-squash{animation:sl-squash .3s ease-out}.sl-land-flash{animation:sl-flash .35s ease-out}" +
    ".sl-win-pulse{animation:sl-pulse .5s ease-in-out 3}.sl-win-glow{animation:sl-glow .7s ease-in-out 3}.sl-win-shake{animation:sl-shake .18s linear 6}.sl-win-spin{animation:sl-spin .8s ease-in-out 2}.sl-win-burst{animation:sl-burst .6s ease-in forwards}\n"
  // Board.
  var B = L.board || {}
  css += ".sl-board{position:relative;display:grid;gap:" + get(B, "gap", 6) + "px;padding:" + get(B, "frameInset", 6) + "%;aspect-ratio:" + get(B, "reels", 5) + "/" + get(B, "rows", 3) + ";max-width:" + get(B, "maxWidth", 92) + "vw;max-height:70vh;margin:auto;box-sizing:border-box;" +
    "grid-template-columns:repeat(" + get(B, "reels", 5) + ",1fr);grid-template-rows:repeat(" + get(B, "rows", 3) + ",1fr)" + (B.files && B.files.frame ? ";background:url('" + url(B.files.frame) + "') center/100% 100% no-repeat" : "") + "}" +
    ".sl-cell{position:relative;border-radius:" + get(B, "radius", 8) + "px;background:" + get(B, "cellColor", "rgba(255,255,255,.06)") + (B.files && B.files.cell ? " url('" + url(B.files.cell) + "') center/cover" : "") + ";display:flex;align-items:center;justify-content:center;min-width:0;min-height:0}" +
    ".sl-cell img{width:88%;height:88%;object-fit:contain;pointer-events:none}.sl-cell .sl-txt{font:800 clamp(10px,3vw,22px) var(--sl-font-labels);color:var(--sl-label)}\n"
  // Win celebration.
  css += "#sl-winfx{position:fixed;inset:0;z-index:50;display:none;align-items:center;justify-content:center;flex-direction:column;background:radial-gradient(circle,rgba(0,0,0,.35),rgba(0,0,0,.75));pointer-events:auto}" +
    "#sl-winfx.on{display:flex}#sl-winfx img.sl-banner{max-width:86vw;max-height:38vh;object-fit:contain}" +
    "#sl-winfx .sl-wt{font:900 clamp(28px,9vw,84px) var(--sl-font-title);letter-spacing:.02em;text-align:center;" + stroke + "}" +
    "#sl-winfx .sl-wa{font:900 clamp(26px,8vw,72px) var(--sl-font-numbers);color:var(--sl-win);font-variant-numeric:tabular-nums;margin-top:.2em;max-width:94vw;overflow-wrap:anywhere;text-align:center;" + stroke + "}" +
    "@keyframes sl-rise{0%{transform:translateY(40%);opacity:0}100%{transform:none;opacity:1}}@keyframes sl-slam{0%{transform:scale(2.6);opacity:0}70%{transform:scale(.92);opacity:1}100%{transform:scale(1)}}" +
    "@keyframes sl-zoomout{0%{transform:scale(.1);opacity:0}100%{transform:scale(1);opacity:1}}@keyframes sl-screen{0%,100%{transform:none}25%{transform:translate(-1%,1%)}75%{transform:translate(1%,-1%)}}" +
    "#sl-winfx.a-rise .sl-box{animation:sl-rise .6s ease-out}#sl-winfx.a-slam .sl-box{animation:sl-slam .5s ease-out}#sl-winfx.a-zoom .sl-box{animation:sl-zoomout .7s cubic-bezier(.2,1.4,.4,1)}" +
    "#sl-winfx.a-shake .sl-box{animation:sl-slam .5s ease-out,sl-screen .12s linear .5s 8}#sl-winfx.a-coins .sl-box{animation:sl-zoomout .7s ease-out}" +
    "#sl-winfx .sl-box{display:flex;flex-direction:column;align-items:center}#sl-winfx canvas{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}\n"
  var style = document.createElement("style"); style.id = "sl-style"; style.textContent = css
  ;(document.head || document.documentElement).appendChild(style)

  // ---------- background ----------
  function background() {
    var bg = L.background || {}, files = bg.files || {}, mo = bg.motion || {}, speed = Math.max(0.2, Number(bg.speed) || 1)
    var host = document.getElementById("sl-bg"); if (host) host.remove()
    host = document.createElement("div"); host.id = "sl-bg"
    if (files.video) {
      var v = document.createElement("video"); v.src = url(files.video); v.autoplay = true; v.loop = true; v.muted = true; v.playsInline = true; v.setAttribute("playsinline", "")
      host.appendChild(v)
    }
    var layers = []
    ;["far", "mid", "near"].forEach(function (k, i) {
      if (!files[k]) return
      var d = document.createElement("div"); d.className = "sl-l"; d.style.backgroundImage = "url('" + url(files[k]) + "')"
      var m = mo[k] || "drift", dur = [60, 40, 24][i] / speed
      if (m === "drift") d.style.animation = "sl-drift " + dur + "s ease-in-out infinite"
      else if (m === "zoom") d.style.animation = "sl-zoom " + dur + "s ease-in-out infinite"
      else if (m === "sway") d.style.animation = "sl-sway " + (dur / 2) + "s ease-in-out infinite"
      else if (m === "parallax") layers.push({ el: d, depth: (i + 1) * 0.6 })
      host.appendChild(d)
    })
    if (bg.particles && bg.particles !== "none") host.appendChild(particles(bg.particles, bg.particleColor || "#fff", Number(bg.density) || 40, speed))
    document.body.insertBefore(host, document.body.firstChild)
    if (layers.length) {
      var move = function (x, y) { layers.forEach(function (l) { l.el.style.transform = "translate(" + (x * l.depth) + "%," + (y * l.depth) + "%)" }) }
      window.addEventListener("pointermove", function (e) { move((e.clientX / innerWidth - 0.5) * -2, (e.clientY / innerHeight - 0.5) * -2) })
      window.addEventListener("deviceorientation", function (e) { if (e.gamma != null) move(Math.max(-1, Math.min(1, e.gamma / 30)) * -2, Math.max(-1, Math.min(1, (e.beta - 45) / 30)) * -2) })
    }
  }
  function particles(kind, color, n, speed) {
    var c = document.createElement("canvas"), g = c.getContext("2d"), ps = [], dpr = Math.min(2, window.devicePixelRatio || 1)
    var size = function () { c.width = innerWidth * dpr; c.height = innerHeight * dpr }
    size(); window.addEventListener("resize", size)
    var r = Math.random
    var make = function (fresh) {
      var down = kind === "snow" || kind === "petals", up = kind === "embers" || kind === "bubbles"
      return { x: r(), y: fresh ? r() : (down ? -0.05 : 1.05), s: 1 + r() * (kind === "bubbles" ? 5 : 2.5), v: (0.0004 + r() * 0.0012) * speed * (down ? 1 : up ? -1 : 0), w: r() * 6.28, t: r() * 6.28 }
    }
    for (var i = 0; i < Math.min(160, n); i++) ps.push(make(true))
    var ang = 0
    var frame = function () {
      g.clearRect(0, 0, c.width, c.height)
      if (kind === "rays") {
        ang += 0.0012 * speed; g.save(); g.translate(c.width / 2, c.height * 0.35); g.rotate(ang); g.fillStyle = color; g.globalAlpha = 0.07
        for (var k = 0; k < 12; k++) { g.rotate(Math.PI / 6); g.beginPath(); g.moveTo(0, 0); g.lineTo(c.width, -c.width * 0.08); g.lineTo(c.width, c.width * 0.08); g.fill() }
        g.restore()
      } else ps.forEach(function (p, i) {
        p.y += p.v; p.w += 0.01 * speed; p.t += 0.05 * speed; p.x += Math.sin(p.w) * 0.0004
        if (p.y < -0.06 || p.y > 1.06) ps[i] = make(false)
        var x = p.x * c.width, y = p.y * c.height, s = p.s * dpr
        g.globalAlpha = kind === "stars" || kind === "sparkles" ? 0.35 + 0.65 * Math.abs(Math.sin(p.t)) : 0.75
        g.fillStyle = color; g.strokeStyle = color
        if (kind === "bubbles") { g.lineWidth = dpr; g.beginPath(); g.arc(x, y, s * 2, 0, 6.28); g.stroke() }
        else if (kind === "petals") { g.beginPath(); g.ellipse(x, y, s * 2, s, p.w, 0, 6.28); g.fill() }
        else if (kind === "sparkles" || kind === "stars") { g.beginPath(); g.moveTo(x, y - s * 2); g.lineTo(x + s * 0.5, y); g.lineTo(x, y + s * 2); g.lineTo(x - s * 0.5, y); g.fill(); g.beginPath(); g.moveTo(x - s * 2, y); g.lineTo(x, y + s * 0.5); g.lineTo(x + s * 2, y); g.lineTo(x, y - s * 0.5); g.fill() }
        else { g.beginPath(); g.arc(x, y, s, 0, 6.28); g.fill() }
      })
      requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
    return c
  }

  // ---------- symbols and board ----------
  var SY = L.symbols || {}, symFiles = SY.files || {}, anims = SY.anims || {}
  var symInfo = function (id) { var list = SY.list || []; for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return { id: id, tier: "low" } }
  S.symbol = function (id) { return symFiles[id] ? url(symFiles[id]) : "" }
  S.anim = function (id, phase) { var a = anims[symInfo(id).tier] || {}; var n = a[phase]; return n && n !== "none" ? "sl-" + phase + "-" + n : "" }
  S.boardSpec = { reels: get(B, "reels", 5), rows: get(B, "rows", 3), gap: get(B, "gap", 6), frame: B.files && B.files.frame ? url(B.files.frame) : "", cell: B.files && B.files.cell ? url(B.files.cell) : "" }
  // grid: grid[reel][row] = symbol id. Returns the cells so the game can animate them.
  S.board = function (el, grid, opts) {
    opts = opts || {}
    el.classList.add("sl-board"); el.innerHTML = ""
    var cells = []
    for (var row = 0; row < S.boardSpec.rows; row++) for (var reel = 0; reel < S.boardSpec.reels; reel++) {
      var id = grid && grid[reel] ? grid[reel][row] : "", cell = document.createElement("div"); cell.className = "sl-cell"
      cell.style.gridColumn = reel + 1; cell.style.gridRow = row + 1
      if (id) {
        var src = S.symbol(id), inner
        if (src) { inner = document.createElement("img"); inner.src = src; inner.alt = id }
        else { inner = document.createElement("span"); inner.className = "sl-txt"; inner.textContent = id }
        var cls = S.anim(id, opts.landing ? "land" : "idle"); if (cls) inner.className += " " + cls
        if (opts.landing) (function (n, sid) { n.addEventListener("animationend", function () { n.className = n.className.replace(/sl-land-\w+/, "") + " " + S.anim(sid, "idle") }, { once: true }) })(inner, id)
        cell.appendChild(inner)
      }
      cells.push({ reel: reel, row: row, id: id, el: cell }); el.appendChild(cell)
    }
    return cells
  }
  S.winCells = function (cells) { cells.forEach(function (c) { var n = c.el.firstChild; if (n) { n.className = n.className.replace(/sl-(idle|land)-\w+/g, ""); var a = S.anim(c.id, "win"); if (a) n.className += " " + a } }) }

  // ---------- sound and music ----------
  var MU = L.music || {}, SO = L.sounds || {}, playing = null, cache = {}
  var audio = function (f) { if (!cache[f]) { cache[f] = new Audio(url(f)); cache[f].preload = "auto" } return cache[f] }
  S.music = {
    play: function (which) {
      var f = (MU.files || {})[which]; if (!f) return
      if (playing && playing.src.indexOf(f) >= 0 && !playing.paused) return
      S.music.stop(); playing = audio(f); playing.loop = true; playing.volume = get(MU, "volume", 0.5); playing.muted = muted
      var p = playing.play(); if (p && p.catch) p.catch(function () {})
    },
    stop: function () { if (playing) { playing.pause(); playing.currentTime = 0 } playing = null },
  }
  S.sound = function (name) {
    var f = (SO.files || {})[name]; if (!f || muted) return
    var a = audio(f).cloneNode(); a.volume = get(SO, "volume", 0.8); var p = a.play(); if (p && p.catch) p.catch(function () {})
  }
  S.setMuted = function (m) { muted = !!m; if (playing) playing.muted = muted }

  // ---------- win celebration ----------
  var tiers = ((L.wins || {}).tiers || []).slice().sort(function (a, b) { return (b.from || 0) - (a.from || 0) })
  S.winTier = function (x, isMax) {
    if (isMax) { for (var i = 0; i < tiers.length; i++) if (tiers[i].isMax) return tiers[i] }
    for (var j = 0; j < tiers.length; j++) if (!tiers[j].isMax && x >= tiers[j].from) return tiers[j]
    return null
  }
  // Shows the celebration for a win of x times the play amount; format(amountSoFar) returns the text to show.
  // Resolves when it ends; a tap ends it early with the full amount shown.
  S.showWin = function (x, format, isMax) {
    var t = S.winTier(x, isMax); if (!t) return Promise.resolve(false)
    format = format || function (v) { return v.toFixed(2) + "x" }
    var fx = document.getElementById("sl-winfx")
    if (!fx) { fx = document.createElement("div"); fx.id = "sl-winfx"; document.body.appendChild(fx) }
    fx.innerHTML = ""; fx.className = "on a-" + (t.anim || "rise")
    var box = document.createElement("div"); box.className = "sl-box"
    var art = (L.wins.files || {})[t.id]
    if (art) { var im = document.createElement("img"); im.className = "sl-banner"; im.src = url(art); box.appendChild(im) }
    var title = document.createElement("div"); title.className = "sl-wt"; title.textContent = t.label; title.style.color = t.color
    var amt = document.createElement("div"); amt.className = "sl-wa"
    box.appendChild(title); box.appendChild(amt); fx.appendChild(box)
    if (t.anim === "coins") fx.appendChild(coinShower(t.color))
    S.sound("bigwin")
    var ms = (Number(t.seconds) || 4) * 1000, start = performance.now()
    return new Promise(function (done) {
      var ended = false
      var finish = function () { if (ended) return; ended = true; amt.textContent = format(x); setTimeout(function () { fx.className = ""; fx.innerHTML = ""; done(true) }, 900) }
      fx.onclick = finish
      var tick = function (now) {
        if (ended) return
        var k = Math.min(1, (now - start) / (ms * 0.8)), e = 1 - Math.pow(1 - k, 3)
        amt.textContent = format(x * e)
        if (k < 1) requestAnimationFrame(tick); else setTimeout(finish, ms * 0.2)
      }
      requestAnimationFrame(tick)
    })
  }
  function coinShower(color) {
    var c = document.createElement("canvas"), g = c.getContext("2d"); c.width = innerWidth; c.height = innerHeight
    var cs = []; for (var i = 0; i < 60; i++) cs.push({ x: Math.random() * c.width, y: -Math.random() * c.height, v: 3 + Math.random() * 5, r: 6 + Math.random() * 8, a: Math.random() * 6 })
    var f = function () {
      if (!c.isConnected) return
      g.clearRect(0, 0, c.width, c.height)
      cs.forEach(function (p) { p.y += p.v; p.a += 0.15; if (p.y > c.height + 20) { p.y = -20; p.x = Math.random() * c.width } g.fillStyle = color; g.beginPath(); g.ellipse(p.x, p.y, p.r * Math.abs(Math.cos(p.a)) + 1, p.r, 0, 0, 6.28); g.fill() })
      requestAnimationFrame(f)
    }
    requestAnimationFrame(f)
    return c
  }

  S.layers = L
  if (document.body) background(); else document.addEventListener("DOMContentLoaded", background)
})()
