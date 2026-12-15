#!/usr/bin/env node
/*
 * Static generation: one page per matchup (/vs/<a>-vs-<b>/), rankings, info pages, sitemap, robots.
 * Uses the same physics module as the browser, so published numbers always match the live simulator.
 * public/index.html (the arcade) is the template for the homepage, /vs/ and question pages.
 *
 *   node scripts/build.mjs            (SITE_URL=https://example.com/ adds canonical tags + sitemap)
 */
import { readFile, writeFile, mkdir, rm, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUB = path.join(ROOT, 'public');
const SRC = path.join(ROOT, 'src', 'pages');
const js = (f) => pathToFileURL(path.join(PUB, 'assets', 'js', f)).href;
const { ROSTER, byId } = await import(js('data.js'));
const { GAMES, hash } = await import(js('clash.js'));
const PLAYABLE = new Set(GAMES.map((g) => g.id)); // the tests the arcade can show
const P = { ...(await import(js('physics.js'))), ...(await import(js('explain.js'))) };

let SITE_URL = (process.env.SITE_URL || '').trim();
if (SITE_URL && !SITE_URL.endsWith('/')) SITE_URL += '/';
const HTTPS = /^https:\/\//.test(SITE_URL);
if (!HTTPS) console.warn(`[build] SITE_URL '${SITE_URL}' is not https: canonical tags, og:url and sitemap.xml are skipped.`);
const BASE_PATH = HTTPS ? new URL(SITE_URL).pathname : '/';
const TODAY = new Date().toISOString().slice(0, 10);

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const abs = (p) => (HTTPS ? new URL(p, SITE_URL).href : null);

const template = await readFile(path.join(PUB, 'index.html'), 'utf8');
const between = (s, tag) => { const a = s.indexOf(`<!--${tag}-->`), b = s.indexOf(`<!--/${tag}-->`); if (a < 0 || b < 0) throw new Error('marker ' + tag); return [a, b + `<!--/${tag}-->`.length]; };
function replaceBlock(s, tag, html) { const [a, b] = between(s, tag); return s.slice(0, a) + html + s.slice(b); }
/** Rewrite relative URLs for a page `depth` folders below the root. */
function rebase(html, depth) {
  if (!depth) return html;
  const pre = '../'.repeat(depth);
  return html.replace(/\b(href|src|content)="(?!https?:|#|mailto:|data:|\/|width=|default-src|strict-|summary|website|#0d0f24|1200|630|ca-pub)([^"]*)"/g, (m, attr, url) => {
    if (attr === 'content' && !/^assets\//.test(url)) return m;
    return `${attr}="${pre}${url === './' ? '' : url}"`;
  }).replace(/href="\.\.\/((?:\.\.\/)*)"/g, (m) => m);
}
function headMeta({ title, desc, urlPath, image }) {
  const canon = abs(urlPath);
  return [
    `<title>${esc(title)}</title>`,
    `<meta name="description" content="${esc(desc)}">`,
    `<meta property="og:title" content="${esc(title)}">`,
    `<meta property="og:description" content="${esc(desc)}">`,
    canon ? `<link rel="canonical" href="${canon}">\n<meta property="og:url" content="${canon}">` : '',
    image && HTTPS ? `<meta property="og:image" content="${abs(image)}">` : ''
  ].filter(Boolean).join('\n');
}
function withAbsoluteOg(html) {
  if (!HTTPS) return html;
  // any depth: /vs/ pages have been rebased to ../../assets/… by now
  return html.replace(/<meta (property="og:image"|name="twitter:image") content="(?:\.\.\/)*assets\/img\/og\.jpg">/g, (m, k) => `<meta ${k} content="${abs('assets/img/og.jpg')}">`);
}

// ------------------------------------------------------------------ generic page shell (info pages, rankings)
const headStart = template.slice(0, template.indexOf('<!--META-->'));
const headerHtml = template.slice(template.indexOf('<header class="site-header">'), template.indexOf('</header>') + 9);
const footerHtml = template.slice(template.indexOf('<footer class="site-footer">'), template.indexOf('</footer>') + 9);
function shell({ title, desc, urlPath, body, depth = 0, noindex = false, abs404 = false }) {
  let head = headStart
    .replace(/<link rel="modulepreload"[^>]*>\n/g, '');
  let html = `${head}${headMeta({ title, desc, urlPath })}
<meta property="og:type" content="website">
<meta property="og:image" content="assets/img/og.jpg">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#fffdf7">
<!-- <meta name="google-adsense-account" content="ca-pub-XXXXXXXXXXXXXXXX"> -->
<link rel="icon" href="favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="assets/css/arcade.css">
<script src="assets/js/config.js" defer></script>
<script src="assets/js/monetize.js" defer></script>
${noindex ? '<meta name="robots" content="noindex">' : ''}
</head>
<body>
${headerHtml}
<main>
${body}
</main>
${footerHtml}
</body>
</html>
`;
  html = withAbsoluteOg(html);
  if (abs404) return html.replace(/\b(href|src)="(?!https?:|#|mailto:|data:|\/)([^"]*)"/g, (m, a, u) => `${a}="${BASE_PATH}${u === './' ? '' : u}"`);
  return rebase(html, depth);
}

// ------------------------------------------------------------------ matchup pages
const pairs = [];
for (let i = 0; i < ROSTER.length; i++) for (let j = i + 1; j < ROSTER.length; j++) {
  const [a, b] = [ROSTER[i], ROSTER[j]].sort((x, y) => (x.id < y.id ? -1 : 1));
  pairs.push([a, b]);
}
const slugOf = (a, b) => (a.id < b.id ? `${a.id}-vs-${b.id}` : `${b.id}-vs-${a.id}`);
const nm = (e) => e.short;

function matchupData(a, b) {
  const A = { e: a, n: 1 }, B = { e: b, n: 1 };
  const rows = P.TESTS.map((t) => {
    const r = P.resolve(t.id, A, B);
    const ex = P.explain(r);
    const tpA = P.tippingPoint(t.id, a, b, 1), tpB = P.tippingPoint(t.id, b, a, 1);
    return { t, r, ex, tpA, tpB, sA: P.tippingSentence(t.id, a, b, 1, tpA), sB: P.tippingSentence(t.id, b, a, 1, tpB) };
  });
  const winsA = rows.filter((x) => x.r.winner === 'A').length, winsB = rows.filter((x) => x.r.winner === 'B').length;
  return { rows, winsA, winsB };
}
/** A test's name in a table, linked to the arcade when it can be watched there. */
// after a # and not a ?: to Google every ?a=… is another page, and there were 5,600 of them, all duplicates
const playQuery = (t, a, na, b) => `#a=${a}&amp;na=${na}&amp;b=${b}&amp;nb=1${t === 'brawl' ? '' : `&amp;t=${t}`}`;
const playLink = (t, a, na, b) => (PLAYABLE.has(t.id) ? `<a href="${playQuery(t.id, a, na, b)}">${t.emoji} ${esc(t.name)}</a>` : `${t.emoji} ${esc(t.name)}`);
const tpCell = (tp) => (tp.n ? P.fmtInt(tp.n) : tp.reason === 'dq' ? 'Can’t compete' : tp.reason === 'space' ? 'Impossible (no room)' : tp.reason === 'solo' ? 'Never (a crowd is no faster)' : 'Never');
const NT = P.TESTS.length;

function vsPage(a, b) {
  const slug = slugOf(a, b);
  const d = matchupData(a, b);
  const overall = d.winsA > d.winsB ? a : d.winsB > d.winsA ? b : null;
  const tug = d.rows.find((x) => x.t.id === 'tug');
  const hook = tug.tpA.n && tug.tpA.n > 1 ? `It takes ${P.fmtInt(tug.tpA.n)} ${a.plural.toLowerCase()} to out-pull one ${nm(b).toLowerCase()}` :
    tug.tpB.n && tug.tpB.n > 1 ? `It takes ${P.fmtInt(tug.tpB.n)} ${b.plural.toLowerCase()} to out-pull one ${nm(a).toLowerCase()}` : '';
  const summary = overall ? `One-on-one, the ${nm(overall)} wins ${Math.max(d.winsA, d.winsB)} of ${NT} tests.` : `One-on-one, they split the ${NT} tests ${d.winsA}–${d.winsB}.`;
  const title = `${nm(a)} vs ${nm(b)}: Who Would Win? | ClashLabs`;
  const desc = `${nm(a)} vs ${nm(b)} in a fight, tug of war, sumo, arm wrestling, lifting, a truck pull, a head-on charge, a 100 m sprint, a giant seesaw and a wall run. ${summary} ${hook ? hook + '.' : ''}`.trim().slice(0, 300);
  const urlPath = `vs/${slug}/`;
  const hero = `<section class="hero">
  <p class="kicker"><a href="./">ClashLabs</a> › Matchups</p>
  <h1>${esc(a.name)} vs ${esc(b.name)}: <span class="hl">who would win?</span></h1>
  <p class="lede"><b>${esc(summary)}</b> ${hook ? esc(hook) + '. ' : ''}Place your bet below and watch them fight it out.</p>
</section>`;
  const rowsHtml = d.rows.map((x) => {
    const w = x.r.winner === 'A' ? a : x.r.winner === 'B' ? b : null;
    const wtxt = w ? nm(w) : x.r.winner === 'draw' ? 'Draw' : 'No contest';
    return `<tr><th scope="row">${playLink(x.t, a.id, 1, b.id)}</th><td class="w-${x.r.winner}">${esc(wtxt)}</td><td>${esc(x.ex.verdict)}</td><td>${esc(tpCell(x.tpA))}</td><td>${esc(tpCell(x.tpB))}</td></tr>`;
  }).join('\n');
  const stat = (label, f) => `<tr><th scope="row">${label}</th><td>${f(a)}</td><td>${f(b)}</td></tr>`;
  const related = (e, other) => ROSTER.filter((x) => x.id !== e.id && x.id !== other.id).sort((x, y) => (popularity(y) - popularity(x)) || (x.id < y.id ? -1 : 1)).slice(0, 8)
    .map((x) => `<li><a href="../${slugOf(e, x)}/">${esc(nm(e))} vs ${esc(nm(x))}</a></li>`).join('');
  const faq = [
    [`Who would win, a ${nm(a).toLowerCase()} or a ${nm(b).toLowerCase()}?`, `${summary} ${d.rows.map((x) => `${x.t.name}: ${x.r.winner === 'A' ? nm(a) : x.r.winner === 'B' ? nm(b) : x.r.winner === 'draw' ? 'draw' : 'no contest'}`).join('; ')}.`],
    [`How many ${a.plural.toLowerCase()} would it take to beat one ${nm(b).toLowerCase()}?`, d.rows.map((x) => x.sA).join(' ')],
    [`How many ${b.plural.toLowerCase()} would it take to beat one ${nm(a).toLowerCase()}?`, d.rows.map((x) => x.sB).join(' ')]
  ];
  const content = `<section class="content">
  <h2>${esc(nm(a))} vs ${esc(nm(b))}: all ${NT} tests, one-on-one</h2>
  <div class="table-scroll"><table class="vs-table">
    <thead><tr><th scope="col">Test</th><th scope="col">Winner</th><th scope="col">Why</th><th scope="col">${esc(a.plural)} needed to beat 1 ${esc(nm(b))}</th><th scope="col">${esc(b.plural)} needed to beat 1 ${esc(nm(a))}</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table></div>
  <h2>Tale of the tape</h2>
  <div class="table-scroll"><table class="vs-table">
    <thead><tr><th scope="col"></th><th scope="col">${esc(a.name)}</th><th scope="col">${esc(b.name)}</th></tr></thead>
    <tbody>
      ${stat('Body mass', (e) => `${P.fmtMass(e.mass)} (${P.fmtLb(e.mass)})`)}
      ${stat('Height', (e) => `${e.h >= 0.1 ? e.h.toFixed(2) + ' m' : (e.h * 1000).toFixed(0) + ' mm'}`)}
      ${stat('Top speed', (e) => `${Math.round(e.spd * 3.6)} km/h`)}
      ${stat('Ground grip', (e) => `${e.mu}× body weight`)}
      ${stat('Max pull (muscle)', (e) => `${e.pull}× body weight`)}
      ${stat('Arm wrestling', (e) => (P.armDQ(e) ? 'Disqualified' : P.fmtForce(e.armF)))}
      ${stat('Teamwork', (e) => `${Math.round(e.team * 100)} / 100`)}
    </tbody>
  </table></div>
  <div class="facts"><p class="fact"><b>${esc(a.name)}</b>${esc(a.fact)}</p><p class="fact"><b>${esc(b.name)}</b>${esc(b.fact)}</p></div>
  <h2>Frequently asked</h2>
  <div class="faq">${faq.map(([q, ans]) => `<details><summary>${esc(q)}</summary><p>${esc(ans)}</p></details>`).join('')}</div>
  ${questionFor(a, b) ? `<p><a class="more" href="../../${questionFor(a, b).slug}/">${esc(qTitle(questionFor(a, b)))} →</a></p>` : ''}
  <h2>More matchups</h2>
  <ul class="popular">${related(a, b)}${related(b, a)}</ul>
  <p><a class="more" href="../../rankings/">Strength rankings for all ${ROSTER.length} contestants →</a> · <a class="more" href="../../methodology.html">How the physics works →</a></p>
</section>`;
  const jsonld = `<script type="application/ld+json">${JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'ClashLabs', ...(HTTPS ? { item: SITE_URL } : {}) },
        { '@type': 'ListItem', position: 2, name: `${nm(a)} vs ${nm(b)}`, ...(HTTPS ? { item: abs(urlPath) } : {}) }] },
      { '@type': 'FAQPage', mainEntity: faq.map(([q, ans]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: ans } })) }
    ]
  }).replace(/</g, '\\u003c')}</script>`;
  let html = template;
  html = replaceBlock(html, 'META', headMeta({ title, desc, urlPath }));
  html = replaceBlock(html, 'HERO', hero);
  html = replaceBlock(html, 'CONTENT', content.replace(/href="\.\.\/\.\.\//g, 'href="__ROOT__').replace(/href="\.\.\/(?!\.)/g, 'href="__VS__'));
  html = replaceBlock(html, 'JSONLD', jsonld);
  html = html.replace('<body data-preset="">', `<body data-preset="a=${a.id}&amp;na=1&amp;b=${b.id}&amp;nb=1">`);
  html = withAbsoluteOg(rebase(html, 2));
  html = html.split('href="../../__ROOT__').join('href="../../').split('href="../../__VS__').join('href="../');
  return { slug, html, urlPath };
}
// ------------------------------------------------------------------ question pages (/how-many-men-to-beat-a-gorilla/)
// One per question people type into search ("how many men to beat a gorilla", "how many chickens to beat a lion"),
// answered from the model: the brawl's tipping point first, then every other test.
const NOUN = { gorilla: 'gorilla', chimp: 'chimp', grizzly: 'grizzly bear', polarbear: 'polar bear', lion: 'lion', tiger: 'tiger', hippo: 'hippo', elephant: 'elephant', trex: 'T. rex', kangaroo: 'kangaroo', man: 'man', mma: 'MMA fighter', bull: 'bull', rhino: 'rhino', wolf: 'wolf', dog: 'dog', croc: 'crocodile', jaguar: 'jaguar', mammoth: 'woolly mammoth', leopard: 'leopard', cassowary: 'cassowary' };
const QUESTIONS = [
  ['man', 'gorilla'], ['man', 'chimp'], ['man', 'grizzly'], ['man', 'polarbear'], ['man', 'lion'], ['man', 'tiger'], ['man', 'hippo'], ['man', 'elephant'], ['man', 'trex'], ['man', 'kangaroo'],
  ['chicken', 'man'], ['chicken', 'wolf'], ['chicken', 'lion'], ['chicken', 'elephant'], ['chicken', 'trex'],
  ['ant', 'man', 'human'], ['ant', 'elephant'], ['kid', 'man'], ['cat', 'dog'], ['dog', 'grizzly', 'bear'],
  // trending in Dec 2026: animal swarms vs a giant ("20 tigers vs an elephant"), "how many kids to beat a fighter", historical warriors
  ['tiger', 'elephant'], ['lion', 'elephant'], ['kid', 'mma'], ['man', 'mma'], ['knight', 'gorilla'],
  // the trending animals added in Dec 2026 (Google autocomplete: "how many honey badgers to kill a lion", "… a grizzly bear",
  // "how many humans to beat a crocodile")
  ['honeybadger', 'lion'], ['honeybadger', 'grizzly'], ['man', 'croc'], ['man', 'jaguar'], ['man', 'mammoth'],
  // Dec 11: 'shoebill vs cassowary' tops 'who would win shoebill'; 'cassowary vs human', 'leopard vs man', 'leopard vs gorilla'
  ['man', 'leopard'], ['man', 'cassowary']
].map(([a, b, noun]) => {
  const n = noun || NOUN[b] || low(byId[b].short), an = /^([aeiou]|MMA)/i.test(n) ? 'an' : 'a';
  const ap = { cat: 'cats', honeybadger: 'honey badgers' }[a] || low(byId[a].plural);
  return { a: byId[a], b: byId[b], n, an, ap, slug: `how-many-${ap.replace(/ /g, '-')}-to-beat-${an}-${n.toLowerCase().replace(/[^a-z]+/g, '-').replace(/-$/, '')}` };
});
function low(s) { return s.replace(/^[A-Z](?![A-Z.])/, (c) => c.toLowerCase()); }
const questionFor = (a, b) => QUESTIONS.find((q) => (q.a === a && q.b === b) || (q.a === b && q.b === a));
const qTitle = (q) => `How many ${q.ap} to beat ${q.an} ${q.n}?`;

/**
 * The bet a question page opens on. The page prints how the fight ends, so the arena starts with a contest it hasn't
 * answered yet: a tug of war just above or just below its tipping point (the wall run when the answer is the tug's).
 */
function openBet(q, leadId) {
  const { a, b } = q;
  if (leadId === 'tug') return { t: 'wall', n: 1, at: 'in a wall run' };
  const tp = P.tippingPoint('tug', a, b, 1).n || 1, up = hash(q.slug) % 2 === 0;
  const round = (x) => { const k = 10 ** Math.max(0, Math.floor(Math.log10(x)) - 1); return Math.max(1, (up ? Math.ceil(x / k) : Math.floor(x / k)) * k); };
  return { t: 'tug', n: tp === 1 ? 1 : round(tp * (up ? 1.15 : 0.85)), at: 'in a tug of war' };
}

function questionPage(q) {
  const { a, b, n, an, ap } = q;
  const big = a.id === 'ant' ? 1e6 : 100;
  const rows = P.TESTS.map((t) => ({ t, tp: P.tippingPoint(t.id, a, b, 1) }));
  const brawl = rows.find((x) => x.t.id === 'brawl');
  const lead = brawl.tp.n ? brawl : rows.find((x) => x.t.id === 'tug');
  const N = lead.tp.n, bet = openBet(q, lead.t.id);
  const fight = P.resolve(lead.t.id, { e: a, n: N }, { e: b, n: 1 });
  const ex = P.explain(fight);
  const bigR = P.resolve('brawl', { e: a, n: big }, { e: b, n: 1 });
  const oneR = P.resolve('brawl', { e: a, n: 1 }, { e: b, n: 1 });
  const watch = (na, t) => playQuery(t, a.id, na, b.id);
  const yes = (r) => (r.winner === 'A' ? 'Yes.' : r.winner === 'B' ? 'No.' : 'It’s a draw.');
  const nOf = (k) => `${P.fmtInt(k)} ${k === 1 ? low(a.short) : ap}`;
  const answer = lead === brawl
    ? `${P.fmtInt(N)} ${N === 1 ? low(a.short) : ap} in a fight. ${N < 1e4 ? `With ${P.fmtInt(N - 1)}` : 'With any fewer'}, ${N > 1 && P.resolve('brawl', { e: a, n: N - 1 }, { e: b, n: 1 }).winner === 'draw' ? 'it’s a draw' : `the ${n} still wins`}.`
    : `No number of ${ap} can beat ${an} ${n} in a fight: ${P.tippingSentence('brawl', a, b, 1, brawl.tp).replace(/^No number of [^:]+: /, '')} In a tug of war, ${P.fmtInt(N)} do it.`;
  const faq = [
    [`How many ${ap} would it take to beat ${an} ${n}?`, `${answer} ${rows.filter((x) => x !== lead && x !== brawl).map((x) => P.tippingSentence(x.t.id, a, b, 1, x.tp)).join(' ')}`],
    [`Could ${P.fmtInt(big)} ${ap} beat ${an} ${n}?`, `${yes(bigR)} ${P.explain(bigR).verdict}`],
    [`Could one ${low(a.short)} beat ${an} ${n}?`, `${yes(oneR)} ${P.explain(oneR).verdict}`],
    [`Is this real science?`, `It is a physics model, not a guess: forces from body mass, grip and muscle, strike energy from E = F·d, damage capped by what a body can take, and how many attackers fit around a target. The numbers come from published measurements; the methodology page lists them and what the model leaves out.`]
  ];
  const title = a.id === 'man' && b.id === 'gorilla' ? '100 Men vs 1 Gorilla: How Many Men Does It Take? | ClashLabs' : `How Many ${a.plural === 'House Cats' ? 'Cats' : a.plural} to Beat ${an === 'an' ? 'an' : 'a'} ${n.replace(/\b[a-z]/g, (c) => c.toUpperCase())}? | ClashLabs`;
  const desc = `${answer} Watch it play out in a physics simulator, then try ${P.fmtInt(big)} ${ap}, tug of war, sumo, arm wrestling and 7 more tests.`.slice(0, 300);
  const urlPath = `${q.slug}/`;
  const others = QUESTIONS.filter((x) => x !== q).map((x) => `<li><a href="${x.slug}/">${esc(qTitle(x))}</a></li>`).join('');
  const hero = `<section class="hero">
  <p class="kicker"><a href="./">ClashLabs</a> › Questions</p>
  <h1>How many ${esc(ap)} does it take to beat ${an} <span class="hl">${esc(n)}</span>?</h1>
  <p class="lede"><b>${esc(answer)}</b> Now bet on a different one: ${esc(nOf(bet.n))} vs 1 ${esc(n)} ${bet.at}.</p>
</section>`;
  const content = `<section class="content">
  <h2>The short answer: ${esc(nOf(N))}</h2>
  <p>${esc(ex.verdict)}</p>
  <ul>${ex.why.slice(0, 5).map((s) => `<li>${esc(s)}</li>`).join('')}</ul>
  <p><a class="more" href="${watch(N, lead.t.id)}">▶ Watch ${esc(nOf(N))} vs 1 ${esc(n)}</a> · <a class="more" href="${watch(big, 'brawl')}">▶ Watch ${esc(nOf(big))}</a></p>
  <h2>How many ${esc(ap)} it takes, test by test</h2>
  <div class="table-scroll"><table class="vs-table">
    <thead><tr><th scope="col">Test</th><th scope="col">${esc(a.plural)} needed to beat 1 ${esc(n)}</th><th scope="col">Why</th></tr></thead>
    <tbody>${rows.map((x) => `<tr><th scope="row">${playLink(x.t, a.id, x.tp.n || 1, b.id)}</th><td>${esc(tpCell(x.tp))}</td><td>${esc(P.tippingSentence(x.t.id, a, b, 1, x.tp))}</td></tr>`).join('\n')}</tbody>
  </table></div>
  <h2>Frequently asked</h2>
  <div class="faq">${faq.map(([qq, ans]) => `<details><summary>${esc(qq)}</summary><p>${esc(ans)}</p></details>`).join('')}</div>
  <p><a class="more" href="vs/${slugOf(a, b)}/">${esc(nm(a))} vs ${esc(nm(b))}: every test one-on-one →</a> · <a class="more" href="methodology.html">How the physics works →</a></p>
  <h2>More questions</h2>
  <ul class="popular">${others}</ul>
</section>`;
  const jsonld = `<script type="application/ld+json">${JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'ClashLabs', ...(HTTPS ? { item: SITE_URL } : {}) },
        { '@type': 'ListItem', position: 2, name: qTitle(q), ...(HTTPS ? { item: abs(urlPath) } : {}) }] },
      { '@type': 'FAQPage', mainEntity: faq.map(([qq, ans]) => ({ '@type': 'Question', name: qq, acceptedAnswer: { '@type': 'Answer', text: ans } })) }
    ]
  }).replace(/</g, '\\u003c')}</script>`;
  let html = template;
  html = replaceBlock(html, 'META', headMeta({ title, desc, urlPath }));
  html = replaceBlock(html, 'HERO', hero);
  html = replaceBlock(html, 'CONTENT', content);
  html = replaceBlock(html, 'JSONLD', jsonld);
  html = html.replace('<body data-preset="">', `<body data-preset="a=${a.id}&amp;na=${bet.n}&amp;b=${b.id}&amp;nb=1&amp;t=${bet.t}">`);
  html = withAbsoluteOg(rebase(html, 1));
  return { slug: q.slug, html, urlPath };
}

const POPULAR = ['man', 'gorilla', 'chicken', 'wolf', 'elephant', 'trex', 'lion', 'tiger', 'grizzly', 'kid', 'ant', 'horse', 'sumo', 'mma', 'cat', 'dog', 'hippo', 'cheetah', 'panda', 'chimp', 'goose', 'ostrich', 'lineman'];
function popularity(e) { const i = POPULAR.indexOf(e.id); return i < 0 ? 0 : POPULAR.length - i; }

// ------------------------------------------------------------------ rankings
function rankingsPage() {
  const sections = P.TESTS.map((t) => {
    const score = new Map(ROSTER.map((e) => [e.id, 0]));
    for (const [a, b] of pairs) {
      const r = P.resolve(t.id, { e: a, n: 1 }, { e: b, n: 1 });
      if (r.winner === 'A') score.set(a.id, score.get(a.id) + 1);
      else if (r.winner === 'B') score.set(b.id, score.get(b.id) + 1);
      else if (r.winner === 'draw') { score.set(a.id, score.get(a.id) + 0.5); score.set(b.id, score.get(b.id) + 0.5); }
    }
    const list = ROSTER.slice().sort((x, y) => score.get(y.id) - score.get(x.id) || y.mass - x.mass);
    return `<section class="rank-card" id="${t.id}"><h2>${t.emoji} ${esc(t.name)}</h2><p class="muted">${esc(t.blurb)}</p><ol>${list.map((e) => `<li><b>${esc(e.name)}</b> <span>${score.get(e.id)} / ${ROSTER.length - 1} wins${P.dqReason(t.id, e) ? ' · can’t enter' : ''}</span></li>`).join('')}</ol></section>`;
  });
  // headline tipping facts
  const facts = [['man', 'gorilla', 'brawl'], ['chicken', 'man', 'brawl'], ['man', 'elephant', 'brawl'], ['chicken', 'wolf', 'tug'], ['man', 'gorilla', 'tug'], ['ant', 'elephant', 'tug'], ['kid', 'grizzly', 'tug'], ['man', 'gorilla', 'arm'], ['kid', 'elephant', 'sumo'], ['cat', 'dog', 'tug'], ['toddler', 'man', 'tug'], ['man', 'trex', 'charge'], ['goose', 'mma', 'charge'], ['man', 'cheetah', 'sprint'], ['chicken', 'man', 'seesaw'], ['toddler', 'grandma', 'seesaw']]
    .map(([x, y, t]) => `<li>${esc(P.tippingSentence(t, byId[x], byId[y], 1, P.tippingPoint(t, byId[x], byId[y], 1)))} <a href="../vs/${slugOf(byId[x], byId[y])}/">See matchup</a></li>`).join('');
  const body = `<div class="prose" style="max-width:1100px">
  <p class="kicker"><a href="./">ClashLabs</a> › Rankings</p>
  <h1>Strength rankings: who beats whom?</h1>
  <p class="lede" style="margin:0">All ${ROSTER.length} contestants against each other, one-on-one, in every test: ${pairs.length.toLocaleString('en-US')} matchups × ${NT} tests. The ranking counts wins. Bigger usually wins, but grip, teamwork, space and stamina cause plenty of upsets.</p>
  <h2>How many does it take?</h2>
  <ul>${facts}</ul>
  <h2>Popular questions</h2>
  <ul class="popular">${QUESTIONS.map((q) => `<li><a href="${q.slug}/">${esc(qTitle(q))}</a></li>`).join('')}</ul>
  <div class="rank-grid">${sections.join('\n')}</div>
</div>`;
  return shell({ title: `Strength Rankings: ${ROSTER.length} Animals & Humans, ${NT} Tests | ClashLabs`, desc: `Who is strongest? ${ROSTER.length} animals, humans and athletes ranked across a fight, tug of war, sumo, arm wrestling, lifting, truck pull, head-on charge, a 100 m sprint and a giant seesaw, using physics.`, urlPath: 'rankings/', body, depth: 1 });
}

function rosterTable() {
  const rows = ROSTER.map((e) => `<tr><th scope="row">${esc(e.name)}${e.est ? ' *' : ''}</th><td>${P.fmtMass(e.mass)}</td><td>${e.mu}</td><td>${e.pull}×</td><td>${e.push}×</td><td>${P.armDQ(e) ? 'DQ' : P.fmtForce(e.armF)}</td><td>${e.lift}×</td><td>${e.pw} W/kg</td><td>${Math.round(e.spd * 3.6)} km/h</td><td>${e.team}</td><td>${e.stam}</td></tr>`).join('');
  return `<h2>Every contestant's numbers</h2>
  <p>Pull, push and lift are multiples of body weight. * marks especially rough estimates.</p>
  <div class="table-scroll"><table class="vs-table"><thead><tr><th scope="col">Contestant</th><th scope="col">Mass</th><th scope="col">Grip μ</th><th scope="col">Pull</th><th scope="col">Push</th><th scope="col">Arm force</th><th scope="col">Lift</th><th scope="col">Power</th><th scope="col">Top speed</th><th scope="col">Teamwork</th><th scope="col">Stamina</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

/** One section per test, straight from physics.js: formula, what each symbol means, and worked numbers. */
function testsDetail() {
  const ex = [byId.man, byId.gorilla, byId.ant];
  return P.TESTS.map((t) => `<section class="test-sec" id="${t.id}">
  <h2>${t.emoji} ${esc(t.name)} <span class="pill${t.duel ? ' duel' : ''}">${t.duel ? '1 vs 1 duel' : 'crowds welcome'}</span></h2>
  <p class="law-big"><span class="law-i" aria-hidden="true">⚛</span><b>${esc(t.law)}</b><code>${esc(t.formula)}</code></p>
  <p>${esc(t.blurb)} ${esc(t.idea)}</p>
  <dl class="law-terms">${t.terms.map(([s, d]) => `<div><dt><code>${esc(s)}</code></dt><dd>${esc(d)}</dd></div>`).join('')}</dl>
  <ul class="worked">${ex.map((e) => `<li><b>${esc(e.short)}:</b> ${esc(P.worked(t.id, e))}</li>`).join('')}</ul>
  <p>${PLAYABLE.has(t.id) ? `<a href="./${playQuery(t.id, 'man', t.duel ? 1 : 5, 'gorilla')}">▶ Watch ${t.duel ? 'a man' : '5 men'} vs a gorilla</a> · ` : ''}<a href="methodology.html#m-${t.id}">Full method</a></p>
</section>`).join('\n');
}
/** FAQPage JSON-LD built from the page's own <details>, so the two never disagree. */
function faqJsonLd(body) {
  const strip = (s) => s.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
  const qa = [...body.matchAll(/<details><summary>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>/g)]
    .map((m) => ({ '@type': 'Question', name: strip(m[1]), acceptedAnswer: { '@type': 'Answer', text: strip(m[2]) } }));
  return `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: qa }).replace(/</g, '\\u003c')}</script>`;
}

// ------------------------------------------------------------------ info pages from src/pages
async function infoPages() {
  const out = [];
  for (const f of await readdir(SRC)) {
    if (!f.endsWith('.html')) continue;
    const raw = await readFile(path.join(SRC, f), 'utf8');
    const meta = JSON.parse(raw.match(/<!--meta(\{[\s\S]*?\})-->/)[1]);
    let body = raw.replace(/<!--meta\{[\s\S]*?\}-->\s*/, '').replace('<!--ROSTER_TABLE-->', rosterTable()).replace('<!--TESTS_DETAIL-->', testsDetail());
    if (body.includes('<!--FAQ_JSONLD-->')) body = body.replace('<!--FAQ_JSONLD-->', faqJsonLd(body));
    const is404 = f === '404.html';
    out.push({ file: f, html: shell({ ...meta, urlPath: f === 'index.html' ? '' : f, body, noindex: is404, abs404: is404 }), index: !is404 });
  }
  return out;
}

// ------------------------------------------------------------------ write
await rm(path.join(PUB, 'vs'), { recursive: true, force: true });
const urls = [{ loc: '', pri: '1.0' }, { loc: 'rankings/', pri: '0.8' }];
let n = 0;
for (const [a, b] of pairs) {
  const p = vsPage(a, b);
  await mkdir(path.join(PUB, 'vs', p.slug), { recursive: true });
  await writeFile(path.join(PUB, 'vs', p.slug, 'index.html'), p.html);
  urls.push({ loc: p.urlPath, pri: popularity(a) && popularity(b) ? '0.7' : '0.5' });
  n++;
}
for (const q of QUESTIONS) {
  const p = questionPage(q);
  await rm(path.join(PUB, p.slug), { recursive: true, force: true });
  await mkdir(path.join(PUB, p.slug), { recursive: true });
  await writeFile(path.join(PUB, p.slug, 'index.html'), p.html);
  urls.push({ loc: p.urlPath, pri: '0.8' });
}
await mkdir(path.join(PUB, 'rankings'), { recursive: true });
await writeFile(path.join(PUB, 'rankings', 'index.html'), rankingsPage());
for (const p of await infoPages()) {
  await writeFile(path.join(PUB, p.file), p.html);
  if (p.index) urls.push({ loc: p.file, pri: '0.4' });
}
// homepage: canonical + absolute og image
let home = template;
if (HTTPS) home = home.replace('<!--/META-->', `<link rel="canonical" href="${SITE_URL}">\n<meta property="og:url" content="${SITE_URL}">\n<!--/META-->`);
// only in CI-style builds (fresh checkout): the committed index.html stays the clean template
if (HTTPS && !template.includes('rel="canonical"')) await writeFile(path.join(PUB, 'index.html'), withAbsoluteOg(home));

if (HTTPS) {
  const sm = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${abs(u.loc)}</loc><lastmod>${TODAY}</lastmod><priority>${u.pri}</priority></url>`).join('\n')}\n</urlset>\n`;
  await writeFile(path.join(PUB, 'sitemap.xml'), sm);
  await writeFile(path.join(PUB, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${abs('sitemap.xml')}\n`);
} else {
  await writeFile(path.join(PUB, 'robots.txt'), 'User-agent: *\nAllow: /\n');
}
console.log(`[build] ${n} matchup pages, rankings, ${urls.length} URLs${HTTPS ? ' (sitemap written)' : ''}.`);
