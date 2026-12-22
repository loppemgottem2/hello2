# Rid the Thing

A first-person survival horror game for the browser. You are in a rusted, half-dark facility that is laid out differently every round. Something black with a head is folded up inside it. Find it, hit its hiding place to drive it out, and get handcuffs on it within 30 minutes. After that it comes out by itself.

## Play

Open `index.html` in a browser. It is one file with everything inside, so it works from disk or from any static host. A computer with a real graphics card and headphones is best. There are touch controls for phones.

| Key | Does |
| --- | --- |
| W A S D, mouse | Walk, look |
| Shift, Space, C | Run; jump, swim up or climb out; crouch or dive |
| E | Pick up, eat, drink, open. Hold it to handcuff the thing |
| Left click | Hit |
| Hold right click or R | Press with your hand to test whether something holds |
| F, Q | Flashlight on or off, put it away |
| G, 1 to 9 | Throw scrap, use an item |
| Tab | Free the cursor to press the bars and read what they mean |
| Esc | Pause, notes, settings |

The controls are also on the pause screen.

Add `?seed=123` to the address to play a particular layout, or `?lowres` for a slow machine.

## How it goes

- The thing makes one faint scratch about every 5.2 minutes. Notes on the walls and floors narrow it down.
- You need the handcuffs before you drive it out. Without them it slips away and hides somewhere else.
- The blood at the top left is your health. The twelve bars at the top right are what is wrong with you.
- Water, food, stairs and metal are not all safe. Test, throw scrap, and look before you step.

## Build and test

```
npm install
npm run build      # bundles src/ into index.html
npm test           # checks that generated layouts are always connected
npm run test:play  # plays the real game in headless Chromium: add seeds after --
```

The code is in `src/`. It uses three.js, and every texture, model and sound is generated in code.
