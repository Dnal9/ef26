/* ============================================================
   WINTER CUP — js/pages/pronos.js : pronostics (pour le fun)
   Données dans Firebase, nœud « pronos » (séparé de « wintercup ») :
     pronos/<uid> = { name, champ: idÉquipe, m: { idMatch: [dom, ext] }, upd }
   L'uid est tiré au hasard et gardé dans le navigateur (pas de compte).
   Barème : score exact 3 pts · bon résultat 1 pt · champion d'Or 10 pts.
   ============================================================ */
(function () {
  "use strict";
  C.navbar("pronos.html");
  C.loader();
  Store.init();

  var esc = U.esc;
  var PTS = { exact: 3, result: 1, champ: 10 };
  var UID_KEY = "wc26_prono_uid", NAME_KEY = "wc26_prono_name";
  var uid = localStorage.getItem(UID_KEY);
  if (!uid) {
    uid = "u" + Array.from(crypto.getRandomValues(new Uint8Array(9)), function (b) { return b.toString(16).padStart(2, "0"); }).join("");
    try { localStorage.setItem(UID_KEY, uid); } catch (e) {}
  }
  var myName = localStorage.getItem(NAME_KEY) || "";
  var all = {};            // pronos de tout le monde
  var ref = null;          // firebase ref « pronos »
  var day = null;          // journée affichée

  /* ---------- Firebase ---------- */
  function connect() {
    if (typeof firebase === "undefined" || !firebase.apps || !firebase.apps.length) { setTimeout(connect, 300); return; }
    ref = firebase.database(firebase.app()).ref("pronos");
    ref.on("value", function (snap) { all = snap.val() || {}; render(); });
  }
  function me() { return all[uid] || {}; }
  function write(patch) {
    if (!myName) { U.toast("Choisis d'abord ton pseudo"); U.$("pr-name").focus(); return false; }
    patch.name = myName; patch.upd = Date.now();
    var local = all[uid] = Object.assign({}, all[uid] || {}, patch);
    if (patch.m) local.m = Object.assign({}, (all[uid] && all[uid].m) || {}, patch.m);
    if (ref) {
      var up = { name: myName, upd: patch.upd };
      if (patch.champ !== undefined) up.champ = patch.champ;
      if (patch.m) Object.keys(patch.m).forEach(function (k) { up["m/" + k] = patch.m[k]; });
      ref.child(uid).update(up);
    }
    return true;
  }

  /* ---------- règles ---------- */
  function deadlineOf(s, key) {
    var d = WC.deadlinesOf(s).filter(function (x) { return x.key === key; })[0];
    return d ? d.ts : Infinity;
  }
  function champLocked(s) { return Date.now() > deadlineOf(s, "J1") || s.matches.some(function (m) { return m.status === "termine"; }); }
  function matchLocked(s, m) { return m.status === "termine" || Date.now() > deadlineOf(s, "J" + m.journee); }
  function res(h, a) { return h > a ? 1 : h < a ? 2 : 0; }
  function scoreOf(p, m) {
    if (!p || m.status !== "termine") return null;
    if (p[0] === m.scoreHome && p[1] === m.scoreAway) return PTS.exact;
    return res(p[0], p[1]) === res(m.scoreHome, m.scoreAway) ? PTS.result : 0;
  }
  function orChampion(s) {
    try { return Logic.brackets(s.teams, s.matches, s.bracket.winners).or.champion; } catch (e) { return null; }
  }

  /* ---------- identité ---------- */
  var nameIn = U.$("pr-name");
  nameIn.value = myName;
  U.$("pr-id").addEventListener("submit", function (e) {
    e.preventDefault();
    var n = WC.cleanName(nameIn.value).slice(0, 20);
    if (!n) return;
    var taken = Object.keys(all).some(function (k) { return k !== uid && all[k] && WC.normName(all[k].name) === WC.normName(n); });
    if (taken) { U.toast("Ce pseudo est déjà pris"); return; }
    myName = n; nameIn.value = n;
    try { localStorage.setItem(NAME_KEY, n); } catch (e2) {}
    write({});
    U.toast("Pseudo enregistré");
    render();
  });

  /* ---------- champion ---------- */
  function renderChamp(s, byId) {
    var box = U.$("pr-champ");
    var mine = me().champ;
    var locked = champLocked(s);
    var votes = {}, total = 0;
    Object.keys(all).forEach(function (k) {
      var c = all[k] && all[k].champ;
      if (c != null && byId[c]) { votes[c] = (votes[c] || 0) + 1; total++; }
    });
    var champ = orChampion(s);
    var opts = '<option value="">Choisir une équipe…</option>' + s.teams.slice()
      .sort(function (a, b) { return a.name.localeCompare(b.name, "fr", { sensitivity: "base" }); })
      .map(function (t) { return '<option value="' + t.id + '"' + (+mine === t.id && mine != null ? " selected" : "") + ">" + esc(t.name) + (t.group ? " (groupe " + t.group + ")" : "") + "</option>"; }).join("");
    var top = Object.keys(votes).sort(function (a, b) { return votes[b] - votes[a]; }).slice(0, 6);

    box.innerHTML =
      '<div class="pr-champ-pick">' +
        (mine != null && byId[mine] ? C.logoSVG(byId[mine], 56) : '<span class="pr-q">?</span>') +
        '<div class="pr-champ-txt">' +
          '<label for="pr-champ-sel">Ton favori pour soulever la Coupe d\'Or</label>' +
          '<select id="pr-champ-sel"' + (locked ? " disabled" : "") + ">" + opts + "</select>" +
          '<p class="pr-lock">' + (champ != null
            ? I("trophy", 14) + " Champion : <b>" + esc(byId[champ].name) + "</b>" + (mine != null && +mine === champ ? " · +" + PTS.champ + " pts pour toi !" : "")
            : locked ? I("lock", 14) + " Choix fermé depuis le début de la 1re journée"
            : I("clock", 14) + " Modifiable jusqu'au " + WC.fmtDeadline(deadlineOf(s, "J1"))) + "</p>" +
        "</div></div>" +
      (total ? '<div class="pr-votes"><p class="pr-sub">Les favoris de la communauté · ' + total + " vote" + (total > 1 ? "s" : "") + "</p>" +
        top.map(function (id) {
          var t = byId[id], p = Math.round(votes[id] / total * 100);
          return '<div class="pr-vote' + (+id === +mine ? " me" : "") + '">' + C.logoSVG(t, 26) +
            '<span class="nm">' + esc(t.name) + '</span><span class="bar"><i style="width:' + p + '%"></i></span><span class="pc">' + p + "%</span></div>";
        }).join("") + "</div>" : "");

    var sel = U.$("pr-champ-sel");
    if (sel) sel.addEventListener("change", function () {
      if (champLocked(Store.get())) return;
      if (write({ champ: sel.value === "" ? null : +sel.value })) { U.toast("Champion enregistré"); render(); }
      else sel.value = mine == null ? "" : mine;
    });
  }

  /* ---------- matchs ---------- */
  function renderTabs(s) {
    var days = [1, 2, 3, 4, 5];
    if (day == null) {
      var next = s.matches.filter(function (m) { return !matchLocked(s, m); }).sort(function (a, b) { return a.journee - b.journee; })[0];
      day = next ? next.journee : (s.matches.length ? 5 : 1);
    }
    U.$("pr-tabs").innerHTML = days.map(function (d) {
      var ms = s.matches.filter(function (m) { return m.journee === d; });
      var mine = me().m || {};
      var n = ms.filter(function (m) { return mine[m.id]; }).length;
      return '<button role="tab" type="button" data-d="' + d + '" aria-selected="' + (d === day) + '" class="' + (d === day ? "on" : "") + '">J' + d +
        (ms.length ? '<small>' + n + "/" + ms.length + "</small>" : "") + "</button>";
    }).join("");
  }

  function renderMatches(s, byId) {
    var out = U.$("pr-matches");
    if (!s.matches.length) { out.innerHTML = '<p class="px-empty">Le calendrier apparaîtra après le tirage au sort.</p>'; return; }
    var mine = me().m || {};
    var ms = s.matches.filter(function (m) { return m.journee === day; })
      .sort(function (a, b) { return a.group.localeCompare(b.group) || a.id - b.id; });
    var dl = deadlineOf(s, "J" + day);
    var dayPts = 0;
    var rows = ms.map(function (m) {
      var h = byId[m.homeId], a = byId[m.awayId];
      if (!h || !a) return "";
      var p = mine[m.id], locked = matchLocked(s, m), pts = scoreOf(p, m);
      if (pts) dayPts += pts;
      /* tendance de la communauté (montrée une fois ton prono posé ou le match fermé) */
      var c = [0, 0, 0], n = 0;
      Object.keys(all).forEach(function (k) { var q = all[k] && all[k].m && all[k].m[m.id]; if (q) { c[res(q[0], q[1])]++; n++; } });
      var trend = (p || locked) && n
        ? '<div class="pr-trend" title="Tendance des pronos"><i class="h" style="flex:' + c[1] + '"></i><i class="d" style="flex:' + c[0] + '"></i><i class="a" style="flex:' + c[2] + '"></i></div>' +
          '<p class="pr-tlab"><span>' + Math.round(c[1] / n * 100) + "%</span><span>nul " + Math.round(c[0] / n * 100) + "%</span><span>" + Math.round(c[2] / n * 100) + "%</span></p>"
        : "";
      var tag = m.status === "termine"
        ? '<span class="pr-real">Score : <b>' + m.scoreHome + " – " + m.scoreAway + "</b></span>" +
          (p ? '<span class="pr-pts p' + pts + '">' + (pts ? "+" + pts : "0") + " pt" + (pts > 1 ? "s" : "") + "</span>" : '<span class="pr-pts p0">pas de prono</span>')
        : locked ? '<span class="pr-real">' + I("lock", 13) + " Fermé</span>" : "";
      return '<li class="pr-m' + (locked ? " locked" : "") + '" data-id="' + m.id + '">' +
        '<span class="g">' + m.group + "</span>" +
        '<span class="t h">' + '<span class="nm">' + esc(h.name) + "</span>" + C.logoSVG(h, 28) + "</span>" +
        '<span class="sc">' +
          '<input type="number" inputmode="numeric" min="0" max="20" aria-label="Buts ' + esc(h.name) + '" data-s="0" value="' + (p ? p[0] : "") + '"' + (locked ? " disabled" : "") + ">" +
          "<i>–</i>" +
          '<input type="number" inputmode="numeric" min="0" max="20" aria-label="Buts ' + esc(a.name) + '" data-s="1" value="' + (p ? p[1] : "") + '"' + (locked ? " disabled" : "") + ">" +
        "</span>" +
        '<span class="t a">' + C.logoSVG(a, 28) + '<span class="nm">' + esc(a.name) + "</span></span>" +
        '<div class="pr-foot">' + tag + trend + "</div></li>";
    }).join("");
    var allLocked = ms.every(function (m) { return matchLocked(s, m); });
    out.innerHTML =
      '<p class="pr-dl">' + (allLocked ? I("lock", 14) + " Journée " + day + " fermée" + (dayPts ? " · tu as pris <b>" + dayPts + " pts</b>" : "")
        : I("clock", 14) + " Pronos ouverts jusqu'au <b>" + WC.fmtDeadline(dl) + "</b>") + "</p>" +
      '<ul class="pr-list px-card flush">' + rows + "</ul>";
  }

  /* saisie : enregistre dès que les deux scores sont remplis */
  U.$("pr-matches").addEventListener("change", function (e) {
    var inp = e.target.closest("input"); if (!inp) return;
    var li = inp.closest(".pr-m"), id = +li.dataset.id;
    var s = Store.get(), m = s.matches.filter(function (x) { return x.id === id; })[0];
    if (!m || matchLocked(s, m)) { render(); return; }
    var v = Array.prototype.map.call(li.querySelectorAll("input"), function (x) { return x.value === "" ? null : Math.max(0, Math.min(20, parseInt(x.value, 10) || 0)); });
    if (v[0] == null || v[1] == null) return;
    var patch = {}; patch[id] = v;
    if (write({ m: patch })) { li.classList.add("saved"); setTimeout(function () { li.classList.remove("saved"); }, 900); renderTabs(s); }
  });
  U.$("pr-tabs").addEventListener("click", function (e) {
    var b = e.target.closest("button[data-d]"); if (!b) return;
    day = +b.dataset.d; render();
  });

  /* ---------- classement ---------- */
  function renderRank(s, byId) {
    var champ = orChampion(s);
    var byMatch = {}; s.matches.forEach(function (m) { byMatch[m.id] = m; });
    var rows = Object.keys(all).map(function (k) {
      var u = all[k] || {}, pts = 0, ex = 0, gd = 0, n = 0;
      Object.keys(u.m || {}).forEach(function (id) {
        var m = byMatch[id]; if (!m) return; n++;
        var p = scoreOf(u.m[id], m);
        if (p === PTS.exact) ex++; if (p) gd++; pts += p || 0;
      });
      var cb = champ != null && u.champ != null && +u.champ === champ;
      if (cb) pts += PTS.champ;
      return { uid: k, name: u.name || "Anonyme", pts: pts, ex: ex, gd: gd, n: n, champ: u.champ, cb: cb };
    }).filter(function (r) { return r.n || r.champ != null; })
      .sort(function (a, b) { return b.pts - a.pts || b.ex - a.ex || b.gd - a.gd || a.name.localeCompare(b.name); });

    U.$("pr-count").textContent = rows.length;
    U.$("pr-rank").innerHTML = rows.length
      ? '<div class="px-card flush"><table class="pr-rank"><thead><tr><th>#</th><th>Pronostiqueur</th><th class="hide-s">Champion</th><th title="Scores exacts">Exacts</th><th title="Bons résultats" class="hide-s">Bons</th><th>Pts</th></tr></thead><tbody>' +
        rows.map(function (r, i) {
          var t = r.champ != null ? byId[r.champ] : null;
          return '<tr class="' + (r.uid === uid ? "me" : "") + '"><td class="rk">' + (i + 1) + "</td>" +
            '<td class="nm">' + esc(r.name) + (r.uid === uid ? ' <span class="you">toi</span>' : "") + "</td>" +
            '<td class="hide-s"><span class="ch">' + (t ? C.logoSVG(t, 22) + esc(t.name) + (r.cb ? I("check", 14) : "") : "—") + "</span></td>" +
            "<td>" + r.ex + '</td><td class="hide-s">' + r.gd + '</td><td class="pts">' + r.pts + "</td></tr>";
        }).join("") + "</tbody></table></div>"
      : '<p class="px-empty">Personne n\'a encore pronostiqué. Lance-toi !</p>';
  }

  /* ---------- rendu ---------- */
  function render() {
    var s = Store.get(); if (!s) return;
    var byId = {}; s.teams.forEach(function (t) { byId[t.id] = t; });
    U.$("pr-hint").innerHTML = myName
      ? "Connecté en tant que <b>" + esc(myName) + "</b>. Tes pronos sont liés à cet appareil."
      : "Choisis un pseudo pour enregistrer tes pronos. Ils seront liés à cet appareil.";
    renderChamp(s, byId);
    renderTabs(s);
    renderMatches(s, byId);
    renderRank(s, byId);
    if (I.hydrate) I.hydrate();
  }

  Store.onChange(function () {
    /* ne pas écraser une saisie en cours */
    var a = document.activeElement;
    if (a && a.closest && a.closest("#pr-matches input, #pr-champ-sel, #pr-name")) return;
    render();
  });
  render();
  connect();
})();
