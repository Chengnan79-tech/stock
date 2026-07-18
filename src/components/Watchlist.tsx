/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo } from 'react';
import { motion } from 'motion/react';
import { 
  Plus, Trash2, Search, TrendingUp, TrendingDown, Activity, 
  Percent, Info, X, Check, Loader2, Star, Calendar, ArrowRight,
  Eye, HelpCircle, LineChart as ChartIcon, Sparkles, BookOpen
} from 'lucide-react';
import { 
  ResponsiveContainer, AreaChart, Area, XAxis, YAxis, 
  CartesianGrid, Tooltip, LineChart, Line, BarChart, Bar, ReferenceLine,
  ComposedChart, Cell
} from 'recharts';

const CandlestickShape = (props: any) => {
  const { x, y, width, height, payload } = props;
  if (!payload) return null;

  const { open, close, high, low } = payload;
  const isUp = close >= open;
  
  // Taiwan market standard: Red for up, green for down
  const strokeColor = isUp ? '#f43f5e' : '#10b981';
  const fillColor = isUp ? '#f43f5e' : '#10b981';

  const centerX = x + width / 2;

  const range = high - low;
  let bodyTopY = y;
  let bodyHeight = height;

  if (range > 0) {
    const scale = height / range;
    const vMax = Math.max(open, close);
    const vMin = Math.min(open, close);
    
    bodyTopY = y + (high - vMax) * scale;
    bodyHeight = (vMax - vMin) * scale;
  } else {
    bodyTopY = y;
    bodyHeight = 1;
  }

  return (
    <g>
      {/* Wick line (high to low) */}
      <line
        x1={centerX}
        y1={y}
        x2={centerX}
        y2={y + height}
        stroke={strokeColor}
        strokeWidth={1.5}
      />
      {/* Box */}
      <rect
        x={x}
        y={bodyTopY}
        width={width}
        height={Math.max(1, bodyHeight)}
        fill={fillColor}
        stroke={strokeColor}
        strokeWidth={1}
      />
    </g>
  );
};

const CustomTooltipCallback = ({ active, payload, setHoveredData, hoveredData }: any) => {
  useEffect(() => {
    if (active && payload && payload.length) {
      const data = payload[0].payload;
      if (hoveredData?.date !== data?.date) {
        setHoveredData(data);
      }
    } else {
      if (hoveredData !== null) {
        setHoveredData(null);
      }
    }
  }, [active, payload, setHoveredData, hoveredData]);
  return null;
};

import { db } from '../firebase';
import { 
  collection, query, where, onSnapshot, doc, setDoc, 
  addDoc, deleteDoc, getDocs 
} from 'firebase/firestore';
import { WatchlistItem, AssetType } from '../types';

interface WatchlistProps {
  user: { uid: string; email: string | null; isDemo: boolean };
}

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

// Default items for Sandbox / Initial state
const DEFAULT_WATCHLIST_SUGGESTIONS = [
  { symbol: "0050.TW", name: "元大台灣50 ETF", type: "etf" as AssetType, currency: "TWD" },
  { symbol: "2330.TW", name: "台積電 (TSMC)", type: "stock" as AssetType, currency: "TWD" },
  { symbol: "AAPL", name: "Apple Inc. (蘋果公司)", type: "stock" as AssetType, currency: "USD" },
  { symbol: "NVDA", name: "NVIDIA Corp. (輝達)", type: "stock" as AssetType, currency: "USD" },
  { symbol: "FUND_BLACKROCK_TECH", name: "貝萊德世界科技基金 (美元)", type: "offshore_fund" as AssetType, currency: "USD" }
];

export default function Watchlist({ user }: WatchlistProps) {
  const [watchlist, setWatchlist] = useState<WatchlistItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [suggestions, setSuggestions] = useState<any[]>([]);
  const [addingSymbol, setAddingSymbol] = useState(false);
  const [dbError, setDbError] = useState('');

  // Selected item details for Chart & Tech Analysis
  const [selectedItem, setSelectedItem] = useState<WatchlistItem | null>(null);
  const [historyRange, setHistoryRange] = useState<'1mo' | '3mo' | '6mo' | '1y'>('3mo');
  const [historyData, setHistoryData] = useState<any[]>([]);
  const [latestPrice, setLatestPrice] = useState<number | null>(null);
  const [changePercent, setChangePercent] = useState<number | null>(null);
  const [analysisSignals, setAnalysisSignals] = useState<any | null>(null);
  const [loadingChart, setLoadingChart] = useState(false);

  // Active technical indicator mode
  // 'none' | 'ma' (Moving Averages) | 'bollinger' (Bollinger Bands)
  const [primaryIndicator, setPrimaryIndicator] = useState<'none' | 'ma' | 'bollinger'>('none');
  // 'none' | 'rsi' | 'macd' | 'kd' | 'obv' | 'vr'
  const [secondaryIndicator, setSecondaryIndicator] = useState<'none' | 'rsi' | 'macd' | 'kd' | 'obv' | 'vr'>('none');

  // Hovered data point for technical legend overlay (solves tooltip blocking chart)
  const [hoveredData, setHoveredData] = useState<any>(null);

  // Firestore error handler conforming to skill guidelines
  const handleFirestoreError = (error: unknown, operationType: OperationType, path: string | null) => {
    const errInfo = {
      error: error instanceof Error ? error.message : String(error),
      authInfo: {
        userId: user.uid,
        email: user.email,
        isDemo: user.isDemo
      },
      operationType,
      path
    };
    console.error('Firestore Watchlist Error: ', JSON.stringify(errInfo));
    setDbError('連線異常，已改用本地模式暫存觀察清單。');
  };

  // Listen to Watchlist data
  useEffect(() => {
    if (user.uid === 'local_demo_user') {
      const saved = localStorage.getItem('demo_watchlist');
      if (saved) {
        setWatchlist(JSON.parse(saved));
      } else {
        const initial = DEFAULT_WATCHLIST_SUGGESTIONS.map((item, idx) => ({
          id: `demo_wl_${idx}`,
          userId: 'local_demo_user',
          symbol: item.symbol,
          name: item.name,
          type: item.type,
          currency: item.currency,
          addedAt: new Date().toISOString()
        }));
        localStorage.setItem('demo_watchlist', JSON.stringify(initial));
        setWatchlist(initial);
      }
      return;
    }

    // Real firestore query listener
    const path = 'watchlist';
    const wlQuery = query(collection(db, path), where('userId', '==', user.uid));
    
    const unsubscribe = onSnapshot(wlQuery, (snap) => {
      const items: WatchlistItem[] = [];
      snap.forEach((docSnap) => {
        items.push({ id: docSnap.id, ...docSnap.data() } as WatchlistItem);
      });
      setWatchlist(items);
      
      // Auto populate with defaults if newly registered real user has empty watchlist
      if (items.length === 0 && snap.metadata.fromCache === false) {
        initializeDefaultWatchlistFirestore();
      }
    }, (err) => {
      handleFirestoreError(err, OperationType.LIST, path);
      // fallback
      const saved = localStorage.getItem(`wl_${user.uid}`);
      if (saved) setWatchlist(JSON.parse(saved));
    });

    return () => unsubscribe();
  }, [user]);

  // Set default selected item once watchlist loads
  useEffect(() => {
    if (watchlist.length > 0 && !selectedItem) {
      setSelectedItem(watchlist[0]);
    } else if (watchlist.length === 0) {
      setSelectedItem(null);
    }
  }, [watchlist, selectedItem]);

  // Fetch search suggestions
  useEffect(() => {
    const fetchSuggestions = async () => {
      if (!searchQuery.trim()) {
        setSuggestions([]);
        return;
      }
      try {
        const res = await fetch(`/api/market/search?q=${encodeURIComponent(searchQuery)}`);
        if (res.ok) {
          const data = await res.json();
          setSuggestions(data);
        }
      } catch (err) {
        console.error("Failed to fetch suggestions in watchlist tab", err);
      }
    };

    const timer = setTimeout(fetchSuggestions, 150);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Fetch Chart & Indicator historical data
  useEffect(() => {
    setHoveredData(null); // Reset hovered data on chart load or range change
    if (!selectedItem) {
      setHistoryData([]);
      setLatestPrice(null);
      setChangePercent(null);
      setAnalysisSignals(null);
      return;
    }

    const fetchHistory = async () => {
      setLoadingChart(true);
      try {
        const res = await fetch(`/api/market/history?symbol=${encodeURIComponent(selectedItem.symbol)}&range=${historyRange}`);
        if (res.ok) {
          const data = await res.json();
          const mappedHistory = (data.history || []).map((item: any) => ({
            ...item,
            openClose: [Math.min(item.open, item.close), Math.max(item.open, item.close)],
            lowHigh: [item.low, item.high]
          }));
          setHistoryData(mappedHistory);
          setLatestPrice(data.latestPrice);
          setChangePercent(data.changePercent);
          setAnalysisSignals(data.analysis || null);
        }
      } catch (err) {
        console.error("Failed to fetch historical chart", err);
      } finally {
        setLoadingChart(false);
      }
    };

    fetchHistory();
  }, [selectedItem, historyRange]);

  const initializeDefaultWatchlistFirestore = async () => {
    try {
      for (const item of DEFAULT_WATCHLIST_SUGGESTIONS) {
        const wlId = `wl_${item.symbol}_${user.uid}`;
        const docRef = doc(db, 'watchlist', wlId);
        await setDoc(docRef, {
          userId: user.uid,
          symbol: item.symbol,
          name: item.name,
          type: item.type,
          currency: item.currency,
          addedAt: new Date().toISOString()
        });
      }
    } catch (e) {
      handleFirestoreError(e, OperationType.WRITE, 'watchlist');
    }
  };

  // Add to Watchlist
  const handleAddToWatchlist = async (asset: any) => {
    setSearchQuery('');
    setSuggestions([]);
    
    // Check if already in list
    if (watchlist.some(item => item.symbol.toUpperCase() === asset.symbol.toUpperCase())) {
      return; // Already exists
    }

    const newItem: Omit<WatchlistItem, 'id'> = {
      userId: user.uid,
      symbol: asset.symbol,
      name: asset.name,
      type: asset.type,
      currency: asset.currency || 'TWD',
      addedAt: new Date().toISOString()
    };

    if (user.uid === 'local_demo_user') {
      const updated = [...watchlist, { id: `demo_wl_${Date.now()}`, ...newItem }];
      localStorage.setItem('demo_watchlist', JSON.stringify(updated));
      setWatchlist(updated);
      setSelectedItem(updated[updated.length - 1]);
    } else {
      setAddingSymbol(true);
      const wlPath = 'watchlist';
      try {
        const docId = `wl_${asset.symbol}_${user.uid}`;
        await setDoc(doc(db, wlPath, docId), newItem);
        setSelectedItem({ id: docId, ...newItem });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, wlPath);
        // Fallback local append
        const updated = [...watchlist, { id: `wl_fallback_${Date.now()}`, ...newItem }];
        localStorage.setItem(`wl_${user.uid}`, JSON.stringify(updated));
        setWatchlist(updated);
        setSelectedItem(updated[updated.length - 1]);
      } finally {
        setAddingSymbol(false);
      }
    }
  };

  // Delete from Watchlist
  const handleDeleteFromWatchlist = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    
    if (user.uid === 'local_demo_user') {
      const updated = watchlist.filter(item => item.id !== id);
      localStorage.setItem('demo_watchlist', JSON.stringify(updated));
      setWatchlist(updated);
      if (selectedItem?.id === id) {
        setSelectedItem(updated[0] || null);
      }
    } else {
      const wlPath = 'watchlist';
      try {
        await deleteDoc(doc(db, wlPath, id));
        if (selectedItem?.id === id) {
          const updated = watchlist.filter(item => item.id !== id);
          setSelectedItem(updated[0] || null);
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `${wlPath}/${id}`);
        // Fallback local remove
        const updated = watchlist.filter(item => item.id !== id);
        localStorage.setItem(`wl_${user.uid}`, JSON.stringify(updated));
        setWatchlist(updated);
        if (selectedItem?.id === id) {
          setSelectedItem(updated[0] || null);
        }
      }
    }
  };

  // Helper to format currency
  const formatValue = (val: number, curr: string) => {
    return new Intl.NumberFormat('zh-TW', {
      style: 'currency',
      currency: curr,
      maximumFractionDigits: curr === 'TWD' ? 0 : 2
    }).format(val);
  };

  return (
    <motion.div 
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: "easeOut" }}
      className="space-y-6"
    >
      
      {/* DB connections state indicator */}
      {dbError && (
        <div className="bg-amber-500/10 border border-amber-500/20 text-amber-400 p-3 rounded-xl text-xs flex items-center gap-2">
          <Info className="w-4 h-4 text-amber-400 flex-shrink-0" />
          <span>{dbError}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Left Column: Watchlist Management (4 cols) */}
        <div className="lg:col-span-4 flex flex-col space-y-4">
          
          {/* Card for Add Symbol */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl">
            <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2 mb-4">
              <Star className="w-4 h-4 text-amber-400 fill-amber-400" />
              新增觀察標的
            </h3>
            
            {/* Search Input Box */}
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-500">
                <Search className="w-4 h-4" />
              </div>
              <input
                type="text"
                placeholder="搜尋代號、名稱、或基金關鍵字..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 focus:border-slate-700 rounded-xl py-2.5 pl-10 pr-4 text-xs text-white placeholder-slate-500 focus:ring-0 outline-none transition-all font-sans"
              />
              {searchQuery && (
                <button 
                  onClick={() => setSearchQuery('')}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-500 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Suggestions Overlay */}
            {suggestions.length > 0 && (
              <div className="mt-2 bg-slate-950 border border-slate-800 rounded-xl overflow-hidden max-h-60 overflow-y-auto shadow-2xl divide-y divide-slate-900 relative z-30">
                {suggestions.map((item) => {
                  const isAlreadyAdded = watchlist.some(w => w.symbol.toUpperCase() === item.symbol.toUpperCase());
                  return (
                    <div 
                      key={item.symbol}
                      onClick={() => !isAlreadyAdded && handleAddToWatchlist(item)}
                      className={`p-3 text-xs flex items-center justify-between transition-colors ${
                        isAlreadyAdded ? 'opacity-50 cursor-not-allowed' : 'hover:bg-slate-900 cursor-pointer'
                      }`}
                    >
                      <div className="flex flex-col gap-0.5">
                        <span className="font-mono font-bold text-white">{item.symbol}</span>
                        <span className="text-slate-400 truncate max-w-[180px]">{item.name}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[9px] px-2 py-0.5 rounded-full bg-slate-900 border border-slate-800 font-bold text-slate-400 font-mono uppercase">
                          {item.type}
                        </span>
                        {isAlreadyAdded ? (
                          <span className="text-[9px] text-emerald-400 font-bold flex items-center gap-0.5">
                            <Check className="w-3 h-3" /> 已加
                          </span>
                        ) : (
                          <Plus className="w-4 h-4 text-blue-400 hover:text-white" />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Watchlist Item List */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl flex-1 flex flex-col min-h-[300px]">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
                <Eye className="w-4 h-4 text-blue-400" />
                我的觀察清單 ({watchlist.length})
              </h3>
              {addingSymbol && <Loader2 className="w-4 h-4 text-blue-400 animate-spin" />}
            </div>

            {watchlist.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center p-6 text-slate-500">
                <Star className="w-10 h-10 text-slate-800 mb-2 animate-pulse" />
                <span className="text-xs">目前無觀察標的</span>
                <span className="text-[10px] text-slate-600 mt-1">請使用上方搜尋框新增標的</span>
              </div>
            ) : (
              <div className="space-y-2.5 overflow-y-auto max-h-[420px] pr-1">
                {watchlist.map((item) => {
                  const isSelected = selectedItem?.id === item.id;
                  return (
                    <div
                      key={item.id}
                      onClick={() => setSelectedItem(item)}
                      className={`p-3.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between group relative ${
                        isSelected 
                          ? 'bg-gradient-to-r from-blue-950/40 to-slate-900 border-blue-500/50 shadow-md shadow-blue-500/5' 
                          : 'bg-slate-950/40 hover:bg-slate-950/80 border-slate-800/80'
                      }`}
                    >
                      {isSelected && (
                        <div className="absolute left-0 top-3 bottom-3 w-1 bg-blue-500 rounded-r-md" />
                      )}
                      
                      <div className="flex flex-col gap-1 min-w-0 pr-4">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-bold text-xs text-white tracking-wider truncate">
                            {item.symbol}
                          </span>
                          <span className="text-[8px] font-bold font-mono px-1.5 py-0.2 rounded bg-slate-900 text-slate-400 uppercase tracking-widest">
                            {item.type === 'stock' ? '股票' : item.type === 'etf' ? 'ETF' : '基金'}
                          </span>
                        </div>
                        <span className="text-[11px] text-slate-400 truncate font-sans font-medium">
                          {item.name}
                        </span>
                      </div>

                      <button
                        onClick={(e) => handleDeleteFromWatchlist(item.id, e)}
                        className="opacity-0 group-hover:opacity-100 p-1.5 hover:bg-slate-900 rounded-lg text-slate-500 hover:text-red-400 transition-all flex-shrink-0 cursor-pointer"
                        title="移出清單"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

        </div>

        {/* Right Column: Chart, technical indicators & signals (8 cols) */}
        <div className="lg:col-span-8">
          
          {!selectedItem ? (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-10 shadow-xl h-full flex flex-col items-center justify-center text-center">
              <ChartIcon className="w-16 h-16 text-slate-800 mb-4" />
              <h3 className="text-base font-bold text-white mb-1">未選擇觀察標的</h3>
              <p className="text-xs text-slate-400 max-w-sm">請在左側清單中選擇一個投資標的，或者新增新標的，以查看即時線圖與技術指標分析。</p>
            </div>
          ) : (
            <div className="space-y-6">
              
              {/* Top Details bar for selected item */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl relative overflow-hidden">
                <div className="absolute top-0 right-0 w-48 h-48 bg-blue-500/5 rounded-full blur-2xl pointer-events-none" />
                
                <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 relative z-10">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xl font-black text-white tracking-widest">{selectedItem.symbol}</span>
                      <span className="text-[9px] font-black tracking-widest uppercase px-2 py-0.5 rounded-full bg-slate-950 border border-slate-800 text-blue-400 font-mono">
                        {selectedItem.type.replace('_', ' ')}
                      </span>
                    </div>
                    <h2 className="text-sm font-bold text-slate-300">{selectedItem.name}</h2>
                  </div>

                  {/* Price info boxes */}
                  <div className="flex items-center gap-6">
                    <div className="text-left">
                      <p className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">即時參考淨值/股價</p>
                      {latestPrice !== null ? (
                        <span className="text-2xl font-mono font-black text-white mt-0.5 block">
                          {formatValue(latestPrice, selectedItem.currency)}
                        </span>
                      ) : (
                        <div className="h-7 w-20 bg-slate-950 animate-pulse rounded-lg mt-1" />
                      )}
                    </div>

                    <div className="text-left">
                      <p className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">區間漲跌幅</p>
                      {changePercent !== null ? (
                        <span className={`text-base font-mono font-black mt-1 flex items-center gap-0.5 ${
                          changePercent >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}>
                          {changePercent >= 0 ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
                          {changePercent >= 0 ? `+${changePercent}%` : `${changePercent}%`}
                        </span>
                      ) : (
                        <div className="h-6 w-16 bg-slate-950 animate-pulse rounded-lg mt-1" />
                      )}
                    </div>
                  </div>
                </div>

                {/* Range Selectors and Indicators Toolbelt */}
                <div className="mt-6 pt-5 border-t border-slate-800/60 flex flex-wrap gap-4 items-center justify-between relative z-10 text-xs">
                  
                  {/* Timeframes */}
                  <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800/80">
                    {[
                      { id: '1mo', label: '1M' },
                      { id: '3mo', label: '3M' },
                      { id: '6mo', label: '6M' },
                      { id: '1y', label: '1Y' }
                    ].map(r => (
                      <button
                        key={r.id}
                        onClick={() => setHistoryRange(r.id as any)}
                        className={`px-3 py-1.5 font-bold font-mono rounded-lg transition-all text-[10px] ${
                          historyRange === r.id 
                            ? 'bg-blue-600 text-white shadow' 
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {r.label}
                      </button>
                    ))}
                  </div>

                  {/* Indicator Selectors */}
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] text-slate-400 font-bold">主圖指標:</span>
                      <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800/80">
                        {[
                          { id: 'none', label: '無' },
                          { id: 'ma', label: '均線 (MA)' },
                          { id: 'bollinger', label: '布林 (BB)' }
                        ].map(ind => (
                          <button
                            key={ind.id}
                            onClick={() => setPrimaryIndicator(ind.id as any)}
                            className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition-all ${
                              primaryIndicator === ind.id 
                                ? 'bg-slate-900 border border-slate-800 text-blue-400 shadow' 
                                : 'text-slate-400 hover:text-white'
                            }`}
                          >
                            {ind.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] text-slate-400 font-bold">副圖指標:</span>
                      <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800/80">
                        {[
                          { id: 'none', label: '無' },
                          { id: 'rsi', label: 'RSI' },
                          { id: 'macd', label: 'MACD' },
                          { id: 'kd', label: 'KD' },
                          { id: 'obv', label: 'OBV' },
                          { id: 'vr', label: 'VR' }
                        ].map(ind => (
                          <button
                            key={ind.id}
                            onClick={() => setSecondaryIndicator(ind.id as any)}
                            className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition-all ${
                              secondaryIndicator === ind.id 
                                ? 'bg-slate-900 border border-slate-800 text-emerald-400 shadow' 
                                : 'text-slate-400 hover:text-white'
                            }`}
                          >
                            {ind.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                </div>
              </div>

              {/* Price Charts Stage */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl relative">
                
                {loadingChart ? (
                  <div className="h-80 w-full flex flex-col items-center justify-center text-slate-400">
                    <Loader2 className="w-8 h-8 text-blue-500 animate-spin mb-2" />
                    <span className="text-xs">載入價格數據與技術指標中...</span>
                  </div>
                ) : historyData.length === 0 ? (
                  <div className="h-80 w-full flex items-center justify-center text-slate-500 text-xs">
                    暫無價格歷史紀錄
                  </div>
                                ) : (
                  <div className="space-y-6">
                    {/* Technical Info & Legend Panel */}
                    {(() => {
                      const activePoint = hoveredData || (historyData.length > 0 ? historyData[historyData.length - 1] : null);
                      if (!activePoint) return null;
                      
                      const isUp = activePoint.close >= activePoint.open;
                      const changePercent = activePoint.open > 0 
                        ? ((activePoint.close - activePoint.open) / activePoint.open) * 100 
                        : 0;
                        
                      return (
                        <div className="flex flex-wrap items-center justify-between gap-4 p-3.5 bg-slate-950/60 rounded-xl border border-slate-800/80 text-xs font-mono text-slate-300 shadow-inner">
                          {/* Left: K-Line Prices */}
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                            <span className="text-slate-500 font-sans font-bold">歷史 K 線:</span>
                            <span className="text-slate-400 font-bold">{activePoint.date}</span>
                            <span className="flex gap-1">
                              <span className="text-slate-500">開</span>
                              <span className="text-slate-100 font-bold">{activePoint.open?.toFixed(1)}</span>
                            </span>
                            <span className="flex gap-1">
                              <span className="text-slate-500">高</span>
                              <span className="text-rose-400 font-bold">{activePoint.high?.toFixed(1)}</span>
                            </span>
                            <span className="flex gap-1">
                              <span className="text-slate-500">低</span>
                              <span className="text-emerald-400 font-bold">{activePoint.low?.toFixed(1)}</span>
                            </span>
                            <span className="flex gap-1">
                              <span className="text-slate-500">收</span>
                              <span className={`${isUp ? 'text-rose-400' : 'text-emerald-400'} font-bold`}>{activePoint.close?.toFixed(1)}</span>
                            </span>
                            <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold font-sans ${
                              isUp ? 'bg-rose-950/40 text-rose-400 border border-rose-900/30' : 'bg-emerald-950/40 text-emerald-400 border border-emerald-900/30'
                            }`}>
                              {isUp ? '+' : ''}{changePercent.toFixed(2)}%
                            </span>
                          </div>

                          {/* Right: Active Indicator Values */}
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                            {/* Primary indicators values */}
                            {primaryIndicator === 'ma' && (
                              <div className="flex items-center gap-3 border-l border-slate-800 pl-3">
                                <span className="text-slate-500 font-sans font-bold">均線:</span>
                                <span className="flex gap-1">
                                  <span className="text-slate-500">MA5</span>
                                  <span className="text-pink-400 font-bold">{activePoint.sma5 ? activePoint.sma5.toFixed(1) : '-'}</span>
                                </span>
                                <span className="flex gap-1">
                                  <span className="text-slate-500">MA20</span>
                                  <span className="text-amber-400 font-bold">{activePoint.sma20 ? activePoint.sma20.toFixed(1) : '-'}</span>
                                </span>
                                <span className="flex gap-1">
                                  <span className="text-slate-500">MA60</span>
                                  <span className="text-emerald-400 font-bold">{activePoint.sma60 ? activePoint.sma60.toFixed(1) : '-'}</span>
                                </span>
                              </div>
                            )}
                            {primaryIndicator === 'bollinger' && (
                              <div className="flex items-center gap-3 border-l border-slate-800 pl-3">
                                <span className="text-slate-500 font-sans font-bold">布林:</span>
                                <span className="flex gap-1">
                                  <span className="text-slate-500">上軌</span>
                                  <span className="text-blue-400 font-bold">{activePoint.upperBB ? activePoint.upperBB.toFixed(1) : '-'}</span>
                                </span>
                                <span className="flex gap-1">
                                  <span className="text-slate-500">中軌</span>
                                  <span className="text-indigo-400 font-bold">{activePoint.sma20 ? activePoint.sma20.toFixed(1) : '-'}</span>
                                </span>
                                <span className="flex gap-1">
                                  <span className="text-slate-500">下軌</span>
                                  <span className="text-blue-400 font-bold">{activePoint.lowerBB ? activePoint.lowerBB.toFixed(1) : '-'}</span>
                                </span>
                              </div>
                            )}

                            {/* Secondary indicators values */}
                            {secondaryIndicator === 'rsi' && (
                              <div className="flex items-center gap-2 border-l border-slate-800 pl-3">
                                <span className="text-slate-500 font-sans font-bold">RSI(14):</span>
                                <span className="text-violet-400 font-bold">{activePoint.rsi ? activePoint.rsi.toFixed(1) : '-'}</span>
                              </div>
                            )}
                            {secondaryIndicator === 'macd' && (
                              <div className="flex items-center gap-3 border-l border-slate-800 pl-3">
                                <span className="text-slate-500 font-sans font-bold">MACD:</span>
                                <span className="flex gap-1">
                                  <span className="text-slate-500">DIF</span>
                                  <span className="text-amber-400 font-bold">{activePoint.macdDif !== undefined ? activePoint.macdDif.toFixed(2) : '-'}</span>
                                </span>
                                <span className="flex gap-1">
                                  <span className="text-slate-500">MACD</span>
                                  <span className="text-blue-400 font-bold">{activePoint.macdDem !== undefined ? activePoint.macdDem.toFixed(2) : '-'}</span>
                                </span>
                                <span className="flex gap-1">
                                  <span className="text-slate-500">柱</span>
                                  <span className={`${activePoint.macdOsc >= 0 ? 'text-rose-400' : 'text-emerald-400'} font-bold`}>
                                    {activePoint.macdOsc !== undefined ? activePoint.macdOsc.toFixed(2) : '-'}
                                  </span>
                                </span>
                              </div>
                            )}
                            {secondaryIndicator === 'kd' && (
                              <div className="flex items-center gap-3 border-l border-slate-800 pl-3">
                                <span className="text-slate-500 font-sans font-bold">KD:</span>
                                <span className="flex gap-1">
                                  <span className="text-slate-500">K</span>
                                  <span className="text-blue-400 font-bold">{activePoint.kVal ? activePoint.kVal.toFixed(1) : '-'}</span>
                                </span>
                                <span className="flex gap-1">
                                  <span className="text-slate-500">D</span>
                                  <span className="text-amber-400 font-bold">{activePoint.dVal ? activePoint.dVal.toFixed(1) : '-'}</span>
                                </span>
                              </div>
                            )}
                            {secondaryIndicator === 'obv' && (
                              <div className="flex items-center gap-2 border-l border-slate-800 pl-3">
                                <span className="text-slate-500 font-sans font-bold">OBV:</span>
                                <span className="text-pink-400 font-bold">{activePoint.obv !== undefined ? Number(activePoint.obv).toLocaleString() : '-'}</span>
                              </div>
                            )}
                            {secondaryIndicator === 'vr' && (
                              <div className="flex items-center gap-2 border-l border-slate-800 pl-3">
                                <span className="text-slate-500 font-sans font-bold">VR(24):</span>
                                <span className="text-cyan-400 font-bold">{activePoint.vr !== undefined && activePoint.vr !== null ? `${activePoint.vr.toFixed(1)}%` : '-'}</span>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })()}

                    {/* Primary Chart: Candlestick, MAs, or Bollinger */}
                    <div className="h-72 w-full relative">
                      <ResponsiveContainer width="100%" height="100%">
                        <ComposedChart 
                          syncId="stockCharts"
                          data={historyData} 
                          margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
                          onMouseLeave={() => {
                            setHoveredData(null);
                          }}
                        >
                          <defs>
                            <linearGradient id="priceColor" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#2563eb" stopOpacity={0.15}/>
                              <stop offset="95%" stopColor="#2563eb" stopOpacity={0.01}/>
                            </linearGradient>
                            <linearGradient id="bollingerColor" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#60a5fa" stopOpacity={0.06}/>
                              <stop offset="95%" stopColor="#60a5fa" stopOpacity={0.01}/>
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                          <XAxis 
                            dataKey="date" 
                            stroke="#64748b" 
                            fontSize={9}
                            tickLine={false}
                            axisLine={false}
                            dy={10}
                            fontFamily="JetBrains Mono, SFMono-Regular, monospace"
                          />
                          <YAxis 
                            stroke="#64748b" 
                            fontSize={9}
                            tickLine={false}
                            axisLine={false}
                            domain={['auto', 'auto']}
                            dx={-5}
                            fontFamily="JetBrains Mono, SFMono-Regular, monospace"
                          />
                          <Tooltip
                            cursor={{ stroke: '#475569', strokeWidth: 1.5, strokeDasharray: '3 3' }}
                            content={<CustomTooltipCallback setHoveredData={setHoveredData} hoveredData={hoveredData} />}
                          />

                          {/* Bollinger Bands Shaded Area */}
                          {primaryIndicator === 'bollinger' && (
                            <Area 
                              type="monotone"
                              dataKey={(item) => [item.lowerBB, item.upperBB]}
                              stroke="none"
                              fill="url(#bollingerColor)"
                              name="布林通道區間"
                              isAnimationActive={true}
                              animationDuration={800}
                              animationEasing="ease-out"
                            />
                          )}

                          {/* Standard K-Line Candlesticks Bar */}
                          <Bar 
                            dataKey="lowHigh" 
                            shape={<CandlestickShape />} 
                            name="K線 (開/高/低/收)"
                            isAnimationActive={true}
                            animationDuration={600}
                            animationEasing="ease-out"
                          />

                          {/* Technical Lines overlays */}
                          {primaryIndicator === 'ma' && (
                            <>
                              <Line type="monotone" dataKey="sma5" stroke="#ec4899" strokeWidth={1.2} dot={false} name="MA5 均線" isAnimationActive={true} animationDuration={800} animationEasing="ease-out" />
                              <Line type="monotone" dataKey="sma20" stroke="#f59e0b" strokeWidth={1.4} dot={false} name="MA20 月線" isAnimationActive={true} animationDuration={1000} animationEasing="ease-out" />
                              <Line type="monotone" dataKey="sma60" stroke="#10b981" strokeWidth={1.4} dot={false} name="MA60 季線" isAnimationActive={true} animationDuration={1200} animationEasing="ease-out" />
                            </>
                          )}

                          {primaryIndicator === 'bollinger' && (
                            <>
                              <Line type="monotone" dataKey="upperBB" stroke="#60a5fa" strokeWidth={1} strokeDasharray="3 3" dot={false} name="布林上軌" isAnimationActive={true} animationDuration={800} animationEasing="ease-out" />
                              <Line type="monotone" dataKey="sma20" stroke="#3b82f6" strokeWidth={1.2} dot={false} name="中軌 (MA20)" isAnimationActive={true} animationDuration={1000} animationEasing="ease-out" />
                              <Line type="monotone" dataKey="lowerBB" stroke="#60a5fa" strokeWidth={1} strokeDasharray="3 3" dot={false} name="布林下軌" isAnimationActive={true} animationDuration={1200} animationEasing="ease-out" />
                            </>
                          )}
                        </ComposedChart>
                      </ResponsiveContainer>
                    </div>

                    {/* Secondary Chart: RSI, MACD, KD, OBV, VR */}
                    {secondaryIndicator !== 'none' && (
                      <div className="h-36 w-full pt-4 border-t border-slate-800/80 relative">
                        <div className="absolute top-2 left-0 text-[9px] font-bold uppercase text-slate-400 tracking-wider">
                          {secondaryIndicator === 'rsi' ? 'RSI (相對強弱指標 14)' : secondaryIndicator === 'macd' ? 'MACD (指數平滑異同移動平均線)' : secondaryIndicator === 'kd' ? 'KD (隨機指標 9, 3, 3)' : secondaryIndicator === 'obv' ? 'OBV (能量潮指標)' : 'VR (容量比率指標)'}
                        </div>
                        
                        {secondaryIndicator === 'rsi' ? (
                          <ResponsiveContainer width="100%" height="100%">
                            <LineChart 
                              syncId="stockCharts"
                              data={historyData} 
                              margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
                              onMouseLeave={() => {
                                setHoveredData(null);
                              }}
                            >
                              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                              <XAxis dataKey="date" hide />
                              <YAxis 
                                stroke="#64748b" 
                                fontSize={9}
                                tickLine={false}
                                axisLine={false}
                                domain={[0, 100]}
                                ticks={[30, 50, 70]}
                                dx={-5}
                                fontFamily="JetBrains Mono, SFMono-Regular, monospace"
                              />
                              <Tooltip
                                cursor={{ stroke: '#475569', strokeWidth: 1.5, strokeDasharray: '3 3' }}
                                content={<CustomTooltipCallback setHoveredData={setHoveredData} hoveredData={hoveredData} />}
                              />
                              <ReferenceLine y={70} stroke="#f43f5e" strokeDasharray="3 3" label={{ value: '超買 70', fill: '#f43f5e', fontSize: 8, position: 'insideTopLeft' }} />
                              <ReferenceLine y={30} stroke="#10b981" strokeDasharray="3 3" label={{ value: '超賣 30', fill: '#10b981', fontSize: 8, position: 'insideBottomLeft' }} />
                              <Line 
                                type="monotone" 
                                dataKey="rsi" 
                                stroke="#8b5cf6" 
                                strokeWidth={1.5} 
                                dot={false} 
                                name="RSI(14)" 
                                isAnimationActive={true}
                                animationDuration={800}
                                animationEasing="ease-out"
                              />
                            </LineChart>
                          </ResponsiveContainer>
                        ) : secondaryIndicator === 'macd' ? (
                          <ResponsiveContainer width="100%" height="100%">
                            <ComposedChart 
                              syncId="stockCharts"
                              data={historyData} 
                              margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
                              onMouseLeave={() => {
                                setHoveredData(null);
                              }}
                            >
                              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                              <XAxis dataKey="date" hide />
                              <YAxis 
                                stroke="#64748b" 
                                fontSize={9}
                                tickLine={false}
                                axisLine={false}
                                domain={['auto', 'auto']}
                                dx={-5}
                                fontFamily="JetBrains Mono, SFMono-Regular, monospace"
                              />
                              <Tooltip
                                cursor={{ stroke: '#475569', strokeWidth: 1.5, strokeDasharray: '3 3' }}
                                content={<CustomTooltipCallback setHoveredData={setHoveredData} hoveredData={hoveredData} />}
                              />
                              <ReferenceLine y={0} stroke="#64748b" />
                              <Bar 
                                dataKey="macdOsc" 
                                name="MACD 柱狀體"
                                isAnimationActive={true}
                                animationDuration={600}
                                animationEasing="ease-out"
                              >
                                {historyData.map((entry: any, index: number) => {
                                  const val = entry.macdOsc || 0;
                                  return (
                                    <Cell 
                                      key={`cell-${index}`} 
                                      fill={val >= 0 ? '#ef4444' : '#10b981'} 
                                    />
                                  );
                                })}
                              </Bar>
                              <Line type="monotone" dataKey="macdDif" stroke="#f59e0b" strokeWidth={1} dot={false} name="DIF 快線" isAnimationActive={true} animationDuration={800} animationEasing="ease-out" />
                              <Line type="monotone" dataKey="macdDem" stroke="#3b82f6" strokeWidth={1} dot={false} name="MACD 慢線" isAnimationActive={true} animationDuration={1000} animationEasing="ease-out" />
                            </ComposedChart>
                          </ResponsiveContainer>
                        ) : secondaryIndicator === 'kd' ? (
                          <ResponsiveContainer width="100%" height="100%">
                            <LineChart 
                              syncId="stockCharts"
                              data={historyData} 
                              margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
                              onMouseLeave={() => {
                                setHoveredData(null);
                              }}
                            >
                              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                              <XAxis dataKey="date" hide />
                              <YAxis 
                                stroke="#64748b" 
                                fontSize={9}
                                tickLine={false}
                                axisLine={false}
                                domain={[0, 100]}
                                ticks={[20, 50, 80]}
                                dx={-5}
                                fontFamily="JetBrains Mono, SFMono-Regular, monospace"
                              />
                              <Tooltip
                                cursor={{ stroke: '#475569', strokeWidth: 1.5, strokeDasharray: '3 3' }}
                                content={<CustomTooltipCallback setHoveredData={setHoveredData} hoveredData={hoveredData} />}
                              />
                              <ReferenceLine y={80} stroke="#f43f5e" strokeDasharray="3 3" label={{ value: '超買 80', fill: '#f43f5e', fontSize: 8, position: 'insideTopLeft' }} />
                              <ReferenceLine y={20} stroke="#10b981" strokeDasharray="3 3" label={{ value: '超賣 20', fill: '#10b981', fontSize: 8, position: 'insideBottomLeft' }} />
                              <Line 
                                type="monotone" 
                                dataKey="kVal" 
                                stroke="#3b82f6" 
                                strokeWidth={1.5} 
                                dot={false} 
                                name="K 值" 
                                isAnimationActive={true}
                                animationDuration={800}
                                animationEasing="ease-out"
                              />
                              <Line 
                                type="monotone" 
                                dataKey="dVal" 
                                stroke="#f59e0b" 
                                strokeWidth={1.5} 
                                dot={false} 
                                name="D 值" 
                                isAnimationActive={true}
                                animationDuration={1000}
                                animationEasing="ease-out"
                              />
                            </LineChart>
                          </ResponsiveContainer>
                        ) : secondaryIndicator === 'obv' ? (
                          <ResponsiveContainer width="100%" height="100%">
                            <AreaChart 
                              syncId="stockCharts"
                              data={historyData} 
                              margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
                              onMouseLeave={() => {
                                setHoveredData(null);
                              }}
                            >
                              <defs>
                                <linearGradient id="obvColor" x1="0" y1="0" x2="0" y2="1">
                                  <stop offset="5%" stopColor="#ec4899" stopOpacity={0.1}/>
                                  <stop offset="95%" stopColor="#ec4899" stopOpacity={0}/>
                                </linearGradient>
                              </defs>
                              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                              <XAxis dataKey="date" hide />
                              <YAxis 
                                stroke="#64748b" 
                                fontSize={9}
                                tickLine={false}
                                axisLine={false}
                                domain={['auto', 'auto']}
                                dx={-5}
                                fontFamily="JetBrains Mono, SFMono-Regular, monospace"
                              />
                              <Tooltip
                                cursor={{ stroke: '#475569', strokeWidth: 1.5, strokeDasharray: '3 3' }}
                                content={<CustomTooltipCallback setHoveredData={setHoveredData} hoveredData={hoveredData} />}
                              />
                              <Area 
                                type="monotone" 
                                dataKey="obv" 
                                stroke="#ec4899" 
                                fillOpacity={1}
                                fill="url(#obvColor)"
                                strokeWidth={1.5} 
                                dot={false} 
                                name="OBV 能量潮" 
                                isAnimationActive={true}
                                animationDuration={800}
                                animationEasing="ease-out"
                              />
                            </AreaChart>
                          </ResponsiveContainer>
                        ) : (
                          <ResponsiveContainer width="100%" height="100%">
                            <LineChart 
                              syncId="stockCharts"
                              data={historyData} 
                              margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
                              onMouseLeave={() => {
                                setHoveredData(null);
                              }}
                            >
                              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                              <XAxis dataKey="date" hide />
                              <YAxis 
                                stroke="#64748b" 
                                fontSize={9}
                                tickLine={false}
                                axisLine={false}
                                domain={['auto', 'auto']}
                                dx={-5}
                                fontFamily="JetBrains Mono, SFMono-Regular, monospace"
                              />
                              <Tooltip
                                cursor={{ stroke: '#475569', strokeWidth: 1.5, strokeDasharray: '3 3' }}
                                content={<CustomTooltipCallback setHoveredData={setHoveredData} hoveredData={hoveredData} />}
                              />
                              <ReferenceLine y={150} stroke="#f43f5e" strokeDasharray="3 3" label={{ value: '強勢 150%', fill: '#f43f5e', fontSize: 8, position: 'insideTopLeft' }} />
                              <ReferenceLine y={80} stroke="#10b981" strokeDasharray="3 3" label={{ value: '超賣 80%', fill: '#10b981', fontSize: 8, position: 'insideBottomLeft' }} />
                              <Line 
                                type="monotone" 
                                dataKey="vr" 
                                stroke="#06b6d4" 
                                strokeWidth={1.5} 
                                dot={false} 
                                name="VR 容量比率" 
                                isAnimationActive={true}
                                animationDuration={800}
                                animationEasing="ease-out"
                              />
                            </LineChart>
                          </ResponsiveContainer>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Signals & Explanation Bento Grid */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
                
                {/* Technical Signals Box (7 cols) */}
                <div className="md:col-span-7 bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl flex flex-col justify-between">
                  <div>
                    <h3 className="text-xs font-black text-white uppercase tracking-wider flex items-center gap-1.5 mb-5">
                      <Sparkles className="w-4 h-4 text-emerald-400" />
                      指標訊號診斷儀 (Technical Indicators Analysis)
                    </h3>

                    {analysisSignals ? (
                      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
                        
                        {/* MA Trend */}
                        <div className="bg-slate-950 p-3.5 rounded-xl border border-slate-800">
                          <span className="text-[10px] text-slate-500 font-bold block uppercase mb-1">均線趨勢 (20MA)</span>
                          <span className={`text-xs font-bold block truncate ${
                            analysisSignals.trendSignal?.includes('多') ? 'text-rose-400' : analysisSignals.trendSignal?.includes('空') ? 'text-emerald-400' : 'text-slate-300'
                          }`}>
                            {analysisSignals.trendSignal}
                          </span>
                          <span className="text-[9px] text-slate-500 block mt-1 font-mono">月線: {analysisSignals.ma20Value || '--'}</span>
                        </div>

                        {/* RSI */}
                        <div className="bg-slate-950 p-3.5 rounded-xl border border-slate-800">
                          <span className="text-[10px] text-slate-500 font-bold block uppercase mb-1">強弱指標 (14RSI)</span>
                          <span className={`text-xs font-bold block truncate ${
                            analysisSignals.rsiSignal?.includes('買') || analysisSignals.rsiSignal?.includes('強') ? 'text-rose-400' : analysisSignals.rsiSignal?.includes('賣') || analysisSignals.rsiSignal?.includes('弱') ? 'text-emerald-400' : 'text-slate-300'
                          }`}>
                            {analysisSignals.rsiSignal}
                          </span>
                          <span className="text-[9px] text-slate-500 block mt-1 font-mono">RSI值: {analysisSignals.rsiValue || '--'}</span>
                        </div>

                        {/* KD */}
                        <div className="bg-slate-950 p-3.5 rounded-xl border border-slate-800">
                          <span className="text-[10px] text-slate-500 font-bold block uppercase mb-1">隨機指標 (KD)</span>
                          <span className={`text-xs font-bold block truncate ${
                            analysisSignals.kdSignal?.includes('黃金') || analysisSignals.kdSignal?.includes('高檔') ? 'text-rose-400' : analysisSignals.kdSignal?.includes('死亡') || analysisSignals.kdSignal?.includes('低檔') ? 'text-emerald-400' : 'text-slate-300'
                          }`}>
                            {analysisSignals.kdSignal || '中性交叉'}
                          </span>
                          <span className="text-[9px] text-slate-500 block mt-1 font-mono">K: {analysisSignals.kValue || '--'} | D: {analysisSignals.dValue || '--'}</span>
                        </div>

                        {/* MACD */}
                        <div className="bg-slate-950 p-3.5 rounded-xl border border-slate-800">
                          <span className="text-[10px] text-slate-500 font-bold block uppercase mb-1">動能交叉 (MACD)</span>
                          <span className={`text-xs font-bold block truncate ${
                            analysisSignals.macdSignal?.includes('黃金') || analysisSignals.macdSignal?.includes('多頭') ? 'text-rose-400' : analysisSignals.macdSignal?.includes('死亡') || analysisSignals.macdSignal?.includes('空頭') ? 'text-emerald-400' : 'text-slate-300'
                          }`}>
                            {analysisSignals.macdSignal}
                          </span>
                          <span className="text-[9px] text-slate-500 block mt-1">零軸交叉與柱狀體</span>
                        </div>

                        {/* OBV */}
                        <div className="bg-slate-950 p-3.5 rounded-xl border border-slate-800">
                          <span className="text-[10px] text-slate-500 font-bold block uppercase mb-1">量價能量潮 (OBV)</span>
                          <span className={`text-xs font-bold block truncate ${
                            analysisSignals.obvSignal?.includes('流入') || analysisSignals.obvSignal?.includes('多') ? 'text-rose-400' : analysisSignals.obvSignal?.includes('流出') || analysisSignals.obvSignal?.includes('空') ? 'text-emerald-400' : 'text-slate-300'
                          }`}>
                            {analysisSignals.obvSignal || '資金平穩'}
                          </span>
                          <span className="text-[9px] text-slate-500 block mt-1 font-mono">OBV值: {analysisSignals.obvValue || '--'}</span>
                        </div>

                        {/* VR */}
                        <div className="bg-slate-950 p-3.5 rounded-xl border border-slate-800">
                          <span className="text-[10px] text-slate-500 font-bold block uppercase mb-1">成交量比率 (VR)</span>
                          <span className={`text-xs font-bold block truncate ${
                            analysisSignals.vrSignal?.includes('超買') || analysisSignals.vrSignal?.includes('強') ? 'text-rose-400' : analysisSignals.vrSignal?.includes('超賣') || analysisSignals.vrSignal?.includes('低') ? 'text-emerald-400' : 'text-slate-300'
                          }`}>
                            {analysisSignals.vrSignal || '常態分布'}
                          </span>
                          <span className="text-[9px] text-slate-500 block mt-1 font-mono">VR值: {analysisSignals.vrValue || '--'}</span>
                        </div>

                      </div>
                    ) : (
                      <div className="h-28 flex items-center justify-center text-slate-600 text-xs">
                        載入指標訊號中...
                      </div>
                    )}
                  </div>

                  <div className="mt-5 pt-4 border-t border-slate-800 text-[10px] text-slate-500 leading-relaxed flex gap-1.5 items-start">
                    <Info className="w-3.5 h-3.5 text-slate-500 flex-shrink-0 mt-0.5" />
                    <span>提示：技術指標僅為歷史統計數據之運算結果，提供中短期波段力道強弱之參考。投資人應結合自身風險屬性及資產配置策略進行全面判斷。</span>
                  </div>
                </div>

                {/* Technical Analysis Education Box (5 cols) */}
                <div className="md:col-span-5 bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl flex flex-col justify-between">
                  <div>
                    <h3 className="text-xs font-black text-white uppercase tracking-wider flex items-center gap-1.5 mb-4">
                      <BookOpen className="w-4 h-4 text-blue-400" />
                      指標科普教室 (Indicator Education)
                    </h3>

                    <div className="space-y-3 font-sans text-xs text-slate-400">
                      <div>
                        <span className="text-slate-200 font-bold block">1. 均線系統 (SMA)</span>
                        <p className="text-[11px] leading-relaxed mt-0.5">MA20 月線代表近20天市場持股平均成本。價格站上月線代表走勢轉強，跌破則偏空。</p>
                      </div>
                      <div>
                        <span className="text-slate-200 font-bold block">2. 相對強弱指標 (RSI)</span>
                        <p className="text-[11px] leading-relaxed mt-0.5">數值在 0~100。RSI &gt; 70 通常代表過熱、超買；RSI &lt; 30 則代表超賣，藴含反彈契機。</p>
                      </div>
                      <div>
                        <span className="text-slate-200 font-bold block">3. 隨機指標 (KD)</span>
                        <p className="text-[11px] leading-relaxed mt-0.5">計算近期最高/低價，K在20以下黃金交叉D為買入訊號，K在80以上死亡交叉為賣出訊號。</p>
                      </div>
                      <div>
                        <span className="text-slate-200 font-bold block">4. MACD 動能指標</span>
                        <p className="text-[11px] leading-relaxed mt-0.5">DIF 快線與 DEM 慢線交叉。當柱狀體（Oscillator）由負轉正，代表多頭動能轉強。</p>
                      </div>
                      <div>
                        <span className="text-slate-200 font-bold block">5. OBV 能量潮指標</span>
                        <p className="text-[11px] leading-relaxed mt-0.5">累計成交量與股價漲跌之能量關係。股價上漲日成交量計為正，下跌計為負，判斷主力資金動向。</p>
                      </div>
                      <div>
                        <span className="text-slate-200 font-bold block">6. VR 容量比率指標</span>
                        <p className="text-[11px] leading-relaxed mt-0.5">以成交量比率探討價量關係。數值常態介於 80%~150%，高於 350% 警戒超買，低於 40% 警戒超賣。</p>
                      </div>
                    </div>
                  </div>
                </div>

              </div>

            </div>
          )}

        </div>

      </div>

    </motion.div>
  );
}
