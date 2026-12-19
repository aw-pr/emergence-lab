# Target artwork for the Levin demos

The pictures the small networks learn to draw and the neural cellular
automaton grows. Both are original to this project, so no third-party licence
travels with them.

| File | What it is |
|---|---|
| `planarian.svg` | The source drawing: a planarian flatworm seen from above, after the animal Michael Levin's lab regenerates. Drawn for this repo on 2026-11-27. |
| `planarian-40.png` | The 40 by 40 RGBA render every kernel and training run uses. sha256 `be2f9f976069293f1c9f3914725e320df9e2deca4aa7d8acf6ee00971d0e9284` |
| `aw-mark-256.png` | The operator's AW mark, reduced from the site's 970 pixel original. From 2026-12-19 also the picture the two networks learn at 256 by 256. sha256 `c60a4ea51aacd7f823149c15bc71df74ce92622508aabfb8923bc08bed664cd3` |
| `aw-mark-40.png` | The 40 by 40 RGBA render. sha256 `37a4e6077f04904d95e8b804008fbc15683d2d048b570508a483715de7edc45e` |
| `planarian-64.png` | The planarian at 64 by 64, for the two networks that learn a picture in the browser. sha256 `9feebbf129597094c0085be87dbb621d844f8c5a8cde5af782c3eed0334e42b9` |
| `aw-mark-64.png` | The AW mark at 64 by 64, reduced from `aw-mark-256.png`. sha256 `d93f642b6dda3a43237be0bee693248c6cdbbefbe2a876adaf32ac0ed0251eed` |
| `butterfly.svg` | The source drawing of the butterfly the operator chose on 2026-12-05 as the picture the three picture sims open on. Written by `candidates/build.mjs`. |
| `butterfly-96.png` | The butterfly at 96 by 96, the target the neural cellular automaton grows. sha256 `f6296ab476c7e13177e9efc7e1451de006f2d9549f2f87dcb0084cf2ebbebdc1` |
| `butterfly-64.png` | The butterfly at 64 by 64, for the two networks. sha256 `108e2e3ab1e5baebad423920e16f014df6e3961517f602d4c4a545dca2eb57db` |
| `butterfly-256.png` | The butterfly at 256 by 256, the drawing the two networks learn from 2026-12-19. sha256 `b54a022f1af9694ba3120ba83c39d83ccc16fbc4a5967fec067fa1d832c45527` |
| `planarian-256.png` | The planarian at 256 by 256, for the same two networks. sha256 `16054301d16d62b0634f63351750bdb3e23ad995138e4ced01ddfce9537c104d` |
| `candidates/` | The drawings the operator chose from, and the script that writes them. The two contact sheets are in `docs/plans/assets/`. |

Re-render a drawing with `rsvg-convert -w 40 -h 40 planarian.svg -o planarian-40.png`,
changing the size and the name for the 64, 96 and 256 pixel files (librsvg 2.63.4
reproduces them byte for byte). `aw-mark-64.png` came from Pillow 13.0.0:
`Image.open("aw-mark-256.png").convert("RGBA").resize((64, 64), Image.LANCZOS)`.
The committed bytes are the reference; each sha256 above is what the code that
reads a file checks.

A training run records the sha256 of the target it used, so changing a file
that weights were trained on means retraining and re-exporting those weights.
New sizes are added beside the old files, never in place of them.
