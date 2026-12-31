# MaisonPrivé

Volledige advertentieplatform voor privé, escort en massage.

## Lokaal starten
```bash
node server/index.js
```
Open http://localhost:3000

## Deployment (Railway / Render / VPS)

1. Push de map `maisonprive` naar een GitHub-repo.
2. Maak een nieuw project aan op Railway of Render.
3. Verbind met de GitHub-repo.
4. Startcommand: `npm start` of `node server/index.js`
5. Zet de PORT environment variable (wordt automatisch gezet op de meeste platforms).

## Domein
- Registreer maisonprive.be (of .com) bij een registrar.
- Wijzig de DNS naar je hostingprovider.
- Activeer HTTPS (automatisch op Railway/Render, of via Cloudflare).

## Volgende stappen
- Echte database (PostgreSQL)
- Betalingen (Stripe/Mollie)
- E-mail
