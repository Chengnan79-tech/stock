/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { auth, db } from './firebase';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { 
  collection, query, where, onSnapshot, doc, setDoc, 
  addDoc, deleteDoc, writeBatch, getDocs 
} from 'firebase/firestore';
import { 
  TrendingUp, LogOut, Plus, RefreshCw, BarChart2, 
  BrainCircuit, Database, Landmark, User, ShieldCheck, Sparkles, AlertCircle, Star, Settings 
} from 'lucide-react';
import { AnimatePresence } from 'motion/react';

import Auth from './components/Auth';
import Dashboard from './components/Dashboard';
import PortfolioList from './components/PortfolioList';
import AddAssetModal from './components/AddAssetModal';
import AIAdvisor from './components/AIAdvisor';
import Watchlist from './components/Watchlist';
import SettingsModal from './components/SettingsModal';
import { Asset, Transaction, AssetType } from './types';

// Curated high fidelity onboarding assets for Sandbox Demo users
const INITIAL_DEMO_TRANSACTIONS = [
  { symbol: "2330.TW", name: "台積電 (TSMC)", type: 'buy', date: "2026-02-15", units: 1000, price: 680.0, fee: 150, note: "初次低檔加碼台股龍頭" },
  { symbol: "2330.TW", name: "台積電 (TSMC)", type: 'buy', date: "2026-05-10", units: 1000, price: 820.0, fee: 180, note: "定期定額加碼" },
  { symbol: "FUND_ALLIANZ_INCOME", name: "安聯收益成長基金-AMg穩定月配 (美元)", type: 'buy', date: "2026-01-20", units: 2500, price: 14.50, fee: 50, note: "配息型資產配置" },
  { symbol: "SPY", name: "SPDR S&P 500 ETF Trust", type: 'buy', date: "2026-03-05", units: 35, price: 440.0, fee: 15, note: "美股大盤指數核心配置" },
  { symbol: "FUND_NOMURA_TAIWAN", name: "野村優質基金 (台股基金)", type: 'buy', date: "2026-04-12", units: 1800, price: 42.50, fee: 60, note: "主動型台股基金" }
];

export default function App() {
  const [user, setUser] = useState<{ uid: string; email: string | null; isDemo: boolean } | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [activeTab, setActiveTab] = useState<'dashboard' | 'assets' | 'watchlist' | 'ai'>('dashboard');
  
  // App states
  const [assets, setAssets] = useState<Asset[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [updatingPrices, setUpdatingPrices] = useState(false);
  const [dbError, setDbError] = useState('');

  // Track Auth state changes
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      if (firebaseUser) {
        setUser({
          uid: firebaseUser.uid,
          email: firebaseUser.email,
          isDemo: firebaseUser.isAnonymous
        });
      } else {
        setUser(null);
      }
      setAuthChecked(true);
    });

    return () => unsubscribe();
  }, []);

  // Listen for user's assets and transactions in Firestore or fallback to localStorage if in local demo
  useEffect(() => {
    if (!user) {
      setAssets([]);
      setTransactions([]);
      return;
    }

    if (user.uid === 'local_demo_user') {
      // Local simulation persistence
      const savedAssets = localStorage.getItem('demo_assets');
      const savedTx = localStorage.getItem('demo_tx');
      if (savedAssets && savedTx) {
        setAssets(JSON.parse(savedAssets));
        setTransactions(JSON.parse(savedTx));
      } else {
        // Build onboarding assets for local demo user
        initializeDemoPortfolioLocal();
      }
      return;
    }

    // Real firestore query listeners
    const assetsQuery = query(collection(db, 'assets'), where('userId', '==', user.uid));
    const txQuery = query(collection(db, 'transactions'), where('userId', '==', user.uid));

    const unsubAssets = onSnapshot(assetsQuery, (snap) => {
      const loadedAssets: Asset[] = [];
      snap.forEach((docSnap) => {
        loadedAssets.push({ id: docSnap.id, ...docSnap.data() } as Asset);
      });
      setAssets(loadedAssets);
      
      // Auto pre-populate initial items for newly created real user if they have 0 assets
      if (loadedAssets.length === 0 && snap.metadata.fromCache === false) {
        initializeDemoPortfolioFirestore(user.uid);
      }
    }, (err) => {
      console.warn("Firestore assets listener failed:", err);
      setDbError("資料庫連接受限，已改用本地備用儲存庫。");
      fallbackToLocalStorage();
    });

    const unsubTx = onSnapshot(txQuery, (snap) => {
      const loadedTx: Transaction[] = [];
      snap.forEach((docSnap) => {
        loadedTx.push({ id: docSnap.id, ...docSnap.data() } as Transaction);
      });
      setTransactions(loadedTx);
    }, (err) => {
      console.warn("Firestore transactions listener failed:", err);
    });

    return () => {
      unsubAssets();
      unsubTx();
    };
  }, [user]);

  // Load fallback local mock in case firestore triggers error
  const fallbackToLocalStorage = () => {
    const savedAssets = localStorage.getItem('fallback_assets');
    const savedTx = localStorage.getItem('fallback_tx');
    if (savedAssets && savedTx) {
      setAssets(JSON.parse(savedAssets));
      setTransactions(JSON.parse(savedTx));
    } else {
      const defaultAssets: Asset[] = [];
      setAssets(defaultAssets);
    }
  };

  const handleAuthSuccess = (userId: string, isDemo: boolean) => {
    setUser({
      uid: userId,
      email: isDemo ? 'Guest Account' : auth.currentUser?.email || '',
      isDemo
    });
  };

  const handleLogout = async () => {
    if (user && user.uid === 'local_demo_user') {
      setUser(null);
    } else {
      await signOut(auth);
    }
    setActiveTab('dashboard');
  };

  // Pre-populate demo transactions for beautiful showcase instantly
  const initializeDemoPortfolioLocal = () => {
    const txList: Transaction[] = INITIAL_DEMO_TRANSACTIONS.map((t, idx) => ({
      id: `demo_tx_${idx}`,
      userId: 'local_demo_user',
      assetId: `demo_asset_${t.symbol}`,
      symbol: t.symbol,
      name: t.name,
      type: t.type as 'buy' | 'sell',
      date: t.date,
      units: t.units,
      price: t.price,
      fee: t.fee,
      note: t.note
    }));

    const assetList: Asset[] = [
      { id: "demo_asset_2330.TW", userId: 'local_demo_user', symbol: "2330.TW", name: "台積電 (TSMC)", type: "stock", currency: "TWD", totalUnits: 2000, avgCost: 750.0, currentPrice: 835.0, lastUpdated: new Date().toISOString(), sector: "Technology", riskLevel: "High" },
      { id: "demo_asset_FUND_ALLIANZ_INCOME", userId: 'local_demo_user', symbol: "FUND_ALLIANZ_INCOME", name: "安聯收益成長基金-AMg穩定月配 (美元)", type: "offshore_fund", currency: "USD", totalUnits: 2500, avgCost: 14.50, currentPrice: 15.20, lastUpdated: new Date().toISOString(), sector: "Multi-Asset Income", riskLevel: "Medium" },
      { id: "demo_asset_SPY", userId: 'local_demo_user', symbol: "SPY", name: "SPDR S&P 500 ETF Trust", type: "etf", currency: "USD", totalUnits: 35, avgCost: 440.0, currentPrice: 478.50, lastUpdated: new Date().toISOString(), sector: "US Broad Market", riskLevel: "Medium" },
      { id: "demo_asset_FUND_NOMURA_TAIWAN", userId: 'local_demo_user', symbol: "FUND_NOMURA_TAIWAN", name: "野村優質基金 (台股基金)", type: "taiwan_fund", currency: "TWD", totalUnits: 1800, avgCost: 42.50, currentPrice: 48.20, lastUpdated: new Date().toISOString(), sector: "Taiwan Equities", riskLevel: "High" }
    ];

    localStorage.setItem('demo_assets', JSON.stringify(assetList));
    localStorage.setItem('demo_tx', JSON.stringify(txList));
    setAssets(assetList);
    setTransactions(txList);
  };

  const initializeDemoPortfolioFirestore = async (userId: string) => {
    try {
      const batch = writeBatch(db);
      
      const assetConfigs = [
        { id: `asset_2330.TW_${userId}`, symbol: "2330.TW", name: "台積電 (TSMC)", type: "stock", currency: "TWD", totalUnits: 2000, avgCost: 750.0, currentPrice: 835.0, sector: "Technology", riskLevel: "High" },
        { id: `asset_FUND_ALLIANZ_INCOME_${userId}`, symbol: "FUND_ALLIANZ_INCOME", name: "安聯收益成長基金-AMg穩定月配 (美元)", type: "offshore_fund", currency: "USD", totalUnits: 2500, avgCost: 14.50, currentPrice: 15.20, sector: "Multi-Asset Income", riskLevel: "Medium" },
        { id: `asset_SPY_${userId}`, symbol: "SPY", name: "SPDR S&P 500 ETF Trust", type: "etf", currency: "USD", totalUnits: 35, avgCost: 440.0, currentPrice: 478.50, sector: "US Broad Market", riskLevel: "Medium" },
        { id: `asset_FUND_NOMURA_TAIWAN_${userId}`, symbol: "FUND_NOMURA_TAIWAN", name: "野村優質基金 (台股基金)", type: "taiwan_fund", currency: "TWD", totalUnits: 1800, avgCost: 42.50, currentPrice: 48.20, sector: "Taiwan Equities", riskLevel: "High" }
      ];

      assetConfigs.forEach((ac) => {
        const docRef = doc(db, 'assets', ac.id);
        batch.set(docRef, {
          userId,
          symbol: ac.symbol,
          name: ac.name,
          type: ac.type,
          currency: ac.currency,
          totalUnits: ac.totalUnits,
          avgCost: ac.avgCost,
          currentPrice: ac.currentPrice,
          lastUpdated: new Date().toISOString(),
          sector: ac.sector,
          riskLevel: ac.riskLevel
        });
      });

      INITIAL_DEMO_TRANSACTIONS.forEach((t, idx) => {
        const txDocRef = doc(collection(db, 'transactions'));
        batch.set(txDocRef, {
          userId,
          assetId: `asset_${t.symbol}_${userId}`,
          symbol: t.symbol,
          name: t.name,
          type: t.type,
          date: t.date,
          units: t.units,
          price: t.price,
          fee: t.fee,
          note: t.note
        });
      });

      await batch.commit();
    } catch (e) {
      console.warn("Could not pre-populate Firestore demo portfolio:", e);
    }
  };

  // Record a transaction buy or sell
  const handleSaveTransaction = async (data: {
    symbol: string;
    name: string;
    type: AssetType;
    currency: string;
    units: number;
    price: number;
    date: string;
    fee: number;
    note: string;
  }) => {
    setShowAddModal(false);

    if (!user) return;

    const isBuy = data.units > 0;
    const absUnits = Math.abs(data.units);

    if (user.uid === 'local_demo_user') {
      // Manage locally
      const assetId = `demo_asset_${data.symbol}`;
      const existingAssetIndex = assets.findIndex(a => a.symbol === data.symbol);
      
      let updatedAssets = [...assets];
      let currentPrice = data.price; // fallback default
      
      // Try to read current price if we have it in suggestions
      try {
        const priceRes = await fetch(`/api/market/price?symbol=${encodeURIComponent(data.symbol)}&name=${encodeURIComponent(data.name)}`);
        if (priceRes.ok) {
          const pData = await priceRes.json();
          currentPrice = pData.price || data.price;
        }
      } catch (e) {
        console.warn(e);
      }

      if (existingAssetIndex !== -1) {
        const asset = assets[existingAssetIndex];
        const newUnits = asset.totalUnits + data.units;
        let newAvgCost = asset.avgCost;

        if (newUnits > 0) {
          if (isBuy) {
            // Re-calculate weighted average cost for buys
            const totalCost = (asset.totalUnits * asset.avgCost) + (absUnits * data.price) + data.fee;
            newAvgCost = Number((totalCost / newUnits).toFixed(4));
          }
          updatedAssets[existingAssetIndex] = {
            ...asset,
            totalUnits: newUnits,
            avgCost: newAvgCost,
            currentPrice,
            lastUpdated: new Date().toISOString()
          };
        } else {
          // If selling whole position, remove asset
          updatedAssets = updatedAssets.filter(a => a.symbol !== data.symbol);
        }
      } else {
        // Create new asset
        if (isBuy) {
          updatedAssets.push({
            id: assetId,
            userId: 'local_demo_user',
            symbol: data.symbol,
            name: data.name,
            type: data.type,
            currency: data.currency,
            totalUnits: absUnits,
            avgCost: Number(((absUnits * data.price + data.fee) / absUnits).toFixed(4)),
            currentPrice,
            lastUpdated: new Date().toISOString(),
            riskLevel: data.type.includes('fund') || data.type === 'stock' ? 'High' : 'Medium'
          });
        }
      }

      const newTx: Transaction = {
        id: `local_tx_${Date.now()}`,
        userId: 'local_demo_user',
        assetId,
        symbol: data.symbol,
        name: data.name,
        type: isBuy ? 'buy' : 'sell',
        date: data.date,
        units: data.units,
        price: data.price,
        fee: data.fee,
        note: data.note
      };

      const updatedTx = [...transactions, newTx];
      setAssets(updatedAssets);
      setTransactions(updatedTx);
      localStorage.setItem('demo_assets', JSON.stringify(updatedAssets));
      localStorage.setItem('demo_tx', JSON.stringify(updatedTx));
      return;
    }

    // Save to Firestore
    try {
      const assetId = `asset_${data.symbol}_${user.uid}`;
      const existingAsset = assets.find(a => a.symbol === data.symbol);
      
      let currentPrice = data.price;
      try {
        const priceRes = await fetch(`/api/market/price?symbol=${encodeURIComponent(data.symbol)}&name=${encodeURIComponent(data.name)}`);
        if (priceRes.ok) {
          const pData = await priceRes.json();
          currentPrice = pData.price || data.price;
        }
      } catch (e) {
        console.warn(e);
      }

      if (existingAsset) {
        const newUnits = existingAsset.totalUnits + data.units;
        let newAvgCost = existingAsset.avgCost;

        if (newUnits > 0) {
          if (isBuy) {
            const totalCost = (existingAsset.totalUnits * existingAsset.avgCost) + (absUnits * data.price) + data.fee;
            newAvgCost = Number((totalCost / newUnits).toFixed(4));
          }
          await setDoc(doc(db, 'assets', existingAsset.id), {
            totalUnits: newUnits,
            avgCost: newAvgCost,
            currentPrice,
            lastUpdated: new Date().toISOString()
          }, { merge: true });
        } else {
          // sold completely
          await deleteDoc(doc(db, 'assets', existingAsset.id));
        }
      } else {
        if (isBuy) {
          await setDoc(doc(db, 'assets', assetId), {
            userId: user.uid,
            symbol: data.symbol,
            name: data.name,
            type: data.type,
            currency: data.currency,
            totalUnits: absUnits,
            avgCost: Number(((absUnits * data.price + data.fee) / absUnits).toFixed(4)),
            currentPrice,
            lastUpdated: new Date().toISOString(),
            riskLevel: data.type.includes('fund') || data.type === 'stock' ? 'High' : 'Medium'
          });
        }
      }

      await addDoc(collection(db, 'transactions'), {
        userId: user.uid,
        assetId,
        symbol: data.symbol,
        name: data.name,
        type: isBuy ? 'buy' : 'sell',
        date: data.date,
        units: data.units,
        price: data.price,
        fee: data.fee,
        note: data.note
      });

    } catch (e) {
      console.error("Firestore transaction logging failed:", e);
    }
  };

  // Delete Asset
  const handleDeleteAsset = async (assetId: string) => {
    if (!user) return;

    if (user.uid === 'local_demo_user') {
      const assetToRemove = assets.find(a => a.id === assetId);
      if (!assetToRemove) return;

      const updatedAssets = assets.filter(a => a.id !== assetId);
      const updatedTx = transactions.filter(t => t.symbol !== assetToRemove.symbol);
      
      setAssets(updatedAssets);
      setTransactions(updatedTx);
      localStorage.setItem('demo_assets', JSON.stringify(updatedAssets));
      localStorage.setItem('demo_tx', JSON.stringify(updatedTx));
      return;
    }

    try {
      const assetToRemove = assets.find(a => a.id === assetId);
      if (!assetToRemove) return;

      await deleteDoc(doc(db, 'assets', assetId));

      // delete related tx
      const txSnap = await getDocs(query(collection(db, 'transactions'), where('symbol', '==', assetToRemove.symbol), where('userId', '==', user.uid)));
      const batch = writeBatch(db);
      txSnap.forEach((docSnap) => {
        batch.delete(docSnap.ref);
      });
      await batch.commit();

    } catch (e) {
      console.error(e);
    }
  };

  // Delete single transaction
  const handleDeleteTransaction = async (txId: string) => {
    if (!user) return;

    const txToDel = transactions.find(t => t.id === txId);
    if (!txToDel) return;

    if (user.uid === 'local_demo_user') {
      const updatedTx = transactions.filter(t => t.id !== txId);
      
      // Re-evaluate parent asset holdings
      let updatedAssets = [...assets];
      const parentAssetIndex = assets.findIndex(a => a.symbol === txToDel.symbol);
      
      if (parentAssetIndex !== -1) {
        const asset = assets[parentAssetIndex];
        const newUnits = asset.totalUnits - txToDel.units; // reverse tx units
        
        if (newUnits <= 0) {
          updatedAssets = updatedAssets.filter(a => a.symbol !== txToDel.symbol);
        } else {
          // Re-estimate weighted avg cost based on remaining buy txs
          const siblingBuys = updatedTx.filter(t => t.symbol === txToDel.symbol && t.type === 'buy');
          let totalCost = 0;
          let totalUnits = 0;
          siblingBuys.forEach(tx => {
            totalCost += (tx.units * tx.price) + tx.fee;
            totalUnits += tx.units;
          });
          
          updatedAssets[parentAssetIndex] = {
            ...asset,
            totalUnits: newUnits,
            avgCost: totalUnits > 0 ? Number((totalCost / totalUnits).toFixed(4)) : asset.avgCost
          };
        }
      }

      setAssets(updatedAssets);
      setTransactions(updatedTx);
      localStorage.setItem('demo_assets', JSON.stringify(updatedAssets));
      localStorage.setItem('demo_tx', JSON.stringify(updatedTx));
      return;
    }

    try {
      // Real database delete & re-evaluate
      await deleteDoc(doc(db, 'transactions', txId));
      
      const parentAsset = assets.find(a => a.symbol === txToDel.symbol);
      if (parentAsset) {
        const newUnits = parentAsset.totalUnits - txToDel.units;
        if (newUnits <= 0) {
          await deleteDoc(doc(db, 'assets', parentAsset.id));
        } else {
          // fetch all siblings to adjust avg cost
          const siblingSnap = await getDocs(query(collection(db, 'transactions'), where('symbol', '==', txToDel.symbol), where('userId', '==', user.uid)));
          let totalCost = 0;
          let totalUnits = 0;
          
          siblingSnap.forEach((docSnap) => {
            const data = docSnap.data();
            if (docSnap.id !== txId && data.type === 'buy') {
              totalCost += (data.units * data.price) + data.fee;
              totalUnits += data.units;
            }
          });

          await setDoc(doc(db, 'assets', parentAsset.id), {
            totalUnits: newUnits,
            avgCost: totalUnits > 0 ? Number((totalCost / totalUnits).toFixed(4)) : parentAsset.avgCost
          }, { merge: true });
        }
      }
    } catch (e) {
      console.error(e);
    }
  };

  // Multi-Fetch to Auto Update NAV prices of all symbols on server
  const handleUpdateAllPrices = async () => {
    if (assets.length === 0 || updatingPrices) return;
    setUpdatingPrices(true);

    try {
      const updatedList = [...assets];
      for (let i = 0; i < updatedList.length; i++) {
        const asset = updatedList[i];
        const res = await fetch(`/api/market/price?symbol=${encodeURIComponent(asset.symbol)}&name=${encodeURIComponent(asset.name)}`);
        if (res.ok) {
          const data = await res.json();
          if (data && data.price) {
            asset.currentPrice = data.price;
            asset.lastUpdated = data.lastUpdated;
            
            // Sync to firestore or local storage
            if (user && user.uid !== 'local_demo_user') {
              await setDoc(doc(db, 'assets', asset.id), {
                currentPrice: data.price,
                lastUpdated: data.lastUpdated
              }, { merge: true });
            }
          }
        }
      }

      setAssets(updatedList);
      if (user && user.uid === 'local_demo_user') {
        localStorage.setItem('demo_assets', JSON.stringify(updatedList));
      }
    } catch (err) {
      console.error("Batch update NAV failed:", err);
    } finally {
      setUpdatingPrices(false);
    }
  };

  if (!authChecked) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center gap-3 font-sans">
        <div className="w-10 h-10 border-3 border-emerald-500/20 border-t-emerald-400 rounded-full animate-spin" />
        <span className="text-xs text-slate-500 font-semibold uppercase tracking-widest animate-pulse">安全加密傳輸載入中...</span>
      </div>
    );
  }

  if (!user) {
    return <Auth onAuthSuccess={handleAuthSuccess} />;
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans relative overflow-x-hidden">
      
      {/* Decorative glows */}
      <div className="absolute top-0 right-1/4 w-[500px] h-[500px] rounded-full bg-blue-500/5 blur-[120px] pointer-events-none" />
      <div className="absolute bottom-1/4 left-1/4 w-[500px] h-[500px] rounded-full bg-emerald-500/5 blur-[120px] pointer-events-none" />

      {/* Main Header Rails */}
      <header className="border-b border-slate-800 bg-slate-900/50 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          
          {/* Logo Title */}
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 bg-gradient-to-tr from-blue-600 to-emerald-500 rounded-xl flex items-center justify-center shadow shadow-emerald-500/10">
              <TrendingUp className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-sm font-black tracking-tight text-white uppercase">Fund Portfolio</h1>
              <p className="text-[9px] text-emerald-400 font-bold uppercase tracking-wider mt-0.2 flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-emerald-400" />
                <span>AI Powered Platform</span>
              </p>
            </div>
          </div>

          {/* Navigation Tab Links */}
          <nav className="hidden md:flex items-center bg-slate-950 p-1 rounded-xl border border-slate-800">
            {[
              { id: 'dashboard', label: '總體持倉概覽', icon: BarChart2 },
              { id: 'assets', label: '基金/股票持倉清單', icon: Landmark },
              { id: 'watchlist', label: '自訂觀察清單', icon: Star },
              { id: 'ai', label: 'Gemini AI 診斷', icon: BrainCircuit }
            ].map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as any)}
                  className={`px-4 py-2 text-xs font-bold rounded-lg transition-all flex items-center gap-2 cursor-pointer ${
                    activeTab === tab.id
                      ? 'bg-slate-900 text-white shadow border border-slate-800'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Profile Controls */}
          <div className="flex items-center gap-3">
            <div className="hidden sm:flex flex-col text-right">
              <div className="text-xs font-bold text-slate-300 flex items-center gap-1 justify-end">
                <User className="w-3 h-3 text-slate-500" />
                <span className="truncate max-w-[120px]">{user.email}</span>
              </div>
              {user.isDemo && (
                <span className="text-[8px] font-black text-amber-400 uppercase tracking-wider">體驗帳號 Sandbox</span>
              )}
            </div>

            {/* Manual ADD Action button */}
            <button
              onClick={() => setShowAddModal(true)}
              className="bg-gradient-to-r from-blue-600 to-emerald-500 hover:from-blue-500 hover:to-emerald-400 text-white font-bold text-xs py-2 px-3.5 rounded-xl shadow-md shadow-emerald-500/5 hover:shadow-emerald-500/10 transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>記帳/買賣</span>
            </button>

            {/* Settings button */}
            <button
              onClick={() => setShowSettingsModal(true)}
              className="p-2 border border-slate-800 hover:border-slate-700 hover:bg-slate-850 rounded-xl text-slate-400 hover:text-white transition-all cursor-pointer"
              title="系統設定與資料維護"
            >
              <Settings className="w-4 h-4" />
            </button>

            {/* Logout button */}
            <button
              onClick={handleLogout}
              className="p-2 border border-slate-800 hover:border-slate-700 hover:bg-slate-850 rounded-xl text-slate-400 hover:text-white transition-all cursor-pointer"
              title="登出帳號"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>

        </div>
      </header>

      {/* Database alerts */}
      {dbError && (
        <div className="bg-amber-500/10 border-b border-amber-500/20 text-amber-300 py-2.5 px-4 text-center text-xs flex items-center justify-center gap-2 z-20">
          <AlertCircle className="w-4 h-4 text-amber-400" />
          <span>{dbError}</span>
        </div>
      )}

      {/* Main Container Stage */}
      <main className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full z-10 space-y-6">
        
        {/* Mobile Navigation Tab Bar (Visible on mobile only) */}
        <div className="flex md:hidden bg-slate-900 border border-slate-800 rounded-2xl p-1.5 justify-between">
          {[
            { id: 'dashboard', label: '概覽', icon: BarChart2 },
            { id: 'assets', label: '持倉', icon: Landmark },
            { id: 'watchlist', label: '觀察', icon: Star },
            { id: 'ai', label: 'AI診斷', icon: BrainCircuit }
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`flex-1 py-2 text-xs font-bold rounded-xl transition-all flex flex-col items-center gap-1 cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-slate-950 text-white border border-slate-800'
                    : 'text-slate-400 hover:text-slate-300'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* View Switches */}
        {activeTab === 'dashboard' && <Dashboard assets={assets} transactions={transactions} />}
        
        {activeTab === 'assets' && (
          <PortfolioList 
            assets={assets} 
            transactions={transactions} 
            onDeleteAsset={handleDeleteAsset} 
            onDeleteTransaction={handleDeleteTransaction}
            onUpdatePrices={handleUpdateAllPrices}
            updatingPrices={updatingPrices}
          />
        )}

        {activeTab === 'watchlist' && <Watchlist user={user} />}
        
        {activeTab === 'ai' && <AIAdvisor assets={assets} transactions={transactions} />}

      </main>

      {/* Add asset/transaction popup */}
      {showAddModal && (
        <AddAssetModal 
          onClose={() => setShowAddModal(false)} 
          onSave={handleSaveTransaction} 
        />
      )}

      {/* Settings & Data Maintenance Modal */}
      <AnimatePresence>
        {showSettingsModal && (
          <SettingsModal 
            onClose={() => setShowSettingsModal(false)} 
            assets={assets}
            transactions={transactions}
            user={user}
            setAssets={setAssets}
            setTransactions={setTransactions}
          />
        )}
      </AnimatePresence>

      {/* Clean Footer */}
      <footer className="border-t border-slate-900 bg-slate-950/40 text-slate-600 text-[10px] py-6 text-center tracking-widest uppercase">
        <span>Fund Portfolio &copy; {new Date().getFullYear()} • Secure Real-time AI Analysis Suite</span>
      </footer>

    </div>
  );
}
