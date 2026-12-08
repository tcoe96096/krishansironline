import React from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { AuthProvider } from './context/AuthContext';
import './index.css';

// Keep a recoverable screen if a rendered component or lazy route throws.
// Do not clear auth storage, reset exam attempts or expose private error details.
class WebsiteRecoveryBoundary extends React.Component<{children:React.ReactNode},{failed:boolean}> {
 state={failed:false};
 static getDerivedStateFromError(){return {failed:true};}
 componentDidCatch(error:Error){console.error('[KSOL] Website rendering failed',error);}
 render(){
  if(!this.state.failed)return this.props.children;
  return <main className="mx-auto mt-12 max-w-lg rounded-xl border border-violet-200 bg-white p-6 text-center shadow-sm">
   <h1 className="text-xl font-bold text-[#29154d]">Website recovery</h1>
   <p className="mt-3 text-sm text-slate-700">The page encountered a loading error. / पेज लोड करने में समस्या आई है।</p>
   <p className="mt-2 text-xs text-slate-500">Reload the current page. Your saved account and server records will not be deleted.</p>
   <button type="button" onClick={()=>window.location.reload()} className="mt-4 rounded-lg bg-[#57318e] px-4 py-3 text-sm font-bold text-white">Reload page / पुनः खोलें</button>
   <p className="mt-3"><a href={import.meta.env.BASE_URL} className="text-sm font-semibold text-violet-800 underline">Home / मुख्य पृष्ठ</a></p>
  </main>;
 }
}
createRoot(document.getElementById('root')!).render(
  <WebsiteRecoveryBoundary><AuthProvider><App /></AuthProvider></WebsiteRecoveryBoundary>,
);
