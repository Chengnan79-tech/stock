/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { X, Search, DollarSign, Calendar, Landmark, CheckCircle, HelpCircle } from 'lucide-react';
import { AssetType } from '../types';

interface AddAssetModalProps {
  onClose: () => void;
  onSave: (assetData: {
    symbol: string;
    name: string;
    type: AssetType;
    currency: string;
    units: number;
    price: number;
    date: string;
    fee: number;
    note: string;
  }) => void;
}

export default function AddAssetModal({ onClose, onSave }: AddAssetModalProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [suggestions, setSuggestions] = useState<any[]>([]);
  const [selectedAsset, setSelectedAsset] = useState<any | null>(null);
  
  // Custom or override asset details
  const [customName, setCustomName] = useState('');
  const [customType, setCustomType] = useState<AssetType>('taiwan_fund');
  const [customCurrency, setCustomCurrency] = useState('TWD');
  
  // Transaction fields
  const [transactionType, setTransactionType] = useState<'buy' | 'sell'>('buy');
  const [units, setUnits] = useState<number | ''>('');
  const [price, setPrice] = useState<number | ''>('');
  const [fee, setFee] = useState<number>(0);
  const [date, setDate] = useState(() => {
    const today = new Date();
    return today.toISOString().split('T')[0];
  });
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  // Fetch search suggestions
  useEffect(() => {
    const fetchSuggestions = async () => {
      if (!searchQuery.trim()) {
        const res = await fetch('/api/market/search');
        if (res.ok) {
          const data = await res.json();
          setSuggestions(data);
        }
        return;
      }

      try {
        const res = await fetch(`/api/market/search?q=${encodeURIComponent(searchQuery)}`);
        if (res.ok) {
          const data = await res.json();
          setSuggestions(data);
        }
      } catch (err) {
        console.error("Failed to fetch suggestions", err);
      }
    };

    const timer = setTimeout(fetchSuggestions, 150);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Handle selecting an asset from suggestion list
  const handleSelectAsset = async (asset: any) => {
    setSelectedAsset(asset);
    setSearchQuery(asset.name);
    setCustomName(asset.name);
    setCustomType(asset.type);
    setCustomCurrency(asset.currency);
    setSuggestions([]);

    // Try fetching the latest price
    try {
      const pRes = await fetch(`/api/market/price?symbol=${encodeURIComponent(asset.symbol)}&name=${encodeURIComponent(asset.name)}`);
      if (pRes.ok) {
        const pData = await pRes.json();
        if (pData && pData.price) {
          setPrice(pData.price);
        }
      }
    } catch (err) {
      console.error("Failed to fetch asset price", err);
    }
  };

  const handleCustomSetup = () => {
    if (!searchQuery.trim()) return;
    const isTaiwan = searchQuery.endsWith('.TW') || searchQuery.endsWith('.tw') || /^\d{4}/.test(searchQuery);
    const newAsset = {
      symbol: searchQuery.toUpperCase().trim(),
      name: searchQuery.trim(),
      type: isTaiwan ? 'stock' : 'etf' as AssetType,
      currency: isTaiwan ? 'TWD' : 'USD'
    };
    setSelectedAsset(newAsset);
    setCustomName(newAsset.name);
    setCustomType(newAsset.type);
    setCustomCurrency(newAsset.currency);
    setSuggestions([]);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!selectedAsset) {
      setError('請搜尋並選擇一個基金、股票或 ETF');
      return;
    }

    const finalUnits = Number(units);
    const finalPrice = Number(price);

    if (isNaN(finalUnits) || finalUnits <= 0) {
      setError('請輸入大於 0 的交易單位數量');
      return;
    }

    if (isNaN(finalPrice) || finalPrice <= 0) {
      setError('請輸入大於 0 的成交單價（淨值/股價）');
      return;
    }

    onSave({
      symbol: selectedAsset.symbol,
      name: customName || selectedAsset.name,
      type: customType,
      currency: customCurrency,
      units: transactionType === 'buy' ? finalUnits : -finalUnits,
      price: finalPrice,
      date,
      fee,
      note
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
      {/* Modal Card */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        
        {/* Header */}
        <div className="flex justify-between items-center px-6 py-5 border-b border-slate-800">
          <div>
            <h3 className="text-lg font-bold text-white flex items-center gap-2">
              <Landmark className="w-5 h-5 text-emerald-400" />
              <span>新增投資交易記錄</span>
            </h3>
            <p className="text-slate-400 text-xs mt-0.5">新增或紀錄基金、ETF及股票交易明細</p>
          </div>
          <button 
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800 transition-all cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
          {error && (
            <div className="bg-rose-500/15 border border-rose-500/30 text-rose-300 px-4 py-3 rounded-xl text-xs flex items-center gap-2">
              <span className="w-1.5 h-1.5 bg-rose-500 rounded-full flex-shrink-0 animate-ping"></span>
              <span>{error}</span>
            </div>
          )}

          {/* Search Asset Field */}
          <div className="relative">
            <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">搜尋追蹤目標 (基金/股票代號/ETF)</label>
            <div className="relative">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input 
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  if (selectedAsset && e.target.value !== selectedAsset.name) {
                    setSelectedAsset(null);
                  }
                }}
                placeholder="輸入例: 0050, 安聯收益成長, Apple, NVDA..."
                className="w-full bg-slate-950 border border-slate-800 rounded-xl py-3 pl-11 pr-4 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500/60 focus:ring-1 focus:ring-emerald-500/10 transition-all"
              />
              {selectedAsset && (
                <span className="absolute right-3.5 top-1/2 -translate-y-1/2 bg-emerald-500/20 text-emerald-300 text-[10px] font-bold px-2.5 py-1 rounded-full border border-emerald-500/30 flex items-center gap-1">
                  <CheckCircle className="w-3 h-3" /> 已鎖定
                </span>
              )}
            </div>

            {/* Suggestions Popover */}
            {suggestions.length > 0 && (
              <div className="absolute z-10 w-full bg-slate-950 border border-slate-800 rounded-xl mt-1.5 shadow-2xl max-h-56 overflow-y-auto divide-y divide-slate-800">
                {suggestions.map((asset) => (
                  <button
                    key={asset.symbol}
                    type="button"
                    onClick={() => handleSelectAsset(asset)}
                    className="w-full text-left px-4 py-3 hover:bg-slate-900 transition-all flex justify-between items-center group cursor-pointer"
                  >
                    <div>
                      <div className="text-sm font-semibold text-slate-200 group-hover:text-emerald-400 transition-colors">
                        {asset.name}
                      </div>
                      <div className="text-xs text-slate-500 flex items-center gap-2 mt-0.5">
                        <span className="font-mono text-slate-400">{asset.symbol}</span>
                        <span>•</span>
                        <span className="bg-slate-800 px-1.5 py-0.5 rounded text-[10px] text-slate-400">
                          {asset.type === 'taiwan_fund' ? '國內基金' :
                           asset.type === 'offshore_fund' ? '境外基金' :
                           asset.type === 'etf' ? '交易所 ETF' : '全球股票'}
                        </span>
                      </div>
                    </div>
                    <div className="text-xs text-slate-400 font-mono">
                      {asset.currency}
                    </div>
                  </button>
                ))}
                
                {/* Dynamically setup Custom code if not matched */}
                <button
                  type="button"
                  onClick={handleCustomSetup}
                  className="w-full text-left px-4 py-3 hover:bg-slate-900 text-xs text-slate-400 hover:text-emerald-400 transition-all font-medium flex items-center gap-2 cursor-pointer"
                >
                  <HelpCircle className="w-4 h-4 text-emerald-400" />
                  <span>找不到嗎？直接建立自訂標的 &ldquo;{searchQuery}&rdquo;</span>
                </button>
              </div>
            )}
          </div>

          {/* Selected Asset Information Controls */}
          {selectedAsset && (
            <div className="bg-slate-950/40 border border-slate-800/80 rounded-xl p-4 space-y-3.5">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5">顯示名稱</label>
                  <input 
                    type="text"
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-200 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5">標的種類</label>
                  <select 
                    value={customType}
                    onChange={(e) => setCustomType(e.target.value as AssetType)}
                    className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-200 focus:outline-none cursor-pointer"
                  >
                    <option value="taiwan_fund">台灣國內基金</option>
                    <option value="offshore_fund">境外共同基金</option>
                    <option value="etf">交易所 ETF</option>
                    <option value="stock">股票 / Equity</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5">結算幣別</label>
                  <select 
                    value={customCurrency}
                    onChange={(e) => setCustomCurrency(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-200 focus:outline-none cursor-pointer"
                  >
                    <option value="TWD">TWD (新台幣)</option>
                    <option value="USD">USD (美元)</option>
                    <option value="EUR">EUR (歐元)</option>
                    <option value="JPY">JPY (日圓)</option>
                    <option value="CNY">CNY (人民幣)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5">標代代碼 / Ticker</label>
                  <div className="bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-400 font-mono">
                    {selectedAsset.symbol}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Transaction Ledger Setup */}
          <div className="border-t border-slate-800/80 pt-4 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">交易方向</label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setTransactionType('buy')}
                  className={`py-2.5 rounded-xl text-xs font-bold transition-all border cursor-pointer ${
                    transactionType === 'buy' 
                      ? 'bg-emerald-500/10 border-emerald-500/50 text-emerald-400 shadow-md shadow-emerald-500/5'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-300'
                  }`}
                >
                  買入 / 新申購 (Buy)
                </button>
                <button
                  type="button"
                  onClick={() => setTransactionType('sell')}
                  className={`py-2.5 rounded-xl text-xs font-bold transition-all border cursor-pointer ${
                    transactionType === 'sell' 
                      ? 'bg-rose-500/10 border-rose-500/50 text-rose-400 shadow-md shadow-rose-500/5'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-300'
                  }`}
                >
                  賣出 / 贖回 (Sell)
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
                  {transactionType === 'buy' ? '申購份額 / 股數' : '贖回份額 / 股數'}
                </label>
                <div className="relative">
                  <input 
                    type="number"
                    step="any"
                    required
                    value={units}
                    onChange={(e) => setUnits(e.target.value === '' ? '' : Number(e.target.value))}
                    placeholder="輸入數量 (如 1000)"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl py-3 px-4 text-sm text-white focus:outline-none focus:border-emerald-500/60 transition-all font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
                  成交單價 (NAV / 淨值)
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 text-sm font-mono">{customCurrency}</span>
                  <input 
                    type="number"
                    step="any"
                    required
                    value={price}
                    onChange={(e) => setPrice(e.target.value === '' ? '' : Number(e.target.value))}
                    placeholder="0.00"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl py-3 pl-14 pr-4 text-sm text-white focus:outline-none focus:border-emerald-500/60 transition-all font-mono"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">手續費 / 稅費</label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 text-sm font-mono">{customCurrency}</span>
                  <input 
                    type="number"
                    value={fee}
                    onChange={(e) => setFee(Number(e.target.value))}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl py-3 pl-14 pr-4 text-sm text-white focus:outline-none focus:border-emerald-500/60 transition-all font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">交易日期</label>
                <div className="relative">
                  <Calendar className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                  <input 
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl py-3 pl-11 pr-4 text-xs text-white focus:outline-none focus:border-emerald-500/60 transition-all cursor-pointer font-mono"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">備註項目</label>
              <input 
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="選填，例如: 定期定額扣款, 豐存股申購..."
                className="w-full bg-slate-950 border border-slate-800 rounded-xl py-3 px-4 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-emerald-500/60 transition-all"
              />
            </div>
          </div>

          {/* Action Footer */}
          <div className="border-t border-slate-800/80 pt-5 flex gap-4">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 bg-slate-950 border border-slate-800 text-slate-400 font-semibold py-3 rounded-xl hover:bg-slate-900 hover:text-white transition-all cursor-pointer text-xs"
            >
              取消返回
            </button>
            <button
              type="submit"
              className="flex-1 bg-gradient-to-r from-blue-600 to-emerald-500 hover:from-blue-500 hover:to-emerald-400 text-white font-bold py-3 rounded-xl shadow-lg shadow-emerald-500/5 hover:shadow-emerald-500/10 transition-all flex items-center justify-center gap-2 cursor-pointer text-xs"
            >
              <span>確認送出交易記錄</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
