# MathCraft2 on WebOS

Open **Programming → MathCraft2**. The browser notebook runs its symbolic
engine in a WASM worker. The source build uses `scripts/build-wasm.sh`. The
WebOS viewer accepts the verified package via `--mathcraft2-site`.

## Two-cell phone workflow

1. In the first cell, type `n = 7` and put `n` on the second line. Tap
   **Run**. The result is 7.
2. In the second cell, type `n**2 + 1`. Tap **Run**. The result is 50 because
   the notebook shares variables across cells.
3. Tap **Save as** and choose a folder in My Files. The suggested name is
   `MathCraft2.mathcraft2`. A bare filename also saves with the
   `.mathcraft2` extension.
4. Close the notebook. In Files, select it and tap **Open**. Confirm the two
   sources are editable, then run both cells in order to see 7 and 50 again.

[Calculation](portrait-result.png) · [Saved notebook](portrait-saved.png) ·
[Editable notebook reopened from Files](portrait-reopened.png)

Captured on a physical Galaxy S10+ in portrait with Chrome 158.0.8127.92
against an isolated WebOS build. The guest workflow also passed on the Moto G
5G in landscape, touch-tablet emulation and desktop Chromium. A disposable
signed-in desktop session reopened the server-backed notebook in a fresh
browser context.

Desktop covered cell authoring, shared state, Reset variables, keyboard and
button execution, Save As, a second save, normal Files reopen, and syntax
recovery with cancel preserving edits. The native plotting and advanced
desktop notebook interfaces are outside this browser-workflow evidence.
