import fs from "node:fs";
import path from "node:path";

export interface FaqEntry {
  id: string;
  question: string;
  answer: string;
  keywords: string[];
}

const dataPath = process.env.FAQ_DATA_PATH
  ? path.resolve(process.env.FAQ_DATA_PATH)
  : path.resolve(__dirname, "../data/faq.sample.json");

const entries: FaqEntry[] = JSON.parse(fs.readFileSync(dataPath, "utf-8"));

/**
 * Plain keyword scoring. Good enough for a small FAQ; swap for embeddings-based
 * retrieval (e.g. Voyage AI embeddings + a vector store) once the knowledge base
 * grows past a few dozen entries.
 */
export function searchFaq(query: string, limit = 3): FaqEntry[] {
  const terms = query
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

  const scored = entries.map((entry) => {
    const haystack = [entry.question, entry.answer, ...entry.keywords]
      .join(" ")
      .toLowerCase();
    const score = terms.reduce(
      (sum, term) => sum + (haystack.includes(term) ? 1 : 0),
      0,
    );
    return { entry, score };
  });

  return scored
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((s) => s.entry);
}
