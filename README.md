# AuxiEmploi

Offres d'aide à domicile et d'auxiliaire de vie. Le site se met à jour tout seul chaque matin (`.github/workflows/site.yml`).

- `npm ci && npm run build && npm test` : construit le site dans `dist/`.
- `config.json` : adresse du site, e-mail de contact (vide = pas de page Employeurs), nombre d'offres minimum pour créer une page ville.
- Sources : Choisir le Service Public (data.gouv.fr, Licence Ouverte 2.0) et le tableau d'offres public d'Ouihelp.
- Si une source tombe en panne, la publication s'arrête et la version de la veille reste en ligne.
