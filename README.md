# Kainat Asghar · Portfolio

**This is my personal portfolio website.** I'm a software engineer focused on game systems, real-time simulation and AI, a final-year Computer Science student at FAST-NUCES Lahore, and a part-time game developer at Ten Pixel Studio.

**Live site → [kainat-asghar.github.io](https://kainat-asghar.github.io)**

![The landing page in light mode: my name built from 3D physics blocks](docs/hero-light.png)

## What's on the site

The whole site is one 3D world. Scrolling moves a camera from scene to scene, and each project has a small live demo next to its write-up.

- **My name, in physics.** The landing page spells KAINAT ASGHAR in rigid-body blocks. Click anywhere to throw a ball and knock letters down; they rebuild themselves. Press `D` for an engine-style debug view with contact points, normals and the broadphase grid.
- **Games & simulation:** Knockdown, my custom rigid-body physics engine; a mobile Tower Defence game I'm the sole developer on; and Traffic Out, a grid puzzle with a solvability-by-construction level generator.
- **Research & AI:** FourierLearn, my final year project; my research on federated-learning aggregation and the memory-bandwidth wall; and NeuroScan, a brain tumour MRI classifier.
- **Full-stack & security:** my contributions to Firewall Forge, and AlignAI, a student productivity web app.
- **Off the clock:** 3D versions of real keychains from my polymer clay studio, [KLAYM](https://www.instagram.com/kklaym/).
- **Light and dark mode**, plus optional soft sound effects: the blocks click when they collide.

![The landing page in dark mode](docs/hero-dark.png)

## Contact

- Email: [kainat.bingo@gmail.com](mailto:kainat.bingo@gmail.com)
- LinkedIn: [kainat-asghar-777995231](https://www.linkedin.com/in/kainat-asghar-777995231)
- GitHub: [kainat-asghar](https://github.com/kainat-asghar)

## How it's built

Plain HTML, CSS and JavaScript with [Three.js](https://threejs.org/) for the 3D and [cannon-es](https://github.com/pmndrs/cannon-es) for the physics. Sound is synthesized live with the Web Audio API, so there are no audio files. There's no build step.

```
index.html            page content
css/style.css         layout, light/dark themes, motion
js/main.js            3D world, physics and every scene
js/ui.js              page animations, theme and debug toggles
js/sound.js           synthesized sound effects
assets/               favicon (and résumé)
docs/                 screenshots for this README
```

### Run it locally

The page uses ES modules, so serve it rather than opening `index.html` directly:

```bash
python -m http.server 8000
```

Then open <http://localhost:8000>.

---

© 2026 Kainat Asghar. The code and content of this site are mine; please don't republish it as your own portfolio.
