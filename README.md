# OLG Prize Finder

A calm, readable explorer for OLG's public INSTANT unclaimed-prize report.

## Preview locally

```powershell
npm run build:data
npm run serve
```

Then open `http://127.0.0.1:4173`.

## Nightly refresh hook

The site is prepared for a nightly hosted job. Install dependencies once, then schedule:

```powershell
npm install
npm run refresh
```

The refresh makes two page visits—one to the prize report and one to the game catalogue—then rebuilds the local data file. Ticket artwork is cached, so only newly discovered images are downloaded. It does not loop through retailer pages or repeatedly request OLG.

The exact scheduler should be wired when a hosting provider is chosen. No Git repository, GitHub project, or deployment has been created.
