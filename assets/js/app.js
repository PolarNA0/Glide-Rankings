/* Official Glide Rankings - front end */
(() => {
  "use strict";

  const D = window.GLIDE_DATA;
  if (!D) return;

  const TIERS = D.meta.tiers;
  const TIER_NAMES = TIERS.map(t => t.name);
  const COLOR = Object.fromEntries(TIERS.map(t => [t.name, t.color]));
  const MAPS = D.maps;
  const MAP_BY_ID = Object.fromEntries(MAPS.map(m => [m.id, m]));
  const CUSTOM = D.custom;
  const CUSTOM_BY_ID = Object.fromEntries(CUSTOM.map(m => [m.id, m]));
  const PACK_LABEL = { free: "Free map", dlc1: "DLC 1", dlc2: "DLC 2", dlc3: "DLC 3" };
  const ACCENTS = ["#d004d0", "#7a6bff", "#4a86e8", "#00ffc6", "#8dff00", "#f2b609",
                   "#ff5ce4", "#e64f32", "#5ce1ff", "#b06bff", "#ffd166", "#57e389"];

  const app = document.getElementById("app");
  const nav = document.getElementById("nav");
  const menuBtn = document.getElementById("menu-btn");
  const searchModal = document.getElementById("search-modal");
  const searchInput = document.getElementById("search-input");
  const searchResults = document.getElementById("search-results");

  /* ------------------------------------------------------------- utilities */
  const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]
  ));
  const keyOf = name => String(name || "").trim().toLowerCase();
  const initial = name => {
    const m = String(name || "?").trim().match(/[\p{L}\p{N}]/u);
    return m ? m[0].toUpperCase() : "?";
  };
  const avatarColor = name => {
    let h = 0;
    for (const ch of String(name)) h = (h * 31 + ch.codePointAt(0)) >>> 0;
    return ACCENTS[h % ACCENTS.length];
  };

  function hexToRgb(hex) {
    const h = hex.replace("#", "");
    const n = parseInt(h.length === 3 ? h.split("").map(c => c + c).join("") : h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const rgba = (hex, a) => `rgba(${hexToRgb(hex).join(",")},${a})`;
  function mix(hex, target, amount) {
    const a = hexToRgb(hex), b = hexToRgb(target);
    const out = a.map((v, i) => Math.round(v + (b[i] - v) * amount));
    return "#" + out.map(v => v.toString(16).padStart(2, "0")).join("");
  }
  function readable(hex) {
    const [r, g, b] = hexToRgb(hex).map(v => v / 255);
    const lin = v => v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    const L = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
    return L > 0.42 ? "#0a0b10" : "#ffffff";
  }

  const fmt = ms => {
    if (ms == null) return "—";
    const neg = ms < 0;
    ms = Math.abs(Math.round(ms));
    const m = Math.floor(ms / 60000);
    const s = Math.floor((ms % 60000) / 1000);
    const t = ms % 1000;
    return `${neg ? "-" : ""}${m}:${String(s).padStart(2, "0")}.${String(t).padStart(3, "0")}`;
  };
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const fmtDate = iso => {
    if (!iso) return null;
    const [y, m, d] = iso.split("-").map(Number);
    if (!y || !m || !d || m > 12) return null;
    return `${String(d).padStart(2, "0")} ${MONTHS[m - 1]} ${y}`;
  };
  const fmtGap = ms => {
    if (ms == null) return "—";
    if (ms === 0) return "WR";
    if (ms < 60000) return "+" + (ms / 1000).toFixed(3);
    return "+" + fmt(ms);
  };
  const parseWrs = v => {
    const n = parseInt(String(v || "0"), 10);
    return Number.isFinite(n) ? n : 0;
  };
  const pct = (a, b) => b ? Math.round((a / b) * 100) : 0;

  const tierColor = name => COLOR[name] || "#5b6478";
  const tierIndex = name => TIER_NAMES.indexOf(name);

  function tierStyle(tier, strength = 0.15) {
    const c = tierColor(tier);
    return `--c:${c};--fg:${mix(c, "#ffffff", 0.55)};background:${rgba(c, strength)}`;
  }
  function badgeStyle(tier) {
    const c = tierColor(tier);
    return `--bc:${rgba(c, 0.6)};--bb:${rgba(c, 0.14)};--bf:${mix(c, "#ffffff", 0.5)}`;
  }
  function badge(tier, extra = "") {
    if (!tier) return `<span class="badge sm ${extra}" style="--bc:rgba(255,255,255,.14);--bb:rgba(255,255,255,.04);--bf:#8d96ab">Unranked</span>`;
    return `<span class="badge sm ${extra}" style="${badgeStyle(tier)}"><i class="dot"></i>${esc(tier)}</span>`;
  }

  function tierForTime(map, time, pos, positional = true) {
    if (time == null) return null;
    if (positional && pos != null) {
      if (pos === 1) return "Champion";
      if (pos <= 6) return "Elite";
    }
    if (map && map.tiers) {
      for (const t of TIER_NAMES) {
        const th = map.tiers[t];
        if (th != null && time <= th) return t;
      }
    }
    return null;
  }

  const SITE_BASE = "https://polarna0.github.io/Glide-Rankings/";
  const REPO = "polarna0/Glide-Rankings";
  const REPO_BRANCH = "main";
  const ADMIN_PIN = "1357";
  const SUGGEST_KEY = "glide.suggestions";
  const ADMIN_KEY = "glide.admin";

  function embedSnippet(map, opts = {}) {
    const w = opts.width || 330;
    const h = opts.height || 108;
    return `<iframe src="${SITE_BASE}embed.html?map=${map.id}" width="${w}" height="${h}" style="border:0;border-radius:12px;overflow:hidden" loading="lazy" title="${esc(map.name)} world record"></iframe>`;
  }

  function playerLink(name, opts = {}) {
    const key = keyOf(name);
    const avatar = opts.avatar === false ? "" :
      `<span class="avatar" style="--c:${avatarColor(name)}">${esc(initial(name))}</span>`;
    return `<a class="player-link" href="#/player/${encodeURIComponent(key)}">${avatar}<span class="pname">${esc(name)}</span></a>`;
  }

  /* --------------------------------------------------------- player indexing */
  const players = new Map();
  function getPlayer(name) {
    const key = keyOf(name);
    if (!players.has(key)) {
      players.set(key, { key, name, times: {}, custom: {}, extra: [], overall: null,
                         gap: null, platform: {}, free: null, dlc: null });
    }
    return players.get(key);
  }

  const boardRank = {};   // mapId -> key -> entry
  const customRank = {};  // customId -> key -> entry

  MAPS.forEach(m => {
    boardRank[m.id] = {};
    D.boards[m.id].forEach(e => {
      boardRank[m.id][keyOf(e.player)] = e;
      const p = getPlayer(e.player);
      if (!p.overall) p.name = p.name || e.player;
      p.times[m.id] = e;
    });
  });
  D.overall.forEach(r => {
    const p = getPlayer(r.player);
    p.name = r.player;
    p.overall = r;
  });
  CUSTOM.forEach(c => {
    customRank[c.id] = {};
    c.entries.forEach(e => {
      customRank[c.id][keyOf(e.player)] = e;
      const p = getPlayer(e.player);
      p.custom[c.id] = e;
    });
  });
  D.gaps.forEach(g => { getPlayer(g.player).gap = g; });
  const FREE_MAP_IDS = D.freeMaps.maps
    .map(name => (MAPS.find(m => m.name === name) || {}).id)
    .filter(Boolean);
  const FREE_ONLY = {};   // mapId -> key -> time (players only tracked on the free board)
  D.freeMaps.rows.forEach(r => {
    const p = getPlayer(r.player);
    p.free = r;
    p.freeOnly = {};
    FREE_MAP_IDS.forEach((id, i) => {
      const t = r.times[i];
      if (t == null || p.times[id]) return;
      p.freeOnly[id] = t;
      (FREE_ONLY[id] = FREE_ONLY[id] || {})[p.key] = t;
    });
  });
  D.dlc.rows.forEach(r => { getPlayer(r.player).dlc = r; });
  Object.values(D.platforms).forEach(pl => {
    pl.rows.forEach(r => { getPlayer(r.player).platform[pl.id] = r; });
  });
  D.extra.forEach(cat => cat.rows.forEach(row => {
    Object.values(row.entries).forEach(e => {
      getPlayer(e.player).extra.push({ cat, map: e.map, place: row.place, value: e.value, kind: e.kind });
    });
  }));

  const PLAYER_LIST = [...players.values()].sort((a, b) => {
    const ra = a.overall ? a.overall.rank : 999, rb = b.overall ? b.overall.rank : 999;
    return ra - rb || a.name.localeCompare(b.name);
  });

  const totalTimes = MAPS.reduce((n, m) => n + D.boards[m.id].length, 0) +
                     CUSTOM.reduce((n, c) => n + c.entries.length, 0);
  const bestAvg = D.overall.reduce((a, b) => (b.avg != null && b.avg < a.avg ? b : a), D.overall[0]);
  const mostWrs = D.overall.reduce((a, b) => (parseWrs(b.wrs) > parseWrs(a.wrs) ? b : a), D.overall[0]);
  const fastestMap = MAPS.reduce((a, b) => (b.wr.time < a.wr.time ? b : a), MAPS[0]);

  /* ------------------------------------------------------------ ui fragments */
  function legend() {
    return `<div class="legend">${TIERS.map(t =>
      `<span class="legend-item"><i style="--c:${t.color}"></i>${esc(t.name)}</span>`).join("")}
      <span class="legend-item"><i style="--c:#3a4356"></i>No rank</span></div>`;
  }

  function mapCard(map) {
    const accent = ACCENTS[MAPS.indexOf(map) % ACCENTS.length];
    const ladder = TIER_NAMES.map((t, i) =>
      `<i style="background:${COLOR[t]};opacity:${(1 - i * 0.07).toFixed(2)}"></i>`).join("");
    return `<a class="map-card" href="#/map/${map.id}" style="--c:${accent}">
      <div class="mc-top"><span class="mc-name">${esc(map.name)}</span>
        <span class="mc-pack">${esc(PACK_LABEL[map.pack] || "Official")}</span></div>
      <div class="mc-time">${fmt(map.wr.time)}</div>
      <div class="mc-holder"><span class="avatar" style="--c:${avatarColor(map.wr.player)}">${esc(initial(map.wr.player))}</span>
        <b>${esc(map.wr.player)}</b></div>
      <div class="mc-date">${map.setDate ? `Set ${fmtDate(map.setDate)}` : ""}</div>
      <div class="ladder">${ladder}</div>
    </a>`;
  }

  function customCard(c, i) {
    const accent = ACCENTS[(i + 4) % ACCENTS.length];
    const top = c.entries[0];
    return `<a class="map-card" href="#/custom/${c.id}" style="--c:${accent}">
      <div class="mc-top"><span class="mc-name">${esc(c.name)}</span><span class="mc-pack">Community</span></div>
      <div class="mc-time">${fmt(top ? top.time : null)}</div>
      <div class="mc-holder"><span class="avatar" style="--c:${avatarColor(top ? top.player : "?")}">${esc(initial(top ? top.player : "?"))}</span>
        <b>${esc(top ? top.player : "Open")}</b></div>
      <div class="mc-date">${c.setDate ? `Set ${fmtDate(c.setDate)}` : ""}</div>
      <div class="ladder">${TIER_NAMES.slice(2).map((t, k) =>
        `<i style="background:${COLOR[t]};opacity:${(1 - k * 0.09).toFixed(2)}"></i>`).join("")}</div>
    </a>`;
  }

  function linkCard(title, desc, href, accent) {
    return `<a class="map-card" href="${href}" style="--c:${accent}">
      <div class="mc-top"><span class="mc-name">${esc(title)}</span><span class="mc-pack">Board</span></div>
      <p class="muted" style="font-size:12px;margin-top:8px;line-height:1.5">${esc(desc)}</p>
      <span class="mc-pack" style="display:inline-block;margin-top:10px;color:#cfd6e6">Open →</span>
    </a>`;
  }

  function crumbs(items) {
    return `<div class="crumbs">${items.map((it, i) =>
      (i ? "<span>/</span>" : "") + (it.href
        ? `<a href="${it.href}">${esc(it.label)}</a>` : `<span style="opacity:1;color:#cfd6e6">${esc(it.label)}</span>`)
    ).join("")}</div>`;
  }

  function mapNav(activeId, custom) {
    if (custom) {
      return `<div class="map-nav">${CUSTOM.map(c =>
        `<a href="#/custom/${c.id}" class="${c.id === activeId ? "active" : ""}">${esc(c.name)}</a>`).join("")}</div>`;
    }
    return `<div class="map-nav">${MAPS.map(m =>
      `<a href="#/map/${m.id}" class="${m.id === activeId ? "active" : ""}">${esc(m.name)}</a>`).join("")}</div>`;
  }

  function emptyState(title, body) {
    return `<div class="empty"><b>${esc(title)}</b>${esc(body || "")}</div>`;
  }

  function tableWrap(inner, opts = {}) {
    return `<div class="table-wrap${opts.scrollY ? " scroll-y" : ""}">${inner}</div>`;
  }

  const CAMERA = `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h6A2.5 2.5 0 0 1 15 8.5v7A2.5 2.5 0 0 1 12.5 18h-6A2.5 2.5 0 0 1 4 15.5v-7Z" stroke="currentColor" stroke-width="1.7"/><path d="m15.5 11 4-2.6v7.2l-4-2.6" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>`;

  function videoIcon(url, cls = "") {
    if (!url) return `<span class="vid ${cls}" aria-hidden="true">${CAMERA}</span>`;
    return `<a class="vid ${cls}" href="${esc(url)}" target="_blank" rel="noopener" aria-label="Watch the run" title="Watch the run">${CAMERA}</a>`;
  }

  function timeCell(map, time, pos, colour, extraClass = "", video = null, positional = true) {
    if (time == null) return `<td class="t tier-cell blank ${extraClass}">—</td>`;
    const tier = colour ? tierForTime(map, time, pos, positional) : null;
    const cls = tier ? "t tier-cell" : "t";
    const style = tier ? ` style="${tierStyle(tier)}"` : "";
    return `<td class="${cls} ${extraClass}"${style}>${fmt(time)}${video ? videoIcon(video) : ""}</td>`;
  }

  /* ------------------------------------------------------------- home view */
  const savedOverall = (() => {
    try { return JSON.parse(localStorage.getItem("glide.overall") || "{}") || {}; }
    catch { return {}; }
  })();
  const DEFAULT_SORT = { key: "rank", dir: 1 };
  const state = {
    colour: localStorage.getItem("glide.colour") !== "off",
    overall: {
      q: "",
      sort: savedOverall.sort && savedOverall.sort.key ? savedOverall.sort : { ...DEFAULT_SORT },
      showAll: !!savedOverall.showAll,
      platform: savedOverall.platform || "all",
      tier: savedOverall.tier || "any",
    },
  };

  function saveOverall() {
    const { sort, showAll, platform, tier } = state.overall;
    localStorage.setItem("glide.overall", JSON.stringify({ sort, showAll, platform, tier }));
  }

  const SORT_ARROW = { asc: "↑", desc: "↓", none: "↕" };

  function sortHeader(key, label, st, cls = "") {
    const on = st.sort.key === key;
    const arrow = on ? (st.sort.dir > 0 ? SORT_ARROW.asc : SORT_ARROW.desc) : SORT_ARROW.none;
    return `<th class="sortable ${cls} ${on ? "sorted" : ""}" data-key="${key}">${esc(label)}<span class="arrow">${arrow}</span></th>`;
  }

  function overallValue(r, key) {
    if (key === "rank") return r.rank;
    if (key === "player") return r.player.toLowerCase();
    if (key === "avg") return r.avg;
    if (key === "total") return r.total;
    if (key === "tier") return tierIndex(r.tier);
    const i = MAPS.findIndex(m => m.id === key);
    return i < 0 ? null : r.times[i];
  }

  function sortRows(rows, st) {
    const { key, dir } = st.sort;
    return rows.slice().sort((a, b) => {
      const x = overallValue(a, key), y = overallValue(b, key);
      if (x == null && y == null) return 0;
      if (x == null) return 1;
      if (y == null) return -1;
      if (typeof x === "string") return x.localeCompare(y) * dir;
      return (x - y) * dir;
    });
  }

  function overallFiltered() {
    const st = state.overall;
    const q = st.q.trim().toLowerCase();
    return D.overall.filter(r => {
      if (q && !r.player.toLowerCase().includes(q)) return false;
      if (st.platform !== "all") {
        const p = players.get(keyOf(r.player));
        if (!p || !p.platform[st.platform]) return false;
      }
      if (st.tier !== "any" && r.tier !== st.tier) return false;
      return true;
    });
  }

  function overallTableHtml() {
    const st = state.overall;
    const filtered = overallFiltered();
    if (!filtered.length) {
      return `<p class="empty-row">No players match these filters.</p>`;
    }
    const rows = sortRows(filtered, st);
    const narrowed = !!(st.q.trim() || st.platform !== "all" || st.tier !== "any");
    const shown = (st.showAll || narrowed) ? rows : rows.slice(0, 20);
    const head = `<tr>
      <th class="sticky-col col-player">
        <span class="th-sort ${st.sort.key === "rank" ? "sorted" : ""}" data-key="rank">#<span class="arrow">${st.sort.key === "rank" ? (st.sort.dir > 0 ? "↑" : "↓") : "↕"}</span></span>
        <span class="th-sort ${st.sort.key === "player" ? "sorted" : ""}" data-key="player">Player<span class="arrow">${st.sort.key === "player" ? (st.sort.dir > 0 ? "↑" : "↓") : "↕"}</span></span>
      </th>
      ${MAPS.map(m => sortHeader(m.id, m.name, st, "num map-col")).join("")}
      ${sortHeader("avg", "Average", st, "num avg-col")}
      ${sortHeader("total", "Total", st, "num")}
      ${sortHeader("tier", "Rank", st, "center")}
    </tr>`;
    const body = shown.map(r => {
      const cells = MAPS.map((m, i) => {
        const e = boardRank[m.id][keyOf(r.player)];
        const wrVideo = (D.records[0].videos || [])[i];
        const isWr = m.wr.player === r.player && r.times[i] === m.wr.time;
        return timeCell(m, r.times[i], e ? e.rank : null, state.colour, "map-col", isWr ? wrVideo : null);
      }).join("");
      return `<tr class="${r.rank <= 3 ? "podium podium-" + r.rank : ""}">
        <td class="sticky-col col-player"><span class="pc"><span class="rank">${r.rank}</span>${playerLink(r.player)}</span></td>
        ${cells}
        <td class="t num avg-col">${fmt(r.avg)}</td>
        <td class="t num best">${fmt(r.total)}</td>
        <td class="center">${badge(r.tier)}</td>
      </tr>`;
    }).join("");
    return `<table class="grid overall"><thead>${head}</thead><tbody>${body}</tbody></table>`;
  }

  function viewHome() {
    const tickerItems = MAPS.map((m, i) =>
      `<span class="ticker-item"><i style="--c:${ACCENTS[i % ACCENTS.length]}"></i><b>${esc(m.name)}</b><span class="mono">${fmt(m.wr.time)}</span><span>${esc(m.wr.player)}</span></span>`
    ).join("");
    const stats = [
      { v: D.overall.length, l: "Ranked players", c: "#d004d0" },
      { v: MAPS.length, l: "Official maps", c: "#4a86e8" },
      { v: CUSTOM.length, l: "Community maps", c: "#00ffc6" },
      { v: totalTimes, l: "Times logged", c: "#8dff00" },
    ];
    app.innerHTML = `
      <section class="hero"><div class="wrap">
        <div class="hero-grid">
          <div>
            <p class="eyebrow">Minecraft · Legacy console glide</p>
            <h1>The <span class="grad">Glide</span><br>Rankings</h1>
            <p class="lede">Every map, every record, every rank tier. <strong>${D.overall.length} ranked players</strong> across ${MAPS.length} official maps and ${CUSTOM.length} community maps — with per-map boards, platform splits and custom leaderboards you can build yourself.</p>
            <div class="hero-actions">
              <button class="btn btn-primary" type="button" data-scroll="leaderboard">View the leaderboard
                <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M5 12h13m-5-6 6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
              </button>
              <a class="btn btn-ghost" href="#/builder">Build a custom board</a>
              <a class="btn btn-ghost" href="#/ranks">Ranks</a>
            </div>
          </div>
          <aside class="hero-side">
            <div>
              <p class="label">World record holder</p>
              <p style="font-family:var(--font-display);font-size:26px;line-height:1.15;margin-top:4px">${esc(bestAvg.player)}</p>
            </div>
            <div class="wr-line"><span>Best average</span><b>${fmt(bestAvg.avg)}</b></div>
            <div class="wr-line"><span>Fastest map</span><b>${esc(fastestMap.name)} · ${fmt(fastestMap.wr.time)}</b></div>
            <div class="wr-line"><span>Most WRs</span><b>${esc(mostWrs.player)} · ${esc(mostWrs.wrs)}</b></div>
            <div class="wr-line"><span>Records tracked</span><b>${MAPS.length + CUSTOM.length} maps</b></div>
          </aside>
        </div>
        <div class="ticker"><div class="ticker-track">${tickerItems}${tickerItems}</div></div>
      </div></section>

      <div class="wrap">
        <section class="section-tight">
          <div class="stat-grid">${stats.map(s =>
            `<div class="stat" style="--c:${s.c}"><b>${s.v}</b><span>${s.l}</span></div>`).join("")}</div>
        </section>

        <section class="section" id="leaderboard">
          <div class="section-head">
            <div><p class="eyebrow">Season standings</p><h2>Overall leaderboard</h2></div>
            <p class="muted" style="font-size:12.5px;max-width:38ch">Average and total across all ${MAPS.length} official maps. Cell colour shows the rank tier of each time.</p>
          </div>
          <div class="card">
            <div class="toolbar">
              <label class="field">
                <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2"/><path d="m16.5 16.5 4 4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
                <input id="player-filter" type="search" placeholder="Filter players…" autocomplete="off">
              </label>
              <select class="select" id="tier-filter" aria-label="Filter by rank tier">
                <option value="any">Any tier</option>
                ${TIER_NAMES.map(t => `<option value="${t}">${t}</option>`).join("")}
              </select>
              <select class="select" id="platform-filter" aria-label="Filter by platform">
                <option value="all">All platforms</option>
                ${Object.values(D.platforms).map(pl => `<option value="${pl.id}">${esc(pl.name)}</option>`).join("")}
              </select>
              <button class="toggle" id="colour-toggle" type="button" aria-pressed="${state.colour}"><span class="knob"></span>Colour by tier</button>
              <span class="spacer"></span>
              <span class="hint" id="row-count"></span>
              <button class="btn-link" id="reset-filters" type="button" hidden>Reset</button>
              <button class="btn btn-ghost" id="show-all" type="button">Show all</button>
            </div>
            <div class="table-wrap scroll-y" id="overall-host"></div>
            <p class="mobile-note">Swipe the table sideways for per-map times — the player column stays pinned.</p>
          </div>
          <p class="footnote">Champion = 1st on a map · Elite = top 6 on a map · Legend and below are earned by beating the tier time. Overall rank also requires the matching total time.</p>
        </section>

        <section class="section">
          <div class="section-head">
            <div><p class="eyebrow">Rank key</p><h2>Rank list</h2></div>
            <a class="btn btn-ghost" href="#/ranks">All rank times →</a>
          </div>
          ${rankList()}
        </section>

        <section class="section">
          <div class="section-head">
            <div><p class="eyebrow">12 maps</p><h2>Map leaderboards</h2></div>
            <a class="btn btn-ghost" href="#/maps">All maps →</a>
          </div>
          <div class="map-grid">${MAPS.map(mapCard).join("")}</div>
        </section>

        <section class="section">
          <div class="section-head">
            <div><p class="eyebrow">Community made</p><h2>Custom map boards</h2></div>
            <a class="btn btn-ghost" href="#/custom">All community maps →</a>
          </div>
          <div class="map-grid">${CUSTOM.map(customCard).join("")}</div>
        </section>

        <section class="section">
          <div class="section-head">
            <div><p class="eyebrow">More ways to slice it</p><h2>Other boards</h2></div>
          </div>
          <div class="map-grid">
            ${linkCard("Rank times", "Every tier threshold for all 12 maps, plus the overall totals.", "#/ranks", "#7a6bff")}
            ${linkCard("Platform records", "Xbox + PlayStation and Wii U + Cemu leaderboards.", "#/platforms", "#4a86e8")}
            ${linkCard("Free map board", "Standings for players with only Cavern, Temple and Canyon.", "#/free", "#00ffc6")}
            ${linkCard("DLC splits", "Free, DLC 1, DLC 2 and DLC 3 totals side by side.", "#/dlc", "#8dff00")}
            ${linkCard("Extra categories", "Max score, no rings, boostless, no checkpoints, sensitivity.", "#/extra", "#f2b609")}
            ${linkCard("PB to WR gaps", "How far every player is from the world record on each map.", "#/gaps", "#e64f32")}
            ${linkCard("Custom board builder", "Pick any mix of maps and rank players on the combined time.", "#/builder", "#ff5ce4")}
            ${linkCard("Rules & info", "Rank rules, credits and how the data is pulled.", "#/info", "#5ce1ff")}
          </div>
        </section>
      </div>`;

    const host = document.getElementById("overall-host");
    const tierSel = document.getElementById("tier-filter");
    const platSel = document.getElementById("platform-filter");
    const resetBtn = document.getElementById("reset-filters");
    const draw = () => {
      const st = state.overall;
      host.innerHTML = overallTableHtml();
      const count = overallFiltered().length;
      document.getElementById("row-count").textContent = `${count} player${count === 1 ? "" : "s"}`;
      const narrowed = !!(st.q.trim() || st.platform !== "all" || st.tier !== "any");
      const btn = document.getElementById("show-all");
      btn.textContent = st.showAll ? "Show top 20" : `Show all ${D.overall.length}`;
      btn.hidden = narrowed;
      tierSel.value = st.tier;
      platSel.value = st.platform;
      resetBtn.hidden = !(narrowed || st.showAll ||
        st.sort.key !== DEFAULT_SORT.key || st.sort.dir !== DEFAULT_SORT.dir);
    };
    host.addEventListener("click", e => {
      const th = e.target.closest("[data-key]");
      if (!th) return;
      const key = th.dataset.key;
      const st = state.overall;
      if (st.sort.key === key) st.sort.dir *= -1;
      else st.sort = { key, dir: 1 };
      saveOverall();
      draw();
    });
    document.getElementById("player-filter").addEventListener("input", e => {
      state.overall.q = e.target.value;
      draw();
    });
    document.getElementById("show-all").addEventListener("click", () => {
      state.overall.showAll = !state.overall.showAll;
      saveOverall();
      draw();
    });
    tierSel.addEventListener("change", e => {
      state.overall.tier = e.target.value;
      saveOverall();
      draw();
    });
    platSel.addEventListener("change", e => {
      state.overall.platform = e.target.value;
      saveOverall();
      draw();
    });
    resetBtn.addEventListener("click", () => {
      const st = state.overall;
      st.q = "";
      st.sort = { ...DEFAULT_SORT };
      st.showAll = false;
      st.platform = "all";
      st.tier = "any";
      document.getElementById("player-filter").value = "";
      saveOverall();
      draw();
    });
    document.getElementById("colour-toggle").addEventListener("click", e => {
      state.colour = !state.colour;
      localStorage.setItem("glide.colour", state.colour ? "on" : "off");
      e.currentTarget.setAttribute("aria-pressed", String(state.colour));
      draw();
    });
    app.querySelectorAll("[data-scroll]").forEach(el => el.addEventListener("click", () => {
      document.getElementById("leaderboard").scrollIntoView({ behavior: "smooth", block: "start" });
    }));
    draw();
  }

  /* ------------------------------------------------------------- maps index */
  function viewMaps() {
    app.innerHTML = `<div class="wrap">
      ${crumbs([{ label: "Home", href: "#/" }, { label: "Maps" }])}
      <div class="page-head">
        <p class="eyebrow">Official boards</p>
        <h1>Map leaderboards</h1>
        <p class="sub">All ${MAPS.length} official Glide maps. Each board is ranked by time, with every entry colour-coded against that map's rank thresholds.</p>
        <p class="footnote">${D.meta.recordDateCount >= D.meta.recordDateTotal
          ? `All ${D.meta.recordDateTotal} record dates logged.`
          : `Record dates logged: ${D.meta.recordDateCount} of ${D.meta.recordDateTotal}. Missing dates show as —.`}</p>
      </div>
      <div class="map-grid">${MAPS.map(mapCard).join("")}</div>
      <section class="section">
        <div class="section-head"><div><p class="eyebrow">Fastest times</p><h2>World record summary</h2></div>
          <a class="btn btn-ghost" href="#/ranks">Ranks →</a></div>
        ${tableWrap(`<table class="grid"><thead><tr>
          <th class="col-rank hide-sm">#</th><th>Map</th><th class="hide-sm">Pack</th><th>World record</th><th class="hide-sm">Holder</th><th>Set</th><th class="num hide-sm">Times logged</th><th class="hide-sm">Rank tier</th>
        </tr></thead><tbody>${MAPS.map((m, i) => `<tr>
          <td class="rank hide-sm">${i + 1}</td>
          <td><a class="player-link" href="#/map/${m.id}"><span class="pname" style="font-weight:600">${esc(m.name)}</span></a></td>
          <td class="muted hide-sm">${esc(PACK_LABEL[m.pack] || "Official")}</td>
          <td class="t best">${fmt(m.wr.time)}</td>
          <td class="hide-sm">${playerLink(m.wr.player)}</td>
          <td class="mono dim">${m.setDate ? fmtDate(m.setDate) : "—"}</td>
          <td class="num mono dim hide-sm">${D.boards[m.id].length}</td>
          <td class="hide-sm">${badge("Champion")}</td>
        </tr>`).join("")}</tbody></table>`)}
      </section>
    </div>`;
  }

  /* -------------------------------------------------------------- map detail */
  function viewMap(id) {
    const map = MAP_BY_ID[id];
    if (!map) return viewNotFound();
    const entries = D.boards[map.id];
    const wr = map.wr;
    const wrVideo = (D.records[0].videos || [])[MAPS.indexOf(map)];
    const rows = entries.map(e => {
      const tier = tierForTime(map, e.time, e.rank);
      const gap = e.time - wr.time;
      return `<tr class="${e.rank <= 3 ? "podium podium-" + e.rank : ""}">
        <td class="sticky-col col-player"><span class="pc"><span class="rank">${e.rank}</span>${playerLink(e.player)}</span></td>
        ${timeCell(map, e.time, e.rank, state.colour, "", e.rank === 1 ? wrVideo : null)}
        <td class="gap ${gap === 0 ? "zero" : ""}">${fmtGap(gap)}</td>
        <td class="tier-col">${badge(tier)}</td>
      </tr>`;
    }).join("");

    const tierList = TIER_NAMES.filter(t => map.tiers[t] != null).map(t =>
      `<div class="kv"><span>${badge(t)}</span><b>${fmt(map.tiers[t])}</b></div>`).join("");

    app.innerHTML = `<div class="wrap">
      ${crumbs([{ label: "Home", href: "#/" }, { label: "Maps", href: "#/maps" }, { label: map.name }])}
      <div class="page-head">
        <p class="eyebrow">${esc(PACK_LABEL[map.pack] || "Official map")} · ${entries.length} recorded times</p>
        <h1>${esc(map.name)}</h1>
        <p class="sub">Full leaderboard for ${esc(map.name)}. Colour marks the rank tier of each run; the gap column shows how far it sits from the world record.</p>
        <p class="footnote">World record ${fmt(wr.time)} by ${esc(wr.player)} · ${map.setDate ? `set ${fmtDate(map.setDate)}` : "set date not recorded"}</p>
      </div>
      <div class="dual">
        <div>
          <div class="card">
            <div class="card-head"><h3>${esc(map.name)} leaderboard</h3>
              <span class="hint">${entries.length} players · video proven</span></div>
            ${tableWrap(`<table class="grid"><thead><tr>
              <th class="sticky-col col-player">Player</th><th>Time</th><th>Gap</th><th class="tier-col">Rank tier</th>
            </tr></thead><tbody>${rows}</tbody></table>`, { scrollY: true })}
            ${legend()}
          </div>
          ${mapNav(map.id)}
        </div>
        <aside>
          <div class="wr-card">
            <div class="glow"></div>
            <p class="label">World record</p>
            <p class="time">${fmt(wr.time)}</p>
            <p class="holder">held by <b>${esc(wr.player)}</b></p>
            <p class="setdate">${map.setDate ? `Set ${fmtDate(map.setDate)}` : "Set date not recorded"}</p>
            <div style="margin-top:14px;display:flex;gap:8px;flex-wrap:wrap;align-items:center">
              ${badge("Champion")}
              ${wrVideo ? `<a class="btn btn-ghost" style="padding:6px 10px;font-size:11.5px" href="${esc(wrVideo)}" target="_blank" rel="noopener">Watch the run</a>` : ""}
            </div>
          </div>
          <div class="card" style="margin-top:14px">
            <div class="card-head"><h3>Rank times</h3><span class="hint">beat to earn</span></div>
            <div class="card-body" style="padding:6px 16px">${tierList}</div>
            <div class="legend"><span class="legend-item" style="text-transform:none;letter-spacing:0">Champion and Elite are positional (1st, top 6).</span></div>
            <details class="embed-box" style="padding:0 16px 14px">
              <summary>Embed this record</summary>
              <pre id="embed-code">${esc(embedSnippet(map))}</pre>
              <div class="row">
                <button class="btn btn-ghost" id="embed-copy" type="button" style="padding:6px 11px;font-size:11.5px">Copy iframe code</button>
                <a class="btn btn-ghost" href="embed.html?map=${map.id}" target="_blank" rel="noopener" style="padding:6px 11px;font-size:11.5px">Preview badge</a>
              </div>
            </details>
          </div>
        </aside>
      </div>
    </div>`;

    const copyBtn = document.getElementById("embed-copy");
    copyBtn.addEventListener("click", async () => {
      const code = embedSnippet(map);
      try {
        await navigator.clipboard.writeText(code);
        copyBtn.textContent = "Copied ✓";
      } catch {
        const range = document.createRange();
        range.selectNodeContents(document.getElementById("embed-code"));
        const sel = getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
        copyBtn.textContent = "Press Ctrl+C to copy";
      }
      setTimeout(() => { copyBtn.textContent = "Copy iframe code"; }, 2200);
    });
  }

  /* ----------------------------------------------------------- custom index */
  function viewCustom() {
    app.innerHTML = `<div class="wrap">
      ${crumbs([{ label: "Home", href: "#/" }, { label: "Custom maps" }])}
      <div class="page-head">
        <p class="eyebrow">Community DLC</p>
        <h1>Custom map boards</h1>
        <p class="sub">Community-made maps with official releases. Each board uses its own rank thresholds, starting at Legend — there is no Champion tier on custom maps.</p>
      </div>
      <div class="map-grid">${CUSTOM.map(customCard).join("")}</div>
      <section class="section">
        <div class="section-head"><div><p class="eyebrow">Community records</p><h2>Custom map summary</h2></div>
          <a class="btn btn-ghost" href="#/builder">Build a combined board →</a></div>
        ${tableWrap(`<table class="grid"><thead><tr>
          <th class="col-rank">#</th><th>Map</th><th>Record</th><th>Holder</th><th class="num">Slots filled</th><th>Rank tier</th>
        </tr></thead><tbody>${CUSTOM.map((c, i) => {
          const top = c.entries[0];
          return `<tr>
            <td class="rank">${i + 1}</td>
            <td><a class="player-link" href="#/custom/${c.id}"><span class="pname" style="font-weight:600">${esc(c.name)}</span></a></td>
            <td class="t best">${fmt(top ? top.time : null)}</td>
            <td>${top ? playerLink(top.player) : '<span class="dim">Open</span>'}</td>
            <td class="num mono dim">${c.entries.length} / 10</td>
            <td>${badge("Legend")}</td>
          </tr>`;
        }).join("")}</tbody></table>`)}
      </section>
    </div>`;
  }

  function viewCustomMap(id) {
    const c = CUSTOM_BY_ID[id];
    if (!c) return viewNotFound();
    const top = c.entries[0];
    const rows = c.entries.map(e => {
      const tier = tierForTime(c, e.time, e.rank, false);
      const gap = top ? e.time - top.time : null;
      return `<tr class="${e.rank <= 3 ? "podium podium-" + e.rank : ""}">
        <td class="sticky-col col-player"><span class="pc"><span class="rank">${e.rank}</span>${playerLink(e.player)}</span></td>
        ${timeCell(c, e.time, e.rank, state.colour, "", e.video, false)}
        <td class="gap ${gap === 0 ? "zero" : ""}">${fmtGap(gap)}</td>
        <td class="tier-col">${badge(tier)}</td>
      </tr>`;
    }).join("");
    const openSlots = Math.max(0, 10 - c.entries.length);
    const tierList = TIER_NAMES.slice(2).filter(t => c.tiers[t] != null).map(t =>
      `<div class="kv"><span>${badge(t)}</span><b>${fmt(c.tiers[t])}</b></div>`).join("");
    const recVideo = top && top.video;

    app.innerHTML = `<div class="wrap">
      ${crumbs([{ label: "Home", href: "#/" }, { label: "Custom maps", href: "#/custom" }, { label: c.name }])}
      <div class="page-head">
        <p class="eyebrow">Community map · ${c.entries.length} of 10 slots filled</p>
        <h1>${esc(c.name)}</h1>
        <p class="sub">Community leaderboard for ${esc(c.name)}. Rank tiers start at Legend and are earned purely on time.</p>
        <p class="footnote">${top ? `Community record ${fmt(top.time)} by ${esc(top.player)} · ${c.setDate ? `set ${fmtDate(c.setDate)}` : "set date not recorded"}` : "No record set yet."}</p>
      </div>
      <div class="dual">
        <div>
          <div class="card">
            <div class="card-head"><h3>${esc(c.name)} leaderboard</h3><span class="hint">Top 10 slots</span></div>
            ${tableWrap(`<table class="grid"><thead><tr>
              <th class="sticky-col col-player">Player</th><th>Time</th><th>Gap</th><th class="tier-col">Rank tier</th>
            </tr></thead><tbody>${rows}</tbody></table>`)}
            ${legend()}
          </div>
          ${mapNav(c.id, true)}
        </div>
        <aside>
          <div class="wr-card">
            <div class="glow"></div>
            <p class="label">Community record</p>
            <p class="time">${fmt(top ? top.time : null)}</p>
            <p class="holder">${top ? `held by <b>${esc(top.player)}</b>` : "slot open"}</p>
            <p class="setdate">${c.setDate ? `Set ${fmtDate(c.setDate)}` : "Set date not recorded"}</p>
            <div style="margin-top:14px;display:flex;gap:8px;flex-wrap:wrap;align-items:center">
              ${badge("Legend")}
              ${recVideo ? `<a class="btn btn-ghost" style="padding:6px 10px;font-size:11.5px" href="${esc(recVideo)}" target="_blank" rel="noopener">Watch the run</a>` : ""}
              ${c.trailer ? `<a class="btn btn-ghost" style="padding:6px 10px;font-size:11.5px" href="${esc(c.trailer)}" target="_blank" rel="noopener">Map trailer</a>` : ""}
            </div>
          </div>
          <div class="card" style="margin-top:14px">
            <div class="card-head"><h3>Rank times</h3><span class="hint">beat to earn</span></div>
            <div class="card-body" style="padding:6px 16px">${tierList}</div>
            <div class="legend"><span class="legend-item" style="text-transform:none;letter-spacing:0">${openSlots} open slot${openSlots === 1 ? "" : "s"} on this board.</span></div>
          </div>
        </aside>
      </div>
    </div>`;
  }

  function rankList() {
    const counts = {};
    D.overall.forEach(r => { if (r.tier) counts[r.tier] = (counts[r.tier] || 0) + 1; });
    const desc = {
      Champion: "1st on a map, and 1st in overall time",
      Elite: "Top 6 on a map, with at least five Elite times",
      Legend: "Beat the Legend time on each map and the Legend total",
      Master: "Beat the Master time on each map and the Master total",
      Expert: "Beat the Expert time on each map and the Expert total",
      Pro: "Beat the Pro time on each map and the Pro total",
      Skilled: "Beat the Skilled time on each map and the Skilled total",
      Intermediate: "Beat the Intermediate time and total",
      Beginner: "Beat the Beginner time and total",
    };
    return `<div class="rank-list">${TIERS.map(t => {
      const n = counts[t.name] || 0;
      return `<div class="rank-row" style="--c:${t.color};--tc:${mix(t.color, "#ffffff", 0.45)}">
        <i class="sw"></i>
        <span class="rn">${esc(t.name)}</span>
        <span class="rd">${esc(desc[t.name] || "")}</span>
        <span class="rc">${n}<small>${n === 1 ? "player" : "players"}</small></span>
      </div>`;
    }).join("")}</div>`;
  }

  /* ------------------------------------------------------------ rank times */
  function viewRanks() {
    const matrix = TIER_NAMES.map(t => {
      const data = D.overallTiers[t];
      if (!data) return "";
      const cells = MAPS.map(m => {
        const ms = data.times[MAPS.indexOf(m)];
        return `<td class="t solid" style="background:${rgba(COLOR[t], 0.84)};color:${readable(COLOR[t])}">${fmt(ms)}</td>`;
      }).join("");
      return `<tr><td class="tier-name">${badge(t)}</td>${cells}
        <td class="t">${fmt(data.avg)}</td><td class="t best">${fmt(data.total)}</td></tr>`;
    }).join("");

    app.innerHTML = `<div class="wrap">
      ${crumbs([{ label: "Home", href: "#/" }, { label: "Ranks" }])}
      <div class="page-head">
        <p class="eyebrow">Ranks &amp; tiers</p>
        <h1>Ranks</h1>
        <p class="sub">Beat the listed time on a map to earn that tier. Legend and below also require the matching total time across all ${MAPS.length} maps. Champion and Elite are positional.</p>
      </div>
      <section class="section-tight">
        <div class="section-head"><div><p class="eyebrow">Names &amp; colours</p><h2>Rank list</h2></div>
          <span class="hint">${D.overall.length} ranked players</span></div>
        ${rankList()}
      </section>
      <div class="section-head" style="margin-top:8px"><div><p class="eyebrow">Thresholds</p><h2>Rank times</h2></div></div>
      <div class="table-wrap">
        <table class="grid matrix"><thead><tr>
          <th style="min-width:150px">Rank tier</th>
          ${MAPS.map(m => `<th class="num">${esc(m.name)}</th>`).join("")}
          <th class="num">Average</th><th class="num">Total</th>
        </tr></thead><tbody>${matrix}</tbody></table>
      </div>
      <div class="legend" style="border:1px solid var(--line);border-radius:12px;margin-top:12px">
        ${TIERS.map(t => `<span class="legend-item"><i style="--c:${t.color}"></i>${esc(t.name)}</span>`).join("")}
      </div>

      <section class="section">
        <div class="section-head"><div><p class="eyebrow">How ranks work</p><h2>The rules behind the colours</h2></div></div>
        <div class="three-col">
          <div class="card"><div class="card-body">
            <h3 style="font-size:15px;margin-bottom:8px">Champion</h3>
            <p class="muted" style="font-size:13px">Top 1 time on a map. Only the world record holder is Champion on that board, and the overall Champion must also be 1st in total time.</p>
          </div></div>
          <div class="card"><div class="card-body">
            <h3 style="font-size:15px;margin-bottom:8px">Elite</h3>
            <p class="muted" style="font-size:13px">Top 2–6 on a map. To hold the Elite rank you need at least five Elite time ranks across the boards.</p>
          </div></div>
          <div class="card"><div class="card-body">
            <h3 style="font-size:15px;margin-bottom:8px">Legend → Beginner</h3>
            <p class="muted" style="font-size:13px">Pure time thresholds: beat the tier time on a map. The overall rank also requires beating that tier's total time across all ${MAPS.length} maps.</p>
          </div></div>
        </div>
        <div class="note-list" style="margin-top:14px">
          ${D.meta.notes.map((n, i) => `<div class="note"><span class="n">${String(i + 1).padStart(2, "0")}</span><span>${esc(n)}</span></div>`).join("")}
        </div>
      </section>
    </div>`;
  }
  /* -------------------------------------------------------------- platforms */
  function viewPlatforms(id) {
    const metas = D.platformMeta || [];
    const pl = metas.find(p => p.id === id) || metas[0];
    if (!pl) return viewNotFound("No platform boards", "The spreadsheet has no console splits yet.");
    const chips = metas.map(p =>
      `<a class="chip" href="#/platform/${p.id}" aria-pressed="${p.id === pl.id}">${esc(p.label)}</a>`).join("");

    const rec = pl.records;
    const recCells = MAPS.map((m, i) => {
      const t = rec && rec.times ? rec.times[i] : null;
      const vid = rec && rec.videos ? rec.videos[i] : null;
      return `<div class="rec-cell"><span>${esc(m.name)}</span><b>${t != null ? fmt(t) : "—"}</b>` +
        (vid ? `<a href="${esc(vid)}" target="_blank" rel="noopener">watch run ↗</a>` : "") + `</div>`;
    }).join("");
    const recSummary = rec
      ? `<p class="hint" style="margin-top:12px">Average ${fmt(rec.avg)} · Total ${fmt(rec.total)}</p>`
      : "";

    const boardRows = (pl.rows || []).map(r => `<tr class="${r.rank <= 3 ? "podium podium-" + r.rank : ""}">
      <td class="sticky-col col-player"><span class="pc"><span class="rank">${r.rank}</span>${playerLink(r.player)}</span></td>
      ${MAPS.map(m => timeCell(m, r.times[MAPS.indexOf(m)], null, state.colour, "map-col")).join("")}
      <td class="t num">${r.maps}/${MAPS.length}</td>
      <td class="t num best">${fmt(r.total)}</td>
    </tr>`).join("");

    const combined = D.platforms[pl.group_id];
    const combinedRows = combined ? combined.rows.map(r => `<tr>
      <td class="sticky-col col-player"><span class="pc"><span class="rank">${r.rank}</span>${playerLink(r.player)}</span></td>
      ${MAPS.map(m => timeCell(m, r.times[MAPS.indexOf(m)], null, state.colour, "map-col")).join("")}
      <td class="t num">${fmt(r.avg)}</td><td class="t num best">${fmt(r.total)}</td>
      <td class="center">${badge(r.tier)}</td>
    </tr>`).join("") : "";

    app.innerHTML = `<div class="wrap">
      ${crumbs([{ label: "Home", href: "#/" }, { label: "Platforms" }])}
      <div class="page-head">
        <p class="eyebrow">Console splits</p>
        <h1>${esc(pl.label)} leaderboard</h1>
        <p class="sub">Per-platform times only — a run counts here only if it was set on that console. Overall personal bests across every console are listed separately, further down.</p>
      </div>
      <div class="chips" style="margin-bottom:16px">${chips}</div>

      <div class="card">
        <div class="card-head"><h3>${esc(pl.label)} record times</h3>
          <span class="hint">${rec ? "from the spreadsheet" : "no record row for this platform"}</span></div>
        <div class="card-body"><div class="rec-grid">${recCells}</div>${recSummary}</div>
      </div>

      <section class="section">
        <div class="card">
          <div class="card-head"><h3>${esc(pl.label)}-only leaderboard</h3>
            <span class="hint">${(pl.rows || []).length} player${(pl.rows || []).length === 1 ? "" : "s"}</span></div>
          ${(pl.rows || []).length
            ? tableWrap(`<table class="grid"><thead><tr>
                <th class="sticky-col col-player">Player</th>
                ${MAPS.map(m => `<th class="num map-col">${esc(m.name)}</th>`).join("")}
                <th class="num">Maps</th><th class="num">Total</th>
              </tr></thead><tbody>${boardRows}</tbody></table>`, { scrollY: true })
            : `<div class="empty-note">No ${esc(pl.label)}-specific player times are recorded yet. The spreadsheet keeps one set of personal bests per player across every console, so showing those as ${esc(pl.label)} times would credit runs that were not set on it. Admins can add real ${esc(pl.label)} times from the <a href="#/admin">admin panel</a>.</div>`}
        </div>
      </section>

      ${combined ? `<section class="section">
        <details class="card">
          <summary class="card-head" style="cursor:pointer">
            <h3>Overall PBs — ${esc(combined.name)}</h3>
            <span class="hint">every console · not platform-specific</span>
          </summary>
          ${tableWrap(`<table class="grid"><thead><tr>
            <th class="sticky-col col-player">Player</th>
            ${MAPS.map(m => `<th class="num map-col">${esc(m.name)}</th>`).join("")}
            <th class="num">Average</th><th class="num">Total</th><th class="center">Tier</th>
          </tr></thead><tbody>${combinedRows}</tbody></table>`, { scrollY: true })}
        </details>
      </section>` : ""}
    </div>`;
  }

  /* -------------------------------------------------------------- free maps */
  function viewFree() {
    const fm = D.freeMaps;
    const rows = fm.rows.map(r => `<tr class="${r.rank <= 3 ? "podium podium-" + r.rank : ""}">
      <td class="sticky-col col-player"><span class="pc"><span class="rank">${r.rank}</span>${playerLink(r.player)}</span></td>
      ${fm.maps.map((name, i) => {
        const map = MAP_BY_ID[MAPS.find(m => m.name === name).id];
        const e = boardRank[map.id][keyOf(r.player)];
        return timeCell(map, r.times[i], e ? e.rank : null, state.colour);
      }).join("")}
      <td class="t num best">${fmt(r.total)}</td>
      <td class="t num">${fmt(r.estimated)}</td>
    </tr>`).join("");
    const tierRows = Object.entries(fm.tiers).map(([t, d]) => `<tr>
      <td class="tier-name">${badge(t)}</td>
      ${d.times.map(ms => `<td class="t solid" style="background:${rgba(COLOR[t], 0.84)};color:${readable(COLOR[t])}">${fmt(ms)}</td>`).join("")}
      <td class="t best">${fmt(d.total)}</td><td class="t">${fmt(d.estimated)}</td>
    </tr>`).join("");

    app.innerHTML = `<div class="wrap">
      ${crumbs([{ label: "Home", href: "#/" }, { label: "Free maps" }])}
      <div class="page-head">
        <p class="eyebrow">3 map board</p>
        <h1>Free map leaderboard</h1>
        <p class="sub">${esc(fm.note)}</p>
      </div>
      <div class="card">
        <div class="card-head"><h3>Cavern · Temple · Canyon</h3><span class="hint">${fm.rows.length} players</span></div>
        ${tableWrap(`<table class="grid"><thead><tr>
          <th class="sticky-col col-player">Player</th>
          ${fm.maps.map(n => `<th class="num">${esc(n)}</th>`).join("")}
          <th class="num">Total</th><th class="num">12-map estimate</th>
        </tr></thead><tbody>${rows}</tbody></table>`)}
        ${legend()}
      </div>
      <section class="section">
        <div class="section-head"><div><p class="eyebrow">Thresholds</p><h2>Free map rank times</h2></div></div>
        <div class="table-wrap"><table class="grid"><thead><tr>
          <th>Rank tier</th>${fm.maps.map(n => `<th class="num">${esc(n)}</th>`).join("")}
          <th class="num">Total</th><th class="num">12-map estimate</th>
        </tr></thead><tbody>${tierRows}</tbody></table></div>
      </section>
    </div>`;
  }

  /* ------------------------------------------------------------- DLC splits */
  function viewDlc() {
    const packs = D.dlc.packs;
    const packCards = ["free", "dlc1", "dlc2", "dlc3"].map((p, i) => {
      const best = D.dlc.rows.reduce((a, b) => (b[p] != null && b[p] < a[p] ? b : a), D.dlc.rows[0]);
      const accent = ACCENTS[i % ACCENTS.length];
      return `<div class="podium-card" style="--c:${accent}">
        <p class="place">${esc(PACK_LABEL[p])}</p>
        <p class="tm">${fmt(best ? best[p] : null)}</p>
        <p class="muted" style="font-size:11.5px;margin-top:4px">${packs[p].map(esc).join(" · ")}</p>
        <p class="muted" style="font-size:11.5px;margin-top:6px">Best by ${esc(best ? best.player : "—")}</p>
      </div>`;
    }).join("");
    const rows = D.dlc.rows.map((r, i) => `<tr class="${i < 3 ? "podium podium-" + (i + 1) : ""}">
      <td class="sticky-col col-player"><span class="pc"><span class="rank">${i + 1}</span>${playerLink(r.player)}</span></td>
      ${["free", "dlc1", "dlc2", "dlc3"].map(p => `<td class="t num">${fmt(r[p])}</td>`).join("")}
      <td class="t num best">${fmt(r.total)}</td>
      <td class="center">${badge((getPlayer(r.player).overall || {}).tier)}</td>
    </tr>`).join("");

    app.innerHTML = `<div class="wrap">
      ${crumbs([{ label: "Home", href: "#/" }, { label: "DLC splits" }])}
      <div class="page-head">
        <p class="eyebrow">Pack by pack</p>
        <h1>Combined DLC times</h1>
        <p class="sub">Every player's total split into the free maps and the three DLC packs — three maps per pack.</p>
      </div>
      <div class="podium-grid" style="grid-template-columns:repeat(auto-fit,minmax(200px,1fr))">${packCards}</div>
      <section class="section">
        <div class="card">
          <div class="card-head"><h3>Pack totals</h3><span class="hint">${D.dlc.rows.length} players</span></div>
          ${tableWrap(`<table class="grid"><thead><tr>
            <th class="sticky-col col-player">Player</th>
            <th class="num">Free maps</th><th class="num">DLC 1</th><th class="num">DLC 2</th><th class="num">DLC 3</th>
            <th class="num">Total</th><th class="center">Rank</th>
          </tr></thead><tbody>${rows}</tbody></table>`, { scrollY: true })}
        </div>
      </section>
    </div>`;
  }

  /* -------------------------------------------------------- extra categories */
  function viewExtra() {
    const sections = D.extra.map(cat => {
      const places = cat.rows.map(r => r.place);
      const rows = MAPS.map(map => {
        const cells = places.map(p => {
          const row = cat.rows.find(r => r.place === p);
          const e = row && row.entries[map.name];
          if (!e) return `<td class="empty-cell">—</td>`;
          const val = e.kind === "percent" ? `${e.value}%` : fmt(e.value);
          return `<td><span class="val">${val}</span>${e.video ? videoIcon(e.video) : ""}<span class="who">${esc(e.player)}</span></td>`;
        }).join("");
        return `<tr><td style="font-weight:600">${esc(map.name)}</td>${cells}</tr>`;
      }).join("");
      return `<section class="section">
        <div class="section-head">
          <div>
            <p class="eyebrow">Side board</p>
            <h2>${esc(cat.title)}</h2>
            ${cat.desc ? `<p class="muted" style="font-size:13px;margin-top:6px;max-width:80ch">${esc(cat.desc)}</p>` : ""}
          </div>
        </div>
        <div class="table-wrap"><table class="grid x-table"><thead><tr>
          <th style="min-width:110px">Map</th>${places.map(p => `<th>${p}${p === 1 ? "st" : p === 2 ? "nd" : "rd"}</th>`).join("")}
        </tr></thead><tbody>${rows}</tbody></table></div>
      </section>`;
    }).join("");

    app.innerHTML = `<div class="wrap">
      ${crumbs([{ label: "Home", href: "#/" }, { label: "Extra categories" }])}
      <div class="page-head">
        <p class="eyebrow">Side boards</p>
        <h1>Extra categories</h1>
        <p class="sub">Alternate ways to play the same maps: maximum score runs, ringless runs, boostless, checkpoint skips and the lowest sensitivity used to finish.</p>
      </div>
      ${sections}
    </div>`;
  }

  /* --------------------------------------------------------------- PB gaps */
  function viewGaps() {
    const maxByMap = MAPS.map((m, i) => Math.max(0, ...D.gaps.map(g => g.diffs[i] || 0)));
    const heat = (ms, i) => {
      if (ms == null) return "";
      const ratio = maxByMap[i] ? Math.min(1, ms / maxByMap[i]) : 0;
      const c = mix("#00ffc6", "#e64f32", ratio);
      return `background:${rgba(c, 0.08 + ratio * 0.3)};color:${mix(c, "#ffffff", 0.4)}`;
    };
    const rows = D.gaps.map(g => `<tr class="${g.rank >= 1 && g.rank <= 3 ? "podium podium-" + g.rank : ""}">
      <td class="sticky-col col-player"><span class="pc"><span class="rank">${g.rank === 0 ? "WR" : g.rank}</span>${g.rank === 0 ? `<span class="player-link" style="cursor:default"><span class="pname" style="font-weight:600">${esc(g.player)}</span></span>` : playerLink(g.player)}</span></td>
      ${g.diffs.map((d, i) => `<td class="t" style="${heat(d, i)}">${d === 0 ? "0.000" : fmtGap(d)}</td>`).join("")}
      <td class="t num">${fmtGap(g.avg)}</td>
      <td class="t num best">${fmtGap(g.total)}</td>
    </tr>`).join("");

    app.innerHTML = `<div class="wrap">
      ${crumbs([{ label: "Home", href: "#/" }, { label: "PB gaps" }])}
      <div class="page-head">
        <p class="eyebrow">Consistency</p>
        <h1>PB to world record gaps</h1>
        <p class="sub">How far each player's personal best sits behind the world record on every map. Lower is better — 0.000 means the player holds the record.</p>
      </div>
      <div class="card">
        <div class="card-head"><h3>Gap to WR</h3><span class="hint">seconds behind the record</span></div>
        ${tableWrap(`<table class="grid"><thead><tr>
          <th class="sticky-col col-player">Player</th>
          ${MAPS.map(m => `<th class="num">${esc(m.name)}</th>`).join("")}
          <th class="num">Average</th><th class="num">Total</th>
        </tr></thead><tbody>${rows}</tbody></table>`, { scrollY: true })}
        <div class="legend"><span class="legend-item" style="text-transform:none;letter-spacing:0">Colour scales with the size of the gap: mint is close to the record, red is far off.</span></div>
      </div>
    </div>`;
  }
  /* ---------------------------------------------------------- board builder */
  const builder = {
    selected: new Set(MAPS.map(m => m.id)),
    sort: "total",
    completeOnly: false,
  };

  function builderIndex(id) {
    return CUSTOM_BY_ID[id] ? customRank[id] : boardRank[id];
  }
  function builderName(id) {
    return CUSTOM_BY_ID[id] ? CUSTOM_BY_ID[id].name : MAP_BY_ID[id].name;
  }
  function builderRecord(id) {
    if (CUSTOM_BY_ID[id]) {
      const c = CUSTOM_BY_ID[id];
      return c.entries[0] ? c.entries[0].time : null;
    }
    return MAP_BY_ID[id].wr.time;
  }
  function packMapIds(pack) {
    return (D.dlc.packs[pack] || []).map(name => {
      const m = MAPS.find(x => x.name === name);
      return m ? m.id : null;
    }).filter(Boolean);
  }

  function builderRows() {
    const ids = [...builder.selected];
    const keys = new Set();
    ids.forEach(id => {
      Object.keys(builderIndex(id) || {}).forEach(k => keys.add(k));
      Object.keys(FREE_ONLY[id] || {}).forEach(k => keys.add(k));
    });
    const rows = [...keys].map(k => {
      const times = ids.map(id => {
        const e = (builderIndex(id) || {})[k];
        if (e) return e.time;
        const t = FREE_ONLY[id] && FREE_ONLY[id][k];
        return t == null ? null : t;
      });
      const got = times.filter(t => t != null).length;
      const total = times.reduce((n, t) => n + (t || 0), 0);
      return { p: players.get(k), times, got, total, complete: got === ids.length };
    });
    const sort = builder.sort;
    rows.sort((a, b) => {
      if (a.complete !== b.complete) return a.complete ? -1 : 1;
      if (sort === "coverage" && a.got !== b.got) return b.got - a.got;
      if (sort === "average") {
        const aa = a.got ? a.total / a.got : Infinity;
        const bb = b.got ? b.total / b.got : Infinity;
        return aa - bb || a.total - b.total;
      }
      return a.total - b.total;
    });
    return rows;
  }

  function builderPickerHtml() {
    const groups = [
      ["Free maps", MAPS.filter(m => m.pack === "free")],
      ["DLC 1", MAPS.filter(m => m.pack === "dlc1")],
      ["DLC 2", MAPS.filter(m => m.pack === "dlc2")],
      ["DLC 3", MAPS.filter(m => m.pack === "dlc3")],
      ["Community", CUSTOM],
    ];
    return `<div class="picker">
      <div class="picker-head"><h3>Select maps</h3><span class="hint">${builder.selected.size} picked</span></div>
      <div class="picker-body">
        ${groups.map(([label, maps]) => `<div class="picker-group">
          <span class="g-label">${esc(label)}</span>
          ${maps.map(m => `<label class="opt">
            <input type="checkbox" data-map="${m.id}" ${builder.selected.has(m.id) ? "checked" : ""}>
            <span>${esc(m.name)}</span>
            <span class="tm">${fmt(builderRecord(m.id))}</span>
          </label>`).join("")}
        </div>`).join("")}
      </div>
    </div>`;
  }

  function builderResultsHtml() {
    const ids = [...builder.selected];
    if (!ids.length) return emptyState("No maps selected", "Pick at least one map to build a board.");
    let rows = builderRows();
    if (builder.completeOnly) rows = rows.filter(r => r.complete);
    if (!rows.length) return emptyState("Nobody has every selected map", "Turn off 'complete runs only' or pick fewer maps.");
    let rank = 0;
    const body = rows.map(r => {
      if (r.complete) rank += 1;
      const avg = r.got ? r.total / r.got : null;
      return `<tr class="${r.complete && rank <= 3 ? "podium podium-" + rank : ""}">
        <td class="sticky-col col-player"><span class="pc"><span class="rank">${r.complete ? rank : "—"}</span>${playerLink(r.p.name)}</span></td>
        ${r.times.map((t, i) => {
          const id = ids[i];
          const map = MAP_BY_ID[id];
          const e = (builderIndex(id) || {})[keyOf(r.p.name)];
          const tier = map ? tierForTime(map, t, e ? e.rank : null)
                           : (CUSTOM_BY_ID[id] ? tierForTime(CUSTOM_BY_ID[id], t, null, false) : null);
          return `<td class="t tier-cell ${t == null ? "blank" : ""}" style="${state.colour && tier ? tierStyle(tier) : ""}">${fmt(t)}</td>`;
        }).join("")}
        <td class="t num best">${fmt(r.total)}</td>
        <td class="t num">${fmt(avg)}</td>
        <td class="num mono ${r.complete ? "" : "dim"}">${r.got}/${ids.length}</td>
      </tr>`;
    }).join("");
    return `<div class="card">
      <div class="card-head">
        <h3>Combined board</h3>
        <span class="hint">${ids.length} map${ids.length === 1 ? "" : "s"} · ${rows.length} player${rows.length === 1 ? "" : "s"} · ranked on total time</span>
      </div>
      ${tableWrap(`<table class="grid"><thead><tr>
        <th class="sticky-col col-player">Player</th>
        ${ids.map(id => `<th class="num">${esc(builderName(id))}</th>`).join("")}
        <th class="num">Total</th><th class="num">Average</th><th class="num">Maps</th>
      </tr></thead><tbody>${body}</tbody></table>`, { scrollY: true })}
      ${legend()}
    </div>`;
  }

  function viewBuilder(params) {
    const fromUrl = params.get("maps");
    if (fromUrl != null) {
      const ids = fromUrl.split(",").map(s => s.trim()).filter(id => MAP_BY_ID[id] || CUSTOM_BY_ID[id]);
      builder.selected = new Set(ids);
    }
    const presets = [
      ["all", "All 12"], ["free", "Free maps"], ["dlc1", "DLC 1"], ["dlc2", "DLC 2"],
      ["dlc3", "DLC 3"], ["custom", "Community"], ["clear", "Clear"],
    ];
    app.innerHTML = `<div class="wrap">
      ${crumbs([{ label: "Home", href: "#/" }, { label: "Board builder" }])}
      <div class="page-head">
        <p class="eyebrow">Make it yours</p>
        <h1>Custom board builder</h1>
        <p class="sub">Pick any combination of official and community maps. Players who have every selected map are ranked on their combined time; everyone else is shown with their coverage.</p>
      </div>
      <div class="chips" style="margin-bottom:16px">
        ${presets.map(([k, label]) => `<button class="chip" type="button" data-preset="${k}">${esc(label)}</button>`).join("")}
        <button class="toggle" type="button" id="complete-only" aria-pressed="${builder.completeOnly}"><span class="knob"></span>Complete runs only</button>
        <span class="chip" style="cursor:default;border-style:dashed">Ranked on <b style="color:#fff;margin-left:4px">total time</b></span>
      </div>
      <div class="builder-grid">
        <div id="builder-picker">${builderPickerHtml()}</div>
        <div id="builder-results">${builderResultsHtml()}</div>
      </div>
    </div>`;
    const wirePicker = () => {
      document.querySelectorAll("#builder-picker input[data-map]").forEach(cb => {
        cb.addEventListener("change", () => {
          if (cb.checked) builder.selected.add(cb.dataset.map);
          else builder.selected.delete(cb.dataset.map);
          refresh();
        });
      });
    };
    const refresh = () => {
      document.getElementById("builder-picker").innerHTML = builderPickerHtml();
      document.getElementById("builder-results").innerHTML = builderResultsHtml();
      const maps = [...builder.selected].join(",");
      history.replaceState(null, "", `#/builder${maps ? "?maps=" + maps : ""}`);
      wirePicker();
    };
    wirePicker();
    app.querySelectorAll("[data-preset]").forEach(btn => btn.addEventListener("click", () => {
      const k = btn.dataset.preset;
      if (k === "all") builder.selected = new Set(MAPS.map(m => m.id));
      else if (k === "custom") builder.selected = new Set(CUSTOM.map(c => c.id));
      else if (k === "clear") builder.selected = new Set();
      else builder.selected = new Set(packMapIds(k));
      refresh();
    }));
    document.getElementById("complete-only").addEventListener("click", e => {
      builder.completeOnly = !builder.completeOnly;
      e.currentTarget.setAttribute("aria-pressed", String(builder.completeOnly));
      document.getElementById("builder-results").innerHTML = builderResultsHtml();
    });
  }
  /* ------------------------------------------------------------ player page */
  /* ------------------------------------------------------------ players index */
  function viewPlayers() {
    const ranked = [...players.values()].filter(p => p.overall)
      .sort((a, b) => a.overall.rank - b.overall.rank);
    const freeOnly = [...players.values()].filter(p => !p.overall && p.free)
      .sort((a, b) => a.free.total - b.free.total);
    const list = [...ranked, ...freeOnly];
    const cards = list.map(p => {
      const o = p.overall;
      const played = MAPS.filter(m => p.times[m.id] || (p.freeOnly && p.freeOnly[m.id] != null)).length;
      const wrs = MAPS.filter(m => p.times[m.id] && p.times[m.id].rank === 1).length;
      const meta = o
        ? `<b style="color:${tierColor(o.tier)}">${esc(o.tier)}</b>` +
          (wrs ? ` · ${wrs} WR` : "") +
          (played < MAPS.length ? ` · ${played}/${MAPS.length} maps` : "")
        : `<b style="color:#00ffc6">Free map board</b> · ${played}/${MAPS.length} maps`;
      return `<a class="pcard" href="#/player/${encodeURIComponent(p.key)}" data-name="${esc(p.name.toLowerCase())}">
        <span class="pcard-rank">${o ? "#" + o.rank : "—"}</span>
        <span class="avatar" style="--c:${avatarColor(p.name)}">${esc(initial(p.name))}</span>
        <span class="pcard-body">
          <span class="pcard-name">${esc(p.name)}</span>
          <span class="pcard-meta">${meta}</span>
        </span>
      </a>`;
    }).join("");

    app.innerHTML = `<div class="wrap">
      ${crumbs([{ label: "Home", href: "#/" }, { label: "Players" }])}
      <div class="page-head">
        <p class="eyebrow">${ranked.length} ranked players${freeOnly.length ? ` · ${freeOnly.length} free-map only` : ""}</p>
        <h1>Players</h1>
        <p class="sub">Every player with an overall standing, ranked by average across the ${MAPS.length} official maps${freeOnly.length ? ", followed by players tracked only on the free map board" : ""}. Open a name for their full profile — per-map times, tiers, gaps and community board results.</p>
      </div>
      <div class="toolbar" style="border:1px solid var(--line);border-radius:12px;margin-bottom:14px">
        <label class="field">
          <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2"/><path d="m16.5 16.5 4 4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
          <input id="player-index-filter" type="search" placeholder="Search players…" autocomplete="off">
        </label>
        <span class="spacer"></span>
        <span class="hint" id="player-index-count">${list.length} players</span>
      </div>
      <div class="player-grid" id="player-grid">${cards || '<p class="empty-row">No ranked players yet.</p>'}</div>
    </div>`;

    const input = document.getElementById("player-index-filter");
    const countEl = document.getElementById("player-index-count");
    const grid = document.getElementById("player-grid");
    input.addEventListener("input", () => {
      const q = input.value.trim().toLowerCase();
      let shown = 0;
      grid.querySelectorAll(".pcard").forEach(card => {
        const hit = !q || card.dataset.name.includes(q);
        card.hidden = !hit;
        if (hit) shown++;
      });
      countEl.textContent = `${shown} player${shown === 1 ? "" : "s"}`;
      grid.classList.toggle("is-empty", shown === 0);
    });
  }

  function viewPlayer(key) {
    const p = players.get(String(key || "").toLowerCase());
    if (!p) return viewNotFound("Player not found", "That player is not on any board yet.");
    const o = p.overall;
    const freeOnly = p.freeOnly || {};
    const timeOf = m => (p.times[m.id] ? p.times[m.id].time : freeOnly[m.id] != null ? freeOnly[m.id] : null);
    const played = MAPS.filter(m => timeOf(m) != null);
    const computedTotal = played.reduce((n, m) => n + timeOf(m), 0);
    const total = o ? o.total : (played.length ? computedTotal : null);
    const avg = o ? o.avg : (played.length ? computedTotal / played.length : null);
    const wrCount = MAPS.filter(m => p.times[m.id] && p.times[m.id].rank === 1).length +
                    CUSTOM.filter(c => p.custom[c.id] && p.custom[c.id].rank === 1).length;
    const gapTotal = p.gap ? p.gap.total : null;
    const channel = (o && o.channel) || p.free && p.free.channel;

    const mapRows = MAPS.map((m, i) => {
      const e = p.times[m.id];
      if (!e) {
        if (freeOnly[m.id] == null) return `<tr><td style="font-weight:600">${esc(m.name)}</td><td class="dim">—</td><td class="dim">—</td><td class="dim">—</td><td>${badge(null)}</td><td></td></tr>`;
        const ftime = freeOnly[m.id];
        const fgap = ftime - m.wr.time;
        const ftier = tierForTime(m, ftime, null, false);
        return `<tr>
          <td><a href="#/map/${m.id}" style="font-weight:600">${esc(m.name)}</a></td>
          <td class="dim" title="Only tracked on the free map board">free</td>
          ${timeCell(m, ftime, null, state.colour)}
          <td class="gap">${fmtGap(fgap)}</td>
          <td class="tier-col">${badge(ftier)}</td>
          <td class="hide-sm"></td>
        </tr>`;
      }
      const tier = tierForTime(m, e.time, e.rank);
      const gap = e.time - m.wr.time;
      const span = (m.tiers.Beginner || m.wr.time) - m.wr.time;
      const ratio = span > 0 ? Math.min(1, Math.max(0, gap / span)) : 0;
      const wrVideo = e.rank === 1 ? ((D.records[0].videos || [])[i] || null) : null;
      return `<tr>
        <td><a href="#/map/${m.id}" style="font-weight:600">${esc(m.name)}</a></td>
        <td class="rank">#${e.rank}</td>
        ${timeCell(m, e.time, e.rank, state.colour, "", wrVideo)}
        <td class="gap ${gap === 0 ? "zero" : ""}">${fmtGap(gap)}</td>
        <td class="tier-col">${badge(tier)}</td>
        <td class="hide-sm" style="min-width:90px"><div class="pbar"><i style="width:${(100 - ratio * 100).toFixed(1)}%;background:${tierColor(tier)}"></i></div></td>
      </tr>`;
    }).join("");

    const customRows = CUSTOM.map(c => {
      const e = p.custom[c.id];
      if (!e) return "";
      const top = c.entries[0];
      return `<tr>
        <td><a href="#/custom/${c.id}" style="font-weight:600">${esc(c.name)}</a></td>
        <td class="rank">#${e.rank}</td>
        ${timeCell(c, e.time, e.rank, state.colour, "", e.video, false)}
        <td class="gap">${fmtGap(e.time - top.time)}</td>
        <td>${badge(tierForTime(c, e.time, e.rank, false))}</td>
      </tr>`;
    }).join("");

    const extraRows = p.extra.map(x => `<div class="kv">
      <span>${esc(x.cat.title)} · ${esc(x.map)}</span>
      <b>${x.kind === "percent" ? x.value + "%" : fmt(x.value)} <span class="dim" style="font-family:var(--font-body)">${x.place}${x.place === 1 ? "st" : x.place === 2 ? "nd" : "rd"}</span></b>
    </div>`).join("");

    const platformKv = Object.values(D.platforms).map(pl => {
      const r = p.platform[pl.id];
      if (!r) return "";
      return `<div class="kv"><span>${esc(pl.name)}</span><b>#${r.rank} · ${fmt(r.total)}</b></div>`;
    }).join("");
    const dlcKv = p.dlc ? ["free", "dlc1", "dlc2", "dlc3"].map(k =>
      `<div class="kv"><span>${esc(PACK_LABEL[k])}</span><b>${fmt(p.dlc[k])}</b></div>`).join("") : "";
    const freeKv = p.free ? `<div class="kv"><span>Free map total</span><b>${fmt(p.free.total)}</b></div>
      <div class="kv"><span>12-map estimate</span><b>${fmt(p.free.estimated)}</b></div>` : "";

    app.innerHTML = `<div class="wrap">
      ${crumbs([{ label: "Home", href: "#/" }, { label: "Players", href: "#/players" }, { label: p.name }])}
      <div class="page-head" style="display:flex;align-items:flex-end;justify-content:space-between;gap:18px;flex-wrap:wrap">
        <div>
          <p class="eyebrow">${o ? `Overall rank #${o.rank}` : p.free ? "Free map board player" : "Community player"}</p>
          <h1 style="display:flex;align-items:center;gap:14px;flex-wrap:wrap">
            <span class="avatar" aria-hidden="true" style="width:46px;height:46px;border-radius:14px;font-size:19px;--c:${avatarColor(p.name)}">${esc(initial(p.name))}</span>
            ${esc(p.name)}
          </h1>
          <div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap;align-items:center">
            ${o ? badge(o.tier) : badge(null)}
            ${!o && p.free ? `<span class="badge sm" style="--bc:rgba(0,255,198,.45);--bb:rgba(0,255,198,.1);--bf:#00ffc6">Free map board only</span>` : ""}
            <span class="badge sm" style="--bc:rgba(74,134,232,.5);--bb:rgba(74,134,232,.12);--bf:#a9c6ff">${played.length}/${MAPS.length} maps</span>
            ${wrCount ? `<span class="badge sm" style="--bc:rgba(208,4,208,.5);--bb:rgba(208,4,208,.12);--bf:#f3b3f3">${wrCount} world record${wrCount === 1 ? "" : "s"}</span>` : ""}
            ${channel ? `<a class="btn btn-ghost" style="padding:5px 10px;font-size:11.5px" href="${esc(channel)}" target="_blank" rel="noopener">YouTube channel ↗</a>` : ""}
          </div>
        </div>
        <div style="text-align:right">
          <p class="dim" style="font-size:10.5px;letter-spacing:.16em;text-transform:uppercase;font-weight:700">${!o && p.free ? "Free map total" : "Total time"}</p>
          <p class="t" style="font-size:30px;font-weight:700">${fmt(total)}</p>
        </div>
      </div>

      <div class="stat-grid" style="margin-bottom:18px">
        <div class="stat" style="--c:#d004d0"><b>${o ? "#" + o.rank : "—"}</b><span>Overall rank</span></div>
        <div class="stat" style="--c:#4a86e8"><b>${fmt(avg)}</b><span>${!o && p.free ? "Free map average" : "Time average"}</span></div>
        <div class="stat" style="--c:#00ffc6"><b>${fmt(total)}</b><span>${!o && p.free ? "Free map total" : "Total time"}</span></div>
        <div class="stat" style="--c:#8dff00"><b>${played.length}/${MAPS.length}</b><span>Maps played</span></div>
        <div class="stat" style="--c:#f2b609"><b>${wrCount}</b><span>World records</span></div>
        <div class="stat" style="--c:#e64f32"><b>${gapTotal != null ? fmtGap(gapTotal) : "—"}</b><span>PB gap total</span></div>
      </div>

      <div class="card">
        <div class="card-head"><h3>Official map times</h3><span class="hint">rank · time · gap to WR · tier</span></div>
        ${tableWrap(`<table class="grid"><thead><tr>
          <th>Map</th><th class="col-rank">Rank</th><th>Time</th><th>Gap</th><th class="tier-col">Rank tier</th><th class="hide-sm">Tier progress</th>
        </tr></thead><tbody>${mapRows}</tbody></table>`)}
        ${legend()}
      </div>

      <div class="two-col" style="margin-top:16px">
        <div class="card">
          <div class="card-head"><h3>Community maps</h3><span class="hint">${Object.keys(p.custom).length} results</span></div>
          ${customRows ? tableWrap(`<table class="grid"><thead><tr><th>Map</th><th class="col-rank">Place</th><th>Time</th><th>Gap</th><th>Rank tier</th></tr></thead><tbody>${customRows}</tbody></table>`) : `<div class="card-body muted" style="font-size:13px">No community map times recorded.</div>`}
        </div>
        <div class="card">
          <div class="card-head"><h3>Extra categories</h3><span class="hint">${p.extra.length} entries</span></div>
          <div class="card-body" style="padding:6px 16px">${extraRows || '<p class="muted" style="font-size:13px;padding:10px 0">No extra category entries.</p>'}</div>
        </div>
      </div>

      ${(platformKv || dlcKv || freeKv) ? `<div class="two-col" style="margin-top:16px">
        ${platformKv ? `<div class="card"><div class="card-head"><h3>Platform standing</h3></div><div class="card-body" style="padding:6px 16px">${platformKv}</div></div>` : ""}
        ${(dlcKv || freeKv) ? `<div class="card"><div class="card-head"><h3>Pack splits</h3></div><div class="card-body" style="padding:6px 16px">${dlcKv}${freeKv}</div></div>` : ""}
      </div>` : ""}
    </div>`;
  }

  /* -------------------------------------------------------------------- info */
  function viewInfo() {
    app.innerHTML = `<div class="wrap">
      ${crumbs([{ label: "Home", href: "#/" }, { label: "Info" }])}
      <div class="page-head">
        <p class="eyebrow">About the board</p>
        <h1>Rules &amp; info</h1>
        <p class="sub">The Official Glide Rankings track video-proven personal bests for Minecraft Glide across every map, console and community release.</p>
      </div>

      <div class="two-col">
        <div class="card"><div class="card-body">
          <h3 style="font-size:16px;margin-bottom:10px">What this is</h3>
          <p class="muted" style="font-size:13.5px">A complete mirror of the community spreadsheet: an overall leaderboard, a board for every official and community map, platform splits, free-map standings, DLC totals, alternate categories and PB-to-WR gaps. Every time is colour-coded against the rank thresholds so you can see at a glance how a run stacks up.</p>
          <p class="muted" style="font-size:13.5px;margin-top:10px">Records are submitted and verified through the community Discord, then added to the spreadsheet this site is generated from. Camera icons mark runs that have video proof attached.</p>
          <p class="muted" style="font-size:13.5px;margin-top:10px">Legacy and experimental tabs from the spreadsheet (old sheets, the top-5 experiment) are not mirrored here — only the live boards are.</p>
        </div></div>
        <div class="card"><div class="card-body">
          <h3 style="font-size:16px;margin-bottom:10px">Proof &amp; eligibility</h3>
          <p class="muted" style="font-size:13.5px">All overall and console records must have video proof, otherwise the record is not credited. Emulators are currently allowed except Switch. Rank times may change by community decision — they are not permanent.</p>
          <p class="muted" style="font-size:13.5px;margin-top:10px">Obvious mistakes or missing times should be reported in the Discord, or through the <a href="#/submit">submission form</a> — nothing is published until an admin checks the proof.</p>
          <p class="muted" style="font-size:13.5px;margin-top:10px">Board staff can edit times and console records directly in the <a href="#/admin">admin panel</a>.</p>
        </div></div>
      </div>

      <section class="section">
        <div class="section-head"><div><p class="eyebrow">Credits</p><h2>Who runs the board</h2></div></div>
        <div class="three-col">
          ${D.meta.credits.map(c => `<div class="card"><div class="card-body">
            <p class="dim" style="font-size:10px;letter-spacing:.18em;text-transform:uppercase;font-weight:700">${esc(c.role)}</p>
            <p style="font-family:var(--font-display);font-size:22px;margin-top:6px">${esc(c.name)}</p>
          </div></div>`).join("")}
        </div>
      </section>

      <section class="section">
        <div class="section-head"><div><p class="eyebrow">Notes</p><h2>From the spreadsheet</h2></div></div>
        <div class="note-list">
          ${D.meta.notes.map((n, i) => `<div class="note"><span class="n">${String(i + 1).padStart(2, "0")}</span><span>${esc(n)}</span></div>`).join("")}
        </div>
      </section>

      <section class="section">
        <div class="section-head"><div><p class="eyebrow">Colour key</p><h2>Rank tiers</h2></div></div>
        <div class="card"><div class="card-body">
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px">
            ${TIERS.map(t => `<div style="display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:10px;background:${rgba(t.color, 0.12)};border:1px solid ${rgba(t.color, 0.35)}">
              <span style="width:10px;height:10px;border-radius:3px;background:${t.color};box-shadow:0 0 12px -1px ${t.color}"></span>
              <span style="font-size:12px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:${mix(t.color, "#ffffff", 0.45)}">${esc(t.name)}</span>
            </div>`).join("")}
          </div>
        </div></div>
      </section>

      <section class="section">
        <div class="card"><div class="card-body" style="display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap;align-items:center">
          <div>
            <h3 style="font-size:15px">Source data</h3>
            <p class="muted" style="font-size:12.5px;margin-top:4px">Generated from the official Google Sheet. Rebuild with <span class="mono">python tools/build_data.py</span>.</p>
          </div>
          <a class="btn btn-ghost" href="${esc(D.meta.source)}" target="_blank" rel="noopener">Open spreadsheet ↗</a>
        </div></div>
      </section>
    </div>`;
  }

  function viewNotFound(title, body) {
    app.innerHTML = `<div class="wrap">
      ${crumbs([{ label: "Home", href: "#/" }, { label: "Not found" }])}
      <div class="page-head">
        <p class="eyebrow">404</p>
        <h1>${esc(title || "Page not found")}</h1>
        <p class="sub">${esc(body || "That board does not exist. Try the maps index or the overall leaderboard.")}</p>
      </div>
      <div style="display:flex;gap:10px;padding-bottom:90px;flex-wrap:wrap">
        <a class="btn btn-primary" href="#/">Overall leaderboard</a>
        <a class="btn btn-ghost" href="#/maps">Browse maps</a>
        <a class="btn btn-ghost" href="#/builder">Build a custom board</a>
      </div>
    </div>`;
  }

  /* ------------------------------------------------------------------ search */
  function searchItem(kind, name, meta, href, tier) {
    const icon = kind === "player"
      ? `<span class="avatar" style="--c:${avatarColor(name)}">${esc(initial(name))}</span>`
      : kind === "map"
        ? `<span class="avatar" style="--c:#4a86e8">M</span>`
        : `<span class="avatar" style="--c:#00ffc6">C</span>`;
    return `<a class="sr-item" href="${href}">${icon}<span>${esc(name)}</span>
      ${tier ? badge(tier) : ""}<span class="meta">${esc(meta)}</span></a>`;
  }

  function renderSearch(query) {
    const q = query.trim().toLowerCase();
    let html = "";
    if (!q) {
      html += `<p class="sr-group">Top players</p>` + PLAYER_LIST.slice(0, 5).map(p =>
        searchItem("player", p.name, p.overall ? `#${p.overall.rank} · ${fmt(p.overall.total)}` : "community",
          `#/player/${encodeURIComponent(p.key)}`, p.overall ? p.overall.tier : null)).join("");
      html += `<p class="sr-group">Official maps</p>` + MAPS.slice(0, 5).map(m =>
        searchItem("map", m.name, fmt(m.wr.time), `#/map/${m.id}`, null)).join("");
      html += `<p class="sr-group">Community maps</p>` + CUSTOM.slice(0, 3).map(c =>
        searchItem("custom", c.name, fmt(c.entries[0] ? c.entries[0].time : null), `#/custom/${c.id}`, null)).join("");
    } else {
      const ps = PLAYER_LIST.filter(p => p.name.toLowerCase().includes(q)).slice(0, 8);
      const ms = MAPS.filter(m => m.name.toLowerCase().includes(q));
      const cs = CUSTOM.filter(c => c.name.toLowerCase().includes(q));
      if (!ps.length && !ms.length && !cs.length) {
        html = `<p class="sr-empty">No results for “${esc(query)}”.</p>`;
      } else {
        if (ps.length) html += `<p class="sr-group">Players</p>` + ps.map(p =>
          searchItem("player", p.name, p.overall ? `#${p.overall.rank} · ${fmt(p.overall.total)}` : "community",
            `#/player/${encodeURIComponent(p.key)}`, p.overall ? p.overall.tier : null)).join("");
        if (ms.length) html += `<p class="sr-group">Official maps</p>` + ms.map(m =>
          searchItem("map", m.name, fmt(m.wr.time), `#/map/${m.id}`, null)).join("");
        if (cs.length) html += `<p class="sr-group">Community maps</p>` + cs.map(c =>
          searchItem("custom", c.name, fmt(c.entries[0] ? c.entries[0].time : null), `#/custom/${c.id}`, null)).join("");
      }
    }
    searchResults.innerHTML = html;
    const first = searchResults.querySelector(".sr-item");
    if (first) first.classList.add("sel");
  }

  function openSearch() {
    searchModal.hidden = false;
    searchInput.value = "";
    renderSearch("");
    document.body.style.overflow = "hidden";
    setTimeout(() => searchInput.focus(), 20);
  }
  function closeSearch() {
    searchModal.hidden = true;
    document.body.style.overflow = "";
  }
  function moveSearch(delta) {
    const items = [...searchResults.querySelectorAll(".sr-item")];
    if (!items.length) return;
    let i = items.findIndex(el => el.classList.contains("sel"));
    if (i < 0) i = 0;
    items[i].classList.remove("sel");
    i = (i + delta + items.length) % items.length;
    items[i].classList.add("sel");
    items[i].scrollIntoView({ block: "nearest" });
  }

  /* ------------------------------------------------------------------ router */
  const NAV_ITEMS = [
    ["", "Overall"], ["players", "Players"], ["maps", "Maps"], ["custom", "Custom"], ["ranks", "Ranks"],
    ["builder", "Builder"], ["platforms", "Platforms"], ["extra", "Extras"], ["info", "Info"],
  ];

  function parseHash() {
    const raw = location.hash.replace(/^#/, "") || "/";
    const [path, query] = raw.split("?");
    return {
      segments: path.split("/").filter(Boolean),
      params: new URLSearchParams(query || ""),
    };
  }

  function router() {
    const { segments, params } = parseHash();
    const root = segments[0] || "";
    const activeRoot = root === "map" ? "maps" : root === "platform" ? "platforms" : root === "player" ? "" : root;
    nav.querySelectorAll("a[data-route]").forEach(a => {
      a.classList.toggle("active", a.dataset.route === activeRoot);
    });
    nav.classList.remove("open");
    menuBtn.setAttribute("aria-expanded", "false");
    window.scrollTo({ top: 0, behavior: "auto" });

    let title = "Official Glide Rankings";
    switch (root) {
      case "": viewHome(); break;
      case "maps": viewMaps(); title = "Maps · Glide Rankings"; break;
      case "map": {
        const m = MAP_BY_ID[segments[1]];
        viewMap(segments[1]);
        title = `${m ? m.name : "Map"} · Glide Rankings`;
        break;
      }
      case "custom":
        if (segments[1]) {
          const c = CUSTOM_BY_ID[segments[1]];
          viewCustomMap(segments[1]);
          title = `${c ? c.name : "Custom map"} · Glide Rankings`;
        } else {
          viewCustom();
          title = "Custom maps · Glide Rankings";
        }
        break;
      case "players": viewPlayers(); title = "Players · Glide Rankings"; break;
      case "ranks": viewRanks(); title = "Ranks · Glide Rankings"; break;
      case "platforms": viewPlatforms(segments[1]); title = "Platform records · Glide Rankings"; break;
      case "platform": viewPlatforms(segments[1]); title = "Platform records · Glide Rankings"; break;
      case "free": viewFree(); title = "Free maps · Glide Rankings"; break;
      case "dlc": viewDlc(); title = "DLC splits · Glide Rankings"; break;
      case "extra": viewExtra(); title = "Extra categories · Glide Rankings"; break;
      case "gaps": viewGaps(); title = "PB gaps · Glide Rankings"; break;
      case "builder": viewBuilder(params); title = "Board builder · Glide Rankings"; break;
      case "submit": viewSubmit(); title = "Submit a time · Glide Rankings"; break;
      case "admin": viewAdmin(); title = "Admin · Glide Rankings"; break;
      case "player": {
        const p = players.get(decodeURIComponent(segments[1] || "").toLowerCase());
        viewPlayer(decodeURIComponent(segments[1] || ""));
        title = `${p ? p.name : "Player"} · Glide Rankings`;
        break;
      }
      case "info": viewInfo(); title = "Rules & info · Glide Rankings"; break;
      default: viewNotFound(); title = "Not found · Glide Rankings";
    }
    document.title = title;
  }

  /* -------------------------------------------------------------------- init */
  nav.innerHTML = NAV_ITEMS.map(([route, label]) =>
    `<a href="#/${route}" data-route="${route}">${esc(label)}</a>`).join("");

  menuBtn.addEventListener("click", () => {
    const open = nav.classList.toggle("open");
    menuBtn.setAttribute("aria-expanded", String(open));
  });

  document.getElementById("search-open").addEventListener("click", openSearch);
  document.querySelectorAll("[data-close-search]").forEach(el => el.addEventListener("click", closeSearch));
  searchInput.addEventListener("input", e => renderSearch(e.target.value));
  searchInput.addEventListener("keydown", e => {
    if (e.key === "Escape") closeSearch();
    else if (e.key === "ArrowDown") { e.preventDefault(); moveSearch(1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); moveSearch(-1); }
    else if (e.key === "Enter") {
      const sel = searchResults.querySelector(".sr-item.sel") || searchResults.querySelector(".sr-item");
      if (sel) { e.preventDefault(); sel.click(); }
    }
  });
  searchResults.addEventListener("click", e => {
    if (e.target.closest(".sr-item")) closeSearch();
  });
  document.addEventListener("keydown", e => {
    const tag = (e.target.tagName || "").toLowerCase();
    const typing = tag === "input" || tag === "textarea" || tag === "select" || e.target.isContentEditable;
    if (e.key === "Escape" && !searchModal.hidden) closeSearch();
    if (e.key === "/" && !typing && searchModal.hidden) {
      e.preventDefault();
      openSearch();
    }
  });

  const sheetLink = document.getElementById("sheet-link");
  if (sheetLink) sheetLink.href = D.meta.source;

  window.addEventListener("hashchange", router);
  router();

  /* ---------------------------------------------------------- guest reports */
  function readSuggestions() {
    try { return JSON.parse(localStorage.getItem(SUGGEST_KEY) || "[]"); } catch (e) { return []; }
  }

  function writeSuggestions(list) {
    try { localStorage.setItem(SUGGEST_KEY, JSON.stringify(list.slice(0, 40))); } catch (e) { /* private mode */ }
  }

  function suggestionText(d) {
    return [
      `Player: ${d.player}`,
      `Map: ${d.map}`,
      `Time: ${d.time}`,
      d.proof ? `Proof: ${d.proof}` : "",
      d.note ? `Note: ${d.note}` : "",
      d.who ? `Submitted by: ${d.who}` : "",
    ].filter(Boolean).join("\n");
  }

  function suggestionStore(d) {
    const list = readSuggestions();
    list.unshift({ ...d, at: new Date().toISOString().slice(0, 16).replace("T", " ") });
    writeSuggestions(list);
  }

  function viewSubmit() {
    const mapOptions = MAPS.map(m => `<option value="${esc(m.name)}">${esc(m.name)}</option>`).join("") +
      CUSTOM.map(c => `<option value="${esc(c.name)} (community)">${esc(c.name)} (community)</option>`).join("");
    const pending = readSuggestions();

    app.innerHTML = `<div class="wrap">
      ${crumbs([{ label: "Home", href: "#/" }, { label: "Submit a time" }])}
      <div class="page-head">
        <p class="eyebrow">Corrections</p>
        <h1>Submit a time</h1>
        <p class="sub">Send a corrected or missing time to the board admins. Nothing is published automatically — every submission is checked against video proof first.</p>
      </div>
      <div class="two-col">
        <div class="card"><div class="card-body">
          <div class="form-grid">
            <div><label class="form-label" for="sub-player">Player</label>
              <input class="input" id="sub-player" list="sub-players" placeholder="Exact name on the board" autocomplete="off"></div>
            <div><label class="form-label" for="sub-map">Map</label>
              <select class="select" id="sub-map" style="width:100%">${mapOptions}</select></div>
            <div><label class="form-label" for="sub-time">Time</label>
              <input class="input" id="sub-time" placeholder="1:07.748 or 55.700" autocomplete="off"></div>
            <div><label class="form-label" for="sub-name">Your name (optional)</label>
              <input class="input" id="sub-name" placeholder="So admins can reply" autocomplete="off"></div>
            <div class="full"><label class="form-label" for="sub-proof">Video proof</label>
              <input class="input" id="sub-proof" placeholder="https://youtube.com/..." autocomplete="off"></div>
            <div class="full"><label class="form-label" for="sub-note">Note (optional)</label>
              <input class="input" id="sub-note" placeholder="Platform, date, anything the admin should know" autocomplete="off"></div>
          </div>
          <datalist id="sub-players">${[...players.values()].map(p => `<option value="${esc(p.name)}"></option>`).join("")}</datalist>
          <div style="margin-top:14px;display:flex;gap:8px;flex-wrap:wrap">
            <button class="btn btn-primary" id="sub-send" type="button">Open review ticket</button>
            <button class="btn btn-ghost" id="sub-copy" type="button">Copy as text</button>
          </div>
          <p class="status" id="sub-status"></p>
        </div></div>
        <div class="card"><div class="card-body">
          <h3 style="font-size:16px;margin-bottom:10px">How it works</h3>
          <div class="note-box">This site is static, so there is no server to hold submissions. A review ticket lands in the repo tracker where admins can act on it, and a copy stays on this device so you can resend it later.</div>
          <ol class="muted" style="font-size:13px;margin-top:12px;padding-left:18px;line-height:1.7">
            <li>Fill the form, then press <strong>Open review ticket</strong> (needs a GitHub account) or <strong>Copy as text</strong> to paste it in Discord.</li>
            <li>An admin checks the run has video proof.</li>
            <li>The time goes live on the next rebuild.</li>
          </ol>
          <h3 style="font-size:16px;margin:18px 0 10px">Saved on this device</h3>
          <div class="pending" id="sub-pending">${pending.length ? pending.map(d => `<div class="pd"><b>${esc(d.player)} · ${esc(d.map)} · ${esc(d.time)}</b><br>${esc(d.at)}</div>`).join("") : `<div class="pd">Nothing saved yet.</div>`}</div>
          ${pending.length ? `<button class="btn-link" id="sub-clear" type="button" style="margin-top:10px">Clear saved list</button>` : ""}
        </div></div>
      </div>
    </div>`;

    const val = el => (document.getElementById(el).value || "").trim();
    const draft = () => ({ player: val("sub-player"), map: val("sub-map"), time: val("sub-time"),
                           proof: val("sub-proof"), note: val("sub-note"), who: val("sub-name") });
    const status = document.getElementById("sub-status");

    document.getElementById("sub-send").addEventListener("click", () => {
      const d = draft();
      if (!d.player || !d.time) {
        status.className = "status err";
        status.textContent = "Player and time are required.";
        return;
      }
      suggestionStore(d);
      const url = `https://github.com/${REPO}/issues/new?title=${encodeURIComponent(`Time update: ${d.player} — ${d.map} ${d.time}`)}` +
        `&body=${encodeURIComponent(suggestionText(d))}&labels=time-update`;
      window.open(url, "_blank", "noopener");
      status.className = "status ok";
      status.textContent = "Ticket opened in a new tab — press Submit there to file it. A copy is saved on this device.";
    });

    document.getElementById("sub-copy").addEventListener("click", async () => {
      const d = draft();
      if (!d.player || !d.time) {
        status.className = "status err";
        status.textContent = "Player and time are required.";
        return;
      }
      try {
        await navigator.clipboard.writeText(`**Time update**\n\n${suggestionText(d)}`);
        suggestionStore(d);
        status.className = "status ok";
        status.textContent = "Copied — paste it in the Discord or wherever admins collect corrections.";
      } catch (e) {
        status.className = "status err";
        status.textContent = "Clipboard blocked by the browser — select the text and copy manually.";
      }
    });

    const clear = document.getElementById("sub-clear");
    if (clear) clear.addEventListener("click", () => { writeSuggestions([]); viewSubmit(); });
  }

  /* ------------------------------------------------------------ admin panel */
  function b64utf8(text) {
    const bytes = new TextEncoder().encode(text);
    let bin = "";
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }

  async function githubPut(path, text, token) {
    const api = `https://api.github.com/repos/${REPO}/contents/${path}`;
    const headers = { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "Content-Type": "application/json" };
    const current = await fetch(`${api}?ref=${REPO_BRANCH}`, { headers });
    let sha = null;
    if (current.ok) sha = (await current.json()).sha;
    else if (current.status !== 404) throw new Error(`${path}: cannot read current file (${current.status})`);
    const body = { message: `Update ${path} from the admin panel`, content: b64utf8(text), branch: REPO_BRANCH };
    if (sha) body.sha = sha;
    const res = await fetch(api, { method: "PUT", headers, body: JSON.stringify(body) });
    if (!res.ok) {
      const info = await res.json().catch(() => ({}));
      throw new Error(`${path}: ${res.status} ${info.message || ""}`);
    }
  }

  function viewAdmin() {
    if (sessionStorage.getItem(ADMIN_KEY) !== "1") {
      app.innerHTML = `<div class="wrap">
        ${crumbs([{ label: "Home", href: "#/" }, { label: "Admin" }])}
        <div class="page-head">
          <p class="eyebrow">Staff only</p>
          <h1>Admin panel</h1>
          <p class="sub">Enter the admin PIN to edit time corrections and console records.</p>
        </div>
        <div class="card" style="max-width:460px"><div class="card-body">
          <label class="form-label" for="pin">PIN</label>
          <div class="pin-row">
            <input class="input" id="pin" type="password" inputmode="numeric" maxlength="8" autocomplete="off" aria-label="Admin PIN">
            <button class="btn btn-primary" id="pin-go" type="button">Unlock</button>
          </div>
          <p class="status" id="pin-status"></p>
          <div class="note-box" style="margin-top:14px">The PIN only hides this panel — it runs in your browser, so it is not real security. Publishing still needs a GitHub token with write access to this repo, and that token stays on this device.</div>
        </div></div>
      </div>`;
      const go = () => {
        const pin = document.getElementById("pin").value.trim();
        const el = document.getElementById("pin-status");
        if (pin === ADMIN_PIN) {
          sessionStorage.setItem(ADMIN_KEY, "1");
          viewAdmin();
        } else {
          el.className = "status err";
          el.textContent = "Wrong PIN.";
        }
      };
      document.getElementById("pin-go").addEventListener("click", go);
      document.getElementById("pin").addEventListener("keydown", e => { if (e.key === "Enter") go(); });
      return;
    }

    const files = D.files || {};
    app.innerHTML = `<div class="wrap">
      ${crumbs([{ label: "Home", href: "#/" }, { label: "Admin" }])}
      <div class="page-head">
        <p class="eyebrow">Staff only</p>
        <h1>Admin panel</h1>
        <p class="sub">Edit the correction files, then publish. The commit triggers a rebuild that regenerates the site data, so the change appears without any local tooling.</p>
      </div>

      <div class="card">
        <div class="card-head"><h3>Player time corrections</h3><span class="hint">tools/time_overrides.json</span></div>
        <div class="card-body">
          <p class="muted" style="font-size:12.5px;margin-bottom:10px">Shape: <code>{"Player name": {"Map": "1:07.748"}}</code>. Maps: ${MAPS.map(m => esc(m.name)).join(", ")}. These beat the spreadsheet, and every total, rank, tier, PB gap and DLC split is recomputed.</p>
          <textarea class="textarea" id="ed-overrides" spellcheck="false">${esc(files.time_overrides || "{}")}</textarea>
          <button class="btn-link" id="ed-reset" type="button" style="margin-top:8px">Reset to deployed version</button>
        </div>
      </div>

      <div class="card" style="margin-top:14px">
        <div class="card-head"><h3>Console times &amp; records</h3><span class="hint">tools/platform_times.json</span></div>
        <div class="card-body">
          <p class="muted" style="font-size:12.5px;margin-bottom:10px">Shape: <code>{"records": {"xbox": {"Temple": "1:07.748"}}, "boards": {"xbox": {"Player": {"Cavern": "0:55.501"}}}}</code>. Platforms: xbox, ps4, wiiu, cemu. This is what makes the console boards real instead of overall PBs.</p>
          <textarea class="textarea" id="ed-platform" spellcheck="false">${esc(files.platform_times || "{}")}</textarea>
        </div>
      </div>

      <div class="card" style="margin-top:14px">
        <div class="card-head"><h3>Publish</h3><span class="hint">${esc(REPO)} · ${esc(REPO_BRANCH)}</span></div>
        <div class="card-body">
          <label class="form-label" for="gh-token">GitHub token (Contents: read and write)</label>
          <div class="pin-row" style="max-width:100%">
            <input class="input" id="gh-token" type="password" autocomplete="off" placeholder="github_pat_..." style="letter-spacing:0">
            <button class="btn btn-primary" id="pub-go" type="button">Publish</button>
            <button class="btn btn-ghost" id="pub-forget" type="button">Forget</button>
          </div>
          <p class="status" id="pub-status"></p>
          <p class="muted" style="font-size:12px;margin-top:10px">A fine-grained token limited to this repo with <strong>Contents: read and write</strong> is enough. It is stored in this browser only and never committed.</p>
          <div style="margin-top:12px;display:flex;gap:14px;flex-wrap:wrap">
            <a class="btn-link" href="https://github.com/${REPO}/actions" target="_blank" rel="noopener">Watch rebuilds ↗</a>
            <a class="btn-link" href="#/platform/xbox">Check console board</a>
            <button class="btn-link" id="admin-lock" type="button">Lock panel</button>
          </div>
        </div>
      </div>
    </div>`;

    const tokenInput = document.getElementById("gh-token");
    tokenInput.value = localStorage.getItem("glide.gh") || "";
    const status = document.getElementById("pub-status");

    document.getElementById("ed-reset").addEventListener("click", () => viewAdmin());
    document.getElementById("admin-lock").addEventListener("click", () => {
      sessionStorage.removeItem(ADMIN_KEY);
      viewAdmin();
    });

    document.getElementById("pub-forget").addEventListener("click", () => {
      localStorage.removeItem("glide.gh");
      tokenInput.value = "";
      status.className = "status ok";
      status.textContent = "Token forgotten on this device.";
    });

    document.getElementById("pub-go").addEventListener("click", async () => {
      const token = tokenInput.value.trim();
      if (!token) {
        status.className = "status err";
        status.textContent = "Paste a GitHub token first.";
        return;
      }
      const edits = [
        ["tools/time_overrides.json", document.getElementById("ed-overrides").value],
        ["tools/platform_times.json", document.getElementById("ed-platform").value],
      ];
      for (const [path, text] of edits) {
        try { JSON.parse(text); } catch (e) {
          status.className = "status err";
          status.textContent = `${path} is not valid JSON: ${e.message}`;
          return;
        }
      }
      localStorage.setItem("glide.gh", token);
      status.className = "status";
      status.textContent = "Publishing…";
      try {
        for (const [path, text] of edits) await githubPut(path, text, token);
        status.className = "status ok";
        status.textContent = "Committed. The rebuild workflow regenerates data.js and the site updates in about a minute.";
      } catch (e) {
        status.className = "status err";
        status.textContent = `Publish failed — ${e.message}`;
      }
    });
  }

})();
