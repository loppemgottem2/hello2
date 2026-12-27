# Rid the Thing

A first-person survival horror game for the browser. You are in a rusted, half-dark facility that is laid out differently every round. Something black with a head is folded up inside it. Find it, hit its hiding place to drive it out, and get handcuffs on it within 30 minutes. After that it comes out by itself.

![A rusty tank under the round opening](thumb.jpg)

## Play

- **Browser:** https://loppemgottem2.github.io/hello2/
- **Android app:** [download RidTheThing.apk](https://github.com/loppemgottem2/hello2/releases/latest/download/RidTheThing.apk) on the phone and open it to install.

The game is one file, `index.html`, with everything inside, so it also works from disk or any other host. A computer with a real graphics card and headphones is best. There are touch controls for phones.

| Key | Does |
| --- | --- |
| W A S D, mouse | Walk, look |
| Shift, Space, C | Run; jump, swim up or climb out; crouch or dive |
| E | Pick up, eat, drink, open. Hold it for 4 seconds to handcuff the thing, which keeps attacking you while you do |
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
npm run test:audio # clicks through the game and measures the sound that comes out
```

The code is in `src/`. It uses three.js, and every texture, model and sound is generated in code.

## Android app

[Capacitor](https://capacitorjs.com) wraps the game. The app loads the live site, so a change to the game reaches it without reinstalling. With no internet it plays the copy that was packed inside it.

`.github/workflows/android.yml` builds the app and puts it on the Releases page each time the game or the `android/` folder changes on `main`. You can also start it by hand: Actions, Build Android app, Run workflow.

The signing key in `android/app` is public so that builds install over each other. Make a private one before putting the app in a store.

`tools/icons.py` makes the link picture and the icons from a screenshot.
