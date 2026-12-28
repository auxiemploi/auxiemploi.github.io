// AuxiEmploi : récupère les offres à la source, puis écrit le site dans dist/.
//   node build.mjs                       (sources en direct)
//   node build.mjs --gh a.json --csp b.csv --jour 2026-12-26   (fichiers locaux, pour tester)
import fs from "node:fs"; import path from "node:path"; import readline from "node:readline"; import { Readable } from "node:stream"; import { createRequire } from "node:module";
const req = createRequire(import.meta.url), arg = (n) => { const i = process.argv.indexOf("--" + n); return i > 0 ? process.argv[i + 1] : null; };
const cfg = JSON.parse(fs.readFileSync("config.json", "utf8")), URLB = cfg.url.replace(/\/$/, ""), DIST = "dist";
const JOUR = arg("jour") || new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Paris" }).format(new Date());
const DATASET = "https://www.data.gouv.fr/api/1/datasets/6322e99e12175f7eb26ff465/", BOARD = "https://boards-api.greenhouse.io/v1/boards/ouihelp/jobs";

const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
const norm = (s) => String(s ?? "").normalize("NFD").replace(/\p{M}/gu, "").replace(/œ/gi, "oe").toLowerCase().replace(/\bst\b\.?/g, "saint").replace(/\bste\b\.?/g, "sainte").replace(/[^a-z0-9]+/g, " ").trim();
const slug = (s) => norm(s).replace(/ /g, "-");
const net = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
const dateFr = (v) => new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Paris" }).format(new Date(/^\d{4}-\d\d-\d\d$/.test(v) ? v + "T12:00:00Z" : v)).replace(/^1 /, "1er ");
const iso = (fr) => { const m = /^(\d\d)\/(\d\d)\/(\d{4})$/.exec(net(fr)); return m ? `${m[3]}-${m[2]}-${m[1]}` : null; };
const jourDe = (v) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Paris" }).format(new Date(v));

// ---------- Lieux (découpage administratif officiel) ----------
const lit = (f) => JSON.parse(fs.readFileSync(req.resolve("@etalab/decoupage-administratif/data/" + f), "utf8"));
const DEP = new Map(lit("departements.json").map((d) => [d.code, d.nom])), COM = new Map();
for (const c of lit("communes.json")) if (c.departement) { const k = norm(c.nom); if (!COM.has(k)) COM.set(k, []); COM.get(k).push(c); }
const depCp = (cp) => { cp = net(cp); if (!/^\d{5}$/.test(cp)) return null; if (/^9[78]/.test(cp)) return cp.slice(0, 3); if (cp.startsWith("20")) return cp < "20200" ? "2A" : "2B"; return cp.slice(0, 2); };
function lieu(nom, dep) {
  nom = net(nom).replace(/\s*\(?\d{2,5}\)?$/, "").replace(/\s+cedex.*$/i, "").replace(/,.*$/, "").split(/\s+\/\s*|\s+et\s+(?=[A-Z])/i)[0].trim();
  nom = { carpentas: "Carpentras", "saint germaine en laye": "Saint-Germain-en-Laye" }[norm(nom)] || nom;
  const l = COM.get(norm(nom)) || [], ici = l.find((c) => c.departement === dep);
  if (ici) return { city: ici.nom, dep };
  const k = norm(nom) + " ", pre = []; for (const [n, v] of COM) if (n.startsWith(k)) pre.push(...v);
  const loc = pre.filter((c) => c.departement === dep); if (loc.length === 1) return { city: loc[0].nom, dep };
  // Le code postal est celui de l'agence, pas toujours celui de la ville : à défaut, la commune nettement la plus peuplée.
  const c = [...l, ...pre].sort((a, b) => (b.population || 0) - (a.population || 0));
  if (c[0] && (c.length === 1 || (c[0].population || 0) >= 3 * (c[1].population || 1))) return { city: c[0].nom, dep: c[0].departement };
  return { city: /^[A-Z' -]+$/.test(nom) || /^[a-z]/.test(nom) ? nom.toLowerCase().replace(/(^|[ -])\p{L}/gu, (x) => x.toUpperCase()) : nom, dep };
}
const DANS = { "01": "dans l'", "02": "dans l'", "03": "dans l'", "06": "dans les ", "04": "dans les ", "05": "dans les ", "07": "dans l'", "08": "dans les ", "09": "dans l'", 10: "dans l'", 11: "dans l'", 12: "dans l'", 13: "dans les ", 22: "dans les ", 27: "dans l'", 28: "dans l'", 32: "dans le ", 34: "dans l'", 36: "dans l'", 37: "en ", 38: "dans l'", 40: "dans les ", 60: "dans l'", 61: "dans l'", 64: "dans les ", 65: "dans les ", 66: "dans les ", 75: "à ", 78: "dans les ", 79: "dans les ", 88: "dans les ", 89: "dans l'", 90: "dans le ", 91: "dans l'", 92: "dans les ", 93: "en ", 77: "en ", 35: "en ", 49: "en ", 53: "en ", 54: "en ", 44: "en ", 73: "en ", 74: "en ", 76: "en ", 71: "en ", 21: "en ", 24: "en ", 33: "en ", 19: "en ", 16: "en ", 17: "en ", 85: "en ", 48: "en ", 47: "dans le ", 82: "dans le ", 84: "dans le ", 83: "dans le ", 81: "dans le ", 94: "dans le ", 95: "dans le ", 59: "dans le ", 62: "dans le ", 63: "dans le ", 67: "dans le ", 68: "dans le ", 69: "dans le ", 18: "dans le ", 25: "dans le ", 29: "dans le ", 30: "dans le ", 14: "dans le ", 15: "dans le ", 39: "dans le ", 41: "dans le ", 45: "dans le ", 46: "dans le ", 56: "dans le ", "2A": "en ", "2B": "en ", 971: "en ", 972: "en ", 973: "en ", 974: "à ", 976: "à " };
const dans = (code) => (DANS[code] || "dans la ") + DEP.get(code);

// ---------- Sources ----------
async function web(u) { for (let i = 1; ; i++) { try { const r = await fetch(u, { headers: { "User-Agent": "AuxiEmploi (" + URLB + ")" }, signal: AbortSignal.timeout(240000) }); if (!r.ok) throw new Error(r.status + " " + u); return r; } catch (e) { if (i === 3) throw e; await new Promise((s) => setTimeout(s, i * 5000)); } } }
const etu = (t) => /étudiant|etudiant/i.test(t);
const mkTags = (o) => [{ id: o.timeType, label: o.timeType === "plein" ? "Temps plein" : "Temps partiel" }, ...(o.student ? [{ id: "etudiant", label: "Job étudiant" }] : []), o.sector === "public" ? { id: "public", label: "Service public" } : { id: "agence", label: "Agence privée" }].filter((t) => t.id);
function fini(o, l) {
  const d = l.dep && DEP.has(l.dep) ? l.dep : null; if (!d || !l.city) return null;
  Object.assign(o, { city: l.city, locationLabel: l.city, departmentCode: d, departmentName: DEP.get(d), departmentSlug: slug(DEP.get(d)) }); o.tags = mkTags(o); return o;
}
async function ouihelp() {
  const j = arg("gh") ? JSON.parse(fs.readFileSync(arg("gh"), "utf8")) : await (await web(BOARD)).json(), out = [], rejet = [];
  for (const x of j.jobs) {
    const t = net(x.title), m = (n) => (x.metadata || []).find((k) => k.name === n)?.value ?? null;
    if (/spontan|responsable d.(agence|ouverture)|directeur|directrice/i.test(t)) { rejet.push(t); continue; }
    const s = m("Salaire"), p = s && s.unit === "EUR" ? [parseFloat(s.min_value), parseFloat(s.max_value)].filter((n) => n > 0) : [], ty = m("Employment Type");
    const o = fini({ title: t, employer: "Ouihelp", timeType: ty === "Full-time" ? "plein" : ty === "Part-time" ? "partiel" : "", sector: "prive", student: etu(t), publishedAt: jourDe(x.first_published), expiresAt: x.application_deadline ? jourDe(x.application_deadline) : null, source: "ouihelp", reference: "", apply: "https://job-boards.greenhouse.io/ouihelp/jobs/" + Number(x.id), pay: p.length ? [Math.min(...p), Math.max(...p)] : null, contract: "" }, lieu(x.location?.name, depCp(m("Code postal Agence"))));
    if (!o || (o.expiresAt && o.expiresAt < JOUR)) { rejet.push(t + " | " + x.location?.name); continue; }
    o.slug = `${slug(t).slice(0, 60)}-${slug(o.city)}-oh-${Number(x.id)}`.replace(/-+/g, "-"); out.push(o);
  }
  return { out, rejet, total: j.jobs.length };
}
const casse = (x) => x.replace(/\b(D|L)['’](?=\p{Lu}{2})/gu, (m) => m.toLowerCase()).replace(/[\p{L}-]{3,}/gu, (w) => (w === w.toUpperCase() && !/^(CCAS|CIAS|SIVOM|EHPAD)$/.test(w) ? w.toLowerCase().replace(/(^|[-'’])\p{L}/gu, (c) => c.toUpperCase()) : w)).replace(/[ -](De|Du|Des|La|Le|Les|Sur|Sous|En|Et)(?=[ -])/g, (m) => m.toLowerCase()).replace(/\b(DE|DU|LA|LE|EN)\b/g, (m) => m.toLowerCase()).replace(/ D'(?=\p{L})/gu, " d'");
async function servicePublic() {
  let entree, fichier = "fichier local", maj = JOUR;
  if (arg("csp")) entree = fs.createReadStream(arg("csp"), "utf8");
  else {
    const d = await (await web(DATASET)).json(), r = d.resources.filter((x) => x.format === "csv" && /^offres-datagouv-\d{8}/.test(x.title)).sort((a, b) => b.title.localeCompare(a.title))[0];
    if (!r || !r.url.startsWith("https://static.data.gouv.fr/")) throw new Error("fichier public introuvable"); fichier = r.title; maj = r.last_modified;
    entree = Readable.fromWeb((await web(r.url)).body);
  }
  let H = null, lus = 0; const out = [], rejet = [];
  for await (const ligne of readline.createInterface({ input: entree, crlfDelay: Infinity })) {
    const c = ligne.replace(/^\ufeff/, "").split(";");
    if (!H) { H = new Map(c.map((n, i) => [net(n), i])); for (const n of ["Référence", "Métier", "Intitulé du poste", "Date de fin de publication par défaut"]) if (!H.has(n)) throw new Error("colonne absente : " + n); continue; }
    lus++; const v = (n) => net(c[H.get(n)]);
    if (v("Métier") !== "Auxiliaire de vie - Aide à domicile") continue;
    const fin = iso(v("Date de fin de publication par défaut")), ref = v("Référence"); if (!fin || fin < JOUR || !/^[\w-]+$/.test(ref)) continue;
    const dep = /\((\w{2,3})\)$/.exec(v("Localisation du poste"))?.[1], aff = v("Lieu d'affectation"), vil = /\b\d{5}\s+(\D+?)(?:\s+cedex.*)?$/i.exec(aff)?.[1] || v("Lieu d'affectation (sans géolocalisation)");
    let t = v("Intitulé du poste"), emp = v("Employeur"); const k = t.lastIndexOf(" - "); if (!emp && k > 0) emp = t.slice(k + 3); if (k > 0) t = t.slice(0, k);
    const o = fini({ title: net(t), employer: !emp || norm(emp) === norm(vil) ? "Collectivité" : casse(emp), timeType: { Oui: "plein", Non: "partiel" }[v("Temps Plein")] || "", sector: "public", student: etu(t), publishedAt: iso(v("Date de première publication")) || JOUR, expiresAt: fin, source: "csp", reference: ref, apply: `https://choisirleservicepublic.gouv.fr/offre-emploi/${ref}/`, pay: null, contract: v("Nature de l'emploi") }, lieu(vil, dep));
    if (!o) { rejet.push(t + " | " + aff); continue; }
    o.slug = `${slug(t).slice(0, 60)}-${slug(o.city)}-${ref.toLowerCase()}`.replace(/-+/g, "-"); out.push(o);
  }
  return { out, rejet, lus, fichier, maj };
}

// ---------- Gabarits ----------
const GUIDES = JSON.parse(fs.readFileSync("pages/guides.json", "utf8")), frag = (n) => fs.readFileSync("pages/" + n + ".html", "utf8");
let NOTE = "", DEPS = [];
const page = ({ p, title, desc, main, nav = "", noindex = false, script = null }) => `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="google-site-verification" content="H6Tf9gEnxP6_7LbrVC1wEhC4NzYgX1JI2ssAyd1AsRM">
<title>${esc(title)} | AuxiEmploi</title>
<meta name="description" content="${esc(desc)}">
${noindex ? '<meta name="robots" content="noindex, follow">' : `<link rel="canonical" href="${URLB}${p}">`}
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="alternate" type="application/rss+xml" title="AuxiEmploi" href="/rss.xml">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:type" content="website"><meta property="og:locale" content="fr_FR"><meta property="og:url" content="${URLB}${p}">
<meta name="theme-color" content="#0e6b64">
<link rel="stylesheet" href="/styles.css">
</head>
<body>
<a class="skip" href="#contenu">Aller au contenu</a>
<header class="site-header"><a class="brand" href="/"><span class="brand-name"><span>Auxi</span>Emploi</span><span class="brand-tag">Aide à domicile</span></a>
<nav class="nav" aria-label="Navigation"><a href="/"${nav === "o" ? ' aria-current="page"' : ""}>Offres</a><a href="/guides/"${nav === "g" ? ' aria-current="page"' : ""}>Guides</a>${cfg.contact ? `<a href="/employeurs/"${nav === "e" ? ' aria-current="page"' : ""}>Employeurs</a>` : ""}</nav></header>
<main id="contenu">
${main}
</main>
<footer class="site-footer"><p class="footer-brand">AuxiEmploi</p><p>Des offres d'aide à domicile et d'auxiliaire de vie, reprises à la source. Site gratuit, sans lien avec les employeurs affichés.</p><p class="source-note">${NOTE}</p>
<nav aria-label="Pied de page"><a href="/guides/">Guides</a>${cfg.contact ? '<a href="/employeurs/">Publier une offre</a>' : ""}<a href="/rss.xml">RSS</a><a href="/mentions-legales/">Mentions légales</a><a href="/confidentialite/">Confidentialité</a></nav></footer>
${script ? `<script type="application/json" id="auxi-config">${JSON.stringify({ base: "", contact: cfg.contact, pageSize: 12, ...script }).replace(/</g, "\\u003c")}</script><script src="/recherche.js" defer></script>` : ""}${nav === "e" ? `<script type="application/json" id="auxi-config">${JSON.stringify({ contact: cfg.contact })}</script><script src="/formulaires.js" defer></script>` : ""}
</body>
</html>
`;
const quand = (o) => o.source === "csp" ? "Annonce en ligne jusqu'au " + dateFr(o.expiresAt) : "Publiée le " + dateFr(o.publishedAt);
const tags = (o) => `<ul class="tags">${o.tags.map((t) => `<li class="tag tag-${t.id}">${esc(t.label)}</li>`).join("")}</ul>`;
const ou = (o) => [o.employer, o.city, ...(o.city === o.departmentName ? [] : [o.departmentName])].map(esc).join(" · ");
const carte = (o) => `<article class="card"><h2><a href="/offre/${o.slug}/">${esc(o.title)}</a></h2><p class="where">${ou(o)}</p>${tags(o)}<p class="when">${esc(quand(o))}</p></article>`;
const s = (n, x) => n + " " + x.split(" ").map((w) => (n > 1 ? w + "s" : w)).join(" ");
const opts = (l, sel) => l.map(([v, t]) => `<option value="${esc(v)}"${v === sel ? " selected" : ""}>${esc(t)}</option>`).join("");
const cherche = (dep = "") => `<form class="search" method="get" action="/" role="search"><div class="field grow"><label for="q">Mot-clé, ville ou département</label><input id="q" name="q" type="search" enterkeyhint="search" maxlength="80" autocomplete="off" placeholder="Ex. Vannes, CCAS, week-end"></div><div class="filters">
<div class="field"><label for="departement">Département</label><select id="departement" name="departement">${opts([["", "Tous les départements"], ...DEPS.map((d) => [d.slug, `${d.nom} (${d.code})`])], dep)}</select></div>
<div class="field"><label for="temps">Temps de travail</label><select id="temps" name="temps">${opts([["", "Tous les temps"], ["plein", "Temps plein"], ["partiel", "Temps partiel"], ["etudiant", "Job étudiant"]], "")}</select></div>
<div class="field"><label for="secteur">Secteur</label><select id="secteur" name="secteur">${opts([["", "Public et privé"], ["public", "Service public"], ["prive", "Privé"]], "")}</select></div>
<button class="btn" type="submit">Voir les offres</button></div></form>`;
const liste = (l) => `<div id="resultats"><div class="results">${l.slice(0, 12).map(carte).join("")}</div>${l.length > 12 ? `<nav class="pager" aria-label="Pages de résultats"><p>Page 1 sur ${Math.ceil(l.length / 12)}</p><a class="btn btn-secondary" href="?page=2">Voir plus</a></nav>` : ""}</div>`;
const fil = (l) => `<nav class="crumbs" aria-label="Fil d'Ariane">${l.map(([t, h]) => (h ? `<a href="${h}">${esc(t)}</a>` : `<span>${esc(t)}</span>`)).join('<span aria-hidden="true"> / </span>')}</nav>`;
const qui = (l) => { const p = l.filter((o) => o.sector === "public").length, v = l.length - p; return p && v ? `${p} dans le service public, ${v} chez Ouihelp` : p ? "dans le service public" : "chez Ouihelp"; };
const mt = (n) => n.toFixed(2).replace(".", ",") + " €";
const sum = (l) => { const a = { p: 0, e: 0, w: 0 }; for (const o of l) { if (o.timeType === "plein") a.p++; if (o.student) a.e++; if (/week/i.test(o.title)) a.w++; } return [a.p && `${a.p} à temps plein`, a.e && `${s(a.e, "job")} étudiant${a.e > 1 ? "s" : ""}`, a.w && `${a.w} pour le week-end`].filter(Boolean); };

// ---------- Construction ----------
const [oh, sp] = await Promise.all([ouihelp(), servicePublic()]);
const vus = new Set(), tout = [...oh.out, ...sp.out].filter((o) => !vus.has(o.slug) && vus.add(o.slug)).sort((a, b) => b.publishedAt.localeCompare(a.publishedAt) || a.slug.localeCompare(b.slug));
// Garde-fou : si une source s'effondre, on s'arrête et l'ancienne version du site reste en ligne.
const etatF = "data/etat.json", avant = fs.existsSync(etatF) ? JSON.parse(fs.readFileSync(etatF, "utf8")) : null;
if (oh.out.length < 50 || (avant && oh.out.length < avant.ouihelp * 0.4)) throw new Error(`Ouihelp : ${oh.out.length} offres seulement, publication arrêtée`);
if (oh.rejet.length > oh.total * 0.15) throw new Error("trop d'offres sans lieu : " + oh.rejet.length);
const group = (l, f) => { const m = new Map(); for (const o of l) { const k = f(o); if (!m.has(k)) m.set(k, []); m.get(k).push(o); } return m; };
const parDep = group(tout, (o) => o.departmentCode); DEPS = [...parDep].map(([code, l]) => ({ code, nom: DEP.get(code), slug: slug(DEP.get(code)), l })).sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
const villes = [...group(tout, (o) => o.departmentCode + "|" + o.city)].filter(([, l]) => l.length >= cfg.villeMin && l[0].city !== l[0].departmentName).map(([, l]) => ({ nom: l[0].city, slug: slug(l[0].city), code: l[0].departmentCode, l })).sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
const nv = new Set(); for (const v of villes) { if (nv.has(v.slug)) v.slug += "-" + v.code.toLowerCase(); nv.add(v.slug); }
NOTE = `Offres publiques : <a href="https://www.data.gouv.fr/datasets/les-offres-diffusees-sur-choisir-le-service-public/">Choisir le Service Public</a>, ${esc(sp.fichier)}, mis en ligne le ${dateFr(sp.maj)}, <a href="https://www.etalab.gouv.fr/licence-ouverte-open-licence">Licence Ouverte 2.0</a>. Offres Ouihelp : <a href="https://job-boards.greenhouse.io/ouihelp">tableau d'offres public</a>, relevé le ${dateFr(JOUR)}. La candidature se fait sur le site d'origine.`;

fs.rmSync(DIST, { recursive: true, force: true }); fs.cpSync("public", DIST, { recursive: true });
const plan = [], ecrit = (p, html) => { const f = path.join(DIST, p, p.endsWith("/") ? "index.html" : ""); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, html); };
const pub = (o) => { ecrit(o.p, page(o)); if (!o.noindex) plan.push(o.p); };
const pubN = tout.filter((o) => o.sector === "public").length;
const nuage = (t, l, h) => (l.length ? `<section class="browse"><h2>${t}</h2><div class="link-cloud">${l.map(h).join("")}</div></section>` : "");
const lienV = (v) => `<a href="/emploi/ville/${v.slug}/">${esc(v.nom)} (${v.l.length})</a>`, lienD = (d) => `<a href="/emploi/departement/${d.slug}/">${esc(d.nom)} (${d.l.length})</a>`;

pub({ p: "/", nav: "o", title: `${tout.length} offres d'aide à domicile et d'auxiliaire de vie`, desc: `${tout.length} offres ouvertes d'aide à domicile et d'auxiliaire de vie, mises à jour le ${dateFr(JOUR)}. Par ville, département et temps de travail. Candidature sur le site d'origine.`, script: { scope: "home" },
  main: `<section class="hero"><h1>Des offres d'aide à domicile, près de chez vous.</h1><p class="lede">Choisissez votre département, votre temps de travail, et ouvrez l'annonce sur le site qui l'a publiée. Aucun compte à créer.</p></section>${cherche()}<p class="count" id="compteur">${tout.length} offres ouvertes. ${pubN} dans le service public, ${tout.length - pubN} chez un employeur privé.</p><p class="source-note">Offres Ouihelp relevées le ${dateFr(JOUR)}. Service public : fichier mis en ligne le ${dateFr(sp.maj)}.</p>${liste(tout)}${nuage("Par département", DEPS, lienD)}${nuage("Par ville", villes, lienV)}<section class="guide-tease"><h2>Avant de signer</h2><ul>${GUIDES.map((g) => `<li><a href="/guides/${g.slug}/">${g.title}</a></li>`).join("")}</ul></section>` });
for (const d of DEPS) {
  const n = d.l.length, det = sum(d.l), D = dans(d.code), vs = villes.filter((v) => v.code === d.code);
  pub({ p: `/emploi/departement/${d.slug}/`, nav: "o", title: `Emploi aide à domicile ${D} (${d.code}) : ${s(n, "offre")}`, desc: `${s(n, "offre ouverte")} d'aide à domicile et d'auxiliaire de vie ${D}, au ${dateFr(JOUR)}. Lieux, temps de travail et lien pour postuler.`, script: { scope: "department", departmentCode: d.code, departmentSlug: d.slug, city: "" },
    main: `${fil([["Offres", "/"], [d.nom]])}<section class="hero"><h1>Emploi aide à domicile ${esc(D)}</h1><p class="lede">Au ${dateFr(JOUR)}, ${s(n, "offre")} ${n > 1 ? "sont ouvertes" : "est ouverte"} ${esc(D)} : ${qui(d.l)}.${det.length ? ` Dont ${det.join(", ")}.` : ""}</p></section>${cherche(d.slug)}<p class="count" id="compteur">${s(n, "offre ouverte")}</p>${liste(d.l)}<p class="rss-line"><a href="/rss/${d.slug}.xml">Suivre ces offres par flux RSS</a></p>${nuage("Villes avec plusieurs offres", vs, lienV)}` });
  ecrit(`/rss/${d.slug}.xml`, rss(d.l, `AuxiEmploi : ${d.nom}`, `/emploi/departement/${d.slug}/`, `/rss/${d.slug}.xml`));
}
for (const v of villes) {
  const d = DEPS.find((x) => x.code === v.code), n = v.l.length, det = sum(v.l);
  pub({ p: `/emploi/ville/${v.slug}/`, nav: "o", title: `Emploi aide à domicile à ${v.nom} (${v.code}) : ${s(n, "offre")}`, desc: `${s(n, "offre ouverte")} d'aide à domicile et d'auxiliaire de vie à ${v.nom}, au ${dateFr(JOUR)}. Temps de travail et lien pour postuler.`, script: { scope: "city", departmentCode: v.code, departmentSlug: d.slug, city: v.nom },
    main: `${fil([["Offres", "/"], [d.nom, `/emploi/departement/${d.slug}/`], [v.nom]])}<section class="hero"><h1>Emploi aide à domicile : ${esc(v.nom)}</h1><p class="lede">Au ${dateFr(JOUR)}, ${s(n, "offre")} ${n > 1 ? "sont ouvertes" : "est ouverte"} dans cette ville : ${qui(v.l)}.${det.length ? ` Dont ${det.join(", ")}.` : ""}</p></section>${cherche(d.slug)}<p class="count" id="compteur">${s(n, "offre ouverte")}</p>${liste(v.l)}<p><a href="/emploi/departement/${d.slug}/">Toutes les offres ${esc(dans(v.code))} (${d.l.length})</a></p>` });
}
for (const o of tout) {
  const D = `/emploi/departement/${o.departmentSlug}/`, f = [["Employeur", o.employer], ["Lieu", o.city], ["Département", `${o.departmentName} (${o.departmentCode})`], o.timeType && ["Temps de travail", o.timeType === "plein" ? "Temps plein" : "Temps partiel"], o.contract && ["Recrutement", o.contract], o.pay && ["Salaire affiché", (o.pay[0] === o.pay[1] ? mt(o.pay[0]) : `${mt(o.pay[0])} à ${mt(o.pay[1])}`)], ["Publiée le", dateFr(o.publishedAt)], o.source === "csp" && ["En ligne jusqu'au", dateFr(o.expiresAt)], o.reference && ["Référence", o.reference]].filter(Boolean);
  const btn = `<p class="apply"><a class="btn" href="${esc(o.apply)}" target="_blank" rel="noopener noreferrer">Voir l'annonce et postuler<span class="sr-only"> (site d'origine, nouvel onglet)</span></a></p>`, autres = (parDep.get(o.departmentCode)).filter((x) => x !== o).sort((a, b) => (b.city === o.city) - (a.city === o.city)).slice(0, 3);
  // noindex : ces fiches courtes renvoient à l'annonce d'origine, elles n'ont pas à la concurrencer dans Google.
  pub({ p: `/offre/${o.slug}/`, nav: "o", noindex: true, title: `${o.title}, ${o.city}`, desc: `${o.title} à ${o.city} (${o.departmentCode}), ${o.employer}.`,
    main: `${fil([["Offres", "/"], [o.departmentName, D], [o.title]])}<article class="offer"><p class="eyebrow">${o.sector === "public" ? "Service public" : "Agence privée"}</p><h1>${esc(o.title)}</h1><p class="where where-lg">${ou(o)}</p>${tags(o)}<dl class="facts">${f.map(([a, b]) => `<dt>${a}</dt><dd>${esc(b)}</dd>`).join("")}</dl>${btn}<aside class="source-box"><h2>Source</h2><p>${o.source === "csp" ? `Informations du fichier ouvert <strong>Choisir le Service Public</strong> (${esc(sp.fichier)}), Licence Ouverte 2.0.` : `Titre, lieu et date du tableau d'offres public d'<strong>Ouihelp</strong>, relevé le ${dateFr(JOUR)}.`} Les missions et la candidature sont sur le site d'origine.${o.pay ? " Le flux public ne précise pas l'unité du salaire : vérifiez-la dans l'annonce." : ""}</p></aside></article>${autres.length ? `<section class="related"><h2>D'autres offres ${esc(dans(o.departmentCode))}</h2><div class="results">${autres.map(carte).join("")}</div></section>` : ""}` });
}
pub({ p: "/guides/", nav: "g", title: "Guides pratiques de l'aide à domicile", desc: "Diplôme, trajets, week-end, type d'employeur : quatre points à vérifier avant d'accepter un poste d'aide à domicile.", main: `<section class="hero"><h1>Guides pratiques</h1><p class="lede">Le diplôme, les trajets, le week-end et le type d'employeur : ce qui se vérifie, et les questions à poser avant de signer.</p></section><div class="results">${GUIDES.map((g) => `<article class="card"><h2><a href="/guides/${g.slug}/">${g.title}</a></h2><p class="where">${g.desc}</p></article>`).join("")}</div>` });
const un = (x) => x.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
for (const g of GUIDES) pub({ p: `/guides/${g.slug}/`, nav: "g", title: un(g.title), desc: un(g.desc), main: frag("guide-" + g.slug).replace(/\/emploi\/departement\/([a-z-]+)\//g, (m, d) => (DEPS.some((x) => x.slug === d) ? m : "/")).replace(/\/emploi\/ville\/([a-z-]+)\//g, (m, d) => (nv.has(d) ? m : "/")).replace(/\/employeurs\//g, cfg.contact ? "/employeurs/" : "/") });
if (cfg.contact) pub({ p: "/employeurs/", nav: "e", title: "Publier une offre gratuite", desc: "Déposez gratuitement une offre d'aide à domicile ou d'auxiliaire de vie. Relecture avant mise en ligne, aucun paiement.", main: frag("employeurs").replace(/contact@auxiemploi\.fr/g, esc(cfg.contact)).replace(/ L&#39;éditeur peut à la place[^<]*/, "") });
const ecrire = cfg.contact ? `Pour écrire au service : <a href="mailto:${esc(cfg.contact)}">${esc(cfg.contact)}</a>.` : "";
pub({ p: "/mentions-legales/", title: "Mentions légales", desc: "Éditeur, hébergeur et sources des offres affichées sur AuxiEmploi.", main: `<article class="prose"><h1>Mentions légales</h1><h2>Éditeur</h2><p>AuxiEmploi est un site gratuit, édité par un particulier à titre non professionnel. Comme la loi le permet dans ce cas, ses coordonnées ne sont pas publiées ici : elles sont connues de l'hébergeur. ${ecrire}</p><h2>Hébergement</h2><p>GitHub Pages, GitHub, Inc., 88 Colin P. Kelly Jr. Street, San Francisco, CA 94107, États-Unis. <a href="https://support.github.com/">support.github.com</a></p><h2>Ce que fait le site</h2><p>Il signale des offres d'aide à domicile et d'auxiliaire de vie déjà publiées ailleurs. Il n'est ni l'employeur ni un cabinet de recrutement, et il n'a aucun lien avec les structures affichées. Chaque candidature se fait sur le site d'origine.</p><h2>Offres du service public</h2><p>Source : Choisir le Service Public, jeu de données « Les offres diffusées sur Choisir le Service Public », <a href="https://www.data.gouv.fr/datasets/les-offres-diffusees-sur-choisir-le-service-public/">data.gouv.fr</a>, ${esc(sp.fichier)}, mis en ligne le ${dateFr(sp.maj)}, sous <a href="https://www.etalab.gouv.fr/licence-ouverte-open-licence">Licence Ouverte 2.0</a>. Seules les fiches « Auxiliaire de vie - Aide à domicile » encore ouvertes sont affichées.</p><h2>Offres Ouihelp</h2><p>Titre, lieu, date, salaire affiché et lien viennent du <a href="https://job-boards.greenhouse.io/ouihelp">tableau d'offres public d'Ouihelp</a>. Le texte des annonces n'est pas recopié.</p></article>` });
pub({ p: "/confidentialite/", title: "Confidentialité", desc: "AuxiEmploi ne crée pas de compte, ne pose pas de cookie et ne reçoit pas les candidatures.", main: `<article class="prose"><h1>Confidentialité</h1><p>AuxiEmploi n'a ni compte, ni cookie, ni mesure d'audience. La recherche se fait dans votre navigateur. Les candidatures partent directement sur le site d'origine : nous ne les voyons pas.</p><h2>Hébergeur</h2><p>Comme tout hébergeur, GitHub reçoit l'adresse IP des visiteurs pour afficher les pages et protéger son service. Voir la <a href="https://docs.github.com/fr/site-policy/privacy-policies/github-general-privacy-statement">déclaration de confidentialité de GitHub</a>.</p>${cfg.contact ? `<h2>Si vous nous écrivez</h2><p>Votre message sert à vous répondre, puis il est effacé au plus tard trois ans après le dernier échange. Vous pouvez demander l'accès ou l'effacement à <a href="mailto:${esc(cfg.contact)}">${esc(cfg.contact)}</a>, ou saisir la <a href="https://www.cnil.fr">CNIL</a>.</p>` : ""}</article>` });
ecrit("/404.html", page({ p: "/404.html", noindex: true, title: "Offre retirée ou page introuvable", desc: "Cette page n'existe plus.", main: `<section class="hero"><h1>Cette offre n'est plus en ligne</h1><p class="lede">Elle a sans doute été pourvue ou retirée par l'employeur.</p><p class="apply"><a class="btn" href="/">Voir les offres ouvertes</a></p></section>` }));
function rss(l, t, h, self) { const x = (v) => esc(v).replace(/&#39;/g, "&apos;"), d = (v) => new Date(v + "T08:00:00Z").toUTCString(); return `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>${x(t)}</title><link>${URLB}${h}</link><description>Offres d'aide à domicile et d'auxiliaire de vie.</description><language>fr-fr</language><lastBuildDate>${d(JOUR)}</lastBuildDate><atom:link href="${URLB}${self}" rel="self" type="application/rss+xml"/>\n${l.slice(0, 100).map((o) => `<item><title>${x(o.title)}, ${x(o.city)}</title><link>${URLB}/offre/${o.slug}/</link><guid isPermaLink="true">${URLB}/offre/${o.slug}/</guid><pubDate>${d(o.publishedAt)}</pubDate><description>${x(`${o.employer}, ${o.city} (${o.departmentName}). ${quand(o)}.`)}</description></item>`).join("\n")}\n</channel></rss>\n`; }
ecrit("/rss.xml", rss(tout, "AuxiEmploi", "/", "/rss.xml"));
ecrit("/sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${plan.map((p) => `<url><loc>${URLB}${p}</loc>${/^\/$|emploi/.test(p) ? `<lastmod>${JOUR}</lastmod>` : ""}</url>`).join("\n")}\n</urlset>\n`);
ecrit("/robots.txt", `User-agent: *\nAllow: /\n\nSitemap: ${URLB}/sitemap.xml\n`); ecrit("/.nojekyll", "");
ecrit("/data/offers.json", JSON.stringify({ generatedAt: JOUR, offers: tout.map(({ apply, pay, contract, ...o }) => o) }));
fs.mkdirSync("data", { recursive: true }); fs.writeFileSync(etatF, JSON.stringify({ jour: JOUR, ouihelp: oh.out.length, public: sp.out.length, fichier: sp.fichier, departements: DEPS.length, villes: villes.length }, null, 1) + "\n");
console.log(`${tout.length} offres (${oh.out.length} Ouihelp, ${sp.out.length} publiques), ${DEPS.length} départements, ${villes.length} villes, ${plan.length} pages à indexer`);
if (oh.rejet.length + sp.rejet.length) console.log("Écartées :", oh.rejet.length + sp.rejet.length, [...oh.rejet, ...sp.rejet].slice(0, 40).join(" ; "));
