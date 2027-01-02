# 👣 Footsteps

Footsteps is a game engine for home-spun, escape room style puzzle adventures.

It's built to use cheap kit you've probably already got: A laptop, and a good old webcam.

## Gameplay

Players participate in games, by stepping in front of a web cam suspended above their heads. Games are played in third person perspective.

Footsteps is customisable, and you can write your own games.

<img src="./docs/screens/setup-illustration.png" alt="An illustration of setup. A player stands facing a TV screen. Behind them, and overhead, is a webcam pointed at them." style="max-width: 50%;" />

![spideycorn cave](./docs/screens/spidey-cave.gif "An animation from a couple of screenshots: A player stands in a cave, with mist swirling around their ankles. Brightly coloured cartoon spideycorns (you know! spiders with unicorn horns!) hang from the ceiling.")

(Stick figure from [OpenMoji](https://openmoji.org/).)

## Getting started

[![Quality gate](https://github.com/instantiator/footsteps/actions/workflows/check.yaml/badge.svg)](https://github.com/instantiator/footsteps/actions/workflows/check.yaml)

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

### Documentation

The documentation is served locally.

Launch an instance of footsteps with: `./start-static.sh`, then:

- The docs are at: <http://localhost:4173/docs/>
- The API reference is at: <http://localhost:4173/docs/tsdoc/>

## Licence

Footsteps is released under the [MIT license](LICENSE).
