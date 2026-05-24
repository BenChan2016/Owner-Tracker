import fs from "node:fs";
import path from "node:path";
import { importFromLocalStorageItems } from "../src/db/portfolio-service";
import type { PortfolioItem } from "../src/types/portfolio";

const STORAGE_KEY = "portfolio-tracker-v1";

function isPortfolioItem(value: unknown): value is PortfolioItem {
  if (!value || typeof value !== "object") return false;
  const item = value as PortfolioItem;
  return (
    typeof item.ticker === "string" &&
    typeof item.sharesBought === "number" &&
    Number.isFinite(item.sharesBought) &&
    typeof item.avgCostPerShare === "number" &&
    Number.isFinite(item.avgCostPerShare)
  );
}

function loadFromFile(filePath: string): PortfolioItem[] {
  const raw = fs.readFileSync(filePath, "utf8");
  const parsed = JSON.parse(raw) as unknown;
  if (!Array.isArray(parsed)) {
    throw new Error("JSON file must contain a portfolio array");
  }
  return parsed.filter(isPortfolioItem).slice(0, 10);
}

function main() {
  const fileArg = process.argv[2];

  let items: PortfolioItem[];

  if (fileArg) {
    const resolved = path.resolve(fileArg);
    if (!fs.existsSync(resolved)) {
      console.error(`File not found: ${resolved}`);
      process.exit(1);
    }
    items = loadFromFile(resolved);
  } else {
    console.error(
      "Usage: npm run db:import -- <path-to-portfolio.json>\n\n" +
        "Export from browser console:\n" +
        `  copy(localStorage.getItem("${STORAGE_KEY}"))\n` +
        "Save to portfolio.json, then run db:import.",
    );
    process.exit(1);
  }

  if (items.length === 0) {
    console.error("No valid portfolio items found in file.");
    process.exit(1);
  }

  const { imported, portfolio } = importFromLocalStorageItems(items);
  console.log(`Imported ${imported} position(s).`);
  for (const item of portfolio) {
    console.log(
      `  ${item.ticker}: ${item.sharesBought} @ ${item.avgCostPerShare}`,
    );
  }
}

main();
