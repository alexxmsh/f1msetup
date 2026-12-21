# F1M24 Setup & Upgrades

[Open the calculator](https://alexxmsh.github.io/f1msetup/)

A free, unofficial setup calculator for F1 Manager 2024. The calculations run on your device.

1. Choose a circuit and copy the five setup values into the game.
2. After a practice run, select the driver and tap each feedback button until it matches the game. Leave unknown ratings as ???.
3. Select Calculate, copy the new values into the game and repeat. Use Undo to correct a run.
4. Moved a slider by mistake? With all five ratings at ???, press Calculate to restore that driver’s latest suggestion without adding a run.
5. Use the next-circuit arrow when you are ready to start fresh for both drivers.

Hold a driver name to rename it. Open Settings to change the language or theme. On a narrow landscape screen, select a driver in the top bar to see setup and feedback side by side.

## Upgrades
Select the logo to switch between Setup and [Upgrades](https://alexxmsh.github.io/f1msetup/development.html). Enter your investment budget, available engineers, design slots, CFD and wind tunnel hours, then set the grid positions and strategy. Estimates depend on the reference profile. Customization is optional. Design times exclude manufacturing.

The two tools share language and theme settings. Development inputs stay in the browser. Upgrades reports usage events, not game data, to Umami on the public site.

## Install and update

Open the calculator online first. Use the browser's install option if available. After the first successful download the calculator works offline. To pick up an update, visit online, close all calculator tabs and app windows, then reopen. Settings displays a notice when a newer build is waiting to activate.

## Data

Sessions and preferences are stored locally. Clearing site data removes them. The public site uses Umami for usage statistics, including circuit selection, driver slot, language and theme. Custom driver names are excluded. Local previews do not load Umami. See the [privacy policy](https://alexxmsh.github.io/f1msetup/privacy.html) for the details.

## Hosting

Serve this directory as a static site over HTTPS or localhost. Keep service-worker.js alongside index.html. The offline cache is generated at release time and must be rebuilt when changing app files.

Upgrades uses the unmodified browser bundle from [glpk.js 5.0.0](https://www.npmjs.com/package/glpk.js/v/5.0.0) (dist/index.js), including its embedded solver. See [upstream sources and build instructions](https://github.com/jvail/glpk.js), the [GLPK license](upgrades/vendor/GLPK-LICENSE), [authors](upgrades/vendor/GLPK-AUTHORS.md) and [pako license](upgrades/vendor/PAKO-LICENSE). Game screenshots belong to their respective owners.

See [LICENSE](LICENSE) for GPL v3 terms. Third-party assets retain their respective licenses.
