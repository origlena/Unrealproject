import React, { useState, useEffect, useMemo } from 'react';
import {
  Search,
  Sparkles,
  Award,
  Filter,
  Layers,
  ArrowRight,
  Plus,
  Compass,
  Code,
  SlidersHorizontal,
  RefreshCw,
} from 'lucide-react';
import { ProjectShowcase } from '../types';
import { showcaseService } from '../services/showcaseService';
import { ShowcaseCard } from '../components/community/ShowcaseCard';
import { useAuth } from '../context/AuthContext';

interface CommunityShowcasePageProps {
  navigate: (path: string) => void;
}

const CATEGORIES = [
  { id: 'all', label: 'All Domains' },
  { id: 'Robotics', label: 'Robotics' },
  { id: 'IoT', label: 'IoT & Automation' },
  { id: 'Microcontrollers', label: 'Arduino & Microcontrollers' },
  { id: 'Sensors', label: 'Sensors & Instrumentation' },
  { id: 'Aeromodelling', label: 'Drones & Aeromodelling' },
];

const SKILL_TAGS = [
  'Circuit Assembly',
  'Arduino C++',
  'Microcontroller Firmware',
  'Sensor Calibration',
  'Motor Control & H-Bridge',
  'Hardware Debugging',
  'Computer Vision',
  'IoT Telemetry',
];

export const CommunityShowcasePage: React.FC<CommunityShowcasePageProps> = ({ navigate }) => {
  const { currentUser } = useAuth();
  const [showcases, setShowcases] = useState<ProjectShowcase[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedSkill, setSelectedSkill] = useState('all');
  const [sortOption, setSortOption] = useState<'newest' | 'featured'>('featured');

  const fetchShowcases = async () => {
    try {
      setLoading(true);
      const list = await showcaseService.getPublicShowcases({
        category: selectedCategory,
        skill: selectedSkill,
        search: searchQuery,
        sort: sortOption,
      });
      setShowcases(list);
    } catch (err) {
      console.error('Error fetching showcases:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchShowcases();
  }, [selectedCategory, selectedSkill, sortOption]);

  // Debounced or on-submit search
  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchShowcases();
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setSelectedCategory('all');
    setSelectedSkill('all');
    setSortOption('featured');
  };

  // Separate featured spotlights
  const featuredShowcase = useMemo(() => {
    return showcases.find((s) => s.isFeatured) || null;
  }, [showcases]);

  return (
    <div className="min-h-screen bg-stone-50/50 pb-20">
      {/* 1. Header & Hero Bar */}
      <div className="bg-white border-b border-stone-200 py-10 sm:py-14 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="max-w-2xl space-y-2.5 text-left">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-orange-50 text-orange-700 text-xs font-bold rounded-full border border-orange-200">
              <Sparkles className="w-3.5 h-3.5" />
              <span>CraftoLearn STEM Maker Community</span>
            </div>
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-stone-900 tracking-tight">
              Community Project Showcase
            </h1>
            <p className="text-sm sm:text-base text-stone-600 leading-relaxed">
              Explore authentic hardware builds, robotics inventions, and microchip firmware crafted
              by students across India using CraftoLearn STEM kits.
            </p>
          </div>

          {/* CTA Action */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => navigate(currentUser ? '/account/showcase' : '/login')}
              className="px-5 py-3 bg-orange-600 hover:bg-orange-700 text-white text-xs sm:text-sm font-bold rounded-xl shadow-xs transition-colors cursor-pointer flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              <span>Share Your Build</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/projects')}
              className="px-4 py-3 bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs sm:text-sm font-bold rounded-xl transition-colors cursor-pointer flex items-center gap-1.5"
            >
              <span>Explore Kits</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* 2. Main Content & Filters */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
        {/* Search and Filter Controls */}
        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-stone-200 shadow-2xs space-y-4">
          <div className="flex flex-col sm:flex-row items-center gap-3">
            {/* Search Input */}
            <form onSubmit={handleSearchSubmit} className="relative flex-1 w-full">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search builds by title, hardware component, or student maker..."
                className="w-full pl-9 pr-20 py-2.5 text-sm bg-stone-50 border border-stone-200 rounded-xl focus:bg-white focus:border-orange-600 focus:outline-hidden transition-all"
              />
              <Search className="w-4 h-4 text-stone-400 absolute left-3 top-3 pointer-events-none" />
              <button
                type="submit"
                className="absolute right-1.5 top-1.5 px-3 py-1.5 bg-stone-800 hover:bg-stone-900 text-white text-xs font-bold rounded-lg cursor-pointer transition-colors"
              >
                Search
              </button>
            </form>

            {/* Sort Toggle */}
            <div className="flex items-center gap-2 w-full sm:w-auto shrink-0 justify-between sm:justify-end">
              <span className="text-xs font-bold text-stone-500 uppercase tracking-wider">
                Sort:
              </span>
              <div className="flex items-center p-1 bg-stone-100 rounded-xl">
                <button
                  type="button"
                  onClick={() => setSortOption('featured')}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg cursor-pointer transition-colors ${
                    sortOption === 'featured'
                      ? 'bg-white text-stone-900 shadow-2xs'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  Featured
                </button>
                <button
                  type="button"
                  onClick={() => setSortOption('newest')}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg cursor-pointer transition-colors ${
                    sortOption === 'newest'
                      ? 'bg-white text-stone-900 shadow-2xs'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  Newest
                </button>
              </div>
            </div>
          </div>

          {/* Category Chips */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar pt-1">
            <span className="text-xs font-bold text-stone-400 uppercase tracking-wider shrink-0 mr-1 hidden sm:inline">
              Domain:
            </span>
            {CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                  selectedCategory === cat.id
                    ? 'bg-orange-600 text-white shadow-2xs'
                    : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          {/* Skills Filter Chips */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar pt-1 border-t border-stone-100">
            <span className="text-xs font-bold text-stone-400 uppercase tracking-wider shrink-0 mr-1 hidden sm:inline">
              Skills:
            </span>
            <button
              type="button"
              onClick={() => setSelectedSkill('all')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                selectedSkill === 'all'
                  ? 'bg-stone-800 text-white'
                  : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
              }`}
            >
              All Skills
            </button>
            {SKILL_TAGS.map((skill) => (
              <button
                key={skill}
                type="button"
                onClick={() => setSelectedSkill(skill)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                  selectedSkill === skill
                    ? 'bg-orange-100 text-orange-800 border border-orange-300'
                    : 'bg-stone-50 text-stone-600 hover:bg-stone-100 border border-stone-200'
                }`}
              >
                {skill}
              </button>
            ))}
          </div>
        </div>

        {/* 3. Featured Spotlight Card (if any and not searching) */}
        {featuredShowcase && selectedCategory === 'all' && selectedSkill === 'all' && !searchQuery && (
          <div className="bg-gradient-to-r from-orange-950 to-stone-900 rounded-3xl p-6 sm:p-8 text-white flex flex-col md:flex-row gap-6 lg:gap-8 items-center justify-between shadow-md">
            <div className="space-y-3.5 max-w-xl text-left">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-amber-500/20 text-amber-300 text-xs font-bold rounded-full border border-amber-500/30">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Featured Community Spotlight</span>
              </div>
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight">
                {featuredShowcase.title}
              </h2>
              <p className="text-xs sm:text-sm text-stone-300 line-clamp-3 leading-relaxed">
                {featuredShowcase.description || featuredShowcase.whatIBuilt}
              </p>

              <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
                <span className="font-semibold text-orange-300">
                  Built by {featuredShowcase.makerDisplayName}
                </span>
                <span className="text-stone-500">·</span>
                <span className="text-stone-300">Kit: {featuredShowcase.projectTitle}</span>
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => navigate(`/community/project/${featuredShowcase.id}`)}
                  className="px-5 py-2.5 bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer inline-flex items-center gap-1.5"
                >
                  <span>Explore Build Details</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div
              className="w-full md:w-80 lg:w-96 aspect-video rounded-2xl overflow-hidden border border-white/10 shrink-0 bg-stone-800 cursor-pointer shadow-lg"
              onClick={() => navigate(`/community/project/${featuredShowcase.id}`)}
            >
              <img
                src={
                  featuredShowcase.media?.[0] ||
                  'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=800&q=80'
                }
                alt={featuredShowcase.title}
                className="w-full h-full object-cover hover:scale-105 transition-transform duration-300"
                referrerPolicy="no-referrer"
              />
            </div>
          </div>
        )}

        {/* 4. Showcase Cards Grid */}
        <div>
          <div className="flex items-center justify-between gap-4 mb-5 text-left">
            <h2 className="text-lg font-bold text-stone-900">
              Community Builds ({showcases.length})
            </h2>
            {(selectedCategory !== 'all' || selectedSkill !== 'all' || searchQuery) && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="text-xs font-bold text-orange-600 hover:text-orange-700 flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                Reset Filters
              </button>
            )}
          </div>

          {loading ? (
            <div className="py-20 text-center space-y-3">
              <div className="w-8 h-8 border-3 border-orange-600 border-t-transparent rounded-full animate-spin mx-auto" />
              <p className="text-xs text-stone-500">Loading student showcases...</p>
            </div>
          ) : showcases.length === 0 ? (
            <div className="bg-white rounded-2xl border border-stone-200 p-12 text-center space-y-4 max-w-lg mx-auto">
              <div className="w-12 h-12 rounded-2xl bg-orange-50 text-orange-600 flex items-center justify-center mx-auto">
                <Compass className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-stone-900">No project showcases match your query</h3>
                <p className="text-xs text-stone-500 leading-relaxed">
                  Try adjusting your keywords, selecting "All Domains", or resetting your skill filters.
                </p>
              </div>
              <button
                type="button"
                onClick={handleResetFilters}
                className="px-4 py-2 bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-bold rounded-xl transition-colors cursor-pointer"
              >
                View All Showcases
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {showcases.map((s) => (
                <ShowcaseCard key={s.id} showcase={s} navigate={navigate} />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
