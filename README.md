# Kainat Asghar — portfolio

My personal site: a single page where scrolling moves a camera through a 3D world, with a small live scene for each project.

- **Hero:** my name built from rigid-body blocks. Click to throw a ball and knock it down; press `R` to rebuild and `D` for an engine-style debug view (contacts, normals, broadphase grid).
- **Projects:** Knockdown (custom physics engine), Tower Defence, Traffic Out, FourierLearn, FL aggregation research, NeuroScan, Firewall Forge and AlignAI, each with its own animated scene.
- **Off the clock:** 3D versions of keychains from my polymer clay studio, [KLAYM](https://www.instagram.com/kklaym/).
- Light and dark themes, and optional soft sound effects generated with the Web Audio API.

Built with plain HTML, CSS and JavaScript, [Three.js](https://threejs.org/) and [cannon-es](https://github.com/pmndrs/cannon-es). No build step.

## Run it locally

The page uses ES modules, so open it through a local server rather than by double-clicking `index.html`:

```bash
python -m http.server 8000
```

Then visit <http://localhost:8000>.

## Structure

```
index.html            page content
css/style.css         layout, themes, motion
js/main.js            3D world, physics and scenes
js/ui.js              page motion, theme and debug toggles
js/sound.js           synthesized sound effects
assets/               résumé PDF and favicon
```
