# Twiggy Genie
Commerce API, MCP server and web agent. Node 22.13+.

    npm install
    npm test
    LLM_KEY=... npm start        # http://localhost:3000

Env: `LLM_KEY`, `LLM_URL`, `LLM_MODEL` (any OpenAI-compatible API; default Groq), `DB`, `PORT`, `STEP_SECONDS`, `IGNORE_HOURS` (testing only).

## Test token and MCP
    curl -X POST localhost:3000/api/eval/token -H 'content-type: application/json' \
      -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'

In MCP Inspector (`npx @modelcontextprotocol/inspector`) choose Streamable HTTP, URL `http://localhost:3000/mcp`, header `Authorization: Bearer <token>`.

## Evals
`LLM_KEY=... PRICE_IN=<usd per 1M> PRICE_OUT=<usd per 1M> npm run eval`

**Results: not yet run.** Paste the report here after running.
