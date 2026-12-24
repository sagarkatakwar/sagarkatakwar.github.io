# Portfolio site

My portfolio, at https://sagarkatakwar.github.io. It is plain HTML, CSS and JavaScript, with nothing to install or build.

The page is drawn as the route of my college bus, and each section is a stop. The map at the top runs the same Kalman filter as [the bus app](https://github.com/sagarkatakwar/college-bus-tracker), moved from Dart to JavaScript, on a simulated bus. Cut the GPS to see it work.

## Files

| File | What it is |
|---|---|
| `index.html` | The home page |
| `work/` | One case study for each project |
| `style.css` | Layout and colours, light and dark |
| `site.js` | Theme, project filter, previews, the jump menu and the weather chart |
| `bus.js` | The map, the simulated bus and its filter |
| `figures/` | Pipeline figures, copied from `docs/pipeline.svg` in each project |
| `images/` | Previews, screenshots and the picture shown when the site is shared |

The header, jump menu and footer are repeated in all five pages, so a change to one of them has to be made in each.

## See it on your computer

```
python -m http.server 8000
```

Then open http://localhost:8000.

## Publishing

GitHub Pages serves the `main` branch from the top folder, so every push to `main` updates the site.

## Credits

Road data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). Weather data by [Open-Meteo.com](https://open-meteo.com/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The font is [Overpass](https://github.com/RedHatOfficial/Overpass), loaded from Google Fonts.
