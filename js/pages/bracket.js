/* ============================================================
   WINTER CUP — js/pages/bracket.js : Coupe d'Or + Coupe d'Argent
   Brackets en colonnes + connecteurs SVG mesurés sur le DOM réel
   (donc toujours alignés, quel que soit l'écran).
   ============================================================ */
(function () {
  "use strict";

  C.navbar("eliminatoires.html");
  C.loader();
  Store.init();

  /* étiquette courte : « 1ᵉʳ A » → 1A, « Meilleur 4ᵉ (D) » → 4D★, « 5ᵉ C » → 5C */
  function shortLab(l) {
    if (!l) return "";
    var m = /Meilleur 4ᵉ(?: \((\w)\))?/.exec(l);
    if (m) return "4" + (m[1] || "") + "★";
    return l.replace(/ᵉʳ|ᵉ/g, "").replace(/\s+/g, "");
  }
  function slotHTML(t, k, byId) {
    var id = t.pair[k], seed = shortLab(t.seeds[k]);
    if (id == null) {
      return '<div class="bk-slot empty"><span class="seed" title="' + U.esc(t.seeds[k] || "") + '">' + U.esc(seed || "") +
        '</span><span class="ph">À déterminer</span></div>';
    }
    var w = t.res.winner, decided = w != null;
    var cls = "bk-slot" + (decided ? (w === id ? " win" : " lose") : "");
    var sc = t.res.agg ? t.res.agg[k] : t.res.l1 ? t.res.l1[k] : null;
    return '<div class="' + cls + '"><span class="seed" title="' + U.esc(t.seeds[k] || "") + '">' + U.esc(seed || "") + "</span>" +
      C.teamBadge(byId[id], { size: "sm" }) +
      (sc != null ? '<span class="bk-sc">' + sc + "</span>" : "") + "</div>";
  }

  /* détail des scores sous la confrontation, dans l'ordre haut / bas */
  function legsHTML(t) {
    var r = t.res, parts = [];
    function f(x) { return x[0] + "-" + x[1]; }
    if (t.single) { if (r.l1) parts.push("Finale " + f(r.l1)); }
    else {
      if (r.l1) parts.push("Aller " + f(r.l1));
      if (r.l2) parts.push("Retour " + f(r.l2));
    }
    if (r.gg) parts.push("But en or " + f(r.gg));
    else if (r.needGG) parts.push("But en or à jouer");
    return parts.length ? '<div class="bk-legs" title="Scores dans l\'ordre du tableau (équipe du haut – équipe du bas)">' + parts.join(" · ") + "</div>" : "";
  }

  function tieHTML(t, byId) {
    var decided = t.res.winner != null;
    return '<div class="bk-tie' + (decided ? " decided" : "") + '" data-tid="' + t.key + '">' +
      slotHTML(t, 0, byId) + slotHTML(t, 1, byId) + legsHTML(t) + "</div>";
  }

  var hadChampion = {}, RESOLVED = {};

  function renderCup(cup, bk, s, byId, label) {
    var W = RESOLVED;
    var grid = U.$("bk-grid-" + cup), svg = U.$("bk-svg-" + cup);
    var champKey = "CHAMP_" + cup;

    var html = bk.rounds.map(function (r) {
      return '<div class="bk-col"><div class="bk-col-title">' + r.title + "</div>" +
        r.ties.map(function (t) { return tieHTML(t, byId); }).join("") + "</div>";
    }).join("");
    html += '<div class="bk-col"><div class="bk-col-title">Sacre</div>' +
      '<div class="bk-champ' + (bk.champion == null ? " waiting" : "") + '" data-tid="' + champKey + '">' +
      '<div class="cup">' + I(cup === "or" ? "trophy" : "medal", 44) + '</div><div class="lab">' + label + "</div>" +
      '<div class="bk-prize">' + I("crown", 14) + " " + (cup === "or" ? WC.prizes.or : WC.prizes.argent) + "</div>" +
      (bk.champion != null
        ? C.teamBadge(byId[bk.champion], { size: "lg" }) + '<div class="nm won">' + U.esc(byId[bk.champion].name) + "</div>"
        : '<div class="nm">—</div>') +
      "</div></div>";
    grid.innerHTML = html;

    /* flux : le match i du tour r alimente le match floor(i/2) du tour r+1 */
    var flow = [];
    bk.rounds.forEach(function (r, ri) {
      var next = bk.rounds[ri + 1];
      r.ties.forEach(function (t, i) {
        flow.push([t.key, next ? next.ties[Math.floor(i / 2)].key : champKey]);
      });
    });
    drawLinks(grid, svg, flow, W, bk, champKey);

    if (bk.champion != null && hadChampion[cup] !== undefined && hadChampion[cup] !== bk.champion) celebrate();
    hadChampion[cup] = bk.champion != null ? bk.champion : -1;
  }

  function render(s) {
    U.$("prize-or").innerHTML = I("crown", 15) + " " + WC.prizes.or;
    U.$("prize-ar").innerHTML = I("crown", 15) + " " + WC.prizes.argent;
    var byId = {}; s.teams.forEach(function (t) { byId[t.id] = t; });
    var bk = Logic.brackets(s.teams, s.matches, s.bracket);
    RESOLVED = bk.winners;
    renderCup("or", bk.or, s, byId, "Champion Winter Cup");
    renderCup("ar", bk.argent, s, byId, "Vainqueur Coupe d'Argent");
    var bar = U.$("bk-share");
    if (bar) bar.hidden = !Logic.isDrawn(s);
  }

  /* ---------- connecteurs SVG mesurés ---------- */
  function drawLinks(grid, svg, flow, winners, bk, champKey) {
    svg.setAttribute("width", grid.scrollWidth);
    svg.setAttribute("height", grid.scrollHeight);
    svg.setAttribute("viewBox", "0 0 " + grid.scrollWidth + " " + grid.scrollHeight);
    var g = svg.getBoundingClientRect();
    var paths = "";
    flow.forEach(function (fl) {
      var a = grid.querySelector('[data-tid="' + fl[0] + '"]');
      var b = grid.querySelector('[data-tid="' + fl[1] + '"]');
      if (!a || !b) return;
      var ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
      var x1 = ra.right - g.left, y1 = ra.top + ra.height / 2 - g.top;
      var x2 = rb.left - g.left,  y2 = rb.top + rb.height / 2 - g.top;
      var mx = (x1 + x2) / 2;
      var won = winners[fl[0]] != null || (fl[1] === champKey && bk.champion != null);
      paths += '<path class="bk-link' + (won ? " won" : "") + '" d="M' + x1 + " " + y1 +
        " C" + mx + " " + y1 + ", " + mx + " " + y2 + ", " + x2 + " " + y2 + '"/>';
    });
    svg.innerHTML = paths;
  }

  /* ---------- confettis ---------- */
  function celebrate() {
    var cv = U.$("bk-confetti"); if (!cv) return;
    var ctx = cv.getContext("2d"), W = cv.width = innerWidth, H = cv.height = innerHeight;
    var cols = ["#e8b23a", "#f7da86", "#bfe0ff", "#f2f0ea", "#b8862a"];
    var parts = [];
    for (var i = 0; i < 170; i++) parts.push({
      x: Math.random() * W, y: -20 - Math.random() * H * .4, r: 4 + Math.random() * 6,
      c: cols[i % cols.length], vy: 2.5 + Math.random() * 3.5, vx: -1.5 + Math.random() * 3,
      a: Math.random() * 6.28, va: -.2 + Math.random() * .4
    });
    var t0 = performance.now();
    (function frame(now) {
      var el = now - t0; ctx.clearRect(0, 0, W, H);
      parts.forEach(function (p) {
        p.x += p.vx; p.y += p.vy; p.a += p.va;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.fillStyle = p.c;
        ctx.fillRect(-p.r / 2, -p.r / 2, p.r, p.r * .6); ctx.restore();
      });
      if (el < 3400) requestAnimationFrame(frame); else ctx.clearRect(0, 0, W, H);
    })(t0);
  }

  /* ---------- init ---------- */
  render(Store.get());
  Store.onChange(render);
  window.addEventListener("resize", function () { render(Store.get()); });
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(function () { render(Store.get()); });
  }
})();
