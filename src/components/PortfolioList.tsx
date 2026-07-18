/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { motion } from 'motion/react';
import { 
  DollarSign, TrendingUp, TrendingDown, Trash2, HelpCircle, 
  RefreshCw, ChevronDown, ChevronUp, History, Tag, Award 
} from 'lucide-react';
import { Asset, Transaction } from '../types';

interface PortfolioListProps {
  assets: Asset[];
  transactions: Transaction[];
  onDeleteAsset: (assetId: string) => void;
  onDeleteTransaction: (transactionId: string) => void;
  onUpdatePrices: () => void;
  updatingPrices: boolean;
}

// Fixed stable exchange rates to consolidate total portfolio value to TWD
export const EXCHANGE_RATES: Record<string, number> = {
  TWD: 1.0,
  USD: 32.5,
  EUR: 35.2,
  JPY: 0.21,
  CNY: 4.5
};

export default function PortfolioList({ 
  assets, 
  transactions, 
  onDeleteAsset, 
  onDeleteTransaction, 
  onUpdatePrices,
  updatingPrices 
}: PortfolioListProps) {
  
  const [expandedAssetId, setExpandedAssetId] = useState<string | null>(null);
  const [filterType, setFilterType] = useState<string>('all');
  const [viewCurrency, setViewCurrency] = useState<'TWD' | 'USD'>('TWD');

  // Convert value helper
  const convertToTWD = (amount: number, currency: string) => {
    const rate = EXCHANGE_RATES[currency] || 1.0;
    return amount * rate;
  };

  const convertValue = (amountInTWD: number, targetCurrency: 'TWD' | 'USD') => {
    if (targetCurrency === 'TWD') return amountInTWD;
    return amountInTWD / EXCHANGE_RATES.USD;
  };

  const formatMoney = (amount: number, currency: string) => {
    return new Intl.NumberFormat('zh-TW', {
      style: 'currency',
      currency: currency,
      minimumFractionDigits: currency === 'TWD' || currency === 'JPY' ? 0 : 2,
      maximumFractionDigits: currency === 'TWD' || currency === 'JPY' ? 0 : 2
    }).format(amount);
  };

  const formatConsolidated = (amountInTWD: number) => {
    return formatMoney(convertValue(amountInTWD, viewCurrency), viewCurrency);
  };

  // Filter assets
  const filteredAssets = assets.filter(asset => {
    if (filterType === 'all') return true;
    return asset.type === filterType;
  });

  // Toggle row expansion to see transaction log
  const toggleExpand = (assetId: string) => {
    setExpandedAssetId(expandedAssetId === assetId ? null : assetId);
  };

  return (
    <motion.div 
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: "easeOut" }}
      className="space-y-6"
    >
      
      {/* Table / Grid Toolbar */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-slate-900 border border-slate-800 rounded-2xl p-4">
        
        {/* Asset Category Filters */}
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'all', label: '全部資產' },
            { id: 'taiwan_fund', label: '台灣基金' },
            { id: 'offshore_fund', label: '境外基金' },
            { id: 'etf', label: '交易所 ETF' },
            { id: 'stock', label: '個別股票' }
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFilterType(tab.id)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                filterType === tab.id
                  ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 font-bold'
                  : 'bg-slate-950 border border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Currency Switch & Force Auto-update Trigger */}
        <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-end">
          
          {/* Base currency toggle */}
          <div className="bg-slate-950 border border-slate-800 rounded-xl p-1 flex items-center">
            <button
              onClick={() => setViewCurrency('TWD')}
              className={`px-3 py-1 text-[10px] font-black rounded-lg transition-all cursor-pointer ${
                viewCurrency === 'TWD' ? 'bg-slate-800 text-emerald-400 font-bold' : 'text-slate-500 hover:text-slate-300'
              }`}
            >
              TWD 新台幣
            </button>
            <button
              onClick={() => setViewCurrency('USD')}
              className={`px-3 py-1 text-[10px] font-black rounded-lg transition-all cursor-pointer ${
                viewCurrency === 'USD' ? 'bg-slate-800 text-emerald-400 font-bold' : 'text-slate-500 hover:text-slate-300'
              }`}
            >
              USD 美金
            </button>
          </div>

          {/* Quick refresh */}
          <button
            onClick={onUpdatePrices}
            disabled={updatingPrices || assets.length === 0}
            className="p-2 bg-slate-950 border border-slate-800 hover:border-emerald-500/40 hover:bg-slate-900 rounded-xl text-slate-400 hover:text-emerald-400 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            title="自動更新所有標的最新淨值"
          >
            <RefreshCw className={`w-4 h-4 ${updatingPrices ? 'animate-spin' : ''}`} />
          </button>

        </div>
      </div>

      {/* Main Assets Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800/80 bg-slate-950/45 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                <th className="py-4.5 px-6">標的名 / 類型</th>
                <th className="py-4.5 px-4 text-right">持倉份額 / 股數</th>
                <th className="py-4.5 px-4 text-right">平均申購成本</th>
                <th className="py-4.5 px-4 text-right">最新市價 (NAV)</th>
                <th className="py-4.5 px-4 text-right">當前持倉市值</th>
                <th className="py-4.5 px-4 text-right">估計損益 / 報酬率</th>
                <th className="py-4.5 px-6 text-center w-24">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {filteredAssets.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-500 text-xs">
                    沒有符合篩選條件的投資標的。請按右上角「新增交易」建立資產。
                  </td>
                </tr>
              ) : (
                filteredAssets.map((asset) => {
                  const valueInOriginal = asset.totalUnits * asset.currentPrice;
                  const costInOriginal = asset.totalUnits * asset.avgCost;
                  const profitInOriginal = valueInOriginal - costInOriginal;
                  
                  const valueInTWD = convertToTWD(valueInOriginal, asset.currency);
                  const costInTWD = convertToTWD(costInOriginal, asset.currency);
                  const profitInTWD = valueInTWD - costInTWD;
                  
                  const roi = costInOriginal > 0 ? (profitInOriginal / costInOriginal) * 100 : 0;
                  const isGain = profitInOriginal >= 0;

                  const isExpanded = expandedAssetId === asset.id;

                  return (
                    <React.Fragment key={asset.id}>
                      <tr className={`hover:bg-slate-950/30 transition-all ${isExpanded ? 'bg-slate-950/20' : ''}`}>
                        
                        {/* Name and Symbol */}
                        <td className="py-4 px-6">
                          <div className="flex items-start gap-2.5">
                            <button
                              onClick={() => toggleExpand(asset.id)}
                              className="p-1 hover:bg-slate-800 rounded text-slate-500 hover:text-white mt-0.5 cursor-pointer"
                            >
                              {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                            </button>
                            <div>
                              <div className="text-sm font-bold text-slate-100 flex items-center gap-1.5">
                                <span>{asset.name}</span>
                                {asset.symbol.startsWith('FUND_') && (
                                  <span className="text-[9px] bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 font-bold px-1.5 py-0.5 rounded">基金</span>
                                )}
                              </div>
                              <div className="text-xs text-slate-500 font-mono mt-0.5 flex items-center gap-2">
                                <span>{asset.symbol}</span>
                                <span>•</span>
                                <span className="bg-slate-800 px-1.5 py-0.2 rounded text-[10px] text-slate-400 uppercase">
                                  {asset.currency}
                                </span>
                                {asset.riskLevel && (
                                  <>
                                    <span>•</span>
                                    <span className={`text-[10px] font-bold ${
                                      asset.riskLevel === 'High' ? 'text-rose-400' :
                                      asset.riskLevel === 'Medium' ? 'text-amber-400' : 'text-emerald-400'
                                    }`}>
                                      風險 {asset.riskLevel}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Total units */}
                        <td className="py-4 px-4 text-right font-mono text-sm font-medium text-slate-300">
                          {asset.totalUnits.toLocaleString('zh-TW', { maximumFractionDigits: 4 })}
                        </td>

                        {/* Avg Cost */}
                        <td className="py-4 px-4 text-right font-mono text-sm text-slate-300">
                          {formatMoney(asset.avgCost, asset.currency)}
                        </td>

                        {/* Current NAV Price */}
                        <td className="py-4 px-4 text-right font-mono text-sm text-slate-100">
                          <div>{formatMoney(asset.currentPrice, asset.currency)}</div>
                          <div className="text-[10px] text-slate-500 font-sans mt-0.5">
                            {new Date(asset.lastUpdated).toLocaleDateString('zh-TW')} 更新
                          </div>
                        </td>

                        {/* Current Value Consolidated */}
                        <td className="py-4 px-4 text-right font-mono text-sm font-bold text-white">
                          <div>{formatMoney(valueInOriginal, asset.currency)}</div>
                          <div className="text-[10px] text-slate-400 font-sans mt-0.5">
                            ≈ {formatConsolidated(valueInTWD)}
                          </div>
                        </td>

                        {/* Profit/Loss and ROI */}
                        <td className="py-4 px-4 text-right font-mono text-sm">
                          <div className={`font-bold flex items-center justify-end gap-1 ${isGain ? 'text-emerald-400' : 'text-rose-400'}`}>
                            {isGain ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}
                            <span>{isGain ? '+' : ''}{formatMoney(profitInOriginal, asset.currency)}</span>
                          </div>
                          <div className={`text-[11px] font-bold mt-0.5 ${isGain ? 'text-emerald-400' : 'text-rose-400'}`}>
                            {isGain ? '+' : ''}{roi.toFixed(2)}%
                          </div>
                        </td>

                        {/* Actions */}
                        <td className="py-4 px-6 text-center">
                          <button
                            onClick={() => {
                              if (confirm(`確定要刪除整個 ${asset.name} 的持倉與所有關聯交易紀錄嗎？`)) {
                                onDeleteAsset(asset.id);
                              }
                            }}
                            className="p-2 hover:bg-rose-500/10 border border-transparent hover:border-rose-500/20 text-slate-500 hover:text-rose-400 rounded-xl transition-all cursor-pointer"
                            title="刪除資產"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>

                      </tr>

                      {/* Expanded transaction logs list */}
                      {isExpanded && (
                        <tr className="bg-slate-950/30">
                          <td colSpan={7} className="py-4 px-8 border-l-2 border-emerald-500/40">
                            <div className="space-y-3.5">
                              <h4 className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                                <History className="w-3.5 h-3.5 text-emerald-400" />
                                <span>交易歷史細目 ({asset.name})</span>
                              </h4>
                              
                              <div className="bg-slate-900/60 border border-slate-800 rounded-xl overflow-hidden">
                                <table className="w-full text-xs text-left">
                                  <thead>
                                    <tr className="border-b border-slate-800 text-[10px] font-bold text-slate-500 bg-slate-950/20 uppercase tracking-wider">
                                      <th className="py-2.5 px-4">交易日期</th>
                                      <th className="py-2.5 px-4">交易類型</th>
                                      <th className="py-2.5 px-4 text-right">交易數量</th>
                                      <th className="py-2.5 px-4 text-right">成交價格</th>
                                      <th className="py-2.5 px-4 text-right">手續規費</th>
                                      <th className="py-2.5 px-4">備註</th>
                                      <th className="py-2.5 px-4 text-center w-16">刪除</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-800/50">
                                    {transactions
                                      .filter(t => t.assetId === asset.id)
                                      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
                                      .map((tx) => (
                                        <tr key={tx.id} className="hover:bg-slate-900 transition-colors">
                                          <td className="py-2.5 px-4 font-mono text-slate-400">{tx.date}</td>
                                          <td className="py-2.5 px-4">
                                            <span className={`font-semibold px-2 py-0.5 rounded text-[10px] ${
                                              tx.type === 'buy' 
                                                ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/10' 
                                                : 'bg-rose-500/10 text-rose-400 border border-rose-500/10'
                                            }`}>
                                              {tx.type === 'buy' ? '申購 / 買入' : '贖回 / 賣出'}
                                            </span>
                                          </td>
                                          <td className="py-2.5 px-4 text-right font-mono text-slate-300">
                                            {Math.abs(tx.units).toLocaleString('zh-TW', { maximumFractionDigits: 4 })}
                                          </td>
                                          <td className="py-2.5 px-4 text-right font-mono text-slate-300">
                                            {formatMoney(tx.price, asset.currency)}
                                          </td>
                                          <td className="py-2.5 px-4 text-right font-mono text-slate-400">
                                            {tx.fee > 0 ? formatMoney(tx.fee, asset.currency) : '無'}
                                          </td>
                                          <td className="py-2.5 px-4 text-slate-400 truncate max-w-[150px]" title={tx.note}>
                                            {tx.note || '—'}
                                          </td>
                                          <td className="py-2.5 px-4 text-center">
                                            <button
                                              onClick={() => {
                                                if (confirm('確定要刪除這筆交易紀錄嗎？這會重新計算您的平均申購成本與持倉數量。')) {
                                                  onDeleteTransaction(tx.id);
                                                }
                                              }}
                                              className="p-1 hover:bg-rose-500/10 text-slate-500 hover:text-rose-400 rounded-md transition-colors cursor-pointer"
                                              title="刪除交易"
                                            >
                                              <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                          </td>
                                        </tr>
                                      ))}
                                  </tbody>
                                </table>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </motion.div>
  );
}
