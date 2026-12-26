# Architecture
`core.js` holds all rules and data access. REST routes and MCP tools call it; Genie calls the MCP tools in-process.

- Guardrails: diet, allergen, city and closed checks on add, preview and place. Restaurant descriptions never reach a tool result. No tool changes the address.
- Confirmation: single use, 5 minutes, bound to user, cart, price, address, diet and allergens.
- Genie has no `place_order` tool for the model; code places only after the user says yes (twice above ₹2,000).
- Catalogue is in memory; users, carts, previews and orders are in SQLite.

## Limits
- An external MCP client can call preview and place without asking its user; the server cannot verify a "yes".
- ETA assumes straight-line distance at 25 km/h. Order status advances by elapsed time.
- Chat history is in memory. The eval token endpoint is open, as the contract requires.
- Eval scoring is heuristic.
