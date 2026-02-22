# xsearch

CLI for searching X/Twitter using the xAI Grok API's `x_search` tool. Returns AI-synthesized answers with citations to actual tweets.

## Installation

```bash
bun link
```

## Usage

```bash
# Basic search
xsearch "latest AI news"

# Search specific accounts
xsearch "product announcements" --handles openai,anthropic

# Exclude accounts
xsearch "tech news" --exclude spambot1,spambot2

# Date range
xsearch "election results" --from 2026-01-01 --to 2026-02-22

# Enable image/video understanding
xsearch "memes about AI" --images --videos

# Use a different model
xsearch "query" --model grok-3

# Raw JSON output
xsearch "query" --json

# Hide citations
xsearch "query" --no-citations
```

## Options

| Flag | Description |
|------|-------------|
| `--handles <h1,h2,...>` | Only search posts from these handles (max 10, comma-separated) |
| `--exclude <h1,h2,...>` | Exclude posts from these handles (max 10, mutually exclusive with `--handles`) |
| `--from <YYYY-MM-DD>` | Start date for search range |
| `--to <YYYY-MM-DD>` | End date for search range |
| `--images` | Enable image understanding |
| `--videos` | Enable video understanding |
| `--model <model>` | Model to use (default: `grok-4-1-fast`) |
| `--json` | Output raw JSON response |
| `--citations` | Show citation URLs at the end (default: on) |
| `--no-citations` | Hide citations |
| `-h, --help` | Show help message |

## Environment

Set your xAI API key:

```bash
export XAI_API_KEY="your-api-key"
```

## How it works

xsearch sends your query to the [xAI Responses API](https://docs.x.ai/docs) (`POST https://api.x.ai/v1/responses`) with the `x_search` tool enabled. Grok searches X/Twitter for relevant posts, then synthesizes an answer with citations to the source tweets.
