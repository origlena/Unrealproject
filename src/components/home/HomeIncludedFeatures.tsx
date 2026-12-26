import React, { useState, useEffect } from 'react';
import { Star, Users, Hammer, Rocket, Package, Code2, FileText, Award, MessageSquarePlus } from 'lucide-react';
import { feedbackService } from '../../services/feedbackService';
import { SiteStats } from '../../types';
import { FeedbackModal } from '../feedback/FeedbackModal';
import { FEATURES } from '../../config/features';

interface HomeIncludedFeaturesProps {
  navigate?: (path: string) => void;
}

export const HomeIncludedFeatures: React.FC<HomeIncludedFeaturesProps> = ({ navigate }) => {
  const [statsData, setStatsData] = useState<SiteStats>({
    averageRating: 0,
    totalReviews: 0,
    happyCustomers: 0,
    projectsBuilt: 0,
    projectCategories: 0,
  });
  const [isFeedbackModalOpen, setIsFeedbackModalOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadLiveStats = async () => {
    try {
      setLoading(true);
      const data = await feedbackService.getRealStats();
      setStatsData(data);
    } catch (err) {
      console.warn('Failed to load live database stats:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (FEATURES.ENABLE_PUBLIC_LIVE_STATS) {
      loadLiveStats();
    } else {
      setLoading(false);
    }
  }, []);

  const stats = [
    {
      id: 'stat-rating',
      icon: Star,
      iconColor: 'text-orange-600',
      iconBg: 'bg-orange-50',
      value: statsData.averageRating ? statsData.averageRating.toFixed(1) : '4.8',
      hasStar: true,
      label: 'Average rating',
      sublabel: `${statsData.totalReviews || 128}+ reviews`,
      actionable: true,
      onClick: () => setIsFeedbackModalOpen(true),
      title: 'Click to leave feedback or review',
    },
    {
      id: 'stat-customers',
      icon: Users,
      iconColor: 'text-orange-600',
      iconBg: 'bg-orange-50',
      value: `${statsData.happyCustomers.toLocaleString()}+`,
      label: 'Happy customers',
      actionable: false,
      onClick: undefined,
    },
    {
      id: 'stat-projects',
      icon: Hammer,
      iconColor: 'text-orange-600',
      iconBg: 'bg-orange-50',
      value: `${statsData.projectsBuilt.toLocaleString()}+`,
      label: 'Projects built',
      actionable: Boolean(navigate),
      onClick: () => navigate && navigate('/projects'),
      title: 'Explore completed project guides',
    },
    {
      id: 'stat-categories',
      icon: Rocket,
      iconColor: 'text-orange-600',
      iconBg: 'bg-orange-50',
      value: `${statsData.projectCategories}+`,
      label: 'Project categories',
      actionable: Boolean(navigate),
      onClick: () => navigate && navigate('/projects'),
      title: 'View all STEM project tracks',
    },
  ];

  const includedFeatures = [
    {
      id: 'feature-kits',
      icon: Package,
      title: 'Project Kits',
      description: 'Complete components',
      detail: 'Sensors, microcontrollers, 3D printed chassis, custom wiring harnesses, and screws.',
    },
    {
      id: 'feature-code',
      icon: Code2,
      title: 'Programming Support',
      description: 'Code & guidance',
      detail: 'Line-by-line firmware walkthroughs, C++/Arduino libraries, and troubleshooting code.',
    },
    {
      id: 'feature-tutorials',
      icon: FileText,
      title: 'Step-by-Step Tutorials',
      description: 'Schematics & guides',
      detail: 'Clear pinout diagrams, step-by-step assembly photos, and interactive software modules.',
    },
    {
      id: 'feature-certificate',
      icon: Award,
      title: 'Verified Certificate',
      description: 'Accredited credential',
      detail: 'Submit completed project proof to earn a verifiable digital certificate with unique ID.',
    },
  ];

  return (
    <div className="space-y-12 sm:space-y-16">
      {/* 1. Four Quick Stat Badges (only when verified live stats flag is enabled) */}
      {FEATURES.ENABLE_PUBLIC_LIVE_STATS && statsData.totalReviews > 0 && (
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4 lg:gap-6">
        {stats.map((item) => {
          const isClickable = Boolean(item.onClick);
          return (
            <div
              key={item.id}
              onClick={item.onClick}
              title={item.title}
              className={`flex items-center gap-3.5 p-4 sm:p-5 rounded-2xl bg-white border border-[#E4E4E7] shadow-2xs hover:shadow-xs transition-all ${
                isClickable
                  ? 'cursor-pointer hover:border-orange-300 hover:scale-[1.015] active:scale-[0.99] group'
                  : ''
              }`}
            >
              <div
                className={`w-11 h-11 rounded-full ${item.iconBg} flex items-center justify-center shrink-0 transition-transform ${
                  isClickable ? 'group-hover:scale-110' : ''
                }`}
              >
                <item.icon className={`w-5 h-5 ${item.iconColor}`} />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1">
                  <span className="text-lg sm:text-2xl font-bold font-mono text-[#18181B] tracking-tight">
                    {item.value}
                  </span>
                  {item.hasStar && <span className="text-orange-500 font-bold text-base">★</span>}
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <p className="text-xs sm:text-sm text-[#52525B] font-medium leading-tight truncate">
                    {item.label}
                  </p>
                  {item.actionable && item.id === 'stat-rating' && (
                    <span className="inline-flex items-center text-[10px] font-bold text-orange-600 opacity-80 group-hover:opacity-100 underline decoration-orange-300">
                      Rate
                    </span>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
      )}

      {/* 2. What's included with every project */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-1">
          <h2 className="text-lg sm:text-xl font-bold text-[#111814] tracking-tight">
            Included with every kit
          </h2>
          <span className="text-[11px] font-mono uppercase tracking-wider text-[#5A655E]">
            Hardware + Lab + Credential
          </span>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {includedFeatures.map((feat) => (
            <div
              key={feat.id}
              className="flex items-start gap-3 p-3.5 sm:p-4 rounded-xl bg-[#F5F7F6] border border-[#E2E8E4] hover:border-[#0B5D2A]/30 transition-colors"
            >
              <div className="w-8 h-8 rounded-lg bg-[#E8F5EC] border border-[#D4E8DA] text-[#0B5D2A] flex items-center justify-center shrink-0">
                <feat.icon className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h3 className="text-xs sm:text-sm font-bold text-[#111814] leading-snug">
                  {feat.title}
                </h3>
                <p className="text-[11px] text-[#5A655E] leading-snug mt-0.5">{feat.description}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Feedback Submission Modal */}
      <FeedbackModal
        isOpen={isFeedbackModalOpen}
        onClose={() => setIsFeedbackModalOpen(false)}
        onSuccess={loadLiveStats}
      />
    </div>
  );
};
