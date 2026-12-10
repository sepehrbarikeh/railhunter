// Usage: node set-origin.mjs https://rail.example.com
// Lets the extension talk to your deployed RailHunter instead of localhost:3000.
import { readFileSync, writeFileSync } from "node:fs";
const origin = process.argv[2];
if (!origin || !/^https?:\/\/[^/]+$/.test(origin)) { console.error("Give the site origin, e.g. https://rail.example.com"); process.exit(1); }
const file = new URL("./manifest.json", import.meta.url);
const m = JSON.parse(readFileSync(file, "utf8"));
const pattern = `${origin}/*`;
m.host_permissions = [...new Set([...m.host_permissions, pattern])];
for (const c of m.content_scripts) c.matches = [...new Set([...c.matches, pattern])];
writeFileSync(file, JSON.stringify(m, null, 2) + "\n");
console.log("Added", pattern, "- reload the extension in chrome://extensions");
