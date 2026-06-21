# Satetsu Player

Prototype question: can an invisible cursor magnet make dry iron sand feel tactile in a browser?

Run it with:

```sh
npm install
npm run dev
```

Current scope:

- Vite + TypeScript + Three.js, no React.
- One full-screen WebGL surface with a small reset button.
- The cursor acts as a hidden single-pole magnet.
- Iron sand needles stand near the cursor, lean toward it nearby, drag behind movement, and keep their changed positions.
- Over-dense piles spread slightly into nearby open space.

Reset with the button or the `R` key.
