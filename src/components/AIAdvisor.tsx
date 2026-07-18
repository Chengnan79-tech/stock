/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { 
  Sparkles, ShieldAlert, TrendingUp, RefreshCw, Send, 
  MessageSquare, User, BrainCircuit, ArrowUpRight, ArrowDownRight, Info, CheckCircle2 
} from 'lucide-react';
import { Asset, Transaction, AIAnalysisReport } from '../types';

interface AIAdvisorProps {
  assets: Asset[];
  transactions: Transaction[];
}

export default function AIAdvisor({ assets, transactions }: AIAdvisorProps) {
  const [report, setReport] = useState<any | null>(null);
  const [loading, setLoading] = useState(false);
  
  // Interactive Chat State
  const [chatMessages, setChatMessages] = useState<{ role: 'user' | 'ai'; content: string }[]>([
    { role: 'ai', content: '您好！我是您的智慧資產顧問。我已載入您當前的基金與投資組合配置，您可以詢問我任何關於「風險分散建議」、「市場趨勢剖析」或「如何進行配置調整」的問題！' }
  ]);
  const [inputMessage, setInputMessage] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const fetchAnalysisReport = async (force: boolean = false) => {
    if (assets.length === 0) return;
    setLoading(true);
    try {
      const res = await fetch('/api/ai/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assets, transactions })
      });
      if (res.ok) {
        const data = await res.json();
        setReport(data);
      }
    } catch (err) {
      console.error("AI report fetch failed:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAnalysisReport();
  }, [assets.length]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages, chatLoading]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputMessage.trim() || chatLoading) return;

    const userMsg = inputMessage.trim();
    setChatMessages(prev => [...prev, { role: 'user', content: userMsg }]);
    setInputMessage('');
    setChatLoading(true);

    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: chatMessages.concat({ role: 'user', content: userMsg }).map(m => ({
            role: m.role === 'user' ? 'user' : 'model',
            content: m.content
          })),
          assets
        })
      });

      if (res.ok) {
        const data = await res.json();
        setChatMessages(prev => [...prev, { role: 'ai', content: data.content }]);
      } else {
        setChatMessages(prev => [...prev, { role: 'ai', content: '抱歉，智慧顧問連線中斷，請稍後再試。' }]);
      }
    } catch (err) {
      console.error(err);
      setChatMessages(prev => [...prev, { role: 'ai', content: '抱歉，發生連線錯誤，無法完成分析。' }]);
    } finally {
      setChatLoading(false);
    }
  };

  // Get Risk Score styling
  const getRiskColor = (score: number) => {
    if (score < 40) return { bg: 'bg-emerald-500/10', border: 'border-emerald-500/30', text: 'text-emerald-400', badge: '保守防禦型' };
    if (score < 75) return { bg: 'bg-amber-500/10', border: 'border-amber-500/30', text: 'text-amber-400', badge: '穩健成長型' };
    return { bg: 'bg-rose-500/10', border: 'border-rose-500/30', text: 'text-rose-400', badge: '積極擴張型' };
  };

  const riskStyle = report ? getRiskColor(report.riskAnalysis.score) : { bg: 'bg-slate-800', border: 'border-slate-700', text: 'text-slate-400', badge: '未分析' };

  return (
    <motion.div 
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: "easeOut" }}
      className="grid grid-cols-1 lg:grid-cols-3 gap-6"
    >
      
      {/* LEFT 2 COLS: Automated AI Reports & Rebalancing visualizer */}
      <div className="lg:col-span-2 space-y-6">
        
        {/* Report Controls */}
        <div className="bg-slate-900 border border-slate-800/80 rounded-2xl p-6 relative overflow-hidden shadow-xl">
          <div className="absolute top-0 right-0 w-64 h-64 bg-emerald-500/5 rounded-full blur-[80px] pointer-events-none" />
          <div className="absolute bottom-0 left-0 w-64 h-64 bg-blue-500/5 rounded-full blur-[80px] pointer-events-none" />

          <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4 relative z-10">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-blue-600 to-emerald-500 flex items-center justify-center shadow-md shadow-emerald-500/10">
                <Sparkles className="w-5 h-5 text-white" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                  Gemini AI 自動化診斷報表
                </h2>
                <p className="text-slate-400 text-xs mt-0.5">基於您的即時持倉淨值進行全方位風險控制與配置優化分析</p>
              </div>
            </div>

            <button
              onClick={() => fetchAnalysisReport(true)}
              disabled={loading || assets.length === 0}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 hover:text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-all self-start sm:self-center disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>重新生成診斷</span>
            </button>
          </div>

          {/* Empty State */}
          {assets.length === 0 && (
            <div className="py-12 text-center text-slate-500 relative z-10 flex flex-col items-center">
              <BrainCircuit className="w-12 h-12 text-slate-700 mb-3 animate-pulse" />
              <p className="text-sm font-semibold text-slate-400">目前投資組合無資產</p>
              <p className="text-xs text-slate-500 mt-1 max-w-xs">請先新增一筆以上的基金或股票持倉，系統才能由 AI 產生深度診斷報告。</p>
            </div>
          )}

          {/* Loading State */}
          {loading && assets.length > 0 && (
            <div className="py-20 text-center relative z-10 flex flex-col items-center justify-center gap-4">
              <div className="w-12 h-12 border-4 border-emerald-500/20 border-t-emerald-400 rounded-full animate-spin" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-slate-300">智慧顧問正在分析您的投資組合...</p>
                <p className="text-xs text-slate-500">串接市場即時淨值，並評估資產配置比例微調與避險建議</p>
              </div>
            </div>
          )}

          {/* Report Display */}
          {report && !loading && assets.length > 0 && (
            <div className="mt-6 space-y-6 relative z-10 animate-in fade-in duration-300">
              
              {/* Executive Summary */}
              <div className="bg-slate-950/40 border border-slate-800 p-4.5 rounded-xl space-y-2">
                <div className="flex items-center gap-2 text-emerald-400 font-bold text-xs uppercase tracking-wider">
                  <Info className="w-4 h-4" /> 持倉綜合健康診斷
                </div>
                <p className="text-slate-300 text-xs leading-relaxed">
                  {report.summary}
                </p>
              </div>

              {/* Grid 2 Columns: Risk Control & Market Trends */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                
                {/* Panel 1: Risk Control */}
                <div className={`border rounded-xl p-5 space-y-4 ${riskStyle.bg} ${riskStyle.border}`}>
                  <div className="flex justify-between items-center">
                    <h3 className="text-xs font-bold text-slate-300 flex items-center gap-2">
                      <ShieldAlert className="w-4 h-4 text-rose-400" />
                      風險控制建議
                    </h3>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${riskStyle.text} ${riskStyle.border}`}>
                      {riskStyle.badge}
                    </span>
                  </div>

                  <div className="flex items-baseline gap-1.5">
                    <span className={`text-3xl font-extrabold font-mono ${riskStyle.text}`}>{report.riskAnalysis.score}</span>
                    <span className="text-xs text-slate-500">/ 100 風險值</span>
                  </div>

                  <p className="text-slate-400 text-xs leading-relaxed">
                    {report.riskAnalysis.assessment}
                  </p>

                  <div className="border-t border-slate-800/80 pt-3 space-y-2">
                    <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">關鍵風險因子:</div>
                    <ul className="space-y-1.5 text-xs text-slate-300 pl-1.5">
                      {report.riskAnalysis.points.map((pt: string, idx: number) => (
                        <li key={idx} className="flex items-start gap-2 leading-relaxed">
                          <span className="text-rose-500 font-mono mt-0.5">•</span>
                          <span>{pt}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* Panel 2: Market Trends */}
                <div className="bg-slate-950/20 border border-slate-800/80 rounded-xl p-5 space-y-4">
                  <div className="flex justify-between items-center">
                    <h3 className="text-xs font-bold text-slate-300 flex items-center gap-2">
                      <TrendingUp className="w-4 h-4 text-emerald-400" />
                      即時市場趨勢簡析
                    </h3>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border flex items-center gap-1 ${
                      report.marketTrends.outlook === 'bullish' ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400' :
                      report.marketTrends.outlook === 'bearish' ? 'bg-rose-500/10 border-rose-500/30 text-rose-400' :
                      'bg-amber-500/10 border-amber-500/30 text-amber-400'
                    }`}>
                      {report.marketTrends.outlook === 'bullish' ? <ArrowUpRight className="w-3 h-3" /> :
                       report.marketTrends.outlook === 'bearish' ? <ArrowDownRight className="w-3 h-3" /> : null}
                      {report.marketTrends.outlook === 'bullish' ? '看多牛市' :
                       report.marketTrends.outlook === 'bearish' ? '趨於保守' : '高檔震盪'}
                    </span>
                  </div>

                  <p className="text-slate-400 text-xs leading-relaxed">
                    {report.marketTrends.analysis}
                  </p>

                  <div className="border-t border-slate-800/80 pt-3 space-y-2">
                    <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">板塊輪動配置機遇:</div>
                    <ul className="space-y-1.5 text-xs text-slate-300 pl-1.5">
                      {report.marketTrends.opportunities.map((opp: string, idx: number) => (
                        <li key={idx} className="flex items-start gap-2 leading-relaxed">
                          <span className="text-emerald-500 font-mono mt-0.5">•</span>
                          <span>{opp}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

              </div>

              {/* Asset Allocation Tuning & Recommended rebalance action plan */}
              <div className="bg-slate-950/40 border border-slate-800/80 rounded-xl p-5 space-y-5">
                <h3 className="text-xs font-bold text-slate-300 flex items-center gap-2">
                  <BrainCircuit className="w-4 h-4 text-blue-400" />
                  資產配置比例微調建議 (Rebalancing)
                </h3>

                {/* Comparative Allocation Bar Visualizer */}
                <div className="space-y-4">
                  <div>
                    <div className="flex justify-between items-center text-[10px] font-bold text-slate-500 mb-2">
                      <span>當前實際持倉權重分布</span>
                      <span>100%</span>
                    </div>
                    <div className="h-4 w-full rounded-full overflow-hidden flex bg-slate-800">
                      {report.allocationTuning.currentDistribution.map((dist: any, idx: number) => {
                        const colors = ['bg-blue-500', 'bg-emerald-500', 'bg-purple-500', 'bg-amber-500'];
                        return (
                          <div 
                            key={idx} 
                            style={{ width: `${dist.percentage}%` }}
                            className={`${colors[idx % colors.length]} relative group transition-all duration-300 hover:opacity-90`}
                            title={`${dist.category}: ${dist.percentage}%`}
                          >
                            {dist.percentage > 10 && (
                              <span className="absolute inset-0 flex items-center justify-center text-[9px] font-black text-white truncate px-1">
                                {dist.percentage}%
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between items-center text-[10px] font-bold text-slate-500 mb-2">
                      <span>AI 推薦再平衡優化權重</span>
                      <span>100%</span>
                    </div>
                    <div className="h-4 w-full rounded-full overflow-hidden flex bg-slate-800">
                      {report.allocationTuning.recommendedDistribution.map((dist: any, idx: number) => {
                        const colors = ['bg-blue-500', 'bg-emerald-500', 'bg-purple-500', 'bg-amber-500'];
                        return (
                          <div 
                            key={idx} 
                            style={{ width: `${dist.percentage}%` }}
                            className={`${colors[idx % colors.length]} relative group transition-all duration-300 hover:opacity-90`}
                            title={`${dist.category}: ${dist.percentage}%`}
                          >
                            {dist.percentage > 10 && (
                              <span className="absolute inset-0 flex items-center justify-center text-[9px] font-black text-white truncate px-1">
                                {dist.percentage}%
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Legend */}
                  <div className="flex flex-wrap gap-4 pt-1">
                    {report.allocationTuning.recommendedDistribution.map((dist: any, idx: number) => {
                      const colors = ['bg-blue-500', 'bg-emerald-500', 'bg-purple-500', 'bg-amber-500'];
                      return (
                        <div key={idx} className="flex items-center gap-1.5 text-xs">
                          <span className={`w-2.5 h-2.5 rounded-sm ${colors[idx % colors.length]}`} />
                          <span className="text-slate-400 font-medium">{dist.category}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Specific rebalancing actions */}
                <div className="border-t border-slate-800/80 pt-4 space-y-3">
                  <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">推薦調配行動方針 (Action Plan):</div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {report.allocationTuning.actionPlan.map((action: string, idx: number) => (
                      <div key={idx} className="flex gap-2.5 bg-slate-900/50 p-3 rounded-lg border border-slate-800 text-xs text-slate-300 leading-relaxed">
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
                        <span>{action}</span>
                      </div>
                    ))}
                  </div>
                </div>

              </div>

            </div>
          )}
        </div>
      </div>

      {/* RIGHT 1 COL: Live Portfolio Advisor Chat Console */}
      <div className="lg:col-span-1 bg-slate-900 border border-slate-800 rounded-2xl flex flex-col h-[650px] relative overflow-hidden shadow-xl">
        <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-blue-600 via-emerald-500 to-purple-600" />
        
        {/* Chat Header */}
        <div className="p-4 border-b border-slate-800/80 bg-slate-950/20 flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-emerald-500/10 flex items-center justify-center border border-emerald-500/20">
            <MessageSquare className="w-4 h-4 text-emerald-400 animate-bounce" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-1">
              智慧理財助理
            </h3>
            <p className="text-[10px] text-slate-500">24h 基金配置對答 &amp; 回撤防護策略</p>
          </div>
        </div>

        {/* Chat History Messages */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-950/20">
          {chatMessages.map((msg, index) => (
            <div 
              key={index} 
              className={`flex items-start gap-2.5 ${msg.role === 'user' ? 'justify-end' : ''}`}
            >
              {msg.role === 'ai' && (
                <div className="w-7 h-7 rounded-lg bg-gradient-to-tr from-blue-600 to-emerald-500 flex items-center justify-center flex-shrink-0 text-[10px] font-bold text-white shadow">
                  AI
                </div>
              )}
              <div 
                className={`max-w-[80%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed shadow-sm ${
                  msg.role === 'user' 
                    ? 'bg-blue-600 text-white rounded-tr-none' 
                    : 'bg-slate-800 text-slate-200 rounded-tl-none border border-slate-700/50'
                }`}
              >
                {msg.content}
              </div>
              {msg.role === 'user' && (
                <div className="w-7 h-7 rounded-lg bg-slate-800 flex items-center justify-center border border-slate-700 flex-shrink-0">
                  <User className="w-3.5 h-3.5 text-slate-400" />
                </div>
              )}
            </div>
          ))}

          {/* Typing Indicator */}
          {chatLoading && (
            <div className="flex items-start gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-gradient-to-tr from-blue-600 to-emerald-500 flex items-center justify-center flex-shrink-0 text-[10px] font-bold text-white shadow">
                AI
              </div>
              <div className="bg-slate-800 border border-slate-700/50 text-slate-400 max-w-[80%] rounded-2xl rounded-tl-none px-4 py-3 text-xs flex items-center gap-1">
                <span className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                <span className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                <span className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
              </div>
            </div>
          )}

          <div ref={chatEndRef} />
        </div>

        {/* Quick Suggestion Chips */}
        <div className="px-4 py-2 bg-slate-950/40 border-t border-slate-800 flex gap-2 overflow-x-auto scrollbar-none">
          <button 
            type="button"
            onClick={() => setInputMessage('如何分散美元匯率損益風險？')}
            className="flex-shrink-0 text-[10px] font-medium bg-slate-800 hover:bg-slate-700 text-slate-300 px-2.5 py-1.5 rounded-lg border border-slate-700 transition-all cursor-pointer"
          >
            防範匯率風險
          </button>
          <button 
            type="button"
            onClick={() => setInputMessage('我的半導體板塊太高，如何調整配置？')}
            className="flex-shrink-0 text-[10px] font-medium bg-slate-800 hover:bg-slate-700 text-slate-300 px-2.5 py-1.5 rounded-lg border border-slate-700 transition-all cursor-pointer"
          >
            科技股過高怎辦
          </button>
          <button 
            type="button"
            onClick={() => setInputMessage('什麼是共同基金的再平衡 rebalancing？')}
            className="flex-shrink-0 text-[10px] font-medium bg-slate-800 hover:bg-slate-700 text-slate-300 px-2.5 py-1.5 rounded-lg border border-slate-700 transition-all cursor-pointer"
          >
            什麼是再平衡？
          </button>
        </div>

        {/* Input Bar Form */}
        <form onSubmit={handleSendMessage} className="p-4 border-t border-slate-800 bg-slate-950/60 flex gap-2">
          <input 
            type="text" 
            value={inputMessage}
            onChange={(e) => setInputMessage(e.target.value)}
            disabled={chatLoading}
            placeholder="與 AI 理財顧問討論您的配置..."
            className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500/60 transition-all"
          />
          <button 
            type="submit"
            disabled={chatLoading || !inputMessage.trim()}
            className="p-3 bg-gradient-to-r from-blue-600 to-emerald-500 hover:from-blue-500 hover:to-emerald-400 text-white rounded-xl shadow transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer flex items-center justify-center flex-shrink-0"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>

    </motion.div>
  );
}
