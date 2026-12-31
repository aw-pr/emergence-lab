# Site faults found while rewriting the essays

Cards 228 to 233 rewrote 18 essays and checked every sentence against the running
code. The writers left faults in the sims and in the site's own text alone, as out
of scope. This is the list. Nothing here is carded.

"Confirmed" means the orchestrator reread the code or text, or reran the measurement,
on 2026-12-28. "Reported" means a card's worker measured or read it and it has not
been rechecked separately. Line-level evidence is in each card's ledger,
`state/uat/<stage>/claims.md`, on the machine that ran the cards.

## Sims that do not do what they should

| Sim | Fault | Status |
|---|---|---|
| Ising | The random numbers (`random()` in `src/sims/ising-model/kernel.ts`, xorshift32) bias large grids, which behave as if cooler than **Temperature** says. All up at 2.6, a 1440x900 grid is 85% up after 600 frames; with `Math.random` it is 51%. A 390x700 grid reads 51% either way. A desktop therefore does not open at the critical point. The essay describes the fault, so fixing it means editing the essay. | Confirmed |
| Belousov-Zhabotinsky | The opening spiral is painted by a formula and is gone in under 20 seconds. The model then makes fine marbling, not the spirals and target waves the subtitle and catalogue promise. | Reported |
| Gray-Scott | The Mitosis preset does not divide by itself. Its discs settle and stop until the visitor presses on the picture. | Reported |
| Cyclic automaton | The Turbulence preset can freeze completely on small grids (step 2,459 at 256x200). | Reported |
| Lenia | The bodies mostly hold their places. The subtitle and About say they glide. | Reported |
| Julia set | The "Dendrite seed" preset (c = -0.8 + 0.156i) is not a dendrite. The seed is outside the Mandelbrot set, so it gives dust. | Reported |
| Burning Ship | With WebGL 2 the ship is drawn upside down; the Canvas fallback draws it upright. A choice, since both are published. | Reported |
| Fractals | The Zoom slider is linear over an enormous range, so the smallest drag is a huge jump. | Reported |
| Fractals | In the Canvas fallback, points that never escape change colour on Julia set and Burning Ship, but not on Mandelbrot. | Reported |

## About text (`src/app/about.ts`)

| Entry | Fault | Status |
|---|---|---|
| Boids | Says a click makes the birds swoop away. On desktop a click drops a boulder; on phones and tablets it does nothing. | Text confirmed, behaviour reported |
| Belousov-Zhabotinsky | Says a press sends out a circular front and that cutting a front makes a spiral. In tests no ring formed. | Text confirmed, behaviour reported |
| Ising | Says a pressed patch holds and grows below the critical point. With no field it shrinks and vanishes. Also says Onsager proved Ising wrong; Peierls had shown the transition in 1936. | Text confirmed, behaviour reported |
| Sandpile | Says the terraces settle the same way regardless of where you pour. Only the order makes no difference, and only at threshold four. | Confirmed |
| Lorenz | Ties the 1961 rounding incident (a twelve-variable model) to the three equations of 1963. | Reported |
| Halvorsen | Says each equation subtracts four times the next variable and the square of the one after. The code subtracts four times both others and the square of the next. | Confirmed |
| Cyclic automaton | Gives the phases as droplets, defects, demons, spirals. The paper's order is debris, droplets, defects, demons. Also says nothing is ever stable; threshold 2 at 23 states freezes. | Text confirmed |
| Physarum | Says the organism reproduced the Tokyo rail network's topology. The paper found comparable performance. | Text confirmed |
| Diffusion-limited aggregation | Says a walker freezes when it touches. At the opening settings about 45 touches in 100 stick. Lists coral and lightning; lightning belongs to a related model. | Text confirmed |
| Svensson | Claims a strong left-right symmetry the formula does not imply. | Text confirmed |
| Clifford and De Jong | Says De Jong's map spread through Usenet. The confirmed source is Scientific American, July 1987. | Text confirmed |
| Kuramoto | Cites the Millennium Bridge, and gives an exact threshold without saying it belongs to all-to-all coupling. | Text confirmed |
| Brian's Brain | The date and the MIT Logo group are unsupported by the sources checked, and "every pattern is a wave" conflicts with its oscillators. | Text confirmed |
| Burning Ship, Mandelbrot | Burning Ship says self-similarity is broken, but small ships recur. Mandelbrot says "self-similar at every zoom"; the copies are near copies. | Text confirmed |

## Help text beside the controls

| Where | Fault | Status |
|---|---|---|
| Many sims | "Only takes effect on the next reset". On the page, moving these sliders restarts the run at once. | Text confirmed, behaviour reported |
| Mandelbrot, Julia set, Burning Ship | Max iterations is "ignored while adaptive detail is on". Adaptive detail adds to it. | Text confirmed, behaviour reported |
| Belousov-Zhabotinsky | Damping above about 0.04 is said to go flat within a few hundred steps. At 0.04 it was still moving at step 3,000. | Text confirmed, behaviour reported |
| Kuramoto | Phase noise is said to dissolve vortices into speckle. At its top value the picture measured the same as at zero. | Text confirmed, behaviour reported |
| Diffusion-limited aggregation | Walkers per step says zero pauses growth without resetting, and in the next sentence that changing it resets the cluster. | Confirmed |
| Lorenz | Rho "below about 24" is not right at the opening sigma of 14, where the figure is about 26.65. | Reported |
| Boids | Separation radius is said to matter only below Visual radius. It acts above it too, and opens above it. | Reported |
| Game of Life | A Survive min below 2 is said to make isolated cells die faster. It lets them survive. | Reported |

## Gap in an essay

The Lorenz page labels two controls "Trail history" and "Trace detail"; the kernel
calls them Fade and Steps per frame. Card 231's frozen test knew only the kernel
names, so the essay mentions neither control.
