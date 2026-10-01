# OLG Prize Finder

A calm, readable explorer for OLG's public INSTANT unclaimed-prize report.

## Preview locally

```powershell
npm run build:data
npm run serve
```

Then open `http://127.0.0.1:4173`.

Keep the preview process running while using the site: lazy-loaded images need the server when you scroll. A stopped server can leave an already-loaded page visible with missing images. For public availability, deploy the `dist` directory to a persistent static host; local preview is not hosting.

## Artwork checks

Run `npm run validate:images` then `npm run build:data` to fully decode cached artwork and normalize filenames/content types. Original filenames are retained for older cached pages. `npm test` runs the image validation and retry regressions. Refreshes validate existing and new artwork before replacing the prize snapshot; invalid or missing catalogue images abort the refresh, retaining the previous prize dataset. Only new images are downloaded.

## Nightly refresh hook

The site is prepared for a nightly hosted job. Install dependencies once, then schedule:

```powershell
npm install
npm run refresh
```

The refresh makes two page visits—one to the prize report and one to the game catalogue—then rebuilds the local data file. Ticket artwork is cached, so only newly discovered images are downloaded. It does not loop through retailer pages or repeatedly request OLG.

The exact scheduler should be wired when a hosting provider is chosen. No Git repository, GitHub project, or deployment has been created.
