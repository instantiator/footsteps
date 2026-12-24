# 👣 Footsteps

Footsteps is a game engine for home-spun, escape room style puzzle adventures.

[![Quality gate](https://github.com/instantiator/footsteps/actions/workflows/check.yaml/badge.svg)](https://github.com/instantiator/footsteps/actions/workflows/check.yaml)

## Getting started

```bash
# clone this repository
git clone https://github.com/instantiator/footsteps.git

# enter the repository
cd footsteps

# install pre-requisites
npm install

# start footsteps
npm run dev
```

If `npm run dev` or `npm run build` fails with errors from files inside `node_modules`, run `npm ci`. It reinstalls everything, and repairs damaged files. `npm install` doesn't, as it only checks package versions.

## About Footsteps

Footsteps is a React application written in Typescript and built with Vite.

### What needs the internet

The app and its sample games run from this site alone, including camera mode with its default vision model (BodyPix,
bundled under `public/models`, fetched by `scripts/fetch-models.sh`). Camera frames never leave the device. These
still load from elsewhere at play time, so they need an internet connection:

- the camera's other vision models (`?visionModel=movenet` or `mediapipe`), from Google's storage;
- games and resources from remote repositories, and any `url` resources a game names.

A game's landing page warns when the browser is offline.

### Documentation

Served locally by `./start-static.sh`:

- Documentation: <http://localhost:4173/docs/>
- API reference: <http://localhost:4173/docs/tsdoc/>

## Licence

Footsteps is released under the [MIT license](LICENSE). Its dependencies' licences are listed on the app's
`/dependencies` page.
