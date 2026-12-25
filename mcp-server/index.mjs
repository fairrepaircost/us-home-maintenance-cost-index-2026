#!/usr/bin/env node
/**
 * Zero-dependency Local Stdio MCP Server (JSON-RPC 2.0) for FairRepairCost US Home Maintenance Cost Model v2026.3.
 * Uses the EXACT same canonical data file (data/cost-model-v2026.3.json) and EXACT same pricing & boundary verdict
 * formula as fairrepaircost.com (src/lib/calculator.ts).
 */
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const model = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'cost-model-v2026.3.json'), 'utf8'));

const stateMap = Object.fromEntries(model.states.map((s) => [s.code.toUpperCase(), s]));
const serviceMap = Object.fromEntries(model.services.map((s) => [s.slug, s]));

function round5(n) {
  return Math.max(25, Math.round(n / 5) * 5);
}

function compute(serviceSlug, stateCode) {
  const svc = serviceMap[serviceSlug];
  if (!svc) return { error: `Unknown service_slug. Valid: ${Object.keys(serviceMap).join(', ')}` };

  const rawCode = (stateCode || '').trim().toUpperCase();
  const isFallback = !rawCode || !stateMap[rawCode];
  const st = isFallback ? model.nationalBaseline : stateMap[rawCode];

  const blsWage = st.blsHourlyWageUsd[svc.tradeKey];
  const loadedHourly = Math.round(blsWage * model.wageInflationFactor * model.contractorBurdenFactor);
  const regionalMaterialFactor = 1 + (st.laborMultiplier - 1) * 0.3;
  const materialBase = svc.baseEquipmentUsd + (svc.defaultMaterialDelta || 0);
  const hours = Math.max(0.5, (svc.baseLaborHours + (svc.defaultHoursDelta || 0)) * (svc.defaultComplexityMultiplier || 1));
  const materialsUsd = Math.max(25, Math.round(Math.max(20, materialBase) * regionalMaterialFactor));
  const rawLabor = hours * loadedHourly;
  const laborUsd = Math.round(rawLabor);
  const overheadUsd = Math.round(rawLabor * (svc.overheadFactor - 1));
  const permitUsd = svc.permitFraction > 0 ? Math.round(st.permitBaseUsd * svc.permitFraction) : 0;
  const disposalUsd = Math.round(svc.baseDisposalUsd * st.disposalFactor);

  const medianUsd = round5(materialsUsd + laborUsd + overheadUsd + permitUsd + disposalUsd);
  const lowUsd = round5(medianUsd * svc.spreadLowFactor);
  const highUsd = round5(medianUsd * svc.spreadHighFactor);

  return {
    modelVersion: model.modelVersion,
    service: svc.shortName,
    slug: svc.slug,
    state: `${st.name} (${st.code})`,
    fallbackToNational: isFallback && Boolean(rawCode),
    laborMultiplier: st.laborMultiplier,
    blsEmployeeHourlyUsd: blsWage,
    loadedShopHourlyUsd: loadedHourly,
    lowUsd,
    medianUsd,
    highUsd,
    breakdown: { materialsUsd, laborUsd, overheadUsd, permitUsd, disposalUsd },
    calculatorUrl: svc.url,
    methodologyUrl: 'https://fairrepaircost.com/methodology/',
  };
}

function evaluateQuote(est, quoteUsd) {
  const q = Math.round(quoteUsd);
  const variancePct = Math.round(((q - est.medianUsd) / est.medianUsd) * 100);
  if (q < est.lowUsd * 0.85) return { verdict: 'Well Below Modeled Range', variancePct };
  if (q < est.lowUsd) return { verdict: 'Below Modeled Range', variancePct };
  if (q <= est.highUsd) return { verdict: 'Within Modeled Range', variancePct };
  if (q <= est.highUsd * 1.25) return { verdict: 'Above Modeled Range', variancePct };
  return { verdict: 'Significantly Above Modeled Range', variancePct };
}

function send(msg) {
  process.stdout.write(JSON.stringify(msg) + '\n');
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on('line', (line) => {
  if (!line.trim()) return;
  let req;
  try {
    req = JSON.parse(line);
  } catch {
    return;
  }
  const { id, method, params } = req;

  if (method === 'initialize') {
    send({
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: '2024-11-05',
        capabilities: { tools: {} },
        serverInfo: { name: 'fairrepaircost-us-index-stdio', version: model.modelVersion },
      },
    });
    return;
  }

  if (method === 'tools/list') {
    send({
      jsonrpc: '2.0',
      id,
      result: {
        tools: [
          {
            name: 'estimate_home_repair_cost',
            description: 'Estimate 2026-2027 modeled US home maintenance low/median/high costs for a service and 2-letter US state code.',
            inputSchema: {
              type: 'object',
              properties: {
                service_slug: { type: 'string', enum: Object.keys(serviceMap) },
                state_code: { type: 'string', description: '2-letter US state code (e.g. TX, CA, NY)' },
              },
              required: ['service_slug'],
            },
          },
          {
            name: 'check_contractor_quote',
            description: 'Compare a positive US contractor quote against local 2026-2027 modeled state benchmarks.',
            inputSchema: {
              type: 'object',
              properties: {
                service_slug: { type: 'string', enum: Object.keys(serviceMap) },
                state_code: { type: 'string' },
                quoted_amount_usd: { type: 'number', minimum: 1, maximum: 500000 },
              },
              required: ['service_slug', 'quoted_amount_usd'],
            },
          },
        ],
      },
    });
    return;
  }

  if (method === 'tools/call') {
    const name = params?.name;
    const args = params?.arguments || {};
    if (name === 'estimate_home_repair_cost') {
      const res = compute(args.service_slug, args.state_code);
      send({
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'text', text: JSON.stringify(res, null, 2) }],
          ...(res.error ? { isError: true } : {}),
        },
      });
      return;
    }
    if (name === 'check_contractor_quote') {
      const q = Number(args.quoted_amount_usd);
      if (!Number.isFinite(q) || Math.round(q) < 1 || q > 500000) {
        send({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: JSON.stringify({ error: 'quoted_amount_usd must be between 1 and 500000' }) }], isError: true } });
        return;
      }
      const est = compute(args.service_slug, args.state_code);
      if (est.error) {
        send({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: JSON.stringify(est) }], isError: true } });
        return;
      }
      const evalRes = evaluateQuote(est, q);
      send({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: JSON.stringify({ ...est, quotedAmountUsd: Math.round(q), ...evalRes }, null, 2) }] } });
      return;
    }
    send({
      jsonrpc: '2.0',
      id,
      result: {
        content: [{ type: 'text', text: JSON.stringify({ error: `Unknown tool: ${String(name || '')}` }) }],
        isError: true,
      },
    });
    return;
  }

  if (id !== undefined) {
    send({ jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } });
  }
});
