// yarn bake — com o `yarn dev` rodando: recalcula a luz do escritório e grava em public/office.
// Rode sempre que mover, criar ou apagar um móvel.
import { writeFileSync } from "node:fs";
import { chromium } from "playwright-core";

const url = "http://localhost:5173/";
/** Amostras por texel: 16 pra testar rápido, 160 pra valer. */
const samples = Number(process.argv[2] ?? 160);
const browser = await chromium.launch({ channel: "chrome", args: ["--use-angle=metal"] });
const page = await browser.newPage({ viewport: { width: 480, height: 320 } });
page.on("pageerror", (e) => console.error(e.message));
page.on("console", (m) => m.type() === "error" && console.error(m.text().slice(0, 1500)));
await page.goto(url);
await page.waitForFunction(() => window.officeStill);
const { signature, day, night } = await page.evaluate(async (n) => {
  const { bake } = await import("/src/components/office/bake.ts");
  // pausa o site pra GPU ficar só com o cálculo
  window.officeStill.__r3f.root.getState().setFrameloop("never");
  return bake(window.officeStill, n);
}, samples);
for (const [name, { url: data }] of Object.entries({ day, night })) {
  const file = Buffer.from(data.split(",")[1], "base64");
  writeFileSync(`public/office/light-${name}.webp`, file);
  console.log(`light-${name}.webp`, `${Math.round(file.length / 1024)} KB`);
}
writeFileSync("src/components/office/lightmap.json", `${JSON.stringify({ signature, day: day.max, night: night.max }, null, 2)}\n`);
await browser.close();
