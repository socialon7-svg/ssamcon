import { existsSync, readFileSync } from "node:fs";

const requiredFiles = ["index.html", "styles.css", "script.js"];

for (const file of requiredFiles) {
  if (!existsSync(file)) {
    throw new Error(`Missing required file: ${file}`);
  }
}

const html = readFileSync("index.html", "utf8");
const css = readFileSync("styles.css", "utf8");
const js = readFileSync("script.js", "utf8");

const checks = [
  [/<meta\s+[^>]*name="description"/.test(html), "Missing meta description"],
  [html.includes('id="app"'), "Missing app anchor"],
  [html.includes('id="menuToggle"'), "Missing mobile menu button"],
  [html.includes('class="intro-banner"'), "Missing compact intro banner"],
  [html.includes('class="site-footer"'), "Missing footer"],
  [css.includes("@media (max-width: 768px)"), "Missing mobile sidebar media query"],
  [css.includes(".sidebar.open"), "Missing mobile sidebar open state"],
  [css.includes(".metric:hover"), "Missing metric hover state"],
  [css.includes(".primary-button:hover"), "Missing primary button hover state"],
  [!/font-weight:\s*(760|850)\b/.test(css), "Non-standard font weight remains"],
  [js.includes("menuToggle?.addEventListener"), "Missing menu toggle handler"]
];

for (const [passed, message] of checks) {
  if (!passed) {
    throw new Error(message);
  }
}

console.log("SSAM-CON static build check passed.");
