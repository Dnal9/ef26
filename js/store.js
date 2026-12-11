/* ============================================================
   WINTER CUP — js/store.js  (VERSION FIREBASE — temps réel partagé)
   Même contrat que la version locale : get / save / onChange /
   reset / init. Aucune autre page à modifier.

   Source de vérité = Firebase Realtime Database.
   Cache localStorage = affichage instantané au chargement.
   ============================================================ */
(function () {
  "use strict";

  /* ---------- config Firebase ---------- */
  var firebaseConfig = {
    apiKey: "AIzaSyDnwM_YeTtB73qKkjfLXXc9omn2h3Ra4ck",
    authDomain: "ef26-8661a.firebaseapp.com",
    databaseURL: "https://ef26-8661a-default-rtdb.europe-west1.firebasedatabase.app",
    projectId: "ef26-8661a",
    storageBucket: "ef26-8661a.firebasestorage.app",
    messagingSenderId: "864805970242",
    appId: "1:864805970242:web:122d8106728058828628db"
  };

  var CACHE = "wc26_cache";      // copie locale pour affichage immediat
  var PATH = "wintercup";        // noeud racine (le Final Chapter reste dans "tournament")
  var NTEAMS = 30;
  var state = null;
  var listeners = [];
  var db = null;                 // reference Firebase (null tant que le SDK n'est pas la)
  var ready = false;             // 1re valeur recue du serveur ?
  var applyingRemote = false;    // evite de re-ecrire ce qu'on vient de recevoir

  /* ---------- schema par defaut : les 30 équipes et leurs chapeaux ----------
     [nom, PE, chapeau]. Les groupes ne sont PAS fixés ici : ils viennent du
     tirage au sort fait une seule fois dans l'admin (Logic.drawGroups).   */
  var WC_TEAMS = [
    ["Karl E", 3280, 1], ["Forlvne", 3266, 1], ["Daniel", 3226, 1], ["Nell", 3291, 1], ["bedodo", 3360, 1],
    ["hann", 3301, 2], ["Joseph", 3289, 2], ["Nath_Mn", 3288, 2], ["SS", 3285, 2], ["olgann", 3279, 2],
    ["Alvaroh", 3277, 3], ["teddreyan", 3270, 3], ["Chris", 3266, 3], ["kbl", 3266, 3], ["Marc", 3256, 3],
    ["jesse", 3247, 4], ["Manuelo", 3245, 4], ["jeremy", 3241, 4], ["samuel", 3236, 4], ["ETK", 3233, 4],
    ["Poutine (CR7)", 3230, 5], ["aurel", 3230, 5], ["christ", 3225, 5], ["DG", 3220, 5], ["José OB", 3179, 5],
    ["Marcus R", 3175, 6], ["Ibrahim", 3135, 6], ["Katsuki", 3129, 6], ["percy", 3089, 6], ["malick", 3000, 6]
  ];

  /* ---------- liste de tous les joueurs (anciens + nouveaux) ----------
     Chaque joueur : {id, name, pe, on (participe), seed (tête de série)}.
     Les équipes de l'édition sont construites à partir des joueurs cochés. */
  function isSeed(name) {
    var k = WC.normName(name);
    return WC.seeds.some(function (n) { return WC.normName(n) === k; });
  }
  function completeRoster(roster) {
    var have = {}, maxId = -1;
    roster.forEach(function (p) { have[WC.normName(p.name)] = true; if (p.id > maxId) maxId = p.id; });
    WC.pastPlayers.forEach(function (p) {
      if (have[WC.normName(p[0])]) return;
      roster.push({ id: ++maxId, name: WC.cleanName(p[0]), pe: p[1], on: false, seed: isSeed(p[0]) });
      have[WC.normName(p[0])] = true;
    });
    return roster;
  }

  function defaultState() {
    var roster = completeRoster(WC_TEAMS.map(function (t, i) {
      return { id: i, name: WC.cleanName(t[0]), pe: t[1], on: true, seed: isSeed(t[0]) };
    }));
    return {
      roster: roster, teams: Logic.buildTeams(roster), matches: [], bracket: { winners: {}, ties: {} },
      meta: { updatedAt: 0, name: "Winter Cup", edition: 3, drawn: false, drawnAt: 0 }
    };
  }

  /* ---------- cache local ---------- */
  function readCache() {
    try {
      var v = localStorage.getItem(CACHE);
      if (v) { var s = JSON.parse(v); if (s && Array.isArray(s.teams) && Array.isArray(s.roster)) return normalize(s); }
    } catch (e) {}
    return null;
  }
  function writeCache(s) { try { localStorage.setItem(CACHE, JSON.stringify(s)); } catch (e) {} }

  /* ---------- normalisation (Firebase retire tableaux vides / trous) ---------- */
  function normalize(s) {
    if (!s || typeof s !== "object") return defaultState();
    if (!Array.isArray(s.teams)) s.teams = defaultState().teams;
    if (!Array.isArray(s.matches)) s.matches = [];
    s.teams = s.teams.filter(Boolean);
    s.matches = s.matches.filter(Boolean);
    if (!s.bracket) s.bracket = { winners: {} };
    if (!s.bracket.winners) s.bracket.winners = {};
    if (!s.bracket.ties || typeof s.bracket.ties !== "object") s.bracket.ties = {};
    if (!s.meta) s.meta = { updatedAt: 0, name: "Winter Cup", edition: 3 };
    s.teams.forEach(function (t) { if (t.group === undefined) t.group = null; });
    /* ancienne version (groupes posés à la main, sans tirage) : si aucun
       score n'a été saisi, on repart sur un tirage à faire dans l'admin   */
    if (s.meta.drawn === undefined) {
      var started = s.matches.some(function (m) { return m.status === "termine"; });
      if (started) s.meta.drawn = true;
      else { s.meta.drawn = false; s.matches = []; s.teams.forEach(function (t) { t.group = null; }); }
    }
    if (!s.meta.drawn) s.matches = [];

    /* liste des joueurs : créée depuis les équipes si elle n'existe pas encore */
    if (!Array.isArray(s.roster)) {
      s.roster = s.teams.map(function (t) {
        return { id: t.id, name: t.name, pe: t.pe, on: true, seed: isSeed(t.name) };
      });
    }
    s.roster = completeRoster(s.roster.filter(Boolean));
    s.roster.forEach(function (p) { p.name = WC.cleanName(p.name); p.on = !!p.on; p.seed = !!p.seed; });
    s.teams.forEach(function (t) { t.name = WC.cleanName(t.name); });
    /* avant le tirage, les équipes (et leurs chapeaux) suivent toujours la liste */
    if (!s.meta.drawn) s.teams = Logic.buildTeams(s.roster);
    return s;
  }

  /* ---------- API publique ---------- */
  function get() { return state; }
  function onChange(fn) { listeners.push(fn); }
  function emit() { listeners.forEach(function (fn) { try { fn(state); } catch (e) {} }); }

  var saveT;
  function save(immediate) {
    state.meta.updatedAt = Date.now();
    writeCache(state);
    emit();
    if (applyingRemote) return;           // on n'ecrit pas une valeur recue du serveur
    var push = function () { if (db) db.ref(PATH).set(state); };
    if (immediate) push();
    else { clearTimeout(saveT); saveT = setTimeout(push, 400); }
  }

  function reset() {
    state = defaultState();
    save(true);
  }

  /* ---------- init ---------- */
  function init() {
    // 1) demarrage instantane depuis le cache (ou defaut)
    state = readCache() || defaultState();
    emit();

    // 2) branchement Firebase (si le SDK est charge)
    if (typeof firebase === "undefined" || !firebase.initializeApp) {
      console.warn("[Winter Cup] SDK Firebase absent - mode hors-ligne (cache local).");
      return;
    }
    try {
      var app = firebase.apps && firebase.apps.length ? firebase.app() : firebase.initializeApp(firebaseConfig);
      db = firebase.database(app);

      // ecoute temps reel : toute ecriture rafraichit le site
      db.ref(PATH).on("value", function (snap) {
        var val = snap.val();
        if (val) {
          applyingRemote = true;
          state = normalize(val);
          writeCache(state);
          applyingRemote = false;
        } else if (!ready) {
          // base vide au tout premier lancement : on la seme avec l'etat courant
          db.ref(PATH).set(state);
        }
        ready = true;
        emit();
      }, function (err) {
        console.warn("[Winter Cup] Lecture Firebase impossible :", err && err.message);
      });
    } catch (e) {
      console.warn("[Winter Cup] Firebase non initialise :", e && e.message);
    }
  }

  window.Store = { init: init, get: get, save: save, onChange: onChange, reset: reset };
})();
