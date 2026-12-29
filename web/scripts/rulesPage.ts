import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Marked } from "marked";
import type { Plugin } from "vite";

const file = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const RULEBOOK = file("../../RULEBOOK.md");
const MAP = file("../../design/map.svg");
const STYLES = file("./rulesPage.css");

/** GitHub's heading anchors, so the rulebook's own links work both there and on the site. */
const slug = (heading: string) =>
  heading
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, "")
    .trim()
    .replace(/\s/g, "-");

/** Renders RULEBOOK.md as a standalone page for `<base>/rules/`. */
export function renderRulesPage(): string {
  const markdown = new Marked({
    renderer: {
      heading({ tokens, depth, text }) {
        return `<h${depth} id="${slug(text)}">${this.parser.parseInline(tokens)}</h${depth}>\n`;
      },
    },
  });
  const body = (markdown.parse(readFileSync(RULEBOOK, "utf8"), { async: false }) as string)
    .replaceAll('src="web/public/art/', 'src="../art/')
    .replaceAll("<table>", '<div class="table"><table>')
    .replaceAll("</table>", "</table></div>")
    .replaceAll('src="design/map.svg"', 'src="map.svg"');

  // Fail the build instead of publishing a dead link.
  const ids = new Set([...body.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]));
  for (const [, url = ""] of body.matchAll(/ (?:href|src)="([^"]+)"/g)) {
    const ok = url.startsWith("#") ? ids.has(url.slice(1)) : /^(https:\/\/|\.\.\/art\/|map\.svg$)/.test(url);
    if (!ok) throw new Error(`RULEBOOK.md links to "${url}", which doesn't exist on the rules page`);
  }

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>QuantumRisk: Rulebook</title>
    <meta name="description" content="The full rules of QuantumRisk: setup, combat, quantum stacks, cards and missions." />
    <link rel="icon" type="image/svg+xml" href="../favicon.svg" />
    <style>${readFileSync(STYLES, "utf8")}</style>
  </head>
  <body>
    <main>
      <nav><a href="../">← Back to the game</a></nav>
      ${body}
      <footer><a href="../">Back to the game</a> · <a href="https://vincentschall.com/impressum/">Impressum</a> · <a href="https://vincentschall.com/datenschutz/">Privacy</a></footer>
    </main>
  </body>
</html>
`;
}

/** Serves the rules page in development and adds it to the production build. */
export function rulesPage(): Plugin {
  return {
    name: "rules-page",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = req.url?.split("?")[0];
        if (path === "/rules") {
          res.writeHead(302, { Location: "/rules/" }).end();
        } else if (path === "/rules/") {
          res.setHeader("Content-Type", "text/html; charset=utf-8");
          res.end(renderRulesPage());
        } else if (path === "/rules/map.svg") {
          res.setHeader("Content-Type", "image/svg+xml");
          res.end(readFileSync(MAP));
        } else next();
      });
    },
    generateBundle() {
      this.emitFile({ type: "asset", fileName: "rules/index.html", source: renderRulesPage() });
      this.emitFile({ type: "asset", fileName: "rules/map.svg", source: readFileSync(MAP) });
    },
  };
}
