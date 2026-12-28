# My CV, as a star system

**[vic-lab.dev](https://vic-lab.dev)**, running on [my own homelab](https://github.com/VictorS-UCLL/vicLab).

![The star system. A planet was hit, and the page says: "Self-heal. Pieces of Cloud Ops are missing, so the loop prints them again."](docs/self-heal.webp)

Every planet is a project, and every moon is a skill I used in it. You can hit a planet with a meteor, throw it
away or blow up the star. It all gets rebuilt, layer by layer.

Nothing tells the page to repair a planet. A loop keeps comparing what should exist with what does exist, and
fixes the difference. That's how Argo CD and Kubernetes work too, and it's why I made this. The loop runs in your
browser. It isn't connected to my cluster.

It's still a normal CV: without JavaScript or 3D you get the same text as a plain page.

## Try it

- **Click** a planet to go to its project
- **Ctrl + click** a planet to send a meteor
- **Drag** a planet away, or throw it
- **Ship a bad version** of Cloud Ops, and see it go back by itself
- **Explore**, then **Chaos mode**: meteors, and some of them tell what really went wrong in my projects

## How it's made

[Astro](https://astro.build) makes the page, [Three.js](https://threejs.org) with React draws the 3D, and the rest
is TypeScript. The loop itself (`src/loop`) knows nothing about 3D, so it can be tested on its own.
[HOW-IT-WORKS.md](HOW-IT-WORKS.md) explains it, and where to change what.

## Run it

You need the Node version from `mise.toml`.

```bash
npm ci
npm run dev      # http://localhost:4321
npm test
npm run build
npm run size     # after a build: fails if the JavaScript is over 350 KB, zipped
```

## How it gets online

1. A pull request here: GitHub runs the tests, builds the container image and tries it.
2. After the merge, GitHub publishes the image and signs it.
3. Renovate sees the new version, and opens a pull request in [vicLab](https://github.com/VictorS-UCLL/vicLab).
4. After that merge, Argo CD puts it live.

The bottom of the page shows these steps for the version you are looking at, with links to check them.

My homelab is one laptop. When it is off, Cloudflare shows [a backup copy](HOW-IT-WORKS.md#when-viclab-is-really-down).

## Credits

The Milky Way is by ESO/S. Brunier, and the clouds on Earth are by Solar System Scope (both CC BY 4.0).
The other pictures are in [CREDITS.md](src/textures/CREDITS.md).
The fonts are Barlow Condensed and Public Sans ([licence](src/fonts/OFL.txt)).
