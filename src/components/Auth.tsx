/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { auth } from '../firebase';
import { 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword, 
  signInAnonymously,
  sendPasswordResetEmail
} from 'firebase/auth';
import { TrendingUp, Mail, Lock, User, Sparkles, Shield, AlertCircle, ArrowRight } from 'lucide-react';

interface AuthProps {
  onAuthSuccess: (userId: string, isDemo: boolean) => void;
}

export default function Auth({ onAuthSuccess }: AuthProps) {
  const [isLogin, setIsLogin] = useState(true);
  const [isForgot, setIsForgot] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [infoMessage, setInfoMessage] = useState('');

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMessage('');
    setLoading(true);

    try {
      if (isForgot) {
        await sendPasswordResetEmail(auth, email);
        setInfoMessage('重設密碼信件已寄出，請檢查您的信箱。');
        setIsForgot(false);
        setIsLogin(true);
      } else if (isLogin) {
        const userCredential = await signInWithEmailAndPassword(auth, email, password);
        onAuthSuccess(userCredential.user.uid, false);
      } else {
        if (password !== confirmPassword) {
          throw new Error('兩次密碼輸入不一致');
        }
        if (password.length < 6) {
          throw new Error('密碼長度需至少 6 個字元');
        }
        const userCredential = await createUserWithEmailAndPassword(auth, email, password);
        onAuthSuccess(userCredential.user.uid, false);
      }
    } catch (err: any) {
      console.error(err);
      let errMsg = err.message || '發生錯誤，請稍後再試。';
      if (err.code === 'auth/invalid-credential' || err.code === 'auth/wrong-password' || err.code === 'auth/user-not-found') {
        errMsg = '帳號或密碼錯誤';
      } else if (err.code === 'auth/email-already-in-use') {
        errMsg = '此電子信箱已被註冊';
      } else if (err.code === 'auth/invalid-email') {
        errMsg = '無效的電子信箱格式';
      } else if (err.code === 'auth/weak-password') {
        errMsg = '密碼強度不足，至少需要 6 個字元';
      }
      setError(errMsg);
    } finally {
      setLoading(false);
    }
  };

  const handleDemoMode = async () => {
    setError('');
    setLoading(true);
    try {
      // Sign in anonymously in Firebase for a real sandboxed session!
      const userCredential = await signInAnonymously(auth);
      onAuthSuccess(userCredential.user.uid, true);
    } catch (err: any) {
      console.warn("Firebase Anonymous Signin failed, falling back to fully local simulation:", err);
      // Fallback to offline demo mode
      onAuthSuccess('local_demo_user', true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div id="auth-container" className="min-h-screen bg-slate-900 text-white flex flex-col justify-center items-center p-4 relative overflow-hidden font-sans">
      {/* Background radial glow */}
      <div className="absolute top-[-20%] left-[-20%] w-[60%] h-[60%] rounded-full bg-blue-500/10 blur-[120px] pointer-events-none" />
      <div className="absolute bottom-[-20%] right-[-20%] w-[60%] h-[60%] rounded-full bg-emerald-500/10 blur-[120px] pointer-events-none" />

      {/* Main Container */}
      <div className="w-full max-w-md bg-slate-800/60 backdrop-blur-xl border border-slate-700/50 rounded-3xl p-8 shadow-2xl relative z-10">
        
        {/* Header Logo */}
        <div className="flex flex-col items-center mb-8 text-center">
          <div className="w-16 h-16 bg-gradient-to-tr from-blue-600 to-emerald-500 rounded-2xl flex items-center justify-center shadow-lg shadow-emerald-500/20 mb-4 animate-pulse">
            <TrendingUp className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-3xl font-bold tracking-tight bg-gradient-to-r from-white via-slate-100 to-slate-400 bg-clip-text text-transparent">
            Fund Tracker
          </h1>
          <p className="text-slate-400 text-sm mt-2">
            基金投資組合淨值追蹤 &amp; AI 智慧顧問系統
          </p>
        </div>

        {/* Error or Info message alerts */}
        {error && (
          <div className="flex items-center gap-2 bg-rose-500/15 border border-rose-500/30 text-rose-300 px-4 py-3 rounded-xl mb-6 text-sm">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {infoMessage && (
          <div className="flex items-center gap-2 bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 px-4 py-3 rounded-xl mb-6 text-sm">
            <Shield className="w-4 h-4 flex-shrink-0" />
            <span>{infoMessage}</span>
          </div>
        )}

        {/* Auth form */}
        {!isForgot ? (
          <form onSubmit={handleAuth} className="space-y-4">
            {!isLogin && (
              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">用戶暱稱</label>
                <div className="relative">
                  <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-500" />
                  <input 
                    type="text" 
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="請輸入暱稱"
                    className="w-full bg-slate-900/50 border border-slate-700/80 rounded-xl py-3 pl-11 pr-4 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500/60 focus:ring-2 focus:ring-emerald-500/10 transition-all"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">電子郵件信箱</label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-500" />
                <input 
                  type="email" 
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full bg-slate-900/50 border border-slate-700/80 rounded-xl py-3 pl-11 pr-4 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500/60 focus:ring-2 focus:ring-emerald-500/10 transition-all"
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between items-center mb-2">
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider">登入密碼</label>
                {isLogin && (
                  <button 
                    type="button" 
                    onClick={() => { setIsForgot(true); setError(''); }}
                    className="text-xs text-blue-400 hover:text-blue-300 font-medium hover:underline focus:outline-none"
                  >
                    忘記密碼？
                  </button>
                )}
              </div>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-500" />
                <input 
                  type="password" 
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full bg-slate-900/50 border border-slate-700/80 rounded-xl py-3 pl-11 pr-4 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500/60 focus:ring-2 focus:ring-emerald-500/10 transition-all"
                />
              </div>
            </div>

            {!isLogin && (
              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">確認密碼</label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-500" />
                  <input 
                    type="password" 
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full bg-slate-900/50 border border-slate-700/80 rounded-xl py-3 pl-11 pr-4 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500/60 focus:ring-2 focus:ring-emerald-500/10 transition-all"
                  />
                </div>
              </div>
            )}

            <button 
              type="submit" 
              disabled={loading}
              className="w-full bg-gradient-to-r from-blue-600 to-emerald-500 hover:from-blue-500 hover:to-emerald-400 text-white font-medium text-sm py-3 px-4 rounded-xl shadow-lg shadow-emerald-500/10 hover:shadow-emerald-500/15 transform active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer mt-6"
            >
              {loading ? (
                <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <>
                  <span>{isLogin ? '立即安全登入' : '註冊全新帳戶'}</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
        ) : (
          <form onSubmit={handleAuth} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">電子郵件信箱</label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-500" />
                <input 
                  type="email" 
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full bg-slate-900/50 border border-slate-700/80 rounded-xl py-3 pl-11 pr-4 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500/60 focus:ring-2 focus:ring-emerald-500/10 transition-all"
                />
              </div>
            </div>

            <div className="flex gap-4 pt-2">
              <button 
                type="button" 
                onClick={() => setIsForgot(false)}
                className="flex-1 border border-slate-700 text-slate-300 font-medium text-sm py-3 rounded-xl hover:bg-slate-800 transition-all focus:outline-none cursor-pointer"
              >
                返回登入
              </button>
              <button 
                type="submit" 
                disabled={loading}
                className="flex-1 bg-blue-600 hover:bg-blue-500 text-white font-medium text-sm py-3 rounded-xl shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                {loading ? (
                  <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <span>發送密碼重設信</span>
                )}
              </button>
            </div>
          </form>
        )}

        {/* Divider */}
        <div className="relative flex py-5 items-center">
          <div className="flex-grow border-t border-slate-700/60"></div>
          <span className="flex-shrink mx-4 text-slate-500 text-xs font-semibold tracking-wider uppercase">或</span>
          <div className="flex-grow border-t border-slate-700/60"></div>
        </div>

        {/* Demo Mode Button */}
        <button 
          type="button"
          onClick={handleDemoMode}
          disabled={loading}
          className="w-full bg-slate-800 border border-slate-700 hover:border-emerald-500/40 text-slate-200 hover:text-white text-sm font-medium py-3 px-4 rounded-xl transition-all flex items-center justify-center gap-2 group cursor-pointer shadow-sm"
        >
          <Sparkles className="w-4 h-4 text-emerald-400 group-hover:scale-110 transition-transform" />
          <span>免註冊，一鍵訪客模式體驗</span>
        </button>

        {/* Footer Toggle Login/Register */}
        {!isForgot && (
          <p className="text-center text-xs text-slate-500 mt-8">
            {isLogin ? '還沒有投資組合嗎？' : '已經有追蹤帳戶？'}{' '}
            <button 
              type="button"
              onClick={() => { setIsLogin(!isLogin); setError(''); }}
              className="text-emerald-400 hover:text-emerald-300 hover:underline font-semibold focus:outline-none cursor-pointer"
            >
              {isLogin ? '立即免費註冊' : '登入您的帳戶'}
            </button>
          </p>
        )}
      </div>
    </div>
  );
}
