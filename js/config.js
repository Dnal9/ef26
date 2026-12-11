/* ============================================================
   WINTER CUP — js/config.js : réglages du tournoi (un seul endroit)
   Dates, dates limites par défaut, récompenses, éditions passées.
   Les dates limites peuvent être modifiées dans l'admin (Outils) :
   elles sont alors enregistrées dans Firebase (meta.deadlines) et
   remplacent celles d'ici.
   ============================================================ */
(function () {
  "use strict";

  var CFG = {
    edition: 3,
    name: "Winter Cup",
    dates: { start: "2026-12-14", end: "2026-12-30", label: "14 – 30 décembre 2026" },

    prizes: {
      or: "3 200 coins",      // vainqueur de la Coupe d'Or
      argent: "900 coins"     // vainqueur de la Coupe d'Argent
    },

    /* dates limites par défaut (heure de Toronto, 23 h 59) */
    deadlines: [
      { key: "J1", label: "Journée 1", at: "2026-12-15T23:59:00-05:00" },
      { key: "J2", label: "Journée 2", at: "2026-12-17T23:59:00-05:00" },
      { key: "J3", label: "Journée 3", at: "2026-12-18T23:59:00-05:00" },
      { key: "J4", label: "Journée 4", at: "2026-12-20T23:59:00-05:00" },
      { key: "J5", label: "Journée 5", at: "2026-12-21T23:59:00-05:00" },
      { key: "R1", label: "8ᵉˢ de finale (Or) · quarts (Argent)", at: "2026-12-26T23:59:00-05:00" },
      { key: "R2", label: "Quarts (Or) · demies (Argent)", at: "2026-12-27T23:59:00-05:00" },
      { key: "R3", label: "Demies (Or) · finale (Argent)", at: "2026-12-28T23:59:00-05:00" },
      { key: "R4", label: "Finale de la Coupe d'Or", at: "2026-12-30T23:59:00-05:00" }
    ],

    /* palmarès : éditions précédentes.
       "path" = nœud Firebase à lire pour calculer les résultats. */
    editions: [
      { n: 3, name: "Winter Cup", when: "Décembre 2026", path: "wintercup", current: true },
      { n: 2, name: "Final Chapter", when: "2026", path: "tournament", url: "final-chapter/index.html" },
      { n: 1, name: "Édition originale", when: "", champion: "Marc",
        demi: ["Alan", "Karl E", "Daniel"],   // dernier carré avec le champion (finaliste non précisé)
        note: "Seul le dernier carré est archivé" }
    ],

    /* joueurs des éditions passées (Final Chapter) : ils restent dans la liste
       et ne peuvent pas être supprimés, seulement décochés. [nom, PE] */
    pastPlayers: [
      ["Daniel", 3226], ["Nathan", 3253], ["Karl E", 3280], ["Han's", 3182], ["Jeremie", 3167],
      ["Manuelo", 3245], ["David Goran", 3211], ["Chris", 3222], ["Othman", 3170], ["Joseph", 3289],
      ["Hassane", 3050], ["Bekam", 3163], ["Nell", 3264], ["Ibrahim", 3135], ["Alvaroh", 3133],
      ["Jash", 3245], ["Marc", 3223], ["Marcus R", 3175], ["Poutine (CR7)", 3230], ["Arthur", 3212],
      ["ETK", 3181], ["Will", 3155], ["Alan", 3306], ["Forlvne", 3266], ["Nath", 2957],
      ["José OB", 3179], ["Katsuki", 3129], ["Freddyna", 3198]
    ],

    /* têtes de série par défaut (cochables dans l'admin) : demi-finalistes de
       l'édition précédente. Le chapeau 1 est complété par les plus grosses PE. */
    seeds: ["Karl E", "Alan", "Forlvne", "Daniel", "Nell"],


    /* prono de l'IA pour les vainqueurs finaux (affiché sur la page Pronos,
       compté dans le classement des pronostiqueurs sans pronos de matchs) */
    aiPicks: {
      name: "IA (Claude)",
      or: { team: "Karl E", why: "Champion en titre et habitué des matchs couperets. Son groupe C est plus abordable que le A ou le D : s'il finit 1er, il évite les gros chapeaux en 8ᵉˢ. Bedodo a la plus grosse PE, mais n'a encore jamais joué une phase finale chez nous." },
      argent: { team: "Marc", why: "Premier champion de l'histoire, mais tombé dans le groupe de la mort avec Nell, Joseph et Poutine. Une 4ᵉ ou 5ᵉ place y est très probable, et en Coupe d'Argent son expérience des phases finales fera la différence." }
    },

    /* barème du classement cumulé (Palmarès) */
    points: {
      champion: 10, finale: 7, demi: 5, quart: 3, huitieme: 2, // Final Chapter / Coupe d'Or
      barrage: 1,                                               // Final Chapter
      argentVainqueur: 2, argent: 1                             // Coupe d'Argent
    }
  };

  /* ---------- échéances (défaut + réglages de l'admin) ---------- */
  function deadlines(s) {
    var over = (s && s.meta && s.meta.deadlines) || {};
    return CFG.deadlines.map(function (d) {
      var ts = over[d.key] ? +over[d.key] : Date.parse(d.at);
      return { key: d.key, label: d.label, ts: ts };
    });
  }

  /* phase en cours : journée du prochain match, puis tours des coupes */
  function currentPhase(s, now) {
    now = now || Date.now();
    var list = deadlines(s);
    var byKey = {}; list.forEach(function (d) { byKey[d.key] = d; });
    var groupsDone = s && s.matches && s.matches.length &&
      s.matches.every(function (m) { return m.status === "termine"; });
    if (!groupsDone) {
      var next = (s && s.matches || []).filter(function (m) { return m.status !== "termine"; })
        .sort(function (a, b) { return a.journee - b.journee; })[0];
      return byKey["J" + (next ? next.journee : 1)] || list[0];
    }
    var cups = list.filter(function (d) { return d.key.charAt(0) === "R"; });
    for (var i = 0; i < cups.length; i++) if (cups[i].ts > now) return cups[i];
    return cups[cups.length - 1];
  }

  function countdown(ts, now) {
    var ms = ts - (now || Date.now());
    if (ms <= 0) return "date limite dépassée";
    var m = Math.floor(ms / 60000), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), mn = m % 60;
    if (d > 0) return "dans " + d + " j " + h + " h";
    if (h > 0) return "dans " + h + " h " + (mn < 10 ? "0" : "") + mn;
    return "dans " + mn + " min";
  }

  function fmtDeadline(ts) {
    var d = new Date(ts);
    var day = d.toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" });
    var hm = d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }).replace(":", " h ");
    return day + " · " + hm;
  }

  /* nom normalisé pour relier un joueur d'une édition à l'autre */
  function normName(n) {
    return String(n || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]/g, "");
  }

  /* noms nettoyés : _ → espace, espaces en trop, majuscule au début de chaque mot */
  function cleanName(n) {
    return String(n == null ? "" : n).replace(/_/g, " ").replace(/\s+/g, " ")
      .replace(/\(\s+/g, "(").replace(/\s+\)/g, ")").trim()
      .split(" ").map(function (w) { return w ? w.charAt(0).toUpperCase() + w.slice(1) : w; }).join(" ");
  }

  /* noms (normalisés) ayant déjà participé à une édition passée */
  function pastSet() {
    var set = {};
    CFG.pastPlayers.forEach(function (p) { set[normName(p[0])] = true; });
    CFG.editions.forEach(function (e) {
      if (e.champion) set[normName(e.champion)] = true;
      (e.demi || []).forEach(function (n) { set[normName(n)] = true; });
    });
    return set;
  }

  CFG.cleanName = cleanName;
  CFG.pastSet = pastSet;
  CFG.deadlinesOf = deadlines;
  CFG.currentPhase = currentPhase;
  CFG.countdown = countdown;
  CFG.fmtDeadline = fmtDeadline;
  CFG.normName = normName;
  window.WC = CFG;
})();
