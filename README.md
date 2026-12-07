# Stellar Drift

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/67-liu/stellar-drift/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/67-liu/stellar-drift/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

Pilot a three-ship survey fleet through six sites before the mission clock or fuel runs out. Choose between a sheltered fuel port and a shortcut through the ion front. Decode a beacon to open the fourfold Void Relay archive, then bring its recorder back to Haven Prime. Charting all six sites also completes the expedition.

When a plotted burn crosses the ion front, select Cut through or Skirt front on the bridge. The outside arc uses a correction burn and another day to avoid the hull strike. A scan reveals the site's interior and surface contact. Its field record forecasts the two possible outcomes. The sector atlas keeps the actual flight track and files the expedition's archive and fuel ledger on return.

Kestrel Quay sends two optical returns. The curvature ring buffers older light as the fleet moves away from the port. At the outer baseline, compare the dark dock with its eight-day exposure, scrub the departure, mark a bearing and send the rescue probe. Bringing the lifeboat to Haven earns 20 archive points. The same transmission can be inspected from Ember Core's field record. The two registered harbor views are an original generated environment atlas stored locally; the moving contacts, optical layers and rescue flight are rendered by the game.

A spacetime rift bends the starlight between Haven and Ember. Select the seam or press G to inspect it, then choose Enter rift to leave normal space. Beyond it, a sailwhale sings above an auroral ocean. Steer through the gaps in its wake with a finger or the arrow keys. Bank 6 or 15 archive, or follow the final band for 30 and a lee chart worth four fuel on the next direct ion crossing. Deeper misses cost the loose samples and six hull. Steer to the amber return aperture and hold your altitude to bring your samples back to the entry coordinates. An emergency tether can recall the fleet with empty hands. The sailwhale and atmospheric backdrop are original generated local art.

Haven Prime is a larger ocean colony with a rotatable surface globe. Select Haven, open Surface ports and choose Tidewater for fuel or Aurora for hull repairs. Each expedition has one berth and a descent costs one day. Each coast has a separate illustrated berth where the fleet arrives. Line up the port with the landing meridian for four extra supplies. The procedural surface and coastal night lights are baked locally with node tools/bake-haven.mjs.

The central sun has a granular photosphere, sunspots and moving prominences. Flagship and escort shields react independently to debris and surface contact. A manual planetary impact pushes the flagship back into flight.

The five planets orbit the sun at different speeds and rotate on tilted axes. Haven's clouds drift across its coastlines. Titan's Rest has shearing cloud belts, ring shadows and a transiting moon. Active fissures remain visible on Ember's night side. Open the starmap and drag Orbit forecast to see the next two minutes of motion. Plotted burns lead the destination and the fleet follows its orbit after arrival until you apply thrust. The station stays at its charted position.

The flight deck follows the fleet through a compact cluster of fully textured worlds. The destination arrows and sector atlas select the next course. Route controls and readings sit at the edge of the bridge. Charged filaments mark the ion front, and the central sun catches the hulls as the three ships turn.

## Play locally

Run node serve.ts with Node 22.18 or newer and open http://localhost:8080. Select a planet with a click or double-click to fly there. Shift overloads the warp ring, 1–3 switch reactor modes, E launches a probe, and Space starts a survey. Press Space again at the spectral peak to lock resonance and save the survey day. Autopilot pays the displayed fuel and time on departure. Manual thrust spends fuel as you fly. M opens the sector atlas.

## Build

Set MAKEFUN_OUTPUT_DIR to an empty output directory and run node main.ts to package the game, screenshots and dossier. The runtime uses local assets, Canvas 2D and Web Audio.
