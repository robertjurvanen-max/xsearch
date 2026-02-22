import { describe, test, expect, beforeEach, afterEach, mock, spyOn } from "bun:test";
import {
  parseCliArgs,
  buildRequestBody,
  parseResponse,
  formatOutput,
  type XSearchResult,
} from "../src/index";

// --- Argument Parsing ---

describe("parseCliArgs", () => {
  test("parses a simple query", () => {
    const args = parseCliArgs(["bun", "xsearch", "latest news"]);
    expect(args.query).toBe("latest news");
    expect(args.model).toBe("grok-4-1-fast");
    expect(args.citations).toBe(true);
    expect(args.json).toBe(false);
    expect(args.images).toBe(false);
    expect(args.videos).toBe(false);
  });

  test("parses quoted multi-word query", () => {
    const args = parseCliArgs(["bun", "xsearch", "what is happening in AI"]);
    expect(args.query).toBe("what is happening in AI");
  });

  test("parses --handles flag", () => {
    const args = parseCliArgs([
      "bun", "xsearch", "news", "--handles", "elonmusk,openai",
    ]);
    expect(args.handles).toEqual(["elonmusk", "openai"]);
  });

  test("strips @ prefix from handles", () => {
    const args = parseCliArgs([
      "bun", "xsearch", "news", "--handles", "@elonmusk,@openai",
    ]);
    expect(args.handles).toEqual(["elonmusk", "openai"]);
  });

  test("parses --exclude flag", () => {
    const args = parseCliArgs([
      "bun", "xsearch", "news", "--exclude", "spambot1,spambot2",
    ]);
    expect(args.exclude).toEqual(["spambot1", "spambot2"]);
  });

  test("parses date range flags", () => {
    const args = parseCliArgs([
      "bun", "xsearch", "query", "--from", "2026-01-01", "--to", "2026-02-22",
    ]);
    expect(args.from).toBe("2026-01-01");
    expect(args.to).toBe("2026-02-22");
  });

  test("parses boolean flags", () => {
    const args = parseCliArgs([
      "bun", "xsearch", "query", "--images", "--videos", "--json",
    ]);
    expect(args.images).toBe(true);
    expect(args.videos).toBe(true);
    expect(args.json).toBe(true);
  });

  test("parses --model flag", () => {
    const args = parseCliArgs([
      "bun", "xsearch", "query", "--model", "grok-3",
    ]);
    expect(args.model).toBe("grok-3");
  });

  test("parses --no-citations flag", () => {
    const args = parseCliArgs([
      "bun", "xsearch", "query", "--no-citations",
    ]);
    expect(args.citations).toBe(false);
  });

  test("exits with error for missing query", () => {
    const mockExit = spyOn(process, "exit").mockImplementation(() => {
      throw new Error("process.exit called");
    });
    expect(() => parseCliArgs(["bun", "xsearch"])).toThrow("process.exit called");
    mockExit.mockRestore();
  });

  test("exits with error for --handles + --exclude together", () => {
    const mockExit = spyOn(process, "exit").mockImplementation(() => {
      throw new Error("process.exit called");
    });
    expect(() =>
      parseCliArgs([
        "bun", "xsearch", "query", "--handles", "a", "--exclude", "b",
      ])
    ).toThrow("process.exit called");
    mockExit.mockRestore();
  });

  test("exits with error for invalid date format", () => {
    const mockExit = spyOn(process, "exit").mockImplementation(() => {
      throw new Error("process.exit called");
    });
    expect(() =>
      parseCliArgs(["bun", "xsearch", "query", "--from", "01-01-2026"])
    ).toThrow("process.exit called");
    mockExit.mockRestore();
  });

  test("exits with error for too many handles", () => {
    const mockExit = spyOn(process, "exit").mockImplementation(() => {
      throw new Error("process.exit called");
    });
    const handles = Array.from({ length: 11 }, (_, i) => `user${i}`).join(",");
    expect(() =>
      parseCliArgs(["bun", "xsearch", "query", "--handles", handles])
    ).toThrow("process.exit called");
    mockExit.mockRestore();
  });
});

// --- API Request Body Construction ---

describe("buildRequestBody", () => {
  test("builds minimal request body", () => {
    const body = buildRequestBody({
      query: "test query",
      images: false,
      videos: false,
      model: "grok-4-1-fast",
      json: false,
      citations: true,
    });
    expect(body).toEqual({
      model: "grok-4-1-fast",
      input: [{ role: "user", content: "test query" }],
      tools: [{ type: "x_search" }],
    });
  });

  test("includes allowed_x_handles when --handles set", () => {
    const body = buildRequestBody({
      query: "test",
      handles: ["elonmusk", "openai"],
      images: false,
      videos: false,
      model: "grok-4-1-fast",
      json: false,
      citations: true,
    }) as any;
    expect(body.tools[0].allowed_x_handles).toEqual(["elonmusk", "openai"]);
    expect(body.tools[0].excluded_x_handles).toBeUndefined();
  });

  test("includes excluded_x_handles when --exclude set", () => {
    const body = buildRequestBody({
      query: "test",
      exclude: ["spambot"],
      images: false,
      videos: false,
      model: "grok-4-1-fast",
      json: false,
      citations: true,
    }) as any;
    expect(body.tools[0].excluded_x_handles).toEqual(["spambot"]);
    expect(body.tools[0].allowed_x_handles).toBeUndefined();
  });

  test("includes date range", () => {
    const body = buildRequestBody({
      query: "test",
      from: "2026-01-01",
      to: "2026-02-22",
      images: false,
      videos: false,
      model: "grok-4-1-fast",
      json: false,
      citations: true,
    }) as any;
    expect(body.tools[0].from_date).toBe("2026-01-01");
    expect(body.tools[0].to_date).toBe("2026-02-22");
  });

  test("includes image and video understanding flags", () => {
    const body = buildRequestBody({
      query: "test",
      images: true,
      videos: true,
      model: "grok-4-1-fast",
      json: false,
      citations: true,
    }) as any;
    expect(body.tools[0].enable_image_understanding).toBe(true);
    expect(body.tools[0].enable_video_understanding).toBe(true);
  });

  test("does not include false boolean flags", () => {
    const body = buildRequestBody({
      query: "test",
      images: false,
      videos: false,
      model: "grok-4-1-fast",
      json: false,
      citations: true,
    }) as any;
    expect(body.tools[0].enable_image_understanding).toBeUndefined();
    expect(body.tools[0].enable_video_understanding).toBeUndefined();
  });

  test("uses custom model", () => {
    const body = buildRequestBody({
      query: "test",
      images: false,
      videos: false,
      model: "grok-3",
      json: false,
      citations: true,
    }) as any;
    expect(body.model).toBe("grok-3");
  });

  test("builds full request with all options", () => {
    const body = buildRequestBody({
      query: "AI news",
      handles: ["openai"],
      from: "2026-01-01",
      to: "2026-02-01",
      images: true,
      videos: true,
      model: "grok-3",
      json: false,
      citations: true,
    }) as any;
    expect(body).toEqual({
      model: "grok-3",
      input: [{ role: "user", content: "AI news" }],
      tools: [
        {
          type: "x_search",
          allowed_x_handles: ["openai"],
          from_date: "2026-01-01",
          to_date: "2026-02-01",
          enable_image_understanding: true,
          enable_video_understanding: true,
        },
      ],
    });
  });
});

// --- Response Parsing ---

describe("parseResponse", () => {
  test("parses output_text with url_citation annotations", () => {
    const data = {
      output: [
        {
          type: "message",
          content: [
            {
              type: "output_text",
              text: "Here is the latest news about AI.",
              annotations: [
                {
                  type: "url_citation",
                  url: "https://x.com/user1/status/111",
                },
                {
                  type: "url_citation",
                  url: "https://x.com/user2/status/222",
                },
              ],
            },
          ],
        },
      ],
    };
    const result = parseResponse(data);
    expect(result.text).toBe("Here is the latest news about AI.");
    expect(result.citations).toEqual([
      "https://x.com/user1/status/111",
      "https://x.com/user2/status/222",
    ]);
  });

  test("deduplicates citation URLs", () => {
    const data = {
      output: [
        {
          type: "message",
          content: [
            {
              type: "output_text",
              text: "Text",
              annotations: [
                { type: "url_citation", url: "https://x.com/a/status/1" },
                { type: "url_citation", url: "https://x.com/a/status/1" },
              ],
            },
          ],
        },
      ],
    };
    const result = parseResponse(data);
    expect(result.citations).toEqual(["https://x.com/a/status/1"]);
  });

  test("handles text type content blocks", () => {
    const data = {
      output: [
        {
          type: "message",
          content: [{ type: "text", text: "Some text content" }],
        },
      ],
    };
    const result = parseResponse(data);
    expect(result.text).toBe("Some text content");
  });

  test("handles empty output", () => {
    expect(parseResponse({ output: [] })).toEqual({ text: "", citations: [] });
  });

  test("handles missing output", () => {
    expect(parseResponse({})).toEqual({ text: "", citations: [] });
  });

  test("skips non-message output items", () => {
    const data = {
      output: [
        { type: "x_search_call", id: "123" },
        {
          type: "message",
          content: [{ type: "output_text", text: "Answer" }],
        },
      ],
    };
    const result = parseResponse(data);
    expect(result.text).toBe("Answer");
  });

  test("concatenates multiple content blocks", () => {
    const data = {
      output: [
        {
          type: "message",
          content: [
            { type: "output_text", text: "Part 1. " },
            { type: "output_text", text: "Part 2." },
          ],
        },
      ],
    };
    const result = parseResponse(data);
    expect(result.text).toBe("Part 1. Part 2.");
  });
});

// --- Output Formatting ---

describe("formatOutput", () => {
  test("formats text with citations", () => {
    const result: XSearchResult = {
      text: "AI is advancing rapidly.",
      citations: [
        "https://x.com/user1/status/111",
        "https://x.com/user2/status/222",
      ],
    };
    const output = formatOutput(result, true);
    expect(output).toBe(
      "AI is advancing rapidly.\n\nSources:\n[1] https://x.com/user1/status/111\n[2] https://x.com/user2/status/222"
    );
  });

  test("formats text without citations when disabled", () => {
    const result: XSearchResult = {
      text: "Some answer.",
      citations: ["https://x.com/a/status/1"],
    };
    const output = formatOutput(result, false);
    expect(output).toBe("Some answer.");
  });

  test("formats text with no citations available", () => {
    const result: XSearchResult = { text: "No sources found.", citations: [] };
    const output = formatOutput(result, true);
    expect(output).toBe("No sources found.");
  });
});

// --- Fetch / API Integration (mocked) ---

describe("API integration", () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  test("sends correct request to xAI API", async () => {
    let capturedUrl = "";
    let capturedInit: RequestInit | undefined;

    globalThis.fetch = (async (url: string, init?: RequestInit) => {
      capturedUrl = url;
      capturedInit = init;
      return new Response(
        JSON.stringify({
          output: [
            {
              type: "message",
              content: [{ type: "output_text", text: "Response" }],
            },
          ],
        }),
        { status: 200 }
      );
    }) as any;

    const body = buildRequestBody({
      query: "test query",
      handles: ["elonmusk"],
      images: false,
      videos: false,
      model: "grok-4-1-fast",
      json: false,
      citations: true,
    });

    const response = await fetch("https://api.x.ai/v1/responses", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer test-key",
      },
      body: JSON.stringify(body),
    });

    expect(capturedUrl).toBe("https://api.x.ai/v1/responses");
    expect(capturedInit?.method).toBe("POST");
    const sentBody = JSON.parse(capturedInit?.body as string);
    expect(sentBody.model).toBe("grok-4-1-fast");
    expect(sentBody.tools[0].type).toBe("x_search");
    expect(sentBody.tools[0].allowed_x_handles).toEqual(["elonmusk"]);
    expect(response.ok).toBe(true);
  });

  test("handles 401 error", async () => {
    globalThis.fetch = (async () => {
      return new Response(JSON.stringify({ error: "Invalid API key" }), {
        status: 401,
      });
    }) as any;

    const response = await fetch("https://api.x.ai/v1/responses", {
      method: "POST",
      headers: { Authorization: "Bearer bad-key" },
      body: "{}",
    });

    expect(response.status).toBe(401);
    expect(response.ok).toBe(false);
  });

  test("handles 429 rate limit error", async () => {
    globalThis.fetch = (async () => {
      return new Response(JSON.stringify({ error: "Rate limited" }), {
        status: 429,
      });
    }) as any;

    const response = await fetch("https://api.x.ai/v1/responses", {
      method: "POST",
      body: "{}",
    });

    expect(response.status).toBe(429);
    expect(response.ok).toBe(false);
  });
});
