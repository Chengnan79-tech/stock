/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type AssetType = 'taiwan_fund' | 'offshore_fund' | 'etf' | 'stock';

export interface Asset {
  id: string; // Firestore document ID
  userId: string;
  symbol: string; // Ticker symbol or fund ID
  name: string; // Asset name (e.g., 安聯收益成長基金, 元大高股息 0056, TSMC)
  type: AssetType;
  currency: string; // TWD, USD, EUR, etc.
  totalUnits: number; // Total units/shares owned
  avgCost: number; // Average purchase cost per unit
  currentPrice: number; // Latest Net Asset Value (NAV) or price
  lastUpdated: string; // ISO date string of price update
  sector?: string; // Technology, Finance, Energy, Bonds, etc.
  riskLevel?: 'High' | 'Medium' | 'Low'; // Fund risk rating or general asset risk
}

export interface Transaction {
  id: string;
  userId: string;
  assetId: string;
  symbol: string;
  name: string;
  type: 'buy' | 'sell';
  date: string; // YYYY-MM-DD
  units: number;
  price: number;
  fee: number;
  note?: string;
}

export interface MarketQuote {
  symbol: string;
  name: string;
  type: AssetType;
  price: number;
  currency: string;
  lastUpdated: string;
  changePercent: number; // Daily price change percentage
  sector?: string;
  riskLevel?: 'High' | 'Medium' | 'Low';
}

export interface AIAnalysisReport {
  id: string;
  userId: string;
  createdAt: string;
  summary: string;
  riskAnalysis: {
    score: number; // 0-100 risk score
    assessment: string;
    points: string[];
  };
  marketTrends: {
    outlook: 'bullish' | 'neutral' | 'bearish';
    analysis: string;
    opportunities: string[];
  };
  allocationTuning: {
    currentDistribution: { category: string; percentage: number }[];
    recommendedDistribution: { category: string; percentage: number }[];
    actionPlan: string[];
  };
}

export interface WatchlistItem {
  id: string;
  userId: string;
  symbol: string;
  name: string;
  type: AssetType;
  currency: string;
  addedAt: string;
}

