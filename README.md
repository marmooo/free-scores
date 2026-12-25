# free-scores

Free Classical Sheet Music from Around the World. Discover classical sheet music
with verified licenses, featuring works by Bach, Beethoven, Chopin, and many
more. Explore classical compositions and listen to masterpieces online for free.

This repository deals only with MIDI that can be freely listen, copy, play, etc.
Old music is managed according to the longest protection period in the world to
minimize copyright issues and checks. Currently, we manage music based on the
following simple rules.

- Japanese music
  - died < 1969: 50 years
  - died >= 1969: 70 years
- Others
  - died < 1941: 100 years (Mexico Law)
  - died >= 1941: 106 years = US Hire Law (95 years) + JP warttime addition (11
    years)

## Build

```
bash build.sh
```

## Attribution

- `docs/favicon/favicon.svg` is copied from
  [Noto Emoji Twotone](https://fonts.google.com/noto/specimen/Noto+Emoji)
  licensed under the
  [SIL-OFL-1.1](https://fonts.google.com/noto/specimen/Noto+Emoji/about)
- Instrument icons are copied from [Twemoji](https://github.com/twitter/twemoji)
  licensed under the
  [CC-BY-4.0](https://github.com/twitter/twemoji/blob/master/LICENSE-GRAPHICS)
- Composer portraits under `src/composers/*.webp` are public-domain images from
  [Wikimedia Commons](https://commons.wikimedia.org/). See
  [src/composers/ATTRIBUTION.md](src/composers/ATTRIBUTION.md) for sources.
