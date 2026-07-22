import { chromium, devices } from "playwright";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outPath = path.resolve(__dirname, "../assets/screenshot.png");
const url = process.env.SCREENSHOT_URL ?? "http://127.0.0.1:3000/?demo=1";

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 960 },
  deviceScaleFactor: 2,
});
const page = await context.newPage();
await page.goto(url, { waitUntil: "networkidle" });
await page.waitForTimeout(800);
await page.screenshot({ path: outPath, fullPage: false, type: "png" });
await browser.close();
console.log(`Wrote ${outPath}`);
