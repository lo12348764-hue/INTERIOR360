# INTERIOR360

This project runs locally as a single Astro dev server.

Notes:
- One local server, one port.
- No dashboards yet.
- No database connected.
- No extra backend services required for local work.
- Working folder: `E:\INTERIOR360` (keep the path ASCII — the dev server then runs straight from it and picks up edits live).

## Run project

Command:

```powershell
cd "E:\INTERIOR360"
npm.cmd run dev -- --host 127.0.0.1 --port 4321
```

Batch file:

```powershell
.\start-local-site.cmd
```

Local URL:

```text
http://127.0.0.1:4321
```

## Build project

Command:

```powershell
cd "E:\INTERIOR360"
npm.cmd run build
```

Batch file:

```powershell
.\build-site.cmd
```

## Pages

- Russian: `/` (homepage sections: concepts, residential, townhouses, brand spaces, furniture and decor), `/portfolio/`, `/portfolio/<slug>/`, `/services/`, `/calculator/`, `/about/`, `/blog/`, `/contact/`
- English: the same pages under `/en/`
- The header item "Портфолио" / "Portfolio" opens the project `portfolio/organicheskaya-bashnya/` directly, while `/portfolio/` keeps the full catalogue of 38 projects.

## Project structure

```text
src/pages/           routes (index, portfolio, portfolio/[slug], services, calculator, about, blog, contact + /en mirror)
src/pages/portfolio/[slug].astro   three-column project page: image left, description centre, similar projects right
src/data/            content: site.ts (navigation, studio, portfolio cases), projects.ts (28 visualizations),
                     projects-en.ts (English copy), portfolio-catalog.ts (catalogue of 38 projects + homepage groups)
src/layouts/         SiteLayout.astro — header, footer, brief modal, card parallax script
public/styles/       site.css — shared styles
public/images/       renders and photos (channel/ is the main set)
```
