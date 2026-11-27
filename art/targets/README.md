# Target artwork for the Levin demos

The pictures the small networks learn to draw and the neural cellular
automaton grows. Both are original to this project, so no third-party licence
travels with them.

| File | What it is |
|---|---|
| `planarian.svg` | The source drawing: a planarian flatworm seen from above, after the animal Michael Levin's lab regenerates. Drawn for this repo on 2026-11-27. |
| `planarian-40.png` | The 40 by 40 RGBA render every kernel and training run uses. sha256 `be2f9f976069293f1c9f3914725e320df9e2deca4aa7d8acf6ee00971d0e9284` |
| `aw-mark-256.png` | The operator's AW mark, reduced from the site's 970 pixel original. |
| `aw-mark-40.png` | The 40 by 40 RGBA render. sha256 `37a4e6077f04904d95e8b804008fbc15683d2d048b570508a483715de7edc45e` |

Re-render the planarian with `rsvg-convert -w 40 -h 40 planarian.svg -o planarian-40.png`.
A training run records the sha256 of the target it used, so changing either
40 pixel file means retraining and re-exporting the weights that name it.
