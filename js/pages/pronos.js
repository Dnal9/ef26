/* ============================================================
   WINTER CUP — js/pages/pronos.js : pronostics (pour le fun)
   Données dans Firebase, nœud « pronos » (séparé de « wintercup ») :
     pronos/<uid> = { name, champ: idÉquipe (Or), champA: idÉquipe (Argent), m: { idMatch: [dom, ext] }, upd }
   L'uid est tiré au hasard et gardé dans le navigateur (pas de compte).
   Barème : score exact 3 pts · bon résultat 1 pt · vainqueur Or 10 pts · vainqueur Argent 5 pts.
   ============================================================ */
(function () {
  "use strict";
  C.navbar("pronos.html");
  C.loader();
  Store.init();

  var esc = U.esc;
  var PTS = { exact: 3, result: 1, champ: 10, champA: 5 };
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
      if (patch.champA !== undefined) up.champA = patch.champA;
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

  /* ---------- vainqueurs finaux (Coupe d'Or / Coupe d'Argent) ---------- */
  var archive = null, odds = null, oddsKey = "", oddsBusy = false, evo = [], histBonus = null;
  var HIST_BONUS = { champion: 0.25, finale: 0.2, demi: 0.15, quart: 0.1, barrage: 0.05, groupe: 0 };
  ARCHIVE.load(function (a) { archive = a; oddsKey = ""; render(); });

  function fcOf(stages, t) { return stages ? stages[WC.normName(t.name)] : null; }
  function groupsDone(s) { return s.matches.length > 0 && s.matches.every(function (m) { return m.status === "termine"; }); }
  function argentLocked(s) {
    var c = cupsOf(s);
    return Date.now() > deadlineOf(s, "R1") || !!(c && c.argent.rounds[0].ties.some(function (t) { return t.res.started; }));
  }
  function aiTeam(s, cup) {
    var ai = WC.aiPicks && WC.aiPicks[cup]; if (!ai) return null;
    var k = WC.normName(ai.team);
    return s.teams.filter(function (t) { return WC.normName(t.name) === k; })[0] || null;
  }
  function cupsOf(s) { try { return Logic.brackets(s.teams, s.matches, s.bracket); } catch (e) { return null; } }

  /* chances de titre recalculées quand un score ou un vainqueur change */
  function ensureOdds(s, stages) {
    if (!s.matches.length) { odds = null; return; }
    var key = JSON.stringify([s.matches.map(function (m) { return m.status === "termine" ? m.scoreHome + "-" + m.scoreAway : ""; }), s.bracket.ties, s.bracket.winners, !!archive]);
    if (key === oddsKey || oddsBusy) return;
    oddsBusy = true;
    setTimeout(function () {
      var bonus = {};
      s.teams.forEach(function (t) { var f = fcOf(stages, t); bonus[t.id] = f ? HIST_BONUS[f.stage] || 0 : 0; });
      var RW = Logic.brackets(s.teams, s.matches, s.bracket).winners;
      odds = Logic.titleOdds(s.teams, s.matches, RW, { runs: 1200, bonus: bonus });
      /* évolution du favori : l'état du tournoi après chaque journée complète */
      evo = [];
      for (var k = 0; k <= 5; k++) {
        var dayDone = k === 0 || s.matches.filter(function (m) { return m.journee === k; }).every(function (m) { return m.status === "termine"; });
        if (!dayDone) break;
        var ms = s.matches.map(function (m) { return m.journee <= k ? m : { id: m.id, journee: m.journee, group: m.group, homeId: m.homeId, awayId: m.awayId, scoreHome: null, scoreAway: null, status: "a_venir" }; });
        var current = !s.matches.some(function (m) { return m.journee > k && m.status === "termine"; });
        var o = current ? odds : Logic.titleOdds(s.teams, ms, {}, { runs: 600, bonus: bonus });
        var pj = Logic.projectTournament(s.teams, ms, current ? RW : {}, { bonus: bonus });
        var top = function (cup) { var id = pj[cup].winner; return { id: id, p: id != null ? o[id][cup] : null }; };
        evo.push({ label: k === 0 ? "Avant J1" : "Après J" + k, or: top("or"), argent: top("argent") });
      }
      histBonus = bonus;
      oddsKey = key; oddsBusy = false; render();
    }, 30);
  }
  function pct(v, exact) { return v == null ? "—" : !exact && v >= 99.5 && v < 100 ? "99 %" : v < 1 && v > 0 ? "< 1 %" : Math.round(v) + " %"; }
  function ord(n) { return n === 1 ? "1er" : n + "ᵉ"; }

  function fiche(s, t, byId, stages, cup) {
    var f = fcOf(stages, t);
    var peRank = s.teams.slice().sort(function (a, b) { return b.pe - a.pe; }).indexOf(t) + 1;
    var o = odds && odds[t.id];
    var cal = s.matches.filter(function (m) { return m.homeId === t.id || m.awayId === t.id; })
      .sort(function (a, b) { return a.journee - b.journee; })
      .map(function (m) {
        var home = m.homeId === t.id, opp = byId[home ? m.awayId : m.homeId];
        var cls = "", sc = "";
        if (m.status === "termine") {
          var gf = home ? m.scoreHome : m.scoreAway, ga = home ? m.scoreAway : m.scoreHome;
          cls = gf > ga ? " w" : gf < ga ? " l" : " d"; sc = '<b>' + gf + "–" + ga + "</b>";
        }
        return '<li class="' + cls + '"><span class="j">J' + m.journee + "</span>" + (opp ? C.logoSVG(opp, 20) + '<span class="o">' + esc(opp.name) + "</span>" : "") + sc + "</li>";
      }).join("");
    return '<div class="pr-fiche">' +
      '<div class="pr-facts">' +
        '<p><span>Groupe</span><b>' + (t.group || "—") + "</b></p>" +
        '<p><span>PE</span><b>' + t.pe + "</b><i>" + ord(peRank) + " sur " + s.teams.length + "</i></p>" +
        '<p><span>Final Chapter</span><b>' + (f ? ARCHIVE.LABEL[f.stage] : archive ? "Nouveau" : "…") + "</b>" + (f && f.rank ? "<i>" + ord(f.rank) + " du championnat</i>" : "") + "</p>" +
        (cup === "or"
          ? '<p class="hl"><span>Qualif. Coupe d\'Or</span><b>' + (o ? pct(o.qualifOr) : "…") + "</b></p>" +
            '<p class="hl"><span>Chances de titre</span><b>' + (o ? pct(o.or) : "…") + "</b></p>"
          : '<p class="hl"><span>Chances de titre Argent</span><b>' + (o ? pct(o.argent) : "…") + "</b></p>") +
      "</div>" +
      (cal ? '<p class="pr-sub">Son calendrier de groupe</p><ul class="pr-cal">' + cal + "</ul>" : "") +
    "</div>";
  }

  function cupCard(s, byId, stages, cup) {
    var isOr = cup === "or", field = isOr ? "champ" : "champA", P = isOr ? PTS.champ : PTS.champA;
    var mine = me()[field];
    var locked = isOr ? champLocked(s) : argentLocked(s);
    var cups = cupsOf(s), champ = cups ? (isOr ? cups.or.champion : cups.argent.champion) : null;
    var pool = s.teams;
    var restricted = !isOr && groupsDone(s) && cups;
    if (restricted) pool = cups.q.argent.map(function (id) { return byId[id]; }).filter(Boolean);
    var opts = '<option value="">Choisir une équipe…</option>' + pool.slice()
      .sort(function (a, b) { return a.name.localeCompare(b.name, "fr", { sensitivity: "base" }); })
      .map(function (t) { return '<option value="' + t.id + '"' + (mine != null && +mine === t.id ? " selected" : "") + ">" + esc(t.name) + (t.group ? " · groupe " + t.group : "") + "</option>"; }).join("");
    if (restricted && mine != null && byId[mine] && pool.indexOf(byId[mine]) < 0)
      opts += '<option value="' + mine + '" selected disabled>' + esc(byId[mine].name) + " (non qualifié)</option>";

    var status;
    if (champ != null) status = I("trophy", 14) + " Vainqueur : <b>" + esc(byId[champ].name) + "</b>" + (mine != null && +mine === champ ? " · +" + P + " pts pour toi !" : "");
    else if (locked) status = I("lock", 14) + (isOr ? " Choix fermé depuis le début de la 1re journée" : " Choix fermé depuis le début de la Coupe d'Argent");
    else if (restricted && mine != null && pool.indexOf(byId[mine]) < 0) status = I("info", 14) + " Ton équipe n'est pas en Coupe d'Argent : choisis-en une autre avant le " + WC.fmtDeadline(deadlineOf(s, "R1"));
    else status = I("clock", 14) + " Modifiable jusqu'au " + WC.fmtDeadline(deadlineOf(s, isOr ? "J1" : "R1"));

    /* favoris : stats et communauté */
    var votes = {}, total = 0;
    Object.keys(all).forEach(function (k) { var c = all[k] && all[k][field]; if (c != null && byId[c]) { votes[c] = (votes[c] || 0) + 1; total++; } });
    function bars(list, val, lab, exact) {
      return list.map(function (id) {
        var t = byId[id], v = val(id);
        return '<div class="pr-vote' + (mine != null && +id === +mine ? " me" : "") + '">' + C.logoSVG(t, 24) +
          '<span class="nm">' + esc(t.name) + '</span><span class="bar"><i style="width:' + Math.min(100, v / lab * 100) + '%"></i></span><span class="pc">' + pct(v, exact) + "</span></div>";
      }).join("");
    }
    var statTop = odds ? pool.map(function (t) { return t.id; }).filter(function (id) { return odds[id] && odds[id][cup] > 0; })
      .sort(function (a, b) { return odds[b][cup] - odds[a][cup]; }).slice(0, 5) : [];
    var comTop = Object.keys(votes).sort(function (a, b) { return votes[b] - votes[a]; }).slice(0, 5);
    var maxStat = statTop.length ? odds[statTop[0]][cup] : 1;

    return '<article class="pr-cup px-card ' + (isOr ? "gold" : "silver") + '">' +
      '<header class="pr-cup-h"><h3>' + (isOr ? "Coupe d'Or" : "Coupe d'Argent") + '</h3><span class="pr-bonus">+' + P + " pts</span></header>" +
      '<div class="pr-champ-pick">' +
        (mine != null && byId[mine] ? C.logoSVG(byId[mine], 56) : '<span class="pr-q">?</span>') +
        '<div class="pr-champ-txt">' +
          '<label for="pr-sel-' + cup + '">Ton vainqueur ' + (isOr ? "de la Coupe d'Or" : "de la Coupe d'Argent") + "</label>" +
          '<select id="pr-sel-' + cup + '" data-cup="' + cup + '"' + (locked ? " disabled" : "") + ">" + opts + "</select>" +
          '<p class="pr-lock">' + status + "</p>" +
        "</div></div>" +
      (mine != null && byId[mine] ? fiche(s, byId[mine], byId, stages, cup) : "") +
      '<div class="pr-ai-row">' + aiBlock(s, cup, champ, cups) + liveBlock(s, cup, byId) + "</div>" +
      '<div class="pr-favs">' +
        '<div><p class="pr-sub">Favoris selon les stats</p>' + (statTop.length ? bars(statTop, function (id) { return odds[id][cup]; }, maxStat) : '<p class="pr-mini">' + (s.matches.length ? "Calcul en cours…" : "Après le tirage") + "</p>") + "</div>" +
        '<div><p class="pr-sub">Favoris de la communauté · ' + total + " vote" + (total > 1 ? "s" : "") + "</p>" + (total ? bars(comTop, function (id) { return votes[id] / total * 100; }, 100, true) : '<p class="pr-mini">Aucun vote pour l\'instant</p>') + "</div>" +
      "</div>" +
    "</article>";
  }

  function aiBlock(s, cup, champ, cups) {
    var t = aiTeam(s, cup); if (!t) return "";
    var o = odds && odds[t.id], verdict = "";
    if (champ != null) verdict = champ === t.id ? '<span class="pr-ai-v ok">' + I("check", 13) + " Bien vu</span>" : '<span class="pr-ai-v ko">Raté</span>';
    else if (cup === "argent" && groupsDone(s) && cups && cups.q.argent.indexOf(t.id) < 0) verdict = '<span class="pr-ai-v ko">Pas en Coupe d\'Argent</span>';
    return '<div class="pr-ai">' +
      '<p class="pr-ai-h"><span class="pr-ai-tag">Prono de l\'IA</span>' + verdict + "</p>" +
      '<div class="pr-ai-b">' + C.logoSVG(t, 40) +
        '<div><p class="nm">' + esc(t.name) + (o ? ' <i>' + pct(cup === "or" ? o.or : o.argent) + " selon les stats</i>" : "") + "</p>" +
        '<p class="why">' + esc(WC.aiPicks[cup].why) + "</p></div></div></div>";
  }

  function liveBlock(s, cup, byId) {
    if (!s.matches.length) return "";
    var proj = Logic.projectTournament(s.teams, s.matches, Logic.brackets(s.teams, s.matches, s.bracket).winners, { bonus: histBonus || {} });
    var res = proj[cup], t = res.winner != null ? byId[res.winner] : null;
    if (!t) return "";
    var played = s.matches.filter(function (m) { return m.status === "termine"; }).length;
    var o = odds && odds[t.id];
    var pos = proj.q.pos[t.id];
    var path = res.path.map(function (st) {
      var opp = byId[st.opp];
      return '<li class="' + (st.real ? "real" : "") + '"><span class="r">' + st.round + "</span>" + (opp ? C.logoSVG(opp, 18) + '<span class="o">' + esc(opp.name) + "</span>" : "") + "</li>";
    }).join("");
    var trend = evo.length > 1 || (evo.length === 1 && played === 0) ? '<p class="pr-sub">Favori après chaque journée</p><ol class="pr-evo">' + evo.map(function (e) {
      var f = byId[e[cup].id];
      return "<li><span class=\"l\">" + e.label + "</span>" + (f ? C.logoSVG(f, 18) + '<span class="o">' + esc(f.name) + "</span><b>" + pct(e[cup].p) + "</b>" : "") + "</li>";
    }).join("") + "</ol>" : "";
    return '<div class="pr-ai live">' +
      '<p class="pr-ai-h"><span class="pr-ai-tag live">Simulation en direct</span><span class="pr-live-st">' +
        (played ? played + " / " + s.matches.length + " matchs joués" : "avant le 1er match") + "</span></p>" +
      '<div class="pr-ai-b">' + C.logoSVG(t, 40) +
        '<div><p class="nm">' + esc(t.name) + (o ? " <i>" + pct(cup === "or" ? o.or : o.argent) + " de chances</i>" : "") + "</p>" +
        '<p class="why">Fin de groupe prévue : <b>' + (pos != null ? (pos === 0 ? "1er" : (pos + 1) + "ᵉ") : "—") + " du groupe " + t.group + "</b>. Parcours prévu :</p>" +
        '<ul class="pr-path">' + path + "</ul></div></div>" + trend + "</div>";
  }

  function renderChamp(s, byId) {
    var stages = archive ? ARCHIVE.fcStages(archive) : null;
    ensureOdds(s, stages);
    U.$("pr-champ").innerHTML = cupCard(s, byId, stages, "or") + cupCard(s, byId, stages, "argent") +
      '<p class="px-note pr-how">Simulation en direct : chaque match restant est joué un par un avec le résultat le plus probable, puis les coupes tour par tour. Les chances viennent de 1 200 simulations complètes. Tout se recalcule à chaque score saisi, en tenant compte de la PE, des points déjà pris et du parcours au Final Chapter.</p>';
  }
  U.$("pr-champ").addEventListener("change", function (e) {
    var sel = e.target.closest("select[data-cup]"); if (!sel) return;
    var s = Store.get(), isOr = sel.dataset.cup === "or";
    if (isOr ? champLocked(s) : argentLocked(s)) { render(); return; }
    var patch = {}; patch[isOr ? "champ" : "champA"] = sel.value === "" ? null : +sel.value;
    if (write(patch)) U.toast("Pronostic enregistré");
    render();
  });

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
    var cups = cupsOf(s), champ = cups ? cups.or.champion : null, champA = cups ? cups.argent.champion : null;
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
      if (champA != null && u.champA != null && +u.champA === champA) pts += PTS.champA;
      return { uid: k, name: u.name || "Anonyme", pts: pts, ex: ex, gd: gd, n: n, champ: u.champ, cb: cb };
    }).filter(function (r) { return r.n || r.champ != null || all[r.uid].champA != null; });
    var aO = aiTeam(s, "or"), aA = aiTeam(s, "argent");
    if (aO || aA) {
      var ap = (aO && champ === aO.id ? PTS.champ : 0) + (aA && champA === aA.id ? PTS.champA : 0);
      rows.push({ uid: "ia", ai: true, name: WC.aiPicks.name, pts: ap, ex: 0, gd: 0, n: 0, champ: aO ? aO.id : null, cb: !!(aO && champ === aO.id) });
    }
    rows = rows
      .sort(function (a, b) { return b.pts - a.pts || b.ex - a.ex || b.gd - a.gd || a.name.localeCompare(b.name); });

    U.$("pr-count").textContent = rows.length;
    U.$("pr-rank").innerHTML = rows.length
      ? '<div class="px-card flush"><table class="pr-rank"><thead><tr><th>#</th><th>Pronostiqueur</th><th class="hide-s">Vainqueur Or</th><th title="Scores exacts">Exacts</th><th title="Bons résultats" class="hide-s">Bons</th><th>Pts</th></tr></thead><tbody>' +
        rows.map(function (r, i) {
          var t = r.champ != null ? byId[r.champ] : null;
          return '<tr class="' + (r.uid === uid ? "me" : "") + '"><td class="rk">' + (i + 1) + "</td>" +
            '<td class="nm">' + esc(r.name) + (r.uid === uid ? ' <span class="you">toi</span>' : r.ai ? ' <span class="you ia">IA</span>' : "") + "</td>" +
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
    if (a && a.closest && a.closest("#pr-matches input, #pr-champ select, #pr-name")) return;
    render();
  });
  render();
  connect();
})();
