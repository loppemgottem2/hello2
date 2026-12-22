// Bundles src/ into one self-contained index.html that runs from disk or any static host.
import { build } from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';
const r = await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'esm', target: 'es2022', write: false, legalComments: 'none' });
const js = r.outputFiles[0].text.replaceAll('</script', '<\\/script');
const html = readFileSync('src/index.html', 'utf8').replace('/*CSS*/', () => readFileSync('src/style.css', 'utf8').trim().replace('/*MENU*/', 'data:image/jpeg;base64,' + readFileSync('src/menu.jpg').toString('base64'))).replace('/*ICON*/', () => 'data:image/png;base64,' + readFileSync('src/icon.png').toString('base64')).replace('/*JS*/', () => js);
writeFileSync('index.html', html);
console.log(`index.html ${(html.length / 1024).toFixed(0)} KB`);
