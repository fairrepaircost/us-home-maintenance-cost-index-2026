# US Home Maintenance Cost Index (2026–2027) & MCP Server

Open, reproducible 50-state + DC residential maintenance cost index (Model `v2026.3`) built on official May 2024 U.S. BLS OEWS Table 1 national median employee wages plus transparent equipment, crew-hour, and regional labor index assumptions across **15 homeowner maintenance, repair & inspection services**, paired with a zero-dependency **Model Context Protocol (MCP)** stdio server.

Maintained by **[FairRepairCost.com](https://fairrepaircost.com)** (free browser-based cost calculators and contractor quote checker with no phone number required).

## Covered Services (15)
1. Septic Tank Pumping (`septic-tank-pumping-cost`)
2. Chimney Sweep (`chimney-sweep-cost`)
3. Gutter Cleaning (`gutter-cleaning-cost`)
4. Air Duct Cleaning (`air-duct-cleaning-cost`)
5. Dryer Vent Cleaning (`dryer-vent-cleaning-cost`)
6. Crawl Space Encapsulation (`crawl-space-encapsulation-cost`)
7. Tree Removal (`tree-removal-cost`)
8. French Drain Installation (`french-drain-cost`)
9. Radon Mitigation System (`radon-mitigation-cost`)
10. Sewer Line Camera Inspection (`sewer-line-camera-inspection-cost`)
11. Backflow Preventer Testing (`backflow-testing-cost`)
12. Water Heater Replacement (`water-heater-replacement-cost`)
13. Main Sewer Line Replacement (`sewer-line-replacement-cost`)
14. Sump Pump Replacement (`sump-pump-replacement-cost`)
15. Electrical Panel Upgrade (`electrical-panel-upgrade-cost`)

## Included Datasets
- `data/cost-model-v2026.3.json`: Single canonical model file matching `fairrepaircost.com` (May 2024 BLS OEWS Table 1 baselines across 5 trade SOC codes including Electricians 47-2111, 3.8% wage adjustment, 3.30x contractor burden factor, cross-border 5-digit ZIP exceptions, all 50 states + DC, and all 15 service formulas).
- `data/state-labor-multipliers-2026.json`: All 50 US states + DC modeled labor multipliers and derived loaded shop hourly rates (`plumbing`, `electrical`, `hvac`, `grounds`, `general`).
- `data/state-labor-multipliers-2026.csv`: Flat CSV for spreadsheets, notebooks, and research.
- `data/service-cost-benchmarks-2026.json`: Modeled national default Low / Median / High ranges and maintenance intervals across all 15 services.

## Zero-Dependency MCP Server (`mcp-server/index.mjs`)
Exposes two JSON-RPC 2.0 tools over stdio for Claude Desktop, Cursor, or any MCP client:
1. `estimate_home_repair_cost`: Estimate 2026–2027 modeled low/median/high costs for any of the 15 services in any US state (or US national baseline).
2. `check_contractor_quote`: Compare a positive US contractor bid against modeled state ranges and return an objective verdict (`Well Below Modeled Range` / `Below Modeled Range` / `Within Modeled Range` / `Above Modeled Range` / `Significantly Above Modeled Range`) plus percentage variance from the modeled midpoint.

### Quick Run (Node.js 20+, Zero Dependencies)
```bash
node mcp-server/index.mjs
```

### MCP Client Configuration Example
```json
{
  "mcpServers": {
    "fairrepaircost-us-index": {
      "command": "node",
      "args": ["/absolute/path/to/us-home-maintenance-cost-index-2026/mcp-server/index.mjs"]
    }
  }
}
```

## Methodology & License
- Full formula, assumptions, and BLS Table 1 citations: [https://fairrepaircost.com/methodology/](https://fairrepaircost.com/methodology/)
- MIT License. Modeled estimates are informational planning references only and are not binding contractor bids.
