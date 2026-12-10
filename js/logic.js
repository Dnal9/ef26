/* ============================================================
   WINTER CUP — js/logic.js : calculs purs, aucun accès au DOM/stockage.
   Entrées → sorties. Testable ligne par ligne.

   Format : 30 équipes · 5 groupes de 6 (A–E) · 5 journées.
   Chaque équipe affronte une fois les 5 autres de son groupe.
   🥇 Coupe d'Or     : 3 premiers de chaque groupe + meilleur 4ᵉ (16) → 8ᵉˢ
   🥈 Coupe d'Argent : les 4 autres 4ᵉˢ + les 4 meilleurs 5ᵉˢ (8)  → quarts
   Départage : points → différence de buts → buts marqués.
   ============================================================ */
(function () {
  "use strict";

  var GROUPS = ["A", "B", "C", "D", "E"];
  var NDAYS = 5;

  /* ---------- hasard fiable (crypto si dispo) ---------- */
  function rand() {
    try {
      var c = (typeof crypto !== "undefined" && crypto.getRandomValues) ? crypto : null;
      if (c) { var a = new Uint32Array(1); c.getRandomValues(a); return a[0] / 4294967296; }
    } catch (e) {}
    return Math.random();
  }
  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rand() * (i + 1)), tmp = a[i]; a[i] = a[j]; a[j] = tmp;
    }
    return a;
  }

  /* ---------- tirage au sort : 1 équipe de chaque chapeau par groupe ----------
     Modifie les équipes (champ group) et renvoie l'ordre de tirage
     [{pot, teamId, group}] pour l'animation de révélation.              */
  function drawGroups(teams) {
    var order = [];
    var pots = {};
    teams.forEach(function (t) { (pots[t.pot] = pots[t.pot] || []).push(t); });
    Object.keys(pots).map(Number).sort(function (a, b) { return a - b; }).forEach(function (p) {
      var list = shuffle(pots[p]);
      var groups = shuffle(GROUPS);
      list.forEach(function (t, i) {
        t.group = groups[i % GROUPS.length];
        order.push({ pot: p, teamId: t.id, group: t.group });
      });
    });
    return order;
  }

  /* ---------- chapeaux automatiques depuis la liste des joueurs ----------
     roster : [{id, name, pe, on, seed}] → équipes de l'édition (cochées),
     triées : têtes de série d'abord (par PE), puis tous les autres par PE.
     Chapeaux de 5 (un par groupe) : 1–5 → chapeau 1, 6–10 → chapeau 2…   */
  function buildTeams(roster) {
    var on = (roster || []).filter(function (p) { return p && p.on; });
    var byPe = function (a, b) { return (b.pe || 0) - (a.pe || 0) || a.id - b.id; };
    var seeds = on.filter(function (p) { return p.seed; }).sort(byPe);
    var rest = on.filter(function (p) { return !p.seed; }).sort(byPe);
    return seeds.concat(rest).map(function (p, i) {
      return { id: p.id, name: p.name, logo: p.logo || "", pe: p.pe || 0,
               pot: Math.floor(i / GROUPS.length) + 1, group: null };
    });
  }

  /* chapeaux valides pour un tirage : 6 chapeaux de 5 */
  function checkPots(teams) {
    var c = {};
    teams.forEach(function (t) { c[t.pot] = (c[t.pot] || 0) + 1; });
    var bad = Object.keys(c).filter(function (p) { return c[p] !== GROUPS.length; });
    return { ok: bad.length === 0 && teams.length === GROUPS.length * 6, counts: c };
  }

  function isDrawn(s) {
    return !!(s && s.meta && s.meta.drawn && s.teams.every(function (t) { return !!t.group; }));
  }

  /* ---------- calendrier : méthode du cercle dans chaque groupe ----------
     6 équipes → 5 journées de 3 matchs. Déterministe (aucun hasard) :
     tout le monde obtient le même calendrier.                         */
  function generateCalendar(teams) {
    var matches = [], id = 0;
    var byGroup = {};
    GROUPS.forEach(function (g) { byGroup[g] = []; });
    teams.slice().sort(function (a, b) { return (a.pot || 0) - (b.pot || 0) || a.id - b.id; })
      .forEach(function (t) { if (byGroup[t.group]) byGroup[t.group].push(t.id); });

    var rounds = {};
    GROUPS.forEach(function (g) {
      var arr = byGroup[g].slice();
      if (arr.length % 2) arr.push(null);           // sécurité si groupe impair
      var n = arr.length, list = [], homes = {};
      for (var r = 0; r < n - 1; r++) {
        var pairs = [];
        for (var i = 0; i < n / 2; i++) {
          var a = arr[i], b = arr[n - 1 - i];
          if (a == null || b == null) continue;
          // équilibre domicile / extérieur : reçoit celui qui a le moins reçu
          var ha = homes[a] || 0, hb = homes[b] || 0;
          var p = ha < hb ? [a, b] : hb < ha ? [b, a] : ((r + i) % 2 ? [b, a] : [a, b]);
          homes[p[0]] = (homes[p[0]] || 0) + 1;
          pairs.push(p);
        }
        list.push(pairs);
        arr.splice(1, 0, arr.pop());                 // rotation (le 1er reste fixe)
      }
      rounds[g] = list;
    });

    for (var d = 0; d < NDAYS; d++) {
      GROUPS.forEach(function (g) {
        (rounds[g][d] || []).forEach(function (p) {
          matches.push({
            id: id++, journee: d + 1, group: g, homeId: p[0], awayId: p[1],
            scoreHome: null, scoreAway: null, status: "a_venir"
          });
        });
      });
    }
    return matches;
  }

  /* ---------- classement (générique) ---------- */
  function computeTable(teams, matches) {
    var rows = {};
    teams.forEach(function (t) {
      rows[t.id] = { id: t.id, group: t.group, j: 0, g: 0, n: 0, p: 0, bp: 0, bc: 0, forme: [] };
    });
    matches.forEach(function (m) {
      if (m.status !== "termine") return;
      var h = rows[m.homeId], a = rows[m.awayId];
      if (!h || !a) return;
      h.j++; a.j++;
      h.bp += m.scoreHome; h.bc += m.scoreAway;
      a.bp += m.scoreAway; a.bc += m.scoreHome;
      if (m.scoreHome > m.scoreAway)      { h.g++; a.p++; h.forme.push("G"); a.forme.push("P"); }
      else if (m.scoreHome < m.scoreAway) { a.g++; h.p++; a.forme.push("G"); h.forme.push("P"); }
      else                                { h.n++; a.n++; h.forme.push("N"); a.forme.push("N"); }
    });
    return Object.keys(rows).map(function (k) {
      var r = rows[k];
      r.pts = r.g * 3 + r.n; r.diff = r.bp - r.bc;
      return r;
    });
  }

  function sortTable(rows) {
    return rows.slice().sort(function (a, b) {
      return b.pts - a.pts || b.diff - a.diff || b.bp - a.bp || a.id - b.id;
    });
  }

  /* ---------- classements de groupe ---------- */
  function groupTables(teams, matches) {
    var table = computeTable(teams, matches);
    var out = {};
    GROUPS.forEach(function (g) {
      out[g] = sortTable(table.filter(function (r) { return r.group === g; }));
    });
    return out;
  }

  /* ---------- qualification Or / Argent ----------
     Renvoie : groupes triés, têtes de série Or (1→16) et Argent (1→8),
     statut de chaque équipe, comparatif des 4ᵉˢ et des 5ᵉˢ.            */
  function qualification(teams, matches) {
    var gt = groupTables(teams, matches);
    function nth(i) {
      return sortTable(GROUPS.map(function (g) { return gt[g][i]; }).filter(Boolean));
    }
    var firsts = nth(0), seconds = nth(1), thirds = nth(2), fourths = nth(3), fifths = nth(4), sixths = nth(5);
    var or = firsts.concat(seconds, thirds, fourths.slice(0, 1)).map(function (r) { return r.id; });
    var argent = fourths.slice(1).concat(fifths.slice(0, 4)).map(function (r) { return r.id; });

    var status = {}, pos = {};
    GROUPS.forEach(function (g) { gt[g].forEach(function (r, i) { pos[r.id] = i; status[r.id] = "out"; }); });
    or.forEach(function (id) { status[id] = "or"; });
    argent.forEach(function (id) { status[id] = "argent"; });

    return {
      groups: gt, or: or, argent: argent, status: status, pos: pos,
      fourths: fourths, fifths: fifths, sixths: sixths
    };
  }

  /* zone d'une équipe : "or" | "argent" | "out" */
  function zoneOf(q, id) { return q.status[id] || "out"; }

  /* ---------- tableaux finaux (structure générique) ----------
     rounds : [{ title, ties:[{key, pair:[id|null,id|null], seeds:[..]}] }]
     Le vainqueur du match i va au match floor(i/2) du tour suivant.   */
  function buildBracket(seeds, firstPairs, prefix, titles, winners) {
    function w(key, pair) {
      var v = winners[key];
      if (v == null) return null;
      return ((pair[0] != null && v === pair[0]) || (pair[1] != null && v === pair[1])) ? v : null;
    }
    var rounds = [];
    var ties = firstPairs.map(function (p, i) {
      return { key: prefix + "1_" + (i + 1), pair: [seeds[p[0] - 1] != null ? seeds[p[0] - 1] : null,
               seeds[p[1] - 1] != null ? seeds[p[1] - 1] : null], seeds: [p[0], p[1]] };
    });
    rounds.push({ title: titles[0], ties: ties });
    var r = 1;
    while (ties.length > 1) {
      var next = [];
      for (var i = 0; i < ties.length; i += 2) {
        next.push({
          key: prefix + (r + 1) + "_" + (i / 2 + 1),
          pair: [w(ties[i].key, ties[i].pair), w(ties[i + 1].key, ties[i + 1].pair)],
          seeds: ["", ""]
        });
      }
      ties = next; r++;
      rounds.push({ title: titles[r - 1], ties: ties });
    }
    var fin = ties[0];
    return { rounds: rounds, champion: w(fin.key, fin.pair), finalKey: fin.key };
  }

  /* 8ᵉˢ : 1v16 · 8v9 · 4v13 · 5v12 · 2v15 · 7v10 · 3v14 · 6v11
     → 1 et 2 ne peuvent se croiser qu'en finale.                      */
  var OR_PAIRS = [[1, 16], [8, 9], [4, 13], [5, 12], [2, 15], [7, 10], [3, 14], [6, 11]];
  var AR_PAIRS = [[1, 8], [4, 5], [2, 7], [3, 6]];

  function brackets(teams, matches, winners) {
    winners = winners || {};
    var q = qualification(teams, matches);
    return {
      q: q,
      or: buildBracket(q.or, OR_PAIRS, "O", ["8ᵉˢ de finale", "Quarts", "Demi-finales", "Finale"], winners),
      argent: buildBracket(q.argent, AR_PAIRS, "A", ["Quarts", "Demi-finales", "Finale"], winners)
    };
  }

  /* ---------- stats globales ---------- */
  function summary(teams, matches, table) {
    var sorted = sortTable(table);
    var byId = {}; teams.forEach(function (t) { byId[t.id] = t; });
    var top = function (arr, cmp) { return arr.slice().sort(cmp)[0]; };
    var done = matches.filter(function (m) { return m.status === "termine"; });
    var goals = done.reduce(function (n, m) { return n + m.scoreHome + m.scoreAway; }, 0);
    var pick = function (r) { return { team: byId[r.id], row: r }; };
    return {
      leader:   pick(sorted[0]),
      top3:     sorted.slice(0, 3).map(pick),
      attack:   pick(top(table, function (a, b) { return b.bp - a.bp || b.pts - a.pts; })),
      defense:  pick(top(table, function (a, b) { return a.bc - b.bc || b.pts - a.pts; })),
      mostWins: pick(top(table, function (a, b) { return b.g - a.g || b.pts - a.pts; })),
      mostLoss: pick(top(table, function (a, b) { return b.p - a.p || a.pts - b.pts; })),
      goals: goals,
      played: done.length,
      totalMatches: matches.length,
      avgDiff: done.length ? (goals / done.length).toFixed(1) : "0"
    };
  }

  /* ---------- probabilités de qualification (Monte-Carlo) ----------
     Rejoue N fois les matchs restants, pondérés par la force des équipes
     (PE + points déjà pris), et compte la fréquence d'arrivée en
     Coupe d'Or et en Coupe d'Or OU d'Argent. Estimation, pas certitude. */
  function qualificationOdds(teams, matches, opts) {
    opts = opts || {};
    var N = opts.runs || 2000;
    var byId = {}; teams.forEach(function (t) { byId[t.id] = t; });
    var base = computeTable(teams, matches);
    var ptsById = {}; base.forEach(function (r) { ptsById[r.id] = r.pts; });
    var pes = teams.map(function (t) { return t.pe || 3000; });
    var peMin = Math.min.apply(null, pes), peSpan = (Math.max.apply(null, pes) - peMin) || 1;
    function strength(id) {
      var peN = ((byId[id].pe || 3000) - peMin) / peSpan;
      return 0.6 + peN * 1.1 + (ptsById[id] || 0) * 0.04;
    }

    var done = matches.filter(function (m) { return m.status === "termine"; });
    var rest = matches.filter(function (m) { return m.status !== "termine"; });
    var orC = {}, anyC = {};
    teams.forEach(function (t) { orC[t.id] = 0; anyC[t.id] = 0; });

    for (var n = 0; n < N; n++) {
      var sim = done.slice();
      for (var i = 0; i < rest.length; i++) {
        var m = rest[i], sh = strength(m.homeId), sa = strength(m.awayId);
        var pHome = sh / (sh + sa), pDraw = 0.24, rr = Math.random();
        var gh = 0, ga = 0, gap = 1 + Math.floor(Math.random() * 3);
        if (rr < pHome * (1 - pDraw)) gh = gap;
        else if (rr < pHome * (1 - pDraw) + pDraw) { gh = ga = Math.floor(Math.random() * 3); }
        else ga = gap;
        sim.push({ homeId: m.homeId, awayId: m.awayId, scoreHome: gh, scoreAway: ga, status: "termine" });
      }
      var q = qualification(teams, sim);
      for (var k in q.status) {
        if (q.status[k] === "or") { orC[k]++; anyC[k]++; }
        else if (q.status[k] === "argent") anyC[k]++;
      }
    }
    var out = {};
    teams.forEach(function (t) {
      out[t.id] = { or: Math.round(orC[t.id] / N * 100), qualif: Math.round(anyC[t.id] / N * 100), runs: N };
    });
    return out;
  }


  /* ---------- chances de titre (Monte-Carlo sur tout le tournoi) ----------
     Simule les matchs de groupe restants, puis les deux coupes tour par tour.
     Force d'une équipe = PE + points déjà pris + bonus d'expérience (opts.bonus).
     Les vainqueurs déjà saisis dans les coupes sont respectés.           */
  function titleOdds(teams, matches, winners, opts) {
    opts = opts || {};
    winners = winners || {};
    var N = opts.runs || 1500, bonus = opts.bonus || {};
    var byId = {}; teams.forEach(function (t) { byId[t.id] = t; });
    var base = computeTable(teams, matches);
    var ptsById = {}; base.forEach(function (r) { ptsById[r.id] = r.pts; });
    var pes = teams.map(function (t) { return t.pe || 3000; });
    var peMin = Math.min.apply(null, pes), peSpan = (Math.max.apply(null, pes) - peMin) || 1;
    var str = {};
    teams.forEach(function (t) {
      str[t.id] = 0.6 + ((t.pe || 3000) - peMin) / peSpan * 1.1 + (ptsById[t.id] || 0) * 0.04 + (bonus[t.id] || 0);
    });
    function duel(a, b) {
      if (a == null) return b; if (b == null) return a;
      return Math.random() < str[a] / (str[a] + str[b]) ? a : b;
    }
    function playCup(seeds, pairs, prefix) {
      var cur = pairs.map(function (p) { return [seeds[p[0] - 1], seeds[p[1] - 1]]; });
      var r = 1;
      while (true) {
        var w = cur.map(function (pair, i) {
          var real = winners[prefix + r + "_" + (i + 1)];
          return (real != null && (real === pair[0] || real === pair[1])) ? real : duel(pair[0], pair[1]);
        });
        if (w.length === 1) return w[0];
        cur = []; for (var i = 0; i < w.length; i += 2) cur.push([w[i], w[i + 1]]);
        r++;
      }
    }
    var done = matches.filter(function (m) { return m.status === "termine"; });
    var rest = matches.filter(function (m) { return m.status !== "termine"; });
    var orW = {}, arW = {}, orQ = {};
    teams.forEach(function (t) { orW[t.id] = 0; arW[t.id] = 0; orQ[t.id] = 0; });
    for (var n = 0; n < N; n++) {
      var sim = done.slice();
      for (var i = 0; i < rest.length; i++) {
        var m = rest[i], sh = str[m.homeId], sa = str[m.awayId];
        var pHome = sh / (sh + sa), pDraw = 0.24, rr = Math.random();
        var gh = 0, ga = 0, gap = 1 + Math.floor(Math.random() * 3);
        if (rr < pHome * (1 - pDraw)) gh = gap;
        else if (rr < pHome * (1 - pDraw) + pDraw) { gh = ga = Math.floor(Math.random() * 3); }
        else ga = gap;
        sim.push({ homeId: m.homeId, awayId: m.awayId, scoreHome: gh, scoreAway: ga, status: "termine" });
      }
      var q = qualification(teams, sim);
      q.or.forEach(function (id) { orQ[id]++; });
      var co = playCup(q.or, OR_PAIRS, "O"), ca = playCup(q.argent, AR_PAIRS, "A");
      if (co != null) orW[co]++;
      if (ca != null) arW[ca]++;
    }
    var out = {};
    teams.forEach(function (t) {
      out[t.id] = { or: orW[t.id] / N * 100, argent: arW[t.id] / N * 100, qualifOr: orQ[t.id] / N * 100 };
    });
    return out;
  }


  /* ---------- projection tour par tour (scénario le plus probable) ----------
     Joue chaque match restant un par un avec le résultat attendu (force =
     PE + points + bonus), puis les deux coupes tour par tour.
     Renvoie le vainqueur prévu de chaque coupe et son parcours.        */
  function strengths(teams, matches, bonus) {
    bonus = bonus || {};
    var base = computeTable(teams, matches), pts = {};
    base.forEach(function (r) { pts[r.id] = r.pts; });
    var pes = teams.map(function (t) { return t.pe || 3000; });
    var lo = Math.min.apply(null, pes), span = (Math.max.apply(null, pes) - lo) || 1, out = {};
    teams.forEach(function (t) { out[t.id] = 0.6 + ((t.pe || 3000) - lo) / span * 1.1 + (pts[t.id] || 0) * 0.04 + (bonus[t.id] || 0); });
    return out;
  }
  function projectTournament(teams, matches, winners, opts) {
    opts = opts || {}; winners = winners || {};
    var str = strengths(teams, matches, opts.bonus);
    var sim = matches.map(function (m) {
      if (m.status === "termine") return m;
      var sh = str[m.homeId], sa = str[m.awayId], r = sh / (sh + sa);
      var gh = Math.round(2.8 * r), ga = Math.round(2.8 * (1 - r));
      if (Math.abs(r - 0.5) < 0.03) ga = gh;                      // trop serré : nul
      return { id: m.id, journee: m.journee, group: m.group, homeId: m.homeId, awayId: m.awayId, scoreHome: gh, scoreAway: ga, status: "termine", projected: true };
    });
    var q = qualification(teams, sim);
    function play(seeds, pairs, prefix, titles) {
      var cur = pairs.map(function (p) { return [seeds[p[0] - 1], seeds[p[1] - 1]]; });
      var path = {}, r = 1, ids = seeds.filter(function (x) { return x != null; });
      ids.forEach(function (id) { path[id] = []; });
      while (true) {
        var w = cur.map(function (pair, i) {
          var real = winners[prefix + r + "_" + (i + 1)], a = pair[0], b = pair[1], win;
          if (real != null && (real === a || real === b)) win = real;
          else if (a == null || b == null) win = a == null ? b : a;
          else win = str[a] >= str[b] ? a : b;
          if (a != null && b != null) {
            path[a].push({ round: titles[r - 1], opp: b, won: win === a, real: real != null });
            path[b].push({ round: titles[r - 1], opp: a, won: win === b, real: real != null });
          }
          return win;
        });
        if (w.length === 1) return { winner: w[0], path: w[0] != null ? path[w[0]] : [] };
        cur = []; for (var i = 0; i < w.length; i += 2) cur.push([w[i], w[i + 1]]);
        r++;
      }
    }
    return {
      q: q, matches: sim,
      or: play(q.or, OR_PAIRS, "O", ["8ᵉ", "Quart", "Demi", "Finale"]),
      argent: play(q.argent, AR_PAIRS, "A", ["Quart", "Demi", "Finale"])
    };
  }

  /* ---------- matchs utiles ---------- */
  function nextMatch(matches) {
    var up = matches.filter(function (m) { return m.status === "a_venir"; });
    return up.length ? up.sort(function (a, b) { return a.journee - b.journee || a.id - b.id; })[0] : null;
  }
  function lastResult(matches) {
    var d = matches.filter(function (m) { return m.status === "termine"; });
    return d.length ? d[d.length - 1] : null;
  }
  function teamMatches(matches, teamId) {
    return matches.filter(function (m) { return m.homeId === teamId || m.awayId === teamId; });
  }

  var ZONE_LABEL = { or: "Coupe d'Or", argent: "Coupe d'Argent", out: "Éliminé" };

  window.Logic = {
    GROUPS: GROUPS, NDAYS: NDAYS, ZONE_LABEL: ZONE_LABEL,
    drawGroups: drawGroups, checkPots: checkPots, isDrawn: isDrawn, buildTeams: buildTeams,
    generateCalendar: generateCalendar,
    computeTable: computeTable, sortTable: sortTable,
    groupTables: groupTables, qualification: qualification, zoneOf: zoneOf,
    brackets: brackets, summary: summary, qualificationOdds: qualificationOdds, titleOdds: titleOdds, projectTournament: projectTournament,
    nextMatch: nextMatch, lastResult: lastResult, teamMatches: teamMatches
  };
})();
