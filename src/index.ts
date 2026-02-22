#!/usr/bin/env bun

import { parseArgs } from "util";

// --- Argument Parsing ---

interface ParsedArgs {
  query: string;
  handles?: string[];
  exclude?: string[];
  from?: string;
  to?: string;
  images: boolean;
  videos: boolean;
  model: string;
  json: boolean;
  citations: boolean;
}

export function parseCliArgs(argv: string[]): ParsedArgs {
  // Find args after the script name — skip bun and script path
  const args = argv.slice(2);

  const { values, positionals } = parseArgs({
    args,
    options: {
      handles: { type: "string" },
      exclude: { type: "string" },
      from: { type: "string" },
      to: { type: "string" },
      images: { type: "boolean", default: false },
      videos: { type: "boolean", default: false },
      model: { type: "string", default: "grok-4-1-fast" },
      json: { type: "boolean", default: false },
      citations: { type: "boolean", default: true },
      "no-citations": { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false },
    },
    allowPositionals: true,
    strict: true,
  });

  if (values.help) {
    printUsage();
    process.exit(0);
  }

  const query = positionals.join(" ");
  if (!query) {
    console.error("Error: Search query is required.\n");
    printUsage();
    process.exit(1);
  }

  const handles = values.handles
    ? values.handles.split(",").map((h) => h.trim().replace(/^@/, ""))
    : undefined;
  const exclude = values.exclude
    ? values.exclude.split(",").map((h) => h.trim().replace(/^@/, ""))
    : undefined;

  if (handles && exclude) {
    console.error("Error: --handles and --exclude are mutually exclusive.");
    process.exit(1);
  }

  if (handles && handles.length > 10) {
    console.error("Error: --handles accepts a maximum of 10 handles.");
    process.exit(1);
  }

  if (exclude && exclude.length > 10) {
    console.error("Error: --exclude accepts a maximum of 10 handles.");
    process.exit(1);
  }

  const fromDate = values.from;
  const toDate = values.to;

  if (fromDate && !/^\d{4}-\d{2}-\d{2}$/.test(fromDate)) {
    console.error("Error: --from must be in YYYY-MM-DD format.");
    process.exit(1);
  }

  if (toDate && !/^\d{4}-\d{2}-\d{2}$/.test(toDate)) {
    console.error("Error: --to must be in YYYY-MM-DD format.");
    process.exit(1);
  }

  const showCitations = values["no-citations"] ? false : values.citations!;

  return {
    query,
    handles,
    exclude,
    from: fromDate,
    to: toDate,
    images: values.images!,
    videos: values.videos!,
    model: values.model!,
    json: values.json!,
    citations: showCitations,
  };
}

function printUsage(): void {
  console.log(`Usage: xsearch "query" [options]

Options:
  --handles <h1,h2,...>  Only search posts from these handles (max 10)
  --exclude <h1,h2,...>  Exclude posts from these handles (max 10)
  --from <YYYY-MM-DD>    Start date for search range
  --to <YYYY-MM-DD>      End date for search range
  --images               Enable image understanding
  --videos               Enable video understanding
  --model <model>        Model to use (default: grok-4-1-fast)
  --json                 Output raw JSON response
  --citations            Show citation URLs (default: on)
  --no-citations         Hide citations
  -h, --help             Show this help message`);
}

// --- API Request Construction ---

export function buildRequestBody(args: ParsedArgs): object {
  const tool: Record<string, unknown> = { type: "x_search" };

  if (args.handles) tool.allowed_x_handles = args.handles;
  if (args.exclude) tool.excluded_x_handles = args.exclude;
  if (args.from) tool.from_date = args.from;
  if (args.to) tool.to_date = args.to;
  if (args.images) tool.enable_image_understanding = true;
  if (args.videos) tool.enable_video_understanding = true;

  return {
    model: args.model,
    input: [{ role: "user", content: args.query }],
    tools: [tool],
  };
}

// --- Response Parsing ---

export interface XSearchResult {
  text: string;
  citations: string[];
}

export function parseResponse(data: unknown): XSearchResult {
  const response = data as Record<string, unknown>;
  let text = "";
  const citations: string[] = [];

  const output = response.output;
  if (!Array.isArray(output)) {
    return { text: "", citations: [] };
  }

  for (const item of output) {
    if (item.type === "message" && Array.isArray(item.content)) {
      for (const block of item.content) {
        if (block.type === "output_text") {
          text += block.text ?? "";
          if (Array.isArray(block.annotations)) {
            for (const ann of block.annotations) {
              if (ann.type === "url_citation" && ann.url) {
                if (!citations.includes(ann.url)) {
                  citations.push(ann.url);
                }
              }
            }
          }
        } else if (block.type === "text") {
          text += block.text ?? "";
        }
      }
    }
  }

  return { text: text.trim(), citations };
}

export function formatOutput(result: XSearchResult, showCitations: boolean): string {
  let out = result.text;

  if (showCitations && result.citations.length > 0) {
    out += "\n\nSources:";
    result.citations.forEach((url, i) => {
      out += `\n[${i + 1}] ${url}`;
    });
  }

  return out;
}

// --- Main ---

async function main(): Promise<void> {
  const args = parseCliArgs(process.argv);

  const apiKey = process.env.XAI_API_KEY;
  if (!apiKey) {
    console.error("Error: XAI_API_KEY environment variable is not set.");
    process.exit(1);
  }

  const body = buildRequestBody(args);

  let response: Response;
  try {
    response = await fetch("https://api.x.ai/v1/responses", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(body),
    });
  } catch (err) {
    console.error(`Error: Network request failed — ${(err as Error).message}`);
    process.exit(1);
  }

  if (!response.ok) {
    const status = response.status;
    let detail = "";
    try {
      const errBody = await response.text();
      detail = errBody ? ` — ${errBody}` : "";
    } catch {}

    if (status === 401) {
      console.error(`Error: Unauthorized (401). Check your XAI_API_KEY.${detail}`);
    } else if (status === 429) {
      console.error(`Error: Rate limited (429). Try again later.${detail}`);
    } else {
      console.error(`Error: API returned ${status}.${detail}`);
    }
    process.exit(1);
  }

  const data = await response.json();

  if (args.json) {
    console.log(JSON.stringify(data, null, 2));
    return;
  }

  const result = parseResponse(data);
  console.log(formatOutput(result, args.citations));
}

// Only run main when executed directly (not imported)
const isMain =
  import.meta.url === `file://${process.argv[1]}` ||
  process.argv[1]?.endsWith("src/index.ts");

if (isMain) {
  main();
}
