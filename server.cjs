var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// server.ts
var import_express = __toESM(require("express"), 1);
var import_path = __toESM(require("path"), 1);
var import_dotenv = __toESM(require("dotenv"), 1);
var import_genai = require("@google/genai");
var import_vite = require("vite");
import_dotenv.default.config();
var app = (0, import_express.default)();
var PORT = 3e3;
app.use(import_express.default.json());
var ai = null;
function getAIClient() {
  if (!ai) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      console.warn("WARNING: GEMINI_API_KEY is not defined. AI functions will run in simulation mode.");
      throw new Error("GEMINI_API_KEY is required");
    }
    ai = new import_genai.GoogleGenAI({ apiKey });
  }
  return ai;
}
var marketCache = {};
var CACHE_EXPIRY_MS = 60 * 60 * 1e3;
var POPULAR_ASSETS = [
  // Taiwan ETFs & Stocks
  { symbol: "0050.TW", name: "\u5143\u5927\u53F0\u706350 ETF", type: "etf", currency: "TWD", sector: "Technology/Broad Market", riskLevel: "High" },
  { symbol: "0056.TW", name: "\u5143\u5927\u9AD8\u80A1\u606F ETF", type: "etf", currency: "TWD", sector: "Dividend Yield", riskLevel: "Medium" },
  { symbol: "00878.TW", name: "\u570B\u6CF0\u6C38\u7E8C\u9AD8\u80A1\u606F ETF", type: "etf", currency: "TWD", sector: "ESG/Dividend Yield", riskLevel: "Medium" },
  { symbol: "00919.TW", name: "\u7FA4\u76CA\u53F0\u7063\u7CBE\u9078\u9AD8\u606F ETF", type: "etf", currency: "TWD", sector: "High Dividend", riskLevel: "Medium" },
  { symbol: "2330.TW", name: "\u53F0\u7A4D\u96FB (TSMC)", type: "stock", currency: "TWD", sector: "Technology", riskLevel: "High" },
  { symbol: "2317.TW", name: "\u9D3B\u6D77 (Hon Hai)", type: "stock", currency: "TWD", sector: "Technology", riskLevel: "High" },
  { symbol: "2454.TW", name: "\u806F\u767C\u79D1 (MediaTek)", type: "stock", currency: "TWD", sector: "Technology", riskLevel: "High" },
  { symbol: "2881.TW", name: "\u5BCC\u90A6\u91D1\u63A7 (Fubon Financial)", type: "stock", currency: "TWD", sector: "Finance", riskLevel: "Medium" },
  // US Stocks & Global ETFs
  { symbol: "AAPL", name: "Apple Inc. (\u860B\u679C\u516C\u53F8)", type: "stock", currency: "USD", sector: "Technology", riskLevel: "High" },
  { symbol: "MSFT", name: "Microsoft Corp. (\u5FAE\u8EDF\u516C\u53F8)", type: "stock", currency: "USD", sector: "Technology", riskLevel: "High" },
  { symbol: "NVDA", name: "NVIDIA Corp. (\u8F1D\u9054)", type: "stock", currency: "USD", sector: "Technology", riskLevel: "High" },
  { symbol: "TSLA", name: "Tesla Inc. (\u7279\u65AF\u62C9)", type: "stock", currency: "USD", sector: "Automotive/Clean Energy", riskLevel: "High" },
  { symbol: "AMZN", name: "Amazon.com Inc. (\u4E9E\u99AC\u905C)", type: "stock", currency: "USD", sector: "Consumer Discretionary", riskLevel: "High" },
  { symbol: "VT", name: "Vanguard Total World Stock ETF", type: "etf", currency: "USD", sector: "Global Broad Market", riskLevel: "Medium" },
  { symbol: "SPY", name: "SPDR S&P 500 ETF Trust", type: "etf", currency: "USD", sector: "US Broad Market", riskLevel: "Medium" },
  { symbol: "QQQ", name: "Invesco QQQ Trust", type: "etf", currency: "USD", sector: "Technology", riskLevel: "High" },
  { symbol: "VNQ", name: "Vanguard Real Estate ETF", type: "etf", currency: "USD", sector: "Real Estate", riskLevel: "Medium" },
  { symbol: "BND", name: "Vanguard Total Bond Market ETF", type: "etf", currency: "USD", sector: "Bonds/Fixed Income", riskLevel: "Low" },
  // Taiwan Domestic Mutual Funds (台灣國內共同基金)
  { symbol: "FUND_NOMURA_TAIWAN", name: "\u91CE\u6751\u512A\u8CEA\u57FA\u91D1 (\u53F0\u80A1\u57FA\u91D1)", type: "taiwan_fund", currency: "TWD", sector: "Taiwan Equities", riskLevel: "High" },
  { symbol: "FUND_ALLIANZ_TECH", name: "\u5B89\u806F\u53F0\u7063\u79D1\u6280\u57FA\u91D1", type: "taiwan_fund", currency: "TWD", sector: "Taiwan Technology", riskLevel: "High" },
  { symbol: "FUND_YUANTA_LEADER", name: "\u5143\u5927\u53F0\u7063\u9AD8\u80A1\u606F\u512A\u8CEA\u9F8D\u982D\u57FA\u91D1", type: "taiwan_fund", currency: "TWD", sector: "Taiwan Equities/Dividend", riskLevel: "Medium" },
  { symbol: "FUND_PRESIDENT_BLACK", name: "\u7D71\u4E00\u9ED1\u99AC\u57FA\u91D1", type: "taiwan_fund", currency: "TWD", sector: "Taiwan Growth Equities", riskLevel: "High" },
  { symbol: "FUND_FUHWA_SMALL", name: "\u5FA9\u83EF\u4E2D\u5C0F\u7CBE\u9078\u57FA\u91D1", type: "taiwan_fund", currency: "TWD", sector: "Taiwan Small-Cap", riskLevel: "High" },
  // Offshore Mutual Funds (境外共同基金)
  { symbol: "FUND_ALLIANZ_INCOME", name: "\u5B89\u806F\u6536\u76CA\u6210\u9577\u57FA\u91D1-AMg\u7A69\u5B9A\u6708\u914D (\u7F8E\u5143)", type: "offshore_fund", currency: "USD", sector: "Multi-Asset Income", riskLevel: "Medium" },
  { symbol: "FUND_BLACKROCK_TECH", name: "\u8C9D\u840A\u5FB7\u4E16\u754C\u79D1\u6280\u57FA\u91D1 (\u7F8E\u5143)", type: "offshore_fund", currency: "USD", sector: "Global Technology", riskLevel: "High" },
  { symbol: "FUND_FRANKLIN_GOLD", name: "\u5BCC\u862D\u514B\u6797\u9EC3\u91D1\u57FA\u91D1 (\u7F8E\u5143)", type: "offshore_fund", currency: "USD", sector: "Precious Metals", riskLevel: "High" },
  { symbol: "FUND_JPM_GLOBAL_INC", name: "\u6469\u6839\u74B0\u7403\u80A1\u50B5\u6536\u606F\u57FA\u91D1 (\u7F8E\u5143)", type: "offshore_fund", currency: "USD", sector: "Global Multi-Asset", riskLevel: "Medium" },
  { symbol: "FUND_JANUS_GLOBAL_TECH", name: "\u99FF\u5229\u4EA8\u5FB7\u68EE\u9060\u898B\u5168\u7403\u79D1\u6280\u5275\u65B0\u57FA\u91D1 (\u7F8E\u5143)", type: "offshore_fund", currency: "USD", sector: "Global Technology", riskLevel: "High" },
  { symbol: "FUND_SCHRODER_ENERGY", name: "\u65BD\u7F85\u5FB7\u74B0\u7403\u57FA\u91D1\u7CFB\u5217-\u74B0\u7403\u80FD\u6E90 (\u7F8E\u5143)", type: "offshore_fund", currency: "USD", sector: "Energy Sector", riskLevel: "High" }
];
function getCurrentDateString() {
  const now = /* @__PURE__ */ new Date();
  return now.toISOString().split("T")[0];
}
function getSimulatedFludePrice(basePrice) {
  const seed = Math.random();
  const changePercent = seed * 3 - 1.5;
  const newPrice = Number((basePrice * (1 + changePercent / 100)).toFixed(2));
  return { price: newPrice, changePercent: Number(changePercent.toFixed(2)) };
}
app.get("/api/market/search", (req, res) => {
  const query = (req.query.q || "").toString().toLowerCase().trim();
  if (!query) {
    return res.json(POPULAR_ASSETS.slice(0, 10));
  }
  const results = POPULAR_ASSETS.filter(
    (asset) => asset.symbol.toLowerCase().includes(query) || asset.name.toLowerCase().includes(query) || asset.sector?.toLowerCase().includes(query) || asset.type.toLowerCase().includes(query)
  );
  if (results.length === 0 && query.length >= 2) {
    const isTaiwan = query.endsWith(".tw") || /^\d{4}/.test(query);
    const estimatedType = isTaiwan ? "stock" : "stock";
    const cleanSym = query.toUpperCase();
    results.push({
      symbol: cleanSym,
      name: `${cleanSym} (\u81EA\u5B9A\u7FA9\u5E02\u5834\u6A19\u7684)`,
      type: estimatedType,
      currency: isTaiwan ? "TWD" : "USD",
      sector: "General Market",
      riskLevel: "Medium"
    });
  }
  res.json(results);
});
app.get("/api/market/price", async (req, res) => {
  const symbol = (req.query.symbol || "").toString().trim();
  const name = (req.query.name || "").toString().trim();
  if (!symbol) {
    return res.status(400).json({ error: "Missing symbol parameter" });
  }
  const cached = marketCache[symbol];
  if (cached && Date.now() - cached.timestamp < CACHE_EXPIRY_MS) {
    return res.json(cached);
  }
  const assetConfig = POPULAR_ASSETS.find((a) => a.symbol === symbol);
  const baseCurrency = assetConfig ? assetConfig.currency : symbol.endsWith(".TW") ? "TWD" : "USD";
  const basePrice = symbol.startsWith("FUND_") ? 15.5 : symbol.endsWith(".TW") ? 120 : 185;
  try {
    if (!symbol.startsWith("FUND_") && !symbol.includes("\u81EA\u5B9A\u7FA9")) {
      try {
        const yahooUrl = `https://query1.finance.yahoo.com/v8/finance/chart/${symbol}?interval=1d&range=2d`;
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 3e3);
        const yRes = await fetch(yahooUrl, { signal: controller.signal });
        clearTimeout(timeoutId);
        if (yRes.ok) {
          const data = await yRes.json();
          const meta = data?.chart?.result?.[0]?.meta;
          const indicators = data?.chart?.result?.[0]?.indicators?.quote?.[0];
          if (meta && indicators?.close) {
            const prices = indicators.close.filter((p) => p !== null && p !== void 0);
            if (prices.length > 0) {
              const currentPrice = Number(prices[prices.length - 1].toFixed(2));
              let changePercent = 0;
              if (prices.length > 1) {
                const prevPrice = prices[prices.length - 2];
                changePercent = Number(((currentPrice - prevPrice) / prevPrice * 100).toFixed(2));
              }
              const responseData2 = {
                price: currentPrice,
                currency: meta.currency || baseCurrency,
                lastUpdated: getCurrentDateString(),
                changePercent,
                timestamp: Date.now()
              };
              marketCache[symbol] = responseData2;
              return res.json(responseData2);
            }
          }
        }
      } catch (yErr) {
        console.warn(`Yahoo Finance failed for ${symbol}, falling back to dynamic search grounding or simulation:`, yErr);
      }
    }
    try {
      const aiClient = getAIClient();
      const prompt = `Find the latest net asset value (NAV) or price, the currency, and the exact date of the latest update for the investment asset: "${symbol}" (${name || symbol}).
      Return strictly a valid JSON object in this exact format, with no markdown codeblocks, no formatting backticks, and no extra text:
      {
        "price": 12.34,
        "currency": "USD",
        "date": "2026-07-17",
        "changePercent": 0.5
      }`;
      const response = await aiClient.models.generateContent({
        model: "gemini-2.5-flash",
        contents: prompt,
        config: {
          tools: [{ googleSearch: {} }]
        }
      });
      const responseText = response.text ? response.text.trim() : "";
      const jsonStart = responseText.indexOf("{");
      const jsonEnd = responseText.lastIndexOf("}");
      if (jsonStart !== -1 && jsonEnd !== -1) {
        const jsonStr = responseText.substring(jsonStart, jsonEnd + 1);
        const parsed = JSON.parse(jsonStr);
        if (parsed && typeof parsed.price === "number") {
          const responseData2 = {
            price: parsed.price,
            currency: parsed.currency || baseCurrency,
            lastUpdated: parsed.date || getCurrentDateString(),
            changePercent: parsed.changePercent || 0,
            timestamp: Date.now()
          };
          marketCache[symbol] = responseData2;
          return res.json(responseData2);
        }
      }
    } catch (geminiErr) {
      console.warn(`Gemini Search Grounding omitted or failed for ${symbol}:`, geminiErr.message);
    }
    const sim = getSimulatedFludePrice(basePrice);
    const responseData = {
      price: sim.price,
      currency: baseCurrency,
      lastUpdated: getCurrentDateString(),
      changePercent: sim.changePercent,
      timestamp: Date.now()
    };
    marketCache[symbol] = responseData;
    return res.json(responseData);
  } catch (error) {
    console.error("Price fetch fatal fallback:", error);
    res.json({
      price: basePrice,
      currency: baseCurrency,
      lastUpdated: getCurrentDateString(),
      changePercent: 0.15,
      timestamp: Date.now()
    });
  }
});
app.post("/api/ai/analyze", async (req, res) => {
  const { assets, transactions } = req.body;
  if (!assets || !Array.isArray(assets) || assets.length === 0) {
    return res.status(400).json({ error: "Please add some assets to your portfolio before requesting AI analysis." });
  }
  try {
    const aiClient = getAIClient();
    const assetsSummary = assets.map(
      (a) => `- Asset: ${a.name} (${a.symbol}), Type: ${a.type}, Currency: ${a.currency}, Quantity: ${a.totalUnits}, Avg Cost: ${a.avgCost}, Current NAV: ${a.currentPrice}, Total Value: ${a.totalUnits * a.currentPrice}`
    ).join("\n");
    const prompt = `You are a professional senior financial portfolio analyst and risk advisor.
    Please analyze the following user fund and asset investment portfolio:
    
    ${assetsSummary}

    Provide an automated, complete portfolio advisory report covering risk control suggestions, market trend briefing, and actionable asset allocation tuning suggestions.
    
    You MUST respond with a valid JSON matching this structure exactly. Return ONLY raw JSON, with no markdown markers, no code block packaging, and no trailing whitespace:
    {
      "summary": "Overall elegant summary of portfolio health...",
      "riskAnalysis": {
        "score": 65,
        "assessment": "Detailed assessment of potential risk concentration, FX exposure, and volatility...",
        "points": [
          "Specific risk factor 1...",
          "Specific risk factor 2..."
        ]
      },
      "marketTrends": {
        "outlook": "neutral",
        "analysis": "Correlate holdings with current macroeconomic dynamics, central bank interest rates, and tech trends...",
        "opportunities": [
          "Opportunity suggestion 1...",
          "Opportunity suggestion 2..."
        ]
      },
      "allocationTuning": {
        "currentDistribution": [
          { "category": "Taiwan Fund/Stock", "percentage": 45 },
          { "category": "Offshore Fund", "percentage": 30 },
          { "category": "Global ETF/Stock", "percentage": 25 }
        ],
        "recommendedDistribution": [
          { "category": "Taiwan Fund/Stock", "percentage": 35 },
          { "category": "Offshore Fund", "percentage": 40 },
          { "category": "Global ETF/Stock", "percentage": 25 }
        ],
        "actionPlan": [
          "Rebalancing action 1...",
          "Rebalancing action 2..."
        ]
      }
    }

    Respond in Traditional Chinese (\u7E41\u9AD4\u4E2D\u6587). Ensure the advice is highly technical, realistic, professional, and practical.`;
    const response = await aiClient.models.generateContent({
      model: "gemini-2.5-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json"
      }
    });
    const responseText = response.text ? response.text.trim() : "";
    const jsonStart = responseText.indexOf("{");
    const jsonEnd = responseText.lastIndexOf("}");
    if (jsonStart !== -1 && jsonEnd !== -1) {
      const jsonStr = responseText.substring(jsonStart, jsonEnd + 1);
      const parsedReport = JSON.parse(jsonStr);
      return res.json(parsedReport);
    }
    throw new Error("Could not parse JSON from Gemini response");
  } catch (error) {
    console.error("AI analysis failed:", error);
    const mockReport = {
      summary: "\u76EE\u524D\u6295\u8CC7\u7D44\u5408\u4EE5\u9AD8\u6210\u9577\u6027\u79D1\u6280\u677F\u584A\u70BA\u4E3B\uFF0C\u642D\u914D\u5168\u7403\u591A\u5143\u6536\u76CA\u578B\u8CC7\u7522\u3002\u6574\u9AD4\u914D\u7F6E\u653B\u5B88\u517C\u5099\uFF0C\u4F46\u53F0\u80A1\u8207\u7F8E\u5143\u8CC7\u7522\u96C6\u4E2D\u5EA6\u8F03\u9AD8\uFF0C\u5728\u6CE2\u52D5\u5E02\u5834\u4E2D\u9700\u7559\u610F\u532F\u7387\u98A8\u96AA\u8207\u55AE\u4E00\u5E02\u5834\u4FEE\u6B63\u6CE2\u52D5\u3002",
      riskAnalysis: {
        score: 72,
        assessment: "\u6295\u8CC7\u7D44\u5408\u7684\u6CE2\u52D5\u98A8\u96AA\u504F\u9AD8\u3002\u4E3B\u8981\u96C6\u4E2D\u65BC\u53F0\u80A1\uFF08\u5982\u53F0\u7A4D\u96FB\u6216\u53F0\u80A1\u57FA\u91D1\uFF09\u8207\u7F8E\u80A1\u9AD8\u79D1\u6280\u677F\u584A\uFF0C\u8207\u534A\u5C0E\u9AD4\u7522\u696D\u5FAA\u74B0\u9AD8\u5EA6\u9023\u52D5\u3002\u82E5\u5E02\u5834\u9032\u5165\u4F30\u503C\u4FEE\u6B63\u671F\uFF0C\u56DE\u64A4\u5E45\u5EA6\u53EF\u80FD\u8F03\u5927\u3002\u540C\u6642\uFF0C\u6D77\u5916\u5171\u540C\u57FA\u91D1\u591A\u4EE5\u7F8E\u5143\u8A08\u50F9\uFF0C\u9700\u7559\u610F\u8FD1\u671F\u65B0\u53F0\u5E63\u532F\u7387\u6CE2\u52D5\u5E36\u4F86\u7684\u532F\u640D\u98A8\u96AA\u3002",
        points: [
          "\u55AE\u4E00\u79D1\u6280\u677F\u584A\u6B0A\u91CD\u504F\u9AD8\uFF08\u5360\u6BD4\u8D85\u904E 50%\uFF09\uFF0C\u6613\u53D7\u534A\u5C0E\u9AD4\u8207 AI \u7522\u696D\u77ED\u671F\u666F\u6C23\u6CE2\u52D5\u5F71\u97FF\u3002",
          "\u7F8E\u5143\u8A08\u50F9\u5883\u5916\u57FA\u91D1\u6BD4\u4F8B\u9AD8\uFF0C\u82E5\u65B0\u53F0\u5E63\u5F37\u52E2\u5347\u503C\u5C07\u5C0D\u53F0\u5E63\u6DE8\u503C\u7522\u751F\u77ED\u671F\u58D3\u6291\u3002",
          "\u9632\u79A6\u6027\u8CC7\u7522\uFF08\u5982\u50B5\u5238\u57FA\u91D1\u3001\u4FDD\u5B88\u578B\u591A\u91CD\u8CC7\u7522\uFF09\u914D\u7F6E\u6BD4\u4F8B\u504F\u4F4E\uFF0C\u6050\u964D\u4F4E\u6975\u7AEF\u5E02\u5834\u4E8B\u4EF6\u6642\u7684\u6297\u9707\u529B\u3002"
        ]
      },
      marketTrends: {
        outlook: "neutral",
        analysis: "\u5168\u7403\u4E3B\u8981\u592E\u884C\u8CA8\u5E63\u653F\u7B56\u5206\u5316\uFF0C\u7F8E\u806F\u5132\u964D\u606F\u5FAA\u74B0\u652F\u6490\u79D1\u6280\u80A1\u4E2D\u9577\u671F\u4F30\u503C\uFF0C\u4F46\u9AD8\u901A\u81A8\u6B98\u7559\u8207\u5730\u7DE3\u653F\u6CBB\u5C40\u52E2\u52A0\u5287\u4E86\u77ED\u671F\u6CE2\u52D5\u3002\u53F0\u7063\u666F\u6C23\u71C8\u865F\u8655\u65BC\u71B1\u7D61\u81F3\u7A69\u5B9A\u4EA4\u754C\uFF0CAI \u6676\u7247\u9700\u6C42\u4F9D\u7136\u7A69\u5065\uFF0C\u4F46\u9762\u81E8\u7522\u80FD\u8207\u5EAB\u5B58\u8ABF\u6574\u77ED\u6CE2\uFF0C\u4E2D\u9577\u671F\u591A\u982D\u683C\u5C40\u672A\u8B8A\uFF0C\u77ED\u671F\u5448\u9AD8\u6A94\u9707\u76EA\u6574\u7406\u3002",
        opportunities: [
          "\u53EF\u9010\u6B65\u9022\u4F4E\u52A0\u78BC\u53D7\u60E0\u7F8E\u806F\u5132\u964D\u606F\u3001\u5177\u9AD8\u6B96\u5229\u7387\u4E14\u8A55\u7D1A\u512A\u826F\u7684\u6295\u8CC7\u7D1A\u50B5\u5238\u57FA\u91D1\uFF0C\u9396\u5B9A\u6536\u76CA\u4E26\u964D\u4F4E\u6CE2\u52D5\u3002",
          "\u7559\u610F\u5177\u9AD8\u80A1\u606F\u4FDD\u8B77\u7684\u53F0\u7063\u9F8D\u982D\u4E3B\u52D5\u578B\u57FA\u91D1\uFF0C\u4EE5\u9748\u6D3B\u9078\u80A1\u7B56\u7565\u62B5\u79A6\u5927\u76E4\u6280\u8853\u6027\u4FEE\u6B63\u3002"
        ]
      },
      allocationTuning: {
        currentDistribution: [
          { category: "\u53F0\u80A1\u8207\u53F0\u80A1\u57FA\u91D1", percentage: 55 },
          { category: "\u5168\u7403\u8207\u79D1\u6280ETF", percentage: 30 },
          { category: "\u591A\u5143\u6536\u76CA\u6D77\u5916\u57FA\u91D1", percentage: 15 }
        ],
        recommendedDistribution: [
          { category: "\u53F0\u80A1\u8207\u53F0\u80A1\u57FA\u91D1", percentage: 40 },
          { category: "\u5168\u7403\u8207\u79D1\u6280ETF", percentage: 25 },
          { category: "\u591A\u5143\u6536\u76CA\u8207\u56FA\u5B9A\u6536\u76CA\u57FA\u91D1", percentage: 35 }
        ],
        actionPlan: [
          "\u7372\u5229\u4E86\u7D50\u90E8\u5206\u53F0\u80A1\u9AD8\u6CE2\u52D5\u500B\u80A1/\u57FA\u91D1\uFF08\u7D04 15% \u6B0A\u91CD\uFF09\uFF0C\u8F49\u6295\u9AD8\u54C1\u8CEA\u6295\u8CC7\u7B49\u7D1A\u50B5\u6216\u591A\u5143\u8CC7\u7522\u914D\u7F6E\u57FA\u91D1\uFF0C\u63D0\u5347\u7D44\u5408\u9632\u79A6\u529B\u3002",
          "\u7DAD\u6301\u5168\u7403\u5BEC\u5E45 ETF\uFF08\u5982 VT \u6216 S&P 500\uFF09\u4F5C\u70BA\u6838\u5FC3\u8CC7\u7522\uFF0C\u5B9A\u671F\u5B9A\u984D\u7E8C\u62B1\uFF0C\u964D\u4F4E\u4EBA\u70BA\u64C7\u6642\u98A8\u96AA\u3002",
          "\u52A0\u5F37\u5916\u5E63\u907F\u96AA\uFF1A\u5728\u65B0\u53F0\u5E63\u6CE2\u6BB5\u9AD8\u4F4D\u6642\uFF0C\u5206\u6279\u7D50\u532F\u7F8E\u5143\u6295\u5165\u7F8E\u5143\u4E3B\u52D5\u578B\u6536\u76CA\u57FA\u91D1\u3002"
        ]
      }
    };
    res.json(mockReport);
  }
});
app.post("/api/ai/chat", async (req, res) => {
  const { messages, assets } = req.body;
  if (!messages || !Array.isArray(messages)) {
    return res.status(400).json({ error: "Missing chat messages" });
  }
  try {
    const aiClient = getAIClient();
    const assetsSummary = assets && Array.isArray(assets) && assets.length > 0 ? assets.map((a) => `- ${a.name} (${a.symbol}): \u6578\u91CF ${a.totalUnits}, \u5E73\u5747\u6210\u672C ${a.avgCost}, \u6700\u65B0\u6DE8\u503C ${a.currentPrice}, \u7E3D\u503C ${a.totalUnits * a.currentPrice}`).join("\n") : "\u76EE\u524D\u7121\u8CC7\u7522\u3002";
    const systemContext = `You are a high-end portfolio chat advisor. The user's portfolio details are:
${assetsSummary}

Help the user answer their specific financial questions in Traditional Chinese. Provide analytical, safe, and professional answers. Keep answers structured and helpful.`;
    const formattedContents = [
      { role: "user", parts: [{ text: systemContext }] },
      ...messages.map((m) => ({
        role: m.role === "user" ? "user" : "model",
        parts: [{ text: m.content }]
      }))
    ];
    const response = await aiClient.models.generateContent({
      model: "gemini-2.5-flash",
      contents: formattedContents
    });
    res.json({ content: response.text || "\u62B1\u6B49\uFF0C\u76EE\u524D\u7121\u6CD5\u7522\u751F\u56DE\u8986\u3002" });
  } catch (error) {
    console.error("AI chat failed:", error);
    res.json({ content: "\u3010\u6A21\u64EC\u56DE\u8986\u3011\u57FA\u65BC\u76EE\u524D\u6295\u8CC7\u7D44\u5408\u914D\u7F6E\uFF0C\u5EFA\u8B70\u60A8\u6301\u7E8C\u95DC\u6CE8\u592E\u884C\u5229\u7387\u52D5\u614B\u53CA\u53F0\u7F8E\u79D1\u6280\u5927\u5EE0\u6CD5\u8AAA\u6703\u8CC7\u8A0A\u3002\u82E5\u6709\u4EFB\u4F55\u7279\u5B9A\u57FA\u91D1\u6216\u80A1\u7968\u914D\u7F6E\u7591\u554F\uFF0C\u6B61\u8FCE\u96A8\u6642\u8207\u6211\u8A0E\u8AD6\uFF01" });
  }
});
app.get("/api/market/history", async (req, res) => {
  const symbol = (req.query.symbol || "").toString().trim().toUpperCase();
  const range = (req.query.range || "3mo").toString().trim();
  if (!symbol) {
    return res.status(400).json({ error: "Missing symbol parameter" });
  }
  let numDays = 90;
  let yahooRange = "6mo";
  if (range === "1mo") {
    numDays = 30;
    yahooRange = "3mo";
  } else if (range === "3mo") {
    numDays = 90;
    yahooRange = "6mo";
  } else if (range === "6mo") {
    numDays = 180;
    yahooRange = "1y";
  } else if (range === "1y") {
    numDays = 365;
    yahooRange = "2y";
  }
  const extraDays = 65;
  let prices = [];
  let dates = [];
  let ohlc = [];
  const isFund = symbol.startsWith("FUND_");
  const isCustom = symbol.includes("\u81EA\u5B9A\u7FA9");
  if (!isFund && !isCustom) {
    try {
      const yahooUrl = `https://query1.finance.yahoo.com/v8/finance/chart/${symbol}?interval=1d&range=${yahooRange}`;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3e3);
      const yRes = await fetch(yahooUrl, { signal: controller.signal });
      clearTimeout(timeoutId);
      if (yRes.ok) {
        const data = await yRes.json();
        const timestamps = data?.chart?.result?.[0]?.timestamp || [];
        const quote = data?.chart?.result?.[0]?.indicators?.quote?.[0] || {};
        const opens = quote.open || [];
        const highs = quote.high || [];
        const lows = quote.low || [];
        const closes = quote.close || [];
        const volumes = quote.volume || [];
        if (timestamps.length > 0 && closes.length > 0) {
          let lastValidOpen = 100;
          let lastValidHigh = 100;
          let lastValidLow = 100;
          let lastValidClose = 100;
          let lastValidVolume = 1e5;
          for (let i = 0; i < closes.length; i++) {
            const o = opens[i];
            const h = highs[i];
            const l = lows[i];
            const c = closes[i];
            const v = volumes[i];
            const t = timestamps[i];
            if (o !== null && o !== void 0 && !isNaN(o)) lastValidOpen = o;
            else lastValidOpen = lastValidClose;
            if (c !== null && c !== void 0 && !isNaN(c)) lastValidClose = c;
            if (h !== null && h !== void 0 && !isNaN(h)) lastValidHigh = h;
            else lastValidHigh = Math.max(lastValidOpen, lastValidClose);
            if (l !== null && l !== void 0 && !isNaN(l)) lastValidLow = l;
            else lastValidLow = Math.min(lastValidOpen, lastValidClose);
            if (v !== null && v !== void 0 && !isNaN(v)) lastValidVolume = v;
            else lastValidVolume = 5e4 + Math.floor(Math.abs(Math.sin(i) * 5e5));
            if (lastValidHigh < Math.max(lastValidOpen, lastValidClose)) {
              lastValidHigh = Math.max(lastValidOpen, lastValidClose);
            }
            if (lastValidLow > Math.min(lastValidOpen, lastValidClose)) {
              lastValidLow = Math.min(lastValidOpen, lastValidClose);
            }
            prices.push(Number(lastValidClose.toFixed(2)));
            dates.push(new Date(t * 1e3).toISOString().split("T")[0]);
            ohlc.push({
              open: Number(lastValidOpen.toFixed(2)),
              high: Number(lastValidHigh.toFixed(2)),
              low: Number(lastValidLow.toFixed(2)),
              close: Number(lastValidClose.toFixed(2)),
              volume: Number(lastValidVolume)
            });
          }
        }
      }
    } catch (yErr) {
      console.warn(`Yahoo Finance chart failed for ${symbol}, falling back to simulation:`, yErr);
    }
  }
  if (prices.length === 0) {
    let hash = 0;
    for (let i = 0; i < symbol.length; i++) {
      hash = symbol.charCodeAt(i) + ((hash << 5) - hash);
    }
    hash = Math.abs(hash);
    const assetConfig = POPULAR_ASSETS.find((a) => a.symbol === symbol);
    let basePrice = assetConfig ? assetConfig.price || 15.5 : 100;
    if (symbol.startsWith("FUND_")) basePrice = assetConfig ? 15.5 : 20;
    else if (symbol.endsWith(".TW")) basePrice = 150;
    let seed = hash;
    const lcg = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
    const today = /* @__PURE__ */ new Date();
    const historyPoints = [];
    const drift = (lcg() * 0.1 - 0.03) / 100;
    const waveFreq = 0.02 + lcg() * 0.05;
    const waveAmp = 0.05 + lcg() * 0.1;
    let currentPrice2 = basePrice * (0.8 + lcg() * 0.4);
    let previousPrice = currentPrice2 * 0.98;
    const totalSimDays = numDays + extraDays;
    for (let i = totalSimDays; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const isWeekend = d.getDay() === 0 || d.getDay() === 6;
      if (isWeekend && !symbol.startsWith("FUND_")) {
        continue;
      }
      const dailyChange = (lcg() - 0.495) * 2.5;
      const cycle = Math.sin((totalSimDays - i) * waveFreq) * waveAmp;
      currentPrice2 = currentPrice2 * (1 + dailyChange / 100 + drift) + cycle * 0.1;
      if (currentPrice2 <= 0.1) currentPrice2 = 0.1;
      const openVal = previousPrice;
      const closeVal = currentPrice2;
      const rangeVal = Math.abs(openVal - closeVal);
      const highVal = Math.max(openVal, closeVal) + lcg() * 0.08 * rangeVal + lcg() * 0.01 * openVal;
      const lowVal = Math.max(0.01, Math.min(openVal, closeVal) - lcg() * 0.08 * rangeVal - lcg() * 0.01 * openVal);
      const volumeVal = Math.floor(1e5 + lcg() * 9e5);
      historyPoints.push({
        date: d.toISOString().split("T")[0],
        price: Number(closeVal.toFixed(2)),
        open: Number(openVal.toFixed(2)),
        high: Number(highVal.toFixed(2)),
        low: Number(lowVal.toFixed(2)),
        close: Number(closeVal.toFixed(2)),
        volume: volumeVal
      });
      previousPrice = currentPrice2;
    }
    dates = historyPoints.map((p) => p.date);
    prices = historyPoints.map((p) => p.price);
    ohlc = historyPoints.map((p) => ({
      open: p.open,
      high: p.high,
      low: p.low,
      close: p.close,
      volume: p.volume
    }));
  }
  const computeSMA = (data, period) => {
    const sma = [];
    for (let i = 0; i < data.length; i++) {
      if (i < period - 1) {
        sma.push(null);
      } else {
        const sum = data.slice(i - period + 1, i + 1).reduce((a, b) => a + b, 0);
        sma.push(Number((sum / period).toFixed(2)));
      }
    }
    return sma;
  };
  const sma5 = computeSMA(prices, 5);
  const sma20 = computeSMA(prices, 20);
  const sma60 = computeSMA(prices, 60);
  const upperBB = [];
  const lowerBB = [];
  for (let i = 0; i < prices.length; i++) {
    const mid = sma20[i];
    if (mid === null || i < 19) {
      upperBB.push(null);
      lowerBB.push(null);
    } else {
      const window = prices.slice(i - 19, i + 1);
      const mean = mid;
      const variance = window.reduce((sum, p) => sum + Math.pow(p - mean, 2), 0) / 20;
      const sd = Math.sqrt(variance);
      upperBB.push(Number((mean + 2 * sd).toFixed(2)));
      lowerBB.push(Number((mean - 2 * sd).toFixed(2)));
    }
  }
  const rsi = [];
  let avgGain = 0;
  let avgLoss = 0;
  for (let i = 0; i < prices.length; i++) {
    if (i === 0) {
      rsi.push(null);
      continue;
    }
    const diff = prices[i] - prices[i - 1];
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? -diff : 0;
    if (i < 14) {
      avgGain += gain;
      avgLoss += loss;
      rsi.push(null);
    } else if (i === 14) {
      avgGain = (avgGain + gain) / 14;
      avgLoss = (avgLoss + loss) / 14;
      const rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
      rsi.push(avgLoss === 0 ? 100 : Number((100 - 100 / (1 + rs)).toFixed(2)));
    } else {
      avgGain = (avgGain * 13 + gain) / 14;
      avgLoss = (avgLoss * 13 + loss) / 14;
      const rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
      rsi.push(avgLoss === 0 ? 100 : Number((100 - 100 / (1 + rs)).toFixed(2)));
    }
  }
  const computeEMA = (data, period) => {
    const ema = [];
    const k = 2 / (period + 1);
    let currentEma = data[0];
    ema.push(currentEma);
    for (let i = 1; i < data.length; i++) {
      currentEma = data[i] * k + currentEma * (1 - k);
      ema.push(currentEma);
    }
    return ema;
  };
  const ema12 = computeEMA(prices, 12);
  const ema26 = computeEMA(prices, 26);
  const macdDif = [];
  for (let i = 0; i < prices.length; i++) {
    macdDif.push(ema12[i] - ema26[i]);
  }
  const macdDem = computeEMA(macdDif, 9);
  const macdOsc = [];
  for (let i = 0; i < prices.length; i++) {
    macdOsc.push(macdDif[i] - macdDem[i]);
  }
  const kVal = [];
  const dVal = [];
  let currentK = 50;
  let currentD = 50;
  for (let i = 0; i < prices.length; i++) {
    if (i < 8) {
      kVal.push(null);
      dVal.push(null);
    } else {
      const sliceOHLC = ohlc.slice(i - 8, i + 1);
      const highs9 = sliceOHLC.map((item) => item.high);
      const lows9 = sliceOHLC.map((item) => item.low);
      const maxHigh = Math.max(...highs9);
      const minLow = Math.min(...lows9);
      const closePrice = ohlc[i].close;
      let rsv = 50;
      if (maxHigh !== minLow) {
        rsv = (closePrice - minLow) / (maxHigh - minLow) * 100;
      }
      currentK = 2 / 3 * currentK + 1 / 3 * rsv;
      currentD = 2 / 3 * currentD + 1 / 3 * currentK;
      kVal.push(Number(currentK.toFixed(2)));
      dVal.push(Number(currentD.toFixed(2)));
    }
  }
  const obv = [];
  let currentObv = 0;
  for (let i = 0; i < prices.length; i++) {
    const currentClose = prices[i];
    const prevClose = i > 0 ? prices[i - 1] : currentClose;
    const currentVol = ohlc[i]?.volume || 1e5;
    if (i === 0) {
      currentObv = currentVol;
    } else {
      if (currentClose > prevClose) {
        currentObv += currentVol;
      } else if (currentClose < prevClose) {
        currentObv -= currentVol;
      }
    }
    obv.push(currentObv);
  }
  const vr = [];
  const vrPeriod = 24;
  for (let i = 0; i < prices.length; i++) {
    if (i < vrPeriod - 1) {
      vr.push(null);
    } else {
      let av = 0;
      let bv = 0;
      let cv = 0;
      for (let j = i - vrPeriod + 1; j <= i; j++) {
        const currentClose = prices[j];
        const prevClose = j > 0 ? prices[j - 1] : currentClose;
        const vol = ohlc[j]?.volume || 1e5;
        if (j === 0) {
          cv += vol;
        } else {
          if (currentClose > prevClose) {
            av += vol;
          } else if (currentClose < prevClose) {
            bv += vol;
          } else {
            cv += vol;
          }
        }
      }
      const denominator = bv + cv * 0.5;
      if (denominator === 0) {
        vr.push(100);
      } else {
        const vrVal = (av + cv * 0.5) / denominator * 100;
        vr.push(Number(vrVal.toFixed(2)));
      }
    }
  }
  const history = dates.map((date, idx) => ({
    date,
    price: prices[idx],
    open: ohlc[idx]?.open || prices[idx],
    high: ohlc[idx]?.high || prices[idx],
    low: ohlc[idx]?.low || prices[idx],
    close: ohlc[idx]?.close || prices[idx],
    volume: ohlc[idx]?.volume || 1e5,
    sma5: sma5[idx],
    sma20: sma20[idx],
    sma60: sma60[idx],
    upperBB: upperBB[idx],
    lowerBB: lowerBB[idx],
    rsi: rsi[idx],
    macdDif: Number(macdDif[idx].toFixed(4)),
    macdDem: Number(macdDem[idx].toFixed(4)),
    macdOsc: Number(macdOsc[idx].toFixed(4)),
    kVal: kVal[idx],
    dVal: dVal[idx],
    obv: obv[idx],
    vr: vr[idx]
  }));
  const isStockOrEtf = !isFund && !isCustom;
  let sliceCount = numDays;
  if (isStockOrEtf) {
    if (range === "1mo") sliceCount = 22;
    else if (range === "3mo") sliceCount = 65;
    else if (range === "6mo") sliceCount = 130;
    else if (range === "1y") sliceCount = 260;
  }
  const slicedHistory = history.slice(-sliceCount);
  const currentPrice = prices[prices.length - 1];
  const lastSMA20 = sma20[sma20.length - 1];
  const lastRSI = rsi[rsi.length - 1];
  const lastMacdOsc = macdOsc[macdOsc.length - 1];
  let trendSignal = "\u76E4\u6574";
  let rsiSignal = "\u4E2D\u6027 (\u76E4\u6574\u5340)";
  let macdSignal = "\u7121\u8A0A\u865F";
  if (lastSMA20) {
    if (currentPrice > lastSMA20 * 1.03) trendSignal = "\u5F37\u52E2\u504F\u591A (\u6708\u7DDA\u4E0A\u65B9)";
    else if (currentPrice > lastSMA20) trendSignal = "\u504F\u591A\u6574\u7406 (\u6708\u7DDA\u4E0A\u65B9)";
    else if (currentPrice < lastSMA20 * 0.97) trendSignal = "\u5F37\u52E2\u504F\u7A7A (\u6708\u7DDA\u4E0B\u65B9)";
    else trendSignal = "\u504F\u7A7A\u6574\u7406 (\u6708\u7DDA\u4E0B\u65B9)";
  }
  if (lastRSI) {
    if (lastRSI > 70) rsiSignal = "\u8D85\u8CB7 (\u9AD8\u6A94\u5F37\u52E2\u5340)";
    else if (lastRSI > 55) rsiSignal = "\u504F\u5F37 (\u591A\u982D\u683C\u5C40)";
    else if (lastRSI < 30) rsiSignal = "\u8D85\u8CE3 (\u4F4E\u6A94\u8D85\u8DCC\u5340)";
    else if (lastRSI < 45) rsiSignal = "\u504F\u5F31 (\u7A7A\u982D\u683C\u5C40)";
    else rsiSignal = "\u4E2D\u6027 (\u76E4\u6574\u6574\u7406)";
  }
  if (lastMacdOsc !== void 0 && lastMacdOsc !== null) {
    const prevMacdOsc = macdOsc[macdOsc.length - 2];
    if (lastMacdOsc > 0 && prevMacdOsc <= 0) {
      macdSignal = "\u9EC3\u91D1\u4EA4\u53C9 (\u8CB7\u5165\u8A0A\u865F)";
    } else if (lastMacdOsc < 0 && prevMacdOsc >= 0) {
      macdSignal = "\u6B7B\u4EA1\u4EA4\u53C9 (\u8CE3\u51FA\u8A0A\u865F)";
    } else if (lastMacdOsc > 0) {
      if (lastMacdOsc > prevMacdOsc) {
        macdSignal = "\u591A\u982D\u589E\u5F37 (\u7D05\u67F1\u905E\u589E)";
      } else {
        macdSignal = "\u591A\u982D\u6536\u6582 (\u7D05\u67F1\u905E\u6E1B)";
      }
    } else if (lastMacdOsc < 0) {
      if (lastMacdOsc < prevMacdOsc) {
        macdSignal = "\u7A7A\u982D\u589E\u5F37 (\u7DA0\u67F1\u905E\u589E)";
      } else {
        macdSignal = "\u7A7A\u982D\u6536\u6582 (\u7DA0\u67F1\u905E\u6E1B)";
      }
    }
  }
  const lastK = kVal[kVal.length - 1];
  const lastD = dVal[dVal.length - 1];
  const prevK = kVal[kVal.length - 2];
  const prevD = dVal[dVal.length - 2];
  let kdSignal = "\u4E2D\u6027";
  if (lastK !== null && lastD !== null && prevK !== null && prevD !== null) {
    if (lastK > lastD && prevK <= prevD) {
      if (lastK < 30) kdSignal = "\u9EC3\u91D1\u4EA4\u53C9 (\u4F4E\u6A94\u8D85\u8CE3\u5340\u8CB7\u5165\u8A0A\u865F)";
      else kdSignal = "\u9EC3\u91D1\u4EA4\u53C9 (\u5411\u4E0A\u7A81\u7834)";
    } else if (lastK < lastD && prevK >= prevD) {
      if (lastK > 70) kdSignal = "\u6B7B\u4EA1\u4EA4\u53C9 (\u9AD8\u6A94\u8D85\u8CB7\u5340\u8CE3\u51FA\u8A0A\u865F)";
      else kdSignal = "\u6B7B\u4EA1\u4EA4\u53C9 (\u5411\u4E0B\u7A81\u7834)";
    } else {
      if (lastK > 80) kdSignal = "\u9AD8\u6A94\u920D\u5316 (\u8D85\u8CB7\u5340)";
      else if (lastK < 20) kdSignal = "\u4F4E\u6A94\u920D\u5316 (\u8D85\u8CE3\u5340)";
    }
  }
  const lastOBV = obv[obv.length - 1];
  const prevOBV = obv[obv.length - 6] || obv[0];
  let obvSignal = "\u8CC7\u91D1\u6301\u5E73";
  if (lastOBV > prevOBV) {
    obvSignal = "\u8CC7\u91D1\u6D41\u5165 (\u591A\u982D\u84C4\u52E2)";
  } else if (lastOBV < prevOBV) {
    obvSignal = "\u8CC7\u91D1\u6D41\u51FA (\u7A7A\u982D\u7591\u616E)";
  }
  const lastVR = vr[vr.length - 1];
  let vrSignal = "\u5E38\u614B\u6574\u7406";
  if (lastVR !== null && lastVR !== void 0) {
    if (lastVR > 350) vrSignal = "\u8D85\u8CB7\u8B66\u6212 (>350%)";
    else if (lastVR > 150) vrSignal = "\u8CB7\u6C23\u5F37\u52C1 (150%~350%)";
    else if (lastVR < 80) vrSignal = "\u8D85\u8CE3\u4F4E\u6A94 (<80%)";
    else vrSignal = "\u5E38\u614B\u6574\u7406 (80%~150%)";
  }
  const firstPriceOfRange = slicedHistory[0]?.price || currentPrice;
  const changePercent = Number(((currentPrice - firstPriceOfRange) / firstPriceOfRange * 100).toFixed(2));
  res.json({
    symbol,
    history: slicedHistory,
    latestPrice: currentPrice,
    changePercent,
    analysis: {
      trendSignal,
      rsiSignal,
      macdSignal,
      kdSignal,
      obvSignal,
      vrSignal,
      rsiValue: lastRSI ? Number(lastRSI.toFixed(1)) : null,
      ma20Value: lastSMA20 ? Number(lastSMA20.toFixed(2)) : null,
      kValue: lastK ? Number(lastK.toFixed(1)) : null,
      dValue: lastD ? Number(lastD.toFixed(1)) : null,
      obvValue: lastOBV !== void 0 ? lastOBV : null,
      vrValue: lastVR !== void 0 ? lastVR : null
    }
  });
});
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await (0, import_vite.createServer)({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distPath = import_path.default.join(process.cwd(), "dist");
    app.use(import_express.default.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(import_path.default.join(distPath, "index.html"));
    });
  }
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}
startServer();
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
//# sourceMappingURL=server.cjs.map
