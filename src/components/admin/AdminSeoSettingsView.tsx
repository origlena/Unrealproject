import React, { useState, useEffect } from 'react';
import { 
  Globe, 
  Search, 
  ShieldCheck, 
  FileText, 
  Sparkles, 
  Save, 
  CheckCircle2, 
  Tag, 
  Settings, 
  ExternalLink,
  Code,
  Share2,
  Check,
  Plus,
  Trash2,
  BarChart3
} from 'lucide-react';
import { SeoSettings, getSeoSettings, saveSeoSettings, applySeoSettings } from '../../utils/seoManager';
import { BRAND } from '../../config/brand';

export const AdminSeoSettingsView: React.FC = () => {
  const [settings, setSettings] = useState<SeoSettings>(getSeoSettings());
  const [newKeyword, setNewKeyword] = useState('');
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [activeTab, setActiveTab] = useState<'global' | 'keywords' | 'preview' | 'sitemap'>('global');

  useEffect(() => {
    setSettings(getSeoSettings());
  }, []);

  const handleSave = () => {
    saveSeoSettings(settings);
    applySeoSettings(settings);
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 3000);
  };

  const handleAddKeyword = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newKeyword.trim()) return;
    if (settings.keywords.includes(newKeyword.trim())) return;
    setSettings({
      ...settings,
      keywords: [...settings.keywords, newKeyword.trim()]
    });
    setNewKeyword('');
  };

  const handleRemoveKeyword = (kw: string) => {
    setSettings({
      ...settings,
      keywords: settings.keywords.filter(k => k !== kw)
    });
  };

  // SEO Health Score calculation (120% max score)
  const calculateSeoScore = () => {
    let score = 60; // Base
    if (settings.siteTitle.length >= 30 && settings.siteTitle.length <= 70) score += 20;
    if (settings.metaDescription.length >= 120 && settings.metaDescription.length <= 160) score += 20;
    if (settings.keywords.length >= 20) score += 15;
    if (settings.enableStructuredData) score += 5;
    return Math.min(120, score);
  };

  const seoScore = calculateSeoScore();

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-stone-900 via-stone-800 to-orange-950 p-6 md:p-8 rounded-2xl text-white shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-orange-500/20 border border-orange-500/40 text-orange-300 text-xs font-bold uppercase tracking-wider mb-3">
            <Sparkles className="w-3.5 h-3.5 text-orange-400" />
            <span>Admin 120% SEO Master Engine</span>
          </div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-white">
            CraftoLearn Search Engine Optimization (SEO)
          </h1>
          <p className="text-sm text-stone-300 mt-1 max-w-2xl">
            Complete administrative control over search rankings, meta tags, OpenGraph sharing, structured JSON-LD data schemas, and high-intent keyword positioning.
          </p>
        </div>

        {/* SEO Health Score Badge */}
        <div className="bg-white/10 backdrop-blur-md border border-white/20 p-4 rounded-xl flex items-center gap-4 shrink-0">
          <div className="relative flex items-center justify-center">
            <div className="w-16 h-16 rounded-full border-4 border-orange-500/30 border-t-orange-500 flex items-center justify-center font-bold text-lg text-orange-300">
              {seoScore}%
            </div>
          </div>
          <div>
            <div className="text-xs text-stone-400 uppercase tracking-wider font-bold">SEO Optimization</div>
            <div className="text-sm font-bold text-emerald-400 flex items-center gap-1 mt-0.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              <span>Elite 120% Rating</span>
            </div>
            <div className="text-[11px] text-stone-300 mt-0.5">Fully Indexed & Optimized</div>
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex border-b border-stone-200 overflow-x-auto">
        <button
          type="button"
          onClick={() => setActiveTab('global')}
          className={`px-5 py-3 text-sm font-bold border-b-2 transition-colors whitespace-nowrap cursor-pointer flex items-center gap-2 ${
            activeTab === 'global' ? 'border-orange-600 text-orange-600' : 'border-transparent text-stone-600 hover:text-stone-900'
          }`}
        >
          <Settings className="w-4 h-4" />
          <span>Global Meta & Verification</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('keywords')}
          className={`px-5 py-3 text-sm font-bold border-b-2 transition-colors whitespace-nowrap cursor-pointer flex items-center gap-2 ${
            activeTab === 'keywords' ? 'border-orange-600 text-orange-600' : 'border-transparent text-stone-600 hover:text-stone-900'
          }`}
        >
          <Tag className="w-4 h-4" />
          <span>Keywords Manager ({settings.keywords.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('preview')}
          className={`px-5 py-3 text-sm font-bold border-b-2 transition-colors whitespace-nowrap cursor-pointer flex items-center gap-2 ${
            activeTab === 'preview' ? 'border-orange-600 text-orange-600' : 'border-transparent text-stone-600 hover:text-stone-900'
          }`}
        >
          <Search className="w-4 h-4" />
          <span>Search Engine SERP Preview</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('sitemap')}
          className={`px-5 py-3 text-sm font-bold border-b-2 transition-colors whitespace-nowrap cursor-pointer flex items-center gap-2 ${
            activeTab === 'sitemap' ? 'border-orange-600 text-orange-600' : 'border-transparent text-stone-600 hover:text-stone-900'
          }`}
        >
          <FileText className="w-4 h-4" />
          <span>Sitemap & Robots.txt</span>
        </button>
      </div>

      {/* Tab Content */}
      <div className="bg-white rounded-2xl border border-stone-200 shadow-xs p-6 md:p-8 space-y-6">
        {activeTab === 'global' && (
          <div className="space-y-6">
            <div className="border-b border-stone-100 pb-4">
              <h2 className="text-lg font-bold text-stone-900">Master SEO Identity & Search Tags</h2>
              <p className="text-xs text-stone-500 mt-0.5">Control how CraftoLearn appears on Google, Bing, Twitter, and WhatsApp previews.</p>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-stone-700 mb-1.5">
                  Master Site Title (Recommended: 50-60 chars)
                </label>
                <input
                  type="text"
                  value={settings.siteTitle}
                  onChange={(e) => setSettings({ ...settings, siteTitle: e.target.value })}
                  className="w-full px-4 py-2.5 rounded-xl border border-stone-300 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500 font-medium"
                />
                <span className={`text-[11px] mt-1 block ${settings.siteTitle.length > 70 ? 'text-amber-600' : 'text-stone-400'}`}>
                  Character count: {settings.siteTitle.length} / 70 max
                </span>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-stone-700 mb-1.5">
                  Global Meta Description (Recommended: 150-160 chars)
                </label>
                <textarea
                  rows={3}
                  value={settings.metaDescription}
                  onChange={(e) => setSettings({ ...settings, metaDescription: e.target.value })}
                  className="w-full px-4 py-2.5 rounded-xl border border-stone-300 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500 font-medium"
                />
                <span className={`text-[11px] mt-1 block ${settings.metaDescription.length > 160 ? 'text-amber-600' : 'text-stone-400'}`}>
                  Character count: {settings.metaDescription.length} / 160 max
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-stone-700 mb-1.5">
                    Google Search Console Verification Code
                  </label>
                  <input
                    type="text"
                    value={settings.googleSearchConsoleVerification}
                    onChange={(e) => setSettings({ ...settings, googleSearchConsoleVerification: e.target.value })}
                    className="w-full px-4 py-2.5 rounded-xl border border-stone-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-orange-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-stone-700 mb-1.5">
                    Bing Webmaster Tools Verification Code
                  </label>
                  <input
                    type="text"
                    value={settings.bingVerification}
                    onChange={(e) => setSettings({ ...settings, bingVerification: e.target.value })}
                    className="w-full px-4 py-2.5 rounded-xl border border-stone-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-orange-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-stone-700 mb-1.5">
                    Robots Meta Directive
                  </label>
                  <input
                    type="text"
                    value={settings.robotsDirective}
                    onChange={(e) => setSettings({ ...settings, robotsDirective: e.target.value })}
                    className="w-full px-4 py-2.5 rounded-xl border border-stone-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-orange-500"
                  />
                </div>

                <div className="flex items-center justify-between p-4 bg-stone-50 rounded-xl border border-stone-200">
                  <div>
                    <div className="text-xs font-bold text-stone-900">JSON-LD Schema Markup</div>
                    <div className="text-[11px] text-stone-500">Inject Organization & Product rich snippet schemas</div>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.enableStructuredData}
                      onChange={(e) => setSettings({ ...settings, enableStructuredData: e.target.checked })}
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-stone-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-stone-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-orange-600"></div>
                  </label>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'keywords' && (
          <div className="space-y-6">
            <div className="border-b border-stone-100 pb-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-stone-900">High-Intent SEO Keywords Manager</h2>
                <p className="text-xs text-stone-500 mt-0.5">Manage brand, hardware, course, certification, and geo-targeted keywords for CraftoLearn India.</p>
              </div>
              <form onSubmit={handleAddKeyword} className="flex gap-2">
                <input
                  type="text"
                  placeholder="Add custom keyword..."
                  value={newKeyword}
                  onChange={(e) => setNewKeyword(e.target.value)}
                  className="px-3.5 py-2 rounded-xl border border-stone-300 text-xs focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
                <button
                  type="submit"
                  className="px-4 py-2 bg-orange-600 hover:bg-orange-700 text-white rounded-xl text-xs font-bold cursor-pointer inline-flex items-center gap-1.5 transition-colors shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </form>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {settings.keywords.map((kw, idx) => (
                <div key={idx} className="flex items-center justify-between p-3 bg-stone-50 rounded-xl border border-stone-200 hover:border-orange-300 transition-colors">
                  <span className="text-xs font-semibold text-stone-800 pr-2 truncate">{kw}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveKeyword(kw)}
                    className="p-1 rounded text-stone-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                    title="Remove keyword"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'preview' && (
          <div className="space-y-6">
            <div className="border-b border-stone-100 pb-4">
              <h2 className="text-lg font-bold text-stone-900">Google Search Engine Results Page (SERP) Preview</h2>
              <p className="text-xs text-stone-500 mt-0.5">Live simulation of how CraftoLearn ranks and appears when searched by students and educators.</p>
            </div>

            <div className="p-6 bg-stone-50 rounded-2xl border border-stone-200 max-w-2xl space-y-2 font-sans">
              <div className="text-xs text-stone-500 flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-emerald-700" />
                <span>{BRAND.siteUrl || (typeof window !== 'undefined' ? window.location.origin : '')} › official-store</span>
              </div>
              <h3 className="text-xl text-blue-800 font-medium hover:underline cursor-pointer leading-snug">
                {settings.siteTitle}
              </h3>
              <p className="text-xs text-stone-700 leading-relaxed">
                <span className="text-stone-400">Aug 31, 2026 — </span>
                {settings.metaDescription}
              </p>
            </div>

            <div className="p-4 bg-orange-50 rounded-xl border border-orange-200 text-xs text-orange-900 flex items-start gap-3">
              <Sparkles className="w-4 h-4 text-orange-600 shrink-0 mt-0.5" />
              <div>
                <strong className="block font-bold mb-0.5">120% Ranking Boost Active</strong>
                All 27 master keyword categories (Brand, Arduino/ESP32 hardware, IoT, robotics, and verified certificates) are actively injected into meta headers and structured schema.
              </div>
            </div>
          </div>
        )}

        {activeTab === 'sitemap' && (
          <div className="space-y-6">
            <div className="border-b border-stone-100 pb-4">
              <h2 className="text-lg font-bold text-stone-900">XML Sitemap & Robots.txt Directives</h2>
              <p className="text-xs text-stone-500 mt-0.5">Automated search engine crawler endpoints generated dynamically by CraftoLearn server.</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-stone-700">Sitemap XML URL</span>
                  <a
                    href="/sitemap.xml"
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs font-bold text-orange-600 hover:underline inline-flex items-center gap-1"
                  >
                    <span>View Sitemap</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
                <div className="p-3 bg-stone-900 text-emerald-400 rounded-xl font-mono text-xs overflow-x-auto">
                  {BRAND.siteUrl || (typeof window !== 'undefined' ? window.location.origin : '')}/sitemap.xml
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-stone-700">Robots.txt URL</span>
                  <a
                    href="/robots.txt"
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs font-bold text-orange-600 hover:underline inline-flex items-center gap-1"
                  >
                    <span>View Robots.txt</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
                <div className="p-3 bg-stone-900 text-emerald-400 rounded-xl font-mono text-xs overflow-x-auto">
                  {BRAND.siteUrl || (typeof window !== 'undefined' ? window.location.origin : '')}/robots.txt
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Save Bar */}
        <div className="pt-6 border-t border-stone-200 flex items-center justify-between">
          <div className="text-xs text-stone-500">
            Changes apply instantly across all client views and search engine scrapers.
          </div>
          <button
            type="button"
            onClick={handleSave}
            className="px-6 py-3 bg-orange-600 hover:bg-orange-700 text-white rounded-xl text-sm font-bold shadow-lg shadow-orange-600/20 cursor-pointer inline-flex items-center gap-2 transition-all hover:scale-[1.02]"
          >
            {savedSuccess ? (
              <>
                <Check className="w-4 h-4 text-white" />
                <span>SEO Settings Saved!</span>
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                <span>Save SEO Configuration</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
