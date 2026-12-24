# Portfolio site

My project page, at https://sagarkatakwar.github.io. It is plain HTML, CSS and JavaScript, with nothing to install or build.

## Files

| File | What it is |
|---|---|
| `index.html` | All the text and links |
| `style.css` | Layout and colours, light and dark |
| `signal.js` | The sensor plot and its Kalman filter |
| `figures/` | One pipeline figure for each project, copied from `docs/pipeline.svg` in its repo |

## See it on your computer

```
python -m http.server 8000
```

Then open http://localhost:8000.

## Put it online with GitHub Pages

1. Create a public repo named exactly `sagarkatakwar.github.io`. GitHub uses that name for the main address of an account.
2. Push these files to the `main` branch, with `index.html` at the top level and not inside a folder.
3. In the repo, open Settings, then Pages. Under "Build and deployment", choose "Deploy from a branch", then `main` and `/ (root)`, and save.
4. Wait a minute or two and open https://sagarkatakwar.github.io.

After that, every push to `main` updates the site.
