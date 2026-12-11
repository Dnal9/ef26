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

  /* ---------- 1ᵉʳ tour des coupes (tableau fixe, façon Euro / CAN) ----------
     Coupe d'Or, 8ᵉˢ (haut puis bas du tableau) :
       1A–3D · 2B–2E · 1C–3A · 1E–meilleur 4ᵉ · 1B–3E · 2D–3C · 1D–3B · 2A–2C
       (si le meilleur 4ᵉ vient du groupe E : 1E–3B et 1D–meilleur 4ᵉ)
     Coupe d'Argent, quarts : chaque 4ᵉ contre un 5ᵉ (meilleur 4ᵉ contre le
       moins bon 5ᵉ, etc.), jamais deux équipes du même groupe.
     Renvoie pour chaque coupe des paires [id, id] et leurs étiquettes.  */
  var OR_SLOTS = [["1A", "3D"], ["2B", "2E"], ["1C", "3A"], ["1E", "4*"], ["1B", "3E"], ["2D", "3C"], ["1D", "3B"], ["2A", "2C"]];
  function slotLabel(code, best4) {
    if (code === "4*") return "Meilleur 4ᵉ" + (best4 ? " (" + best4.group + ")" : "");
    return (code.charAt(0) === "1" ? "1ᵉʳ " : code.charAt(0) + "ᵉ ") + code.charAt(1);
  }
  function firstRounds(q) {
    var best4 = q.fourths[0] || null;
    var slots = OR_SLOTS.map(function (p) { return p.slice(); });
    if (best4 && best4.group === "E") { slots[3] = ["1E", "3B"]; slots[6] = ["1D", "4*"]; }
    function idOf(code) {
      if (code === "4*") return best4 ? best4.id : null;
      var row = (q.groups[code.charAt(1)] || [])[+code.charAt(0) - 1];
      return row ? row.id : null;
    }
    var or = slots.map(function (p) { return [idOf(p[0]), idOf(p[1])]; });
    var orLab = slots.map(function (p) { return [slotLabel(p[0], best4), slotLabel(p[1], best4)]; });

    var F = q.fourths.slice(1, 5), V = q.fifths.slice(0, 4);
    var ar = [], arLab = [];
    if (F.length === 4 && V.length === 4) {
      var opp = [V[3], V[2], V[1], V[0]];
      for (var i = 0; i < 4; i++) {
        if (opp[i].group === F[i].group) {
          var j = i < 3 ? i + 1 : i - 1;
          if (opp[j].group !== F[i].group && opp[i].group !== F[j].group) { var tmp = opp[i]; opp[i] = opp[j]; opp[j] = tmp; }
        }
      }
      [0, 3, 1, 2].forEach(function (k) {
        ar.push([F[k].id, opp[k].id]);
        arLab.push(["4ᵉ " + F[k].group, "5ᵉ " + opp[k].group]);
      });
    } else {
      for (var k = 0; k < 4; k++) { ar.push([null, null]); arLab.push(["4ᵉ", "5ᵉ"]); }
    }
    return { or: or, orLab: orLab, argent: ar, arLab: arLab };
  }

  /* ---------- résultat d'une confrontation ----------
     rec = { t:[id1,id2], l1:[b1,b2], l2:[b1,b2], gg:[b1,b2] } (buts dans l'ordre de t)
     Aller-retour : cumul des deux matchs ; égalité → 3ᵉ match au but en or (gg).
     Match unique (finales) : l1 seul ; nul → but en or (gg).            */
  function full(x) { return x && x[0] != null && x[1] != null && x[0] !== "" && x[1] !== ""; }
  function tieResult(pair, rec, single) {
    var out = { l1: null, l2: null, gg: null, agg: null, winner: null, needGG: false, started: false };
    if (pair[0] == null || pair[1] == null || !rec || !rec.t) return out;
    var flip;
    if (rec.t[0] === pair[0] && rec.t[1] === pair[1]) flip = false;
    else if (rec.t[0] === pair[1] && rec.t[1] === pair[0]) flip = true;
    else return out;
    function norm(x) { return full(x) ? (flip ? [+x[1], +x[0]] : [+x[0], +x[1]]) : null; }
    out.l1 = norm(rec.l1); out.l2 = single ? null : norm(rec.l2); out.gg = norm(rec.gg);
    out.started = !!(out.l1 || out.l2);
    var agg = null;
    if (single) { if (out.l1) agg = out.l1.slice(); }
    else if (out.l1 && out.l2) agg = [out.l1[0] + out.l2[0], out.l1[1] + out.l2[1]];
    out.agg = agg;
    if (!agg) return out;
    if (agg[0] !== agg[1]) out.winner = agg[0] > agg[1] ? pair[0] : pair[1];
    else {
      out.needGG = true;
      if (out.gg && out.gg[0] !== out.gg[1]) out.winner = out.gg[0] > out.gg[1] ? pair[0] : pair[1];
    }
    return out;
  }

  /* ---------- tableaux finaux ----------
     rounds : [{ title, single, ties:[{key, pair, seeds (étiquettes), host, res}] }]
     host = équipe la mieux classée en groupe (reçoit au retour).
     Le vainqueur du match i va au match floor(i/2) du tour suivant.
     bracket : { ties:{key:rec}, winners:{key:id} } (winners = ancien format,
     ou carte de vainqueurs pour les simulations).                       */
  function buildBracket(firstPairs, labels, prefix, titles, bracket, rankList, resolved) {
    var recs = bracket.ties || {}, legacy = bracket.winners || {};
    var rank = {}; rankList.forEach(function (id, i) { rank[id] = i; });
    var nR = titles.length;
    function make(key, pair, seeds, r) {
      var single = r === nR;
      var res = tieResult(pair, recs[key], single);
      var w = res.winner;
      if (w == null && legacy[key] != null && (legacy[key] === pair[0] || legacy[key] === pair[1]) && pair[0] != null && pair[1] != null) w = legacy[key];
      res.winner = w;
      if (w != null) resolved[key] = w;
      var host = null;
      if (pair[0] != null && pair[1] != null) host = (rank[pair[0]] != null ? rank[pair[0]] : 99) <= (rank[pair[1]] != null ? rank[pair[1]] : 99) ? pair[0] : pair[1];
      return { key: key, pair: pair, seeds: seeds, single: single, host: host, res: res };
    }
    var rounds = [];
    var ties = firstPairs.map(function (p, i) { return make(prefix + "1_" + (i + 1), p, labels[i], 1); });
    rounds.push({ title: titles[0], single: nR === 1, ties: ties });
    var r = 1;
    while (ties.length > 1) {
      var next = [];
      for (var i = 0; i < ties.length; i += 2) {
        next.push(make(prefix + (r + 1) + "_" + (i / 2 + 1), [ties[i].res.winner, ties[i + 1].res.winner], ["", ""], r + 1));
      }
      ties = next; r++;
      rounds.push({ title: titles[r - 1], single: r === nR, ties: ties });
    }
    var fin = ties[0];
    return { rounds: rounds, champion: fin.res.winner, finalKey: fin.key };
  }

  var OR_TITLES = ["8ᵉˢ de finale", "Quarts", "Demi-finales", "Finale"];
  var AR_TITLES = ["Quarts", "Demi-finales", "Finale"];

  /* bracket : s.bracket ({ties, winners}) ou simple carte {clé: vainqueur} */
  function brackets(teams, matches, bracket) {
    bracket = bracket || {};
    if (!bracket.ties && !bracket.winners) bracket = { winners: bracket };
    var q = qualification(teams, matches);
    var fr = firstRounds(q), resolved = {};
    return {
      q: q, winners: resolved,
      or: buildBracket(fr.or, fr.orLab, "O", OR_TITLES, bracket, q.or, resolved),
      argent: buildBracket(fr.argent, fr.arLab, "A", AR_TITLES, bracket, q.argent, resolved)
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
    function playCup(pairs, prefix) {
      var cur = pairs.map(function (p) { return p.slice(); });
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
      var fr = firstRounds(q);
      var co = playCup(fr.or, "O"), ca = playCup(fr.argent, "A");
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
    var q = qualification(teams, sim), fr = firstRounds(q);
    function play(pairs, prefix, titles) {
      var cur = pairs.map(function (p) { return p.slice(); });
      var path = {}, r = 1, ids = [].concat.apply([], pairs).filter(function (x) { return x != null; });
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
      or: play(fr.or, "O", ["8ᵉ", "Quart", "Demi", "Finale"]),
      argent: play(fr.argent, "A", ["Quart", "Demi", "Finale"])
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
    brackets: brackets, firstRounds: firstRounds, tieResult: tieResult, summary: summary, qualificationOdds: qualificationOdds, titleOdds: titleOdds, projectTournament: projectTournament,
    nextMatch: nextMatch, lastResult: lastResult, teamMatches: teamMatches
  };
})();
