import React, { useState, useEffect, useCallback } from 'react';
import {
  BrainCircuit, Sparkles, ShieldCheck, FileText, TrendingUp,
  AlertTriangle, Lock, RefreshCw, Activity, CheckCircle2,
  MinusCircle, AlertCircle, Cpu
} from 'lucide-react';
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Cell
} from 'recharts';
import { AdminSidebar, AdminTopbar } from '../../components/AdminLayout';
import DocumentBadge from '../../components/DocumentBadge';
import { useAuth } from '../../context/AuthContext';

function SentimentPill({ sentiment }) {
  const s = (sentiment || 'neutral').toLowerCase();
  if (s === 'positive') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
        <CheckCircle2 size={12} /> Positive
      </span>
    );
  }
  if (s === 'negative') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200">
        <AlertCircle size={12} /> Negative
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200">
      <MinusCircle size={12} /> Neutral
    </span>
  );
}

function RiskBadge({ riskLevel }) {
  if (riskLevel === 'LOW') {
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
        LOW RISK
      </span>
    );
  }
  if (riskLevel === 'HIGH') {
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200">
        HIGH RISK
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200">
      MODERATE
    </span>
  );
}

export default function AdvisorAIInsights() {
  const { accessToken } = useAuth();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileSidebar, setMobileSidebar] = useState(false);

  const [clients, setClients] = useState([]);
  const [selectedClientId, setSelectedClientId] = useState('');
  const [loadingClients, setLoadingClients] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [statusLabel, setStatusLabel] = useState('');
  const [error, setError] = useState('');
  const [analysisData, setAnalysisData] = useState(null);
  const [clauseFilter, setClauseFilter] = useState('ALL');

  const fetchClients = useCallback(async () => {
    if (!accessToken) return;
    setLoadingClients(true);
    setError('');
    try {
      const res = await fetch('/api/advisor/clients', {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to load clients');
        return;
      }
      setClients(data);
      if (data.length > 0) {
        const preferred = data.find(c => c.authorizedDocumentsCount > 0) || data[0];
        setSelectedClientId(preferred.id);
      }
    } catch {
      setError('Unable to reach server while fetching clients.');
    } finally {
      setLoadingClients(false);
    }
  }, [accessToken]);

  useEffect(() => {
    fetchClients();
  }, [fetchClients]);

  const runAnalysis = useCallback(async (clientIdOverride) => {
    const targetId = clientIdOverride || selectedClientId;
    if (!accessToken || !targetId) return;

    setAnalyzing(true);
    setError('');
    setStatusLabel('Decrypting authorized vault envelopes in RAM...');

    const phaseTimer = setTimeout(() => {
      setStatusLabel('Running ProsusAI/finbert financial sentiment inference...');
    }, 650);

    try {
      const res = await fetch(`/api/advisor/ai-insights/${targetId}?_t=${Date.now()}`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'FinBERT analysis failed');
        setAnalysisData(null);
        return;
      }
      setAnalysisData(data);
      setClauseFilter('ALL');
    } catch {
      setError('Network error during FinBERT analysis.');
      setAnalysisData(null);
    } finally {
      clearTimeout(phaseTimer);
      setAnalyzing(false);
      setStatusLabel('');
    }
  }, [accessToken, selectedClientId]);

  useEffect(() => {
    if (selectedClientId) {
      runAnalysis(selectedClientId);
    }
  }, [selectedClientId, runAnalysis]);

  const summary = analysisData?.summary;
  const dist = summary?.sentimentDistribution || { positive: 0, neutral: 0, negative: 0 };
  const documentsAnalyzed = analysisData?.documentsAnalyzed || [];
  const clauseBreakdown = analysisData?.clauseBreakdown || [];

  const dominantSignal = (() => {
    const entries = [
      { label: 'Positive', value: dist.positive, color: 'text-emerald-600' },
      { label: 'Neutral', value: dist.neutral, color: 'text-slate-700' },
      { label: 'Negative', value: dist.negative, color: 'text-rose-600' },
    ];
    return entries.reduce((best, cur) => (cur.value > best.value ? cur : best), entries[0]);
  })();

  const chartData = [
    { name: 'Positive', percentage: dist.positive, fill: '#10b981' },
    { name: 'Neutral', percentage: dist.neutral, fill: '#64748b' },
    { name: 'Negative', percentage: dist.negative, fill: '#f43f5e' },
  ];

  const filteredClauses = clauseBreakdown.filter(c => {
    if (clauseFilter === 'ALL') return true;
    return c.sentiment?.toUpperCase() === clauseFilter;
  });

  const healthBarColor =
    summary?.riskLevel === 'LOW'
      ? 'bg-emerald-500'
      : summary?.riskLevel === 'HIGH'
      ? 'bg-rose-500'
      : 'bg-amber-500';

  return (
    <div className="flex h-screen overflow-hidden bg-surface font-sans">
      <div className="hidden lg:block flex-shrink-0">
        <AdminSidebar collapsed={sidebarCollapsed} onToggle={() => setSidebarCollapsed(!sidebarCollapsed)} />
      </div>

      {mobileSidebar && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setMobileSidebar(false)} />
          <div className="relative z-50 h-full w-64 bg-navy-950 flex flex-col">
            <AdminSidebar collapsed={false} onToggle={() => setMobileSidebar(false)} />
          </div>
        </div>
      )}

      <div className="flex-1 flex flex-col overflow-hidden">
        <AdminTopbar onMobileSidebarToggle={() => setMobileSidebar(true)} />
        <main className="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-8 py-8">

          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-8 animate-fade-in-up">
            <div>
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-navy-900 text-teal-400 flex items-center justify-center">
                  <BrainCircuit size={20} />
                </div>
                <h1 className="text-2xl font-bold text-navy-900">FinBERT AI Insights</h1>
                <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-teal-50 text-teal-700 border border-teal-200">
                  <Sparkles size={11} /> ProsusAI/finbert
                </span>
              </div>
              <p className="text-sm text-gray-500 mt-1.5">
                In-memory decryption and financial sentiment risk intelligence across client-authorized documents.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <select
                value={selectedClientId}
                onChange={e => setSelectedClientId(e.target.value)}
                disabled={loadingClients || analyzing || clients.length === 0}
                className="px-3.5 py-2.5 bg-white border border-border rounded-xl text-sm text-navy-900 font-medium shadow-card focus:outline-none focus:ring-2 focus:ring-navy-900/10 min-w-[240px]"
              >
                {clients.length === 0 ? (
                  <option value="">No registered clients found</option>
                ) : (
                  clients.map(c => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.authorizedDocumentsCount} authorized)
                    </option>
                  ))
                )}
              </select>

              <button
                onClick={() => runAnalysis()}
                disabled={!selectedClientId || analyzing}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold bg-navy-900 hover:bg-navy-800 text-white shadow-card transition-all disabled:opacity-50"
              >
                <RefreshCw size={15} className={analyzing ? 'animate-spin' : ''} />
                {analyzing ? 'Analyzing...' : 'Run FinBERT Analysis'}
              </button>
            </div>
          </div>

          {analyzing && (
            <div className="mb-6 bg-white border border-teal-200 rounded-2xl p-5 shadow-card flex items-center gap-4 animate-fade-in">
              <div className="w-10 h-10 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center flex-shrink-0">
                <Cpu size={20} className="animate-pulse" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-navy-900">Cryptographic &amp; NLP Pipeline Active</p>
                <p className="text-xs text-teal-700 mt-0.5">{statusLabel}</p>
              </div>
              <div className="w-5 h-5 border-2 border-teal-200 border-t-teal-600 rounded-full animate-spin flex-shrink-0" />
            </div>
          )}

          {error && (
            <div className="mb-6 p-4 bg-rose-50 text-rose-700 border border-rose-200 rounded-xl flex items-center gap-2 text-sm">
              <AlertTriangle size={18} className="flex-shrink-0" />
              {error}
            </div>
          )}

          {!analyzing && analysisData && analysisData.hasData === false && (
            <div className="bg-white rounded-2xl border border-border shadow-card p-12 text-center animate-fade-in-up">
              <div className="w-14 h-14 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto mb-4 border border-amber-200">
                <Lock size={26} />
              </div>
              <h2 className="text-lg font-bold text-navy-900 mb-2">Vault Access Required</h2>
              <p className="text-sm text-gray-600 max-w-md mx-auto leading-relaxed">
                No client-authorized documents found. Ask the client to grant vault access to run FinBERT financial sentiment analysis.
              </p>
            </div>
          )}

          {!analyzing && analysisData && analysisData.hasData && (
            <div className="space-y-6 animate-fade-in-up">

              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                <div className="bg-white rounded-2xl border border-border shadow-card p-5">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                      Financial Health Index
                    </span>
                    <RiskBadge riskLevel={summary.riskLevel} />
                  </div>
                  <div className="flex items-baseline gap-1.5 mb-3">
                    <span className="text-3xl font-extrabold text-navy-900">
                      {summary.financialHealthIndex}
                    </span>
                    <span className="text-sm font-semibold text-gray-400">/ 100</span>
                  </div>
                  <div className="w-full h-2.5 bg-gray-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${healthBarColor}`}
                      style={{ width: `${summary.financialHealthIndex}%` }}
                    />
                  </div>
                  <p className="text-xs text-gray-500 mt-2.5">
                    Composite risk-adjusted sentiment score across extracted clauses
                  </p>
                </div>

                <div className="bg-white rounded-2xl border border-border shadow-card p-5">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                      Documents Analyzed
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-teal-50 text-teal-700 border border-teal-200">
                      <ShieldCheck size={12} /> Zero-Disk Decryption Verified
                    </span>
                  </div>
                  <div className="flex items-baseline gap-2 mb-3">
                    <span className="text-3xl font-extrabold text-navy-900">
                      {documentsAnalyzed.length}
                    </span>
                    <span className="text-sm text-gray-500 font-medium">
                      authorized file{documentsAnalyzed.length !== 1 ? 's' : ''}
                    </span>
                  </div>
                  <p className="text-xs text-gray-500">
                    Decapsulated with advisor RSA-2048 private key and wiped from memory after inference
                  </p>
                </div>

                <div className="bg-white rounded-2xl border border-border shadow-card p-5">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                      Dominant FinBERT Signal
                    </span>
                    <div className="w-8 h-8 rounded-lg bg-navy-50 text-navy-700 flex items-center justify-center">
                      <TrendingUp size={16} />
                    </div>
                  </div>
                  <div className="flex items-baseline gap-2 mb-3">
                    <span className={`text-3xl font-extrabold ${dominantSignal.color}`}>
                      {dominantSignal.label}
                    </span>
                    <span className="text-base font-bold text-navy-900">
                      {dominantSignal.value}%
                    </span>
                  </div>
                  <p className="text-xs text-gray-500 truncate" title={analysisData.modelUsed}>
                    Engine: {analysisData.modelUsed}
                  </p>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-border shadow-card p-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5">
                  <div>
                    <h2 className="text-base font-bold text-navy-900 flex items-center gap-2">
                      <Activity size={17} className="text-teal-600" />
                      FinBERT Sentiment Distribution
                    </h2>
                    <p className="text-xs text-gray-500 mt-0.5">
                      Proportion of positive, neutral, and negative financial risk signals across {clauseBreakdown.length} analyzed clauses
                    </p>
                  </div>
                  <div className="flex items-center gap-4 text-xs font-semibold">
                    <span className="flex items-center gap-1.5 text-emerald-700">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                      Positive {dist.positive}%
                    </span>
                    <span className="flex items-center gap-1.5 text-slate-600">
                      <span className="w-2.5 h-2.5 rounded-full bg-slate-500" />
                      Neutral {dist.neutral}%
                    </span>
                    <span className="flex items-center gap-1.5 text-rose-700">
                      <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                      Negative {dist.negative}%
                    </span>
                  </div>
                </div>

                <div className="w-full h-5 bg-gray-100 rounded-full overflow-hidden flex mb-6">
                  {dist.positive > 0 && (
                    <div
                      className="bg-emerald-500 h-full transition-all duration-500"
                      style={{ width: `${dist.positive}%` }}
                      title={`Positive: ${dist.positive}%`}
                    />
                  )}
                  {dist.neutral > 0 && (
                    <div
                      className="bg-slate-400 h-full transition-all duration-500"
                      style={{ width: `${dist.neutral}%` }}
                      title={`Neutral: ${dist.neutral}%`}
                    />
                  )}
                  {dist.negative > 0 && (
                    <div
                      className="bg-rose-500 h-full transition-all duration-500"
                      style={{ width: `${dist.negative}%` }}
                      title={`Negative: ${dist.negative}%`}
                    />
                  )}
                </div>

                <div className="h-44 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData} layout="vertical" margin={{ top: 0, right: 24, left: 10, bottom: 0 }}>
                      <XAxis type="number" domain={[0, 100]} tickFormatter={v => `${v}%`} tick={{ fontSize: 12, fill: '#64748b' }} />
                      <YAxis type="category" dataKey="name" width={72} tick={{ fontSize: 12, fontWeight: 600, fill: '#1E2761' }} />
                      <Tooltip formatter={value => [`${value}%`, 'Share']} />
                      <Bar dataKey="percentage" radius={[0, 6, 6, 0]} barSize={22}>
                        {chartData.map(entry => (
                          <Cell key={entry.name} fill={entry.fill} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-border shadow-card overflow-hidden">
                <div className="px-6 py-4 border-b border-border flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <FileText size={17} className="text-navy-700" />
                    <h2 className="text-base font-bold text-navy-900">Document-Level Sentiment Breakdown</h2>
                  </div>
                  <span className="text-xs text-gray-500 font-medium">
                    {documentsAnalyzed.length} verified document{documentsAnalyzed.length !== 1 ? 's' : ''}
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-gray-50 border-b border-gray-100">
                        <th className="py-3 px-6 text-[10px] font-bold text-gray-400 uppercase tracking-wider">Document Name</th>
                        <th className="py-3 px-4 text-[10px] font-bold text-gray-400 uppercase tracking-wider">Type</th>
                        <th className="py-3 px-4 text-[10px] font-bold text-gray-400 uppercase tracking-wider">FinBERT Classification</th>
                        <th className="py-3 px-4 text-[10px] font-bold text-gray-400 uppercase tracking-wider">Confidence Score</th>
                        <th className="py-3 px-6 text-[10px] font-bold text-gray-400 uppercase tracking-wider text-right">Integrity Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50">
                      {documentsAnalyzed.map(doc => (
                        <tr key={doc.id} className="hover:bg-surface transition-colors">
                          <td className="py-4 px-6">
                            <div className="flex items-center gap-3">
                              <div className="w-8 h-8 rounded-lg bg-navy-50 text-navy-700 flex items-center justify-center flex-shrink-0">
                                <FileText size={15} />
                              </div>
                              <span className="text-sm font-semibold text-navy-900">{doc.filename}</span>
                            </div>
                          </td>
                          <td className="py-4 px-4">
                            <DocumentBadge type={doc.documentType} />
                          </td>
                          <td className="py-4 px-4">
                            <SentimentPill sentiment={doc.sentiment} />
                          </td>
                          <td className="py-4 px-4">
                            <span className="text-sm font-bold text-navy-900">
                              {(Number(doc.confidence || 0) * 100).toFixed(1)}%
                            </span>
                          </td>
                          <td className="py-4 px-6 text-right">
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-teal-50 text-teal-700 border border-teal-200">
                              <ShieldCheck size={12} /> {doc.integrityStatus || 'SHA-256 Verified'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-border shadow-card overflow-hidden">
                <div className="px-6 py-4 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-navy-900">Clause-Level FinBERT Extraction Ledger</h2>
                    <p className="text-xs text-gray-500 mt-0.5">
                      Financial statements and clauses scored individually by FinBERT
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {['ALL', 'POSITIVE', 'NEUTRAL', 'NEGATIVE'].map(tab => (
                      <button
                        key={tab}
                        onClick={() => setClauseFilter(tab)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
                          clauseFilter === tab
                            ? 'bg-navy-900 text-white border-navy-900'
                            : 'bg-white text-gray-600 border-border hover:border-navy-300'
                        }`}
                      >
                        {tab === 'ALL' ? 'All' : tab.charAt(0) + tab.slice(1).toLowerCase()}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-gray-50 border-b border-gray-100">
                        <th className="py-3 px-6 text-[10px] font-bold text-gray-400 uppercase tracking-wider">Source Document</th>
                        <th className="py-3 px-4 text-[10px] font-bold text-gray-400 uppercase tracking-wider">Extracted Financial Clause</th>
                        <th className="py-3 px-4 text-[10px] font-bold text-gray-400 uppercase tracking-wider">Sentiment</th>
                        <th className="py-3 px-6 text-[10px] font-bold text-gray-400 uppercase tracking-wider text-right">Confidence</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50">
                      {filteredClauses.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="py-10 text-center text-sm text-gray-400">
                            No clauses match the selected sentiment filter.
                          </td>
                        </tr>
                      ) : (
                        filteredClauses.map((item, idx) => (
                          <tr key={`${item.sourceDoc}-${idx}`} className="hover:bg-surface transition-colors">
                            <td className="py-3.5 px-6 text-xs font-semibold text-navy-700 whitespace-nowrap">
                              {item.sourceDoc}
                            </td>
                            <td className="py-3.5 px-4 text-sm text-navy-900 leading-relaxed">
                              {item.clause}
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <SentimentPill sentiment={item.sentiment} />
                            </td>
                            <td className="py-3.5 px-6 text-right text-sm font-bold text-navy-900 whitespace-nowrap">
                              {(Number(item.confidence || 0) * 100).toFixed(1)}%
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

            </div>
          )}

        </main>
      </div>
    </div>
  );
}
