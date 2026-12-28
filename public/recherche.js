(function () {
  const configNode = document.getElementById("auxi-config");
  const results = document.getElementById("resultats");
  const form = document.querySelector("form.search");
  if (!configNode || !results || !form) return;

  const config = JSON.parse(configNode.textContent);
  const base = config.base || "";

  const params = new URLSearchParams(window.location.search);
  if (config.scope === "home" && params.get("departement")) {
    const slug = params.get("departement");
    params.delete("departement");
    params.delete("page");
    const query = params.toString();
    window.location.replace(base + "/emploi/departement/" + encodeURIComponent(slug) + "/" + (query ? "?" + query : ""));
    return;
  }

  function esc(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function norm(value) {
    return String(value ?? "")
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .toLowerCase()
      .replace(/['’]/g, " ")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  }

  function formatDate(value) {
    if (!value) return "";
    const text = String(value);
    const date = /^\d{4}-\d{2}-\d{2}$/.test(text) ? new Date(text + "T12:00:00+01:00") : new Date(text);
    if (Number.isNaN(date.getTime())) return "";
    return new Intl.DateTimeFormat("fr-FR", {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "Europe/Paris",
    }).format(date);
  }

  function placeLine(offer) {
    const place = offer.locationLabel && String(offer.locationLabel).includes(",")
      ? offer.locationLabel
      : offer.city || offer.locationLabel || "Lieu à préciser";
    const bits = [offer.employer, place];
    if (offer.departmentName && !String(place).includes(offer.departmentName)) bits.push(offer.departmentName);
    return bits.filter(Boolean).join(" · ");
  }

  function cardWhen(offer) {
    if (offer.source === "csp" && offer.expiresAt) return "Annonce en ligne jusqu'au " + formatDate(offer.expiresAt);
    const updated = formatDate(offer.updatedAt);
    const published = formatDate(offer.publishedAt);
    if (updated && updated !== published) return "Mise à jour le " + updated;
    if (published) return "Publiée le " + published;
    return "";
  }

  function card(offer) {
    const when = cardWhen(offer);
    const tags = (offer.tags || [])
      .map((tag) => `<li class="tag tag-${esc(tag.id)}">${esc(tag.label)}</li>`)
      .join("");
    const ref = offer.source === "csp" && offer.reference ? `<p class="ref">Réf. ${esc(offer.reference)}</p>` : "";
    return `<article class="card">
      <h2><a href="${esc(base)}/offre/${esc(offer.slug)}/">${esc(offer.title)}</a></h2>
      <p class="where">${esc(placeLine(offer))}</p>
      <ul class="tags">${tags}</ul>
      ${when ? `<p class="when">${esc(when)}</p>` : ""}
      ${ref}
    </article>`;
  }

  function scopeOf(offers) {
    if (config.scope === "department") {
      return offers.filter((offer) => offer.departmentCode === config.departmentCode);
    }
    if (config.scope === "city") {
      const city = norm(config.city);
      return offers.filter((offer) => offer.departmentCode === config.departmentCode && norm(offer.city) === city);
    }
    return offers;
  }

  function filterOffers(offers, query) {
    const needle = norm(query.q || "");
    return offers.filter((offer) => {
      if (query.temps === "plein" && offer.timeType !== "plein") return false;
      if (query.temps === "partiel" && offer.timeType !== "partiel") return false;
      if (query.temps === "etudiant" && !offer.student) return false;
      if (query.secteur === "public" && offer.sector !== "public") return false;
      if (query.secteur === "prive" && offer.sector !== "prive") return false;
      if (!needle) return true;
      const haystack = norm(
        [
          offer.title,
          offer.employer,
          offer.city,
          offer.locationLabel,
          offer.departmentName,
          offer.departmentCode,
          offer.departmentSlug,
          ...(offer.tags || []).map((tag) => tag.label),
        ].join(" "),
      );
      return haystack.includes(needle);
    });
  }

  function countText(filtered, total) {
    if (!filtered.length) {
      return config.scope === "home"
        ? "Aucune offre ne correspond à cette recherche."
        : "Aucune offre ne correspond, sur " + total + " au total.";
    }
    if (config.scope !== "home" && filtered.length !== total) {
      const word = filtered.length > 1 ? "offres" : "offre";
      return filtered.length + " " + word + " après filtres, sur " + total + ".";
    }
    const pub = filtered.filter((offer) => offer.sector === "public").length;
    const priv = filtered.length - pub;
    const head = filtered.length === 1 ? "1 offre ouverte" : filtered.length + " offres ouvertes";
    if (config.scope === "home") return head + ". " + pub + " dans le service public, " + priv + " chez un employeur privé.";
    return head;
  }

  function readQuery() {
    const current = new URLSearchParams(window.location.search);
    const page = Number.parseInt(current.get("page") || "1", 10);
    return {
      q: (current.get("q") || "").trim(),
      temps: current.get("temps") || "",
      secteur: current.get("secteur") || "",
      page: Number.isFinite(page) && page > 0 ? page : 1,
    };
  }

  function syncForm() {
    const query = readQuery();
    if (form.q) form.q.value = query.q;
    if (form.temps) form.temps.value = ["plein", "partiel", "etudiant"].includes(query.temps) ? query.temps : "";
    if (form.secteur) form.secteur.value = ["public", "prive"].includes(query.secteur) ? query.secteur : "";
  }

  function render(offers) {
    const pool = scopeOf(offers);
    const query = readQuery();
    const filtered = filterOffers(pool, query);
    const size = config.pageSize || 12;
    const pages = Math.max(1, Math.ceil(filtered.length / size) || 1);
    const page = Math.min(query.page, pages);
    const start = (page - 1) * size;
    const items = filtered.slice(start, start + size);
    const counter = document.getElementById("compteur");
    if (counter) counter.textContent = countText(filtered, pool.length);
    if (!filtered.length) {
      results.innerHTML = `<div class="empty">
        <h2>Aucune offre ne correspond</h2>
        <p>Essayez un autre mot, ou enlevez un filtre.</p>
        <p><a class="btn btn-secondary" href="${esc(window.location.pathname)}">Tout effacer</a></p>
      </div>`;
      return;
    }
    const path = window.location.pathname;
    const link = (target) => {
      const next = new URLSearchParams(window.location.search);
      next.delete("departement");
      if (target <= 1) next.delete("page");
      else next.set("page", String(target));
      const text = next.toString();
      return path + (text ? "?" + text : "");
    };
    const prev = page > 1 ? `<a class="btn btn-secondary" href="${esc(link(page - 1))}">Page précédente</a>` : "";
    const next = page < pages ? `<a class="btn btn-secondary" href="${esc(link(page + 1))}">Voir plus</a>` : "";
    const pager = pages > 1 ? `<nav class="pager" aria-label="Pages de résultats">${prev}<p>Page ${page} sur ${pages}</p>${next}</nav>` : "";
    results.innerHTML = `<div class="results">${items.map(card).join("")}</div>${pager}`;
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = new FormData(form);
    const next = new URLSearchParams();
    const q = String(data.get("q") || "").replace(/\s+/g, " ").trim();
    const temps = String(data.get("temps") || "");
    const secteur = String(data.get("secteur") || "");
    const departement = String(data.get("departement") || "");
    if (q) next.set("q", q);
    if (["plein", "partiel", "etudiant"].includes(temps)) next.set("temps", temps);
    if (["public", "prive"].includes(secteur)) next.set("secteur", secteur);
    const query = next.toString();
    const suffix = query ? "?" + query : "";
    const target = departement
      ? base + "/emploi/departement/" + encodeURIComponent(departement) + "/" + suffix
      : base + "/" + suffix;
    window.location.assign(target);
  });

  fetch(base + "/data/offers.json")
    .then((response) => {
      if (!response.ok) throw new Error("index");
      return response.json();
    })
    .then((payload) => {
      const offers = Array.isArray(payload) ? payload : payload.offers || [];
      syncForm();
      render(offers);
    })
    .catch(() => {});
})();
