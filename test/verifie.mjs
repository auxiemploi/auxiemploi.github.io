// Contrôles après génération : liens, contenus vides, doublons. Une erreur bloque la publication.
import fs from "node:fs"; import path from "node:path";
const D = "dist", pages = [], pb = []; (function w(d) { for (const f of fs.readdirSync(d, { withFileTypes: true })) f.isDirectory() ? w(path.join(d, f.name)) : f.name.endsWith(".html") && pages.push(path.join(d, f.name)); })(D);
let liens = 0; const titres = new Map();
for (const p of pages) {
  const t = fs.readFileSync(p, "utf8"); if (/undefined|NaN|\[object|>null</.test(t.replace(/<script[\s\S]*?<\/script>/g, ""))) pb.push("valeur vide : " + p);
  for (const [, h] of t.matchAll(/(?:href|src)="(\/[^"?#]*)/g)) { liens++; const f = path.join(D, h); if (!fs.existsSync(h.endsWith("/") ? path.join(f, "index.html") : f)) pb.push(`lien cassé ${h} dans ${p}`); }
  if (!t.includes("noindex")) { const x = /<title>(.*?)</.exec(t)[1]; if (titres.has(x)) pb.push("titre en double : " + x); titres.set(x, p); }
}
const { offers } = JSON.parse(fs.readFileSync(D + "/data/offers.json", "utf8")); for (const o of offers) if (!fs.existsSync(`${D}/offre/${o.slug}/index.html`)) pb.push("fiche absente : " + o.slug);
console.log(`${pages.length} pages, ${liens} liens, ${offers.length} offres, ${pb.length} problème(s)`); if (pb.length) { console.error(pb.slice(0, 20).join("\n")); process.exit(1); }
