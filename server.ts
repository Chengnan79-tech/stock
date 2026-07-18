/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import express from 'express';
import path from 'path';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';
import { createServer as createViteServer } from 'vite';

// Load environment variables
dotenv.config();

const app = express();
const PORT = 3000;

// Enable JSON parse middle-ware
app.use(express.json());

// Initialize Gemini SDK lazily if key is available
let ai: GoogleGenAI | null = null;
function getAIClient(): GoogleGenAI {
  if (!ai) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      console.warn("WARNING: GEMINI_API_KEY is not defined. AI functions will run in simulation mode.");
      throw new Error("GEMINI_API_KEY is required");
    }
    ai = new GoogleGenAI({ apiKey });
  }
  return ai;
}

// In-memory market price cache (expires in 1 hour)
interface CacheEntry {
  price: number;
  currency: string;
  lastUpdated: string;
  changePercent: number;
  timestamp: number;
}
const marketCache: Record<string, CacheEntry> = {};
const CACHE_EXPIRY_MS = 60 * 60 * 1000; // 1 hour

// Curated lists of popular financial assets in Taiwan/Global
const POPULAR_ASSETS = [
  // Taiwan ETFs & Stocks
  { symbol: "0050.TW", name: "元大台灣50 ETF", type: "etf", currency: "TWD", sector: "Technology/Broad Market", riskLevel: "High" },
  { symbol: "0056.TW", name: "元大高股息 ETF", type: "etf", currency: "TWD", sector: "Dividend Yield", riskLevel: "Medium" },
  { symbol: "00878.TW", name: "國泰永續高股息 ETF", type: "etf", currency: "TWD", sector: "ESG/Dividend Yield", riskLevel: "Medium" },
  { symbol: "00919.TW", name: "群益台灣精選高息 ETF", type: "etf", currency: "TWD", sector: "High Dividend", riskLevel: "Medium" },
  { symbol: "2330.TW", name: "台積電 (TSMC)", type: "stock", currency: "TWD", sector: "Technology", riskLevel: "High" },
  { symbol: "2317.TW", name: "鴻海 (Hon Hai)", type: "stock", currency: "TWD", sector: "Technology", riskLevel: "High" },
  { symbol: "2454.TW", name: "聯發科 (MediaTek)", type: "stock", currency: "TWD", sector: "Technology", riskLevel: "High" },
  { symbol: "2881.TW", name: "富邦金控 (Fubon Financial)", type: "stock", currency: "TWD", sector: "Finance", riskLevel: "Medium" },
  
  // US Stocks & Global ETFs
  { symbol: "AAPL", name: "Apple Inc. (蘋果公司)", type: "stock", currency: "USD", sector: "Technology", riskLevel: "High" },
  { symbol: "MSFT", name: "Microsoft Corp. (微軟公司)", type: "stock", currency: "USD", sector: "Technology", riskLevel: "High" },
  { symbol: "NVDA", name: "NVIDIA Corp. (輝達)", type: "stock", currency: "USD", sector: "Technology", riskLevel: "High" },
  { symbol: "TSLA", name: "Tesla Inc. (特斯拉)", type: "stock", currency: "USD", sector: "Automotive/Clean Energy", riskLevel: "High" },
  { symbol: "AMZN", name: "Amazon.com Inc. (亞馬遜)", type: "stock", currency: "USD", sector: "Consumer Discretionary", riskLevel: "High" },
  { symbol: "VT", name: "Vanguard Total World Stock ETF", type: "etf", currency: "USD", sector: "Global Broad Market", riskLevel: "Medium" },
  { symbol: "SPY", name: "SPDR S&P 500 ETF Trust", type: "etf", currency: "USD", sector: "US Broad Market", riskLevel: "Medium" },
  { symbol: "QQQ", name: "Invesco QQQ Trust", type: "etf", currency: "USD", sector: "Technology", riskLevel: "High" },
  { symbol: "VNQ", name: "Vanguard Real Estate ETF", type: "etf", currency: "USD", sector: "Real Estate", riskLevel: "Medium" },
  { symbol: "BND", name: "Vanguard Total Bond Market ETF", type: "etf", currency: "USD", sector: "Bonds/Fixed Income", riskLevel: "Low" },

  // Taiwan Domestic Mutual Funds (台灣國內共同基金)
  { symbol: "FUND_NOMURA_TAIWAN", name: "野村優質基金 (台股基金)", type: "taiwan_fund", currency: "TWD", sector: "Taiwan Equities", riskLevel: "High" },
  { symbol: "FUND_ALLIANZ_TECH", name: "安聯台灣科技基金", type: "taiwan_fund", currency: "TWD", sector: "Taiwan Technology", riskLevel: "High" },
  { symbol: "FUND_YUANTA_LEADER", name: "元大台灣高股息優質龍頭基金", type: "taiwan_fund", currency: "TWD", sector: "Taiwan Equities/Dividend", riskLevel: "Medium" },
  { symbol: "FUND_PRESIDENT_BLACK", name: "統一黑馬基金", type: "taiwan_fund", currency: "TWD", sector: "Taiwan Growth Equities", riskLevel: "High" },
  { symbol: "FUND_FUHWA_SMALL", name: "復華中小精選基金", type: "taiwan_fund", currency: "TWD", sector: "Taiwan Small-Cap", riskLevel: "High" },

  // Offshore Mutual Funds (境外共同基金)
  { symbol: "FUND_ALLIANZ_INCOME", name: "安聯收益成長基金-AMg穩定月配 (美元)", type: "offshore_fund", currency: "USD", sector: "Multi-Asset Income", riskLevel: "Medium" },
  { symbol: "FUND_BLACKROCK_TECH", name: "貝萊德世界科技基金 (美元)", type: "offshore_fund", currency: "USD", sector: "Global Technology", riskLevel: "High" },
  { symbol: "FUND_FRANKLIN_GOLD", name: "富蘭克林黃金基金 (美元)", type: "offshore_fund", currency: "USD", sector: "Precious Metals", riskLevel: "High" },
  { symbol: "FUND_JPM_GLOBAL_INC", name: "摩根環球股債收息基金 (美元)", type: "offshore_fund", currency: "USD", sector: "Global Multi-Asset", riskLevel: "Medium" },
  { symbol: "FUND_JANUS_GLOBAL_TECH", name: "駿利亨德森遠見全球科技創新基金 (美元)", type: "offshore_fund", currency: "USD", sector: "Global Technology", riskLevel: "High" },
  { symbol: "FUND_SCHRODER_ENERGY", name: "施羅德環球基金系列-環球能源 (美元)", type: "offshore_fund", currency: "USD", sector: "Energy Sector", riskLevel: "High" }
];

// Helper to simulate current date string in Taipei/UTC
function getCurrentDateString() {
  const now = new Date();
  return now.toISOString().split('T')[0];
}

// Simulated price update fluctuation generator (+/- 1.5% max)
function getSimulatedFludePrice(basePrice: number): { price: number; changePercent: number } {
  const seed = Math.random();
  const changePercent = (seed * 3 - 1.5); // Range -1.5% to +1.5%
  const newPrice = Number((basePrice * (1 + changePercent / 100)).toFixed(2));
  return { price: newPrice, changePercent: Number(changePercent.toFixed(2)) };
}

// 1. Search Assets Auto-complete Endpoint
app.get('/api/market/search', (req, res) => {
  const query = (req.query.q || '').toString().toLowerCase().trim();
  if (!query) {
    return res.json(POPULAR_ASSETS.slice(0, 10));
  }

  const results = POPULAR_ASSETS.filter(asset => 
    asset.symbol.toLowerCase().includes(query) || 
    asset.name.toLowerCase().includes(query) ||
    asset.sector?.toLowerCase().includes(query) ||
    asset.type.toLowerCase().includes(query)
  );

  // If no results, offer a mock asset search generation for dynamic symbol
  if (results.length === 0 && query.length >= 2) {
    const isTaiwan = query.endsWith('.tw') || /^\d{4}/.test(query);
    const estimatedType = isTaiwan ? 'stock' : 'stock';
    const cleanSym = query.toUpperCase();
    results.push({
      symbol: cleanSym,
      name: `${cleanSym} (自定義市場標的)`,
      type: estimatedType,
      currency: isTaiwan ? 'TWD' : 'USD',
      sector: 'General Market',
      riskLevel: 'Medium'
    });
  }

  res.json(results);
});

// 2. Fetch Latest NAV / Market Price
app.get('/api/market/price', async (req, res) => {
  const symbol = (req.query.symbol || '').toString().trim();
  const name = (req.query.name || '').toString().trim();
  
  if (!symbol) {
    return res.status(400).json({ error: 'Missing symbol parameter' });
  }

  // Check cache first
  const cached = marketCache[symbol];
  if (cached && (Date.now() - cached.timestamp < CACHE_EXPIRY_MS)) {
    return res.json(cached);
  }

  // Find asset configuration
  const assetConfig = POPULAR_ASSETS.find(a => a.symbol === symbol);
  const baseCurrency = assetConfig ? assetConfig.currency : (symbol.endsWith('.TW') ? 'TWD' : 'USD');
  const basePrice = symbol.startsWith('FUND_') ? 15.5 : (symbol.endsWith('.TW') ? 120.0 : 185.0); // simulated base defaults

  try {
    // Standard Global Stocks/ETFs can use real Yahoo Finance Endpoint
    if (!symbol.startsWith('FUND_') && !symbol.includes('自定義')) {
      try {
        const yahooUrl = `https://query1.finance.yahoo.com/v8/finance/chart/${symbol}?interval=1d&range=2d`;
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 3000);
        
        const yRes = await fetch(yahooUrl, { signal: controller.signal });
        clearTimeout(timeoutId);

        if (yRes.ok) {
          const data = await yRes.json();
          const meta = data?.chart?.result?.[0]?.meta;
          const indicators = data?.chart?.result?.[0]?.indicators?.quote?.[0];
          
          if (meta && indicators?.close) {
            const prices = indicators.close.filter((p: any) => p !== null && p !== undefined);
            if (prices.length > 0) {
              const currentPrice = Number(prices[prices.length - 1].toFixed(2));
              let changePercent = 0;
              if (prices.length > 1) {
                const prevPrice = prices[prices.length - 2];
                changePercent = Number(((currentPrice - prevPrice) / prevPrice * 100).toFixed(2));
              }

              const responseData = {
                price: currentPrice,
                currency: meta.currency || baseCurrency,
                lastUpdated: getCurrentDateString(),
                changePercent,
                timestamp: Date.now()
              };

              marketCache[symbol] = responseData;
              return res.json(responseData);
            }
          }
        }
      } catch (yErr) {
        console.warn(`Yahoo Finance failed for ${symbol}, falling back to dynamic search grounding or simulation:`, yErr);
      }
    }

    // Attempt Gemini Search Grounding for Mutual Funds or dynamic assets if API key is valid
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
        model: 'gemini-2.5-flash',
        contents: prompt,
        config: {
          tools: [{ googleSearch: {} }]
        }
      });

      const responseText = response.text ? response.text.trim() : '';
      // Clean JSON string
      const jsonStart = responseText.indexOf('{');
      const jsonEnd = responseText.lastIndexOf('}');
      if (jsonStart !== -1 && jsonEnd !== -1) {
        const jsonStr = responseText.substring(jsonStart, jsonEnd + 1);
        const parsed = JSON.parse(jsonStr);
        if (parsed && typeof parsed.price === 'number') {
          const responseData = {
            price: parsed.price,
            currency: parsed.currency || baseCurrency,
            lastUpdated: parsed.date || getCurrentDateString(),
            changePercent: parsed.changePercent || 0,
            timestamp: Date.now()
          };
          marketCache[symbol] = responseData;
          return res.json(responseData);
        }
      }
    } catch (geminiErr) {
      console.warn(`Gemini Search Grounding omitted or failed for ${symbol}:`, geminiErr.message);
    }

    // High Fidelity Simulated fall-back for local preview & offline robustness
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

  } catch (error: any) {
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

// 3. AI Automated Portfolio Advisor and Analysis
app.post('/api/ai/analyze', async (req, res) => {
  const { assets, transactions } = req.body;

  if (!assets || !Array.isArray(assets) || assets.length === 0) {
    return res.status(400).json({ error: 'Please add some assets to your portfolio before requesting AI analysis.' });
  }

  try {
    const aiClient = getAIClient();

    // Prepare a concise description of user's portfolio for Gemini
    const assetsSummary = assets.map((a: any) => 
      `- Asset: ${a.name} (${a.symbol}), Type: ${a.type}, Currency: ${a.currency}, Quantity: ${a.totalUnits}, Avg Cost: ${a.avgCost}, Current NAV: ${a.currentPrice}, Total Value: ${a.totalUnits * a.currentPrice}`
    ).join('\n');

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

    Respond in Traditional Chinese (繁體中文). Ensure the advice is highly technical, realistic, professional, and practical.`;

    const response = await aiClient.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        responseMimeType: 'application/json'
      }
    });

    const responseText = response.text ? response.text.trim() : '';
    const jsonStart = responseText.indexOf('{');
    const jsonEnd = responseText.lastIndexOf('}');
    if (jsonStart !== -1 && jsonEnd !== -1) {
      const jsonStr = responseText.substring(jsonStart, jsonEnd + 1);
      const parsedReport = JSON.parse(jsonStr);
      return res.json(parsedReport);
    }

    throw new Error("Could not parse JSON from Gemini response");

  } catch (error: any) {
    console.error("AI analysis failed:", error);
    
    // Fallback Mock Traditional Chinese report so user always gets an exquisite layout
    const mockReport = {
      summary: "目前投資組合以高成長性科技板塊為主，搭配全球多元收益型資產。整體配置攻守兼備，但台股與美元資產集中度較高，在波動市場中需留意匯率風險與單一市場修正波動。",
      riskAnalysis: {
        score: 72,
        assessment: "投資組合的波動風險偏高。主要集中於台股（如台積電或台股基金）與美股高科技板塊，與半導體產業循環高度連動。若市場進入估值修正期，回撤幅度可能較大。同時，海外共同基金多以美元計價，需留意近期新台幣匯率波動帶來的匯損風險。",
        points: [
          "單一科技板塊權重偏高（占比超過 50%），易受半導體與 AI 產業短期景氣波動影響。",
          "美元計價境外基金比例高，若新台幣強勢升值將對台幣淨值產生短期壓抑。",
          "防禦性資產（如債券基金、保守型多重資產）配置比例偏低，恐降低極端市場事件時的抗震力。"
        ]
      },
      marketTrends: {
        outlook: "neutral",
        analysis: "全球主要央行貨幣政策分化，美聯儲降息循環支撐科技股中長期估值，但高通膨殘留與地緣政治局勢加劇了短期波動。台灣景氣燈號處於熱絡至穩定交界，AI 晶片需求依然穩健，但面臨產能與庫存調整短波，中長期多頭格局未變，短期呈高檔震盪整理。",
        opportunities: [
          "可逐步逢低加碼受惠美聯儲降息、具高殖利率且評級優良的投資級債券基金，鎖定收益並降低波動。",
          "留意具高股息保護的台灣龍頭主動型基金，以靈活選股策略抵禦大盤技術性修正。"
        ]
      },
      allocationTuning: {
        currentDistribution: [
          { category: "台股與台股基金", percentage: 55 },
          { category: "全球與科技ETF", percentage: 30 },
          { category: "多元收益海外基金", percentage: 15 }
        ],
        recommendedDistribution: [
          { category: "台股與台股基金", percentage: 40 },
          { category: "全球與科技ETF", percentage: 25 },
          { category: "多元收益與固定收益基金", percentage: 35 }
        ],
        actionPlan: [
          "獲利了結部分台股高波動個股/基金（約 15% 權重），轉投高品質投資等級債或多元資產配置基金，提升組合防禦力。",
          "維持全球寬幅 ETF（如 VT 或 S&P 500）作為核心資產，定期定額續抱，降低人為擇時風險。",
          "加強外幣避險：在新台幣波段高位時，分批結匯美元投入美元主動型收益基金。"
        ]
      }
    };
    res.json(mockReport);
  }
});

// 4. Interactive Chat Advisor
app.post('/api/ai/chat', async (req, res) => {
  const { messages, assets } = req.body;

  if (!messages || !Array.isArray(messages)) {
    return res.status(400).json({ error: 'Missing chat messages' });
  }

  try {
    const aiClient = getAIClient();

    const assetsSummary = assets && Array.isArray(assets) && assets.length > 0
      ? assets.map((a: any) => `- ${a.name} (${a.symbol}): 數量 ${a.totalUnits}, 平均成本 ${a.avgCost}, 最新淨值 ${a.currentPrice}, 總值 ${a.totalUnits * a.currentPrice}`).join('\n')
      : "目前無資產。";

    const systemContext = `You are a high-end portfolio chat advisor. The user's portfolio details are:\n${assetsSummary}\n\nHelp the user answer their specific financial questions in Traditional Chinese. Provide analytical, safe, and professional answers. Keep answers structured and helpful.`;

    const formattedContents = [
      { role: 'user', parts: [{ text: systemContext }] },
      ...messages.map((m: any) => ({
        role: m.role === 'user' ? 'user' : 'model',
        parts: [{ text: m.content }]
      }))
    ];

    const response = await aiClient.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: formattedContents
    });

    res.json({ content: response.text || "抱歉，目前無法產生回覆。" });
  } catch (error: any) {
    console.error("AI chat failed:", error);
    res.json({ content: "【模擬回覆】基於目前投資組合配置，建議您持續關注央行利率動態及台美科技大廠法說會資訊。若有任何特定基金或股票配置疑問，歡迎隨時與我討論！" });
  }
});


// 4.5. Fetch Historical Prices and Technical Indicators
app.get('/api/market/history', async (req, res) => {
  const symbol = (req.query.symbol || '').toString().trim().toUpperCase();
  const range = (req.query.range || '3mo').toString().trim(); // 1mo, 3mo, 6mo, 1y

  if (!symbol) {
    return res.status(400).json({ error: 'Missing symbol parameter' });
  }

  // Determine number of days to retrieve / simulate
  let numDays = 90;
  let yahooRange = '6mo';
  if (range === '1mo') { numDays = 30; yahooRange = '3mo'; }
  else if (range === '3mo') { numDays = 90; yahooRange = '6mo'; }
  else if (range === '6mo') { numDays = 180; yahooRange = '1y'; }
  else if (range === '1y') { numDays = 365; yahooRange = '2y'; }

  const extraDays = 65; // Extra days to compute indicators cleanly on the left margin

  // Fetch or simulate
  let prices: number[] = [];
  let dates: string[] = [];
  let ohlc: { open: number; high: number; low: number; close: number; volume?: number }[] = [];

  const isFund = symbol.startsWith('FUND_');
  const isCustom = symbol.includes('自定義');

  if (!isFund && !isCustom) {
    try {
      const yahooUrl = `https://query1.finance.yahoo.com/v8/finance/chart/${symbol}?interval=1d&range=${yahooRange}`;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3000);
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
          let lastValidVolume = 100000;

          for (let i = 0; i < closes.length; i++) {
            const o = opens[i];
            const h = highs[i];
            const l = lows[i];
            const c = closes[i];
            const v = volumes[i];
            const t = timestamps[i];

            if (o !== null && o !== undefined && !isNaN(o)) lastValidOpen = o;
            else lastValidOpen = lastValidClose;

            if (c !== null && c !== undefined && !isNaN(c)) lastValidClose = c;

            if (h !== null && h !== undefined && !isNaN(h)) lastValidHigh = h;
            else lastValidHigh = Math.max(lastValidOpen, lastValidClose);

            if (l !== null && l !== undefined && !isNaN(l)) lastValidLow = l;
            else lastValidLow = Math.min(lastValidOpen, lastValidClose);

            if (v !== null && v !== undefined && !isNaN(v)) lastValidVolume = v;
            else lastValidVolume = 50000 + Math.floor(Math.abs(Math.sin(i) * 500000));

            if (lastValidHigh < Math.max(lastValidOpen, lastValidClose)) {
              lastValidHigh = Math.max(lastValidOpen, lastValidClose);
            }
            if (lastValidLow > Math.min(lastValidOpen, lastValidClose)) {
              lastValidLow = Math.min(lastValidOpen, lastValidClose);
            }

            prices.push(Number(lastValidClose.toFixed(2)));
            dates.push(new Date(t * 1000).toISOString().split('T')[0]);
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

  // Fallback or simulate for mutual funds / custom assets
  if (prices.length === 0) {
    let hash = 0;
    for (let i = 0; i < symbol.length; i++) {
      hash = symbol.charCodeAt(i) + ((hash << 5) - hash);
    }
    hash = Math.abs(hash);

    const assetConfig = POPULAR_ASSETS.find(a => a.symbol === symbol);
    let basePrice = assetConfig ? (assetConfig as any).price || 15.5 : 100;
    if (symbol.startsWith('FUND_')) basePrice = assetConfig ? 15.5 : 20;
    else if (symbol.endsWith('.TW')) basePrice = 150;

    let seed = hash;
    const lcg = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    const today = new Date();
    const historyPoints: { date: string; price: number; open: number; high: number; low: number; close: number; volume: number }[] = [];

    const drift = (lcg() * 0.1 - 0.03) / 100; 
    const waveFreq = 0.02 + lcg() * 0.05;
    const waveAmp = 0.05 + lcg() * 0.1;

    let currentPrice = basePrice * (0.8 + lcg() * 0.4); 
    let previousPrice = currentPrice * 0.98;

    const totalSimDays = numDays + extraDays;
    for (let i = totalSimDays; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      
      const isWeekend = d.getDay() === 0 || d.getDay() === 6;
      if (isWeekend && !symbol.startsWith('FUND_')) {
        continue;
      }

      const dailyChange = (lcg() - 0.495) * 2.5; 
      const cycle = Math.sin((totalSimDays - i) * waveFreq) * waveAmp;
      
      currentPrice = currentPrice * (1 + dailyChange / 100 + drift) + cycle * 0.1;
      if (currentPrice <= 0.1) currentPrice = 0.1;

      const openVal = previousPrice;
      const closeVal = currentPrice;
      const rangeVal = Math.abs(openVal - closeVal);
      const highVal = Math.max(openVal, closeVal) + (lcg() * 0.08) * rangeVal + (lcg() * 0.01 * openVal);
      const lowVal = Math.max(0.01, Math.min(openVal, closeVal) - (lcg() * 0.08) * rangeVal - (lcg() * 0.01 * openVal));
      const volumeVal = Math.floor(100000 + lcg() * 900000);

      historyPoints.push({
        date: d.toISOString().split('T')[0],
        price: Number(closeVal.toFixed(2)),
        open: Number(openVal.toFixed(2)),
        high: Number(highVal.toFixed(2)),
        low: Number(lowVal.toFixed(2)),
        close: Number(closeVal.toFixed(2)),
        volume: volumeVal
      });

      previousPrice = currentPrice;
    }

    dates = historyPoints.map(p => p.date);
    prices = historyPoints.map(p => p.price);
    ohlc = historyPoints.map(p => ({
      open: p.open,
      high: p.high,
      low: p.low,
      close: p.close,
      volume: p.volume
    }));
  }

  // Compute Moving Averages SMA 5, 20, 60
  const computeSMA = (data: number[], period: number): (number | null)[] => {
    const sma: (number | null)[] = [];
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

  // Bollinger Bands
  const upperBB: (number | null)[] = [];
  const lowerBB: (number | null)[] = [];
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

  // RSI 14
  const rsi: (number | null)[] = [];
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

  // MACD (12, 26, 9)
  const computeEMA = (data: number[], period: number): number[] => {
    const ema: number[] = [];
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
  const macdDif: number[] = [];
  for (let i = 0; i < prices.length; i++) {
    macdDif.push(ema12[i] - ema26[i]);
  }

  const macdDem = computeEMA(macdDif, 9);
  const macdOsc: number[] = [];
  for (let i = 0; i < prices.length; i++) {
    macdOsc.push(macdDif[i] - macdDem[i]);
  }

  // Compute KD (9, 3, 3) Stochastic Oscillator
  const kVal: (number | null)[] = [];
  const dVal: (number | null)[] = [];
  let currentK = 50;
  let currentD = 50;

  for (let i = 0; i < prices.length; i++) {
    if (i < 8) {
      kVal.push(null);
      dVal.push(null);
    } else {
      const sliceOHLC = ohlc.slice(i - 8, i + 1);
      const highs9 = sliceOHLC.map(item => item.high);
      const lows9 = sliceOHLC.map(item => item.low);
      const maxHigh = Math.max(...highs9);
      const minLow = Math.min(...lows9);
      const closePrice = ohlc[i].close;

      let rsv = 50;
      if (maxHigh !== minLow) {
        rsv = ((closePrice - minLow) / (maxHigh - minLow)) * 100;
      }

      currentK = (2 / 3) * currentK + (1 / 3) * rsv;
      currentD = (2 / 3) * currentD + (1 / 3) * currentK;

      kVal.push(Number(currentK.toFixed(2)));
      dVal.push(Number(currentD.toFixed(2)));
    }
  }

  // 1. OBV (On-Balance Volume)
  const obv: number[] = [];
  let currentObv = 0;
  for (let i = 0; i < prices.length; i++) {
    const currentClose = prices[i];
    const prevClose = i > 0 ? prices[i - 1] : currentClose;
    const currentVol = ohlc[i]?.volume || 100000;
    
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

  // 2. VR (Volume Ratio)
  const vr: (number | null)[] = [];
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
        const vol = ohlc[j]?.volume || 100000;
        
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
        const vrVal = ((av + cv * 0.5) / denominator) * 100;
        vr.push(Number(vrVal.toFixed(2)));
      }
    }
  }

  // Map history output
  const history = dates.map((date, idx) => ({
    date,
    price: prices[idx],
    open: ohlc[idx]?.open || prices[idx],
    high: ohlc[idx]?.high || prices[idx],
    low: ohlc[idx]?.low || prices[idx],
    close: ohlc[idx]?.close || prices[idx],
    volume: ohlc[idx]?.volume || 100000,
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
    vr: vr[idx],
  }));

  // Determine slice size to return only the requested range
  const isStockOrEtf = !isFund && !isCustom;
  let sliceCount = numDays;
  if (isStockOrEtf) {
    if (range === '1mo') sliceCount = 22;
    else if (range === '3mo') sliceCount = 65;
    else if (range === '6mo') sliceCount = 130;
    else if (range === '1y') sliceCount = 260;
  }
  const slicedHistory = history.slice(-sliceCount);

  const currentPrice = prices[prices.length - 1];
  const lastSMA20 = sma20[sma20.length - 1];
  const lastRSI = rsi[rsi.length - 1];
  const lastMacdOsc = macdOsc[macdOsc.length - 1];

  let trendSignal = '盤整';
  let rsiSignal = '中性 (盤整區)';
  let macdSignal = '無訊號';

  if (lastSMA20) {
    if (currentPrice > lastSMA20 * 1.03) trendSignal = '強勢偏多 (月線上方)';
    else if (currentPrice > lastSMA20) trendSignal = '偏多整理 (月線上方)';
    else if (currentPrice < lastSMA20 * 0.97) trendSignal = '強勢偏空 (月線下方)';
    else trendSignal = '偏空整理 (月線下方)';
  }

  if (lastRSI) {
    if (lastRSI > 70) rsiSignal = '超買 (高檔強勢區)';
    else if (lastRSI > 55) rsiSignal = '偏強 (多頭格局)';
    else if (lastRSI < 30) rsiSignal = '超賣 (低檔超跌區)';
    else if (lastRSI < 45) rsiSignal = '偏弱 (空頭格局)';
    else rsiSignal = '中性 (盤整整理)';
  }

  if (lastMacdOsc !== undefined && lastMacdOsc !== null) {
    const prevMacdOsc = macdOsc[macdOsc.length - 2];
    if (lastMacdOsc > 0 && prevMacdOsc <= 0) {
      macdSignal = '黃金交叉 (買入訊號)';
    } else if (lastMacdOsc < 0 && prevMacdOsc >= 0) {
      macdSignal = '死亡交叉 (賣出訊號)';
    } else if (lastMacdOsc > 0) {
      if (lastMacdOsc > prevMacdOsc) {
        macdSignal = '多頭增強 (紅柱遞增)';
      } else {
        macdSignal = '多頭收斂 (紅柱遞減)';
      }
    } else if (lastMacdOsc < 0) {
      if (lastMacdOsc < prevMacdOsc) {
        macdSignal = '空頭增強 (綠柱遞增)';
      } else {
        macdSignal = '空頭收斂 (綠柱遞減)';
      }
    }
  }

  const lastK = kVal[kVal.length - 1];
  const lastD = dVal[dVal.length - 1];
  const prevK = kVal[kVal.length - 2];
  const prevD = dVal[dVal.length - 2];

  let kdSignal = '中性';
  if (lastK !== null && lastD !== null && prevK !== null && prevD !== null) {
    if (lastK > lastD && prevK <= prevD) {
      if (lastK < 30) kdSignal = '黃金交叉 (低檔超賣區買入訊號)';
      else kdSignal = '黃金交叉 (向上突破)';
    } else if (lastK < lastD && prevK >= prevD) {
      if (lastK > 70) kdSignal = '死亡交叉 (高檔超買區賣出訊號)';
      else kdSignal = '死亡交叉 (向下突破)';
    } else {
      if (lastK > 80) kdSignal = '高檔鈍化 (超買區)';
      else if (lastK < 20) kdSignal = '低檔鈍化 (超賣區)';
    }
  }

  const lastOBV = obv[obv.length - 1];
  const prevOBV = obv[obv.length - 6] || obv[0];
  let obvSignal = '資金持平';
  if (lastOBV > prevOBV) {
    obvSignal = '資金流入 (多頭蓄勢)';
  } else if (lastOBV < prevOBV) {
    obvSignal = '資金流出 (空頭疑慮)';
  }

  const lastVR = vr[vr.length - 1];
  let vrSignal = '常態整理';
  if (lastVR !== null && lastVR !== undefined) {
    if (lastVR > 350) vrSignal = '超買警戒 (>350%)';
    else if (lastVR > 150) vrSignal = '買氣強勁 (150%~350%)';
    else if (lastVR < 80) vrSignal = '超賣低檔 (<80%)';
    else vrSignal = '常態整理 (80%~150%)';
  }

  const firstPriceOfRange = slicedHistory[0]?.price || currentPrice;
  const changePercent = Number((((currentPrice - firstPriceOfRange) / firstPriceOfRange) * 100).toFixed(2));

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
      obvValue: lastOBV !== undefined ? lastOBV : null,
      vrValue: lastVR !== undefined ? lastVR : null,
    }
  });
});


// 5. Integrate Vite Server or static file serving
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
