import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, BookOpen, Clock, Layers, Search, Wrench } from 'lucide-react';
import { useCatalog } from '../context/CatalogContext';
import { EmptyState } from '../components/common/EmptyState';
import { KIT_SEO_CATEGORIES, PART_SEO_CATEGORIES } from '../config/seoCategories';
import { SEO_COMPARISON_GUIDES } from '../config/seoComparisonGuides';
import { applyCollectionStructuredData, applySeoSettings } from '../utils/seoManager';
import { matchesFuzzyQuery } from '../utils/search';
import { safeString } from '../utils/catalog';
import { BRAND, getShippingPolicyConfig } from '../config/brand';

interface GuidesPageProps {
  navigate: (path: string) => void;
}

export const GuidesPage: React.FC<GuidesPageProps> = ({ navigate }) => {
  const { projects, kits, loading } = useCatalog();
  const [searchQuery, setSearchQuery] = useState('');
  const [difficultyFilter, setDifficultyFilter] = useState<string>('all');

  const guideEntries = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{
      slug: string;
      title: string;
      description: string;
      difficulty: string;
      category: string;
      estimatedTime?: string;
      image?: string;
      bomCount: number;
      concepts: string[];
      price?: number;
      source: 'project' | 'kit';
    }> = [];

    for (const proj of Array.isArray(projects) ? projects : []) {
      if (!proj?.slug || seen.has(proj.slug)) continue;
      seen.add(proj.slug);
      const bomCount =
        (proj.kitContents?.length || 0) +
        (proj.requiredComponents?.length || 0) +
        (proj.components?.length || 0);
      list.push({
        slug: proj.slug,
        title: proj.title,
        description:
          proj.shortDescription ||
          proj.description ||
          `Build guide, Bill of Materials, and viva preview for ${proj.title}.`,
        difficulty: proj.difficulty || 'Beginner',
        category: proj.category || 'DIY Electronics',
        estimatedTime: proj.estimatedBuildTime || proj.estimatedTime,
        image: proj.coverImage || proj.thumbnail,
        bomCount,
        concepts: Array.isArray(proj.concepts) ? proj.concepts : [],
        price: proj.price,
        source: 'project',
      });
    }

    for (const kit of Array.isArray(kits) ? kits : []) {
      if (!kit?.slug || seen.has(kit.slug)) continue;
      seen.add(kit.slug);
      list.push({
        slug: kit.slug,
        title: kit.title,
        description:
          kit.shortDescription ||
          kit.description ||
          `Hardware guide and component breakdown for ${kit.title}.`,
        difficulty: kit.difficulty || 'Beginner',
        category: kit.category || 'Project Kit',
        image: kit.image,
        bomCount: 0,
        concepts: Array.isArray(kit.tags) ? kit.tags : [],
        price: kit.price,
        source: 'kit',
      });
    }

    return list;
  }, [projects, kits]);

  const filteredGuides = useMemo(() => {
    const q = safeString(searchQuery).trim().toLowerCase();
    const diff = safeString(difficultyFilter, 'all').toLowerCase();
    return guideEntries.filter((g) => {
      const matchesDiff = diff === 'all' || safeString(g.difficulty).toLowerCase() === diff;
      const matchesQ =
        !q || matchesFuzzyQuery([g.title, g.description, g.category, ...g.concepts], q);
      return matchesDiff && matchesQ;
    });
  }, [guideEntries, searchQuery, difficultyFilter]);

  useEffect(() => {
    // Always indexable because the 4 original comparison & buying guides always exist
    applySeoSettings(
      undefined,
      'DIY Electronics Build Guides, Wiring & Viva Previews | CraftoLearn',
      'Compare Arduino vs ESP32 kits, plan science exhibition projects, review BOMs, and explore wiring & viva guides from CraftoLearn in India.',
      undefined,
      { canonicalPath: '/guides', noindex: false }
    );
    applyCollectionStructuredData({
      path: '/guides',
      collectionName: 'Buying, Comparison & Build Guides Hub',
      description:
        'Original buying guides, Arduino vs ESP32 comparisons, Bill of Materials (BOM), wiring summaries, troubleshooting FAQs & viva previews for CraftoLearn kits in India.',
      items: [
        ...SEO_COMPARISON_GUIDES.map((g) => ({
          name: g.h1,
          urlPath: g.path,
        })),
        ...guideEntries.slice(0, 16).map((g) => ({
          name: g.title,
          urlPath: `/guides/${g.slug}`,
          image: g.image,
        })),
      ],
    });
  }, [guideEntries]);

  return (
    <div className="bg-[#F7F8FA] min-h-screen animate-fade-slide-in">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 md:py-10 space-y-6">
        {/* Breadcrumb */}
        <nav aria-label="Breadcrumb" className="text-xs text-[#334155] flex items-center gap-1.5">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              navigate('/');
            }}
            className="hover:text-[#2563EB]"
          >
            Home
          </a>
          <span>/</span>
          <span className="font-semibold text-[#0F172A]">Build Guides</span>
        </nav>

        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-[#E5E7EB]">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex items-center gap-2.5">
              <span className="w-1 h-6 rounded-full bg-[#2563EB] shrink-0" aria-hidden="true" />
              <h1 className="text-2xl sm:text-3xl font-bold text-[#0F172A] tracking-[-0.02em]">
                Public DIY Electronics Build Guides
              </h1>
            </div>
            <p className="text-sm text-[#334155] pl-3.5">
              Explore free project overviews, Bill of Materials (BOM), wiring summaries,
              troubleshooting FAQs, and viva previews from CraftoLearn by Origlena. Unlock full
              source code, interactive pinouts, and verified STEM certificates with each complete
              project kit.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <a
              href="/kits"
              onClick={(e) => {
                e.preventDefault();
                navigate('/kits');
              }}
              className="h-9 px-3.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              Browse Kits <ArrowRight className="w-3.5 h-3.5" />
            </a>
            <a
              href="/parts"
              onClick={(e) => {
                e.preventDefault();
                navigate('/parts');
              }}
              className="h-9 px-3.5 rounded-xl bg-[#DBEAFE] hover:bg-[#DBEAFE] text-[#2563EB] text-xs font-semibold inline-flex items-center transition-colors"
            >
              Spare Parts
            </a>
          </div>
        </div>

        {/* Buying & Comparison Guides */}
        <section aria-labelledby="comparison-guides-heading" className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <h2
                id="comparison-guides-heading"
                className="text-lg sm:text-xl font-extrabold text-[#0F172A] tracking-[-0.02em]"
              >
                Buying &amp; Comparison Guides
              </h2>
              <p className="text-xs sm:text-sm text-[#334155]">
                Practical engineering guides to pick the right board, kit, or spare parts in India.
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {SEO_COMPARISON_GUIDES.map((guide) => (
              <article
                key={guide.slug}
                className="bg-white border border-[#E5E7EB] hover:border-[#2563EB]/40 rounded-2xl p-5 shadow-botanical flex flex-col gap-3 transition-colors"
              >
                <div className="flex items-center justify-between gap-2 text-[11px] font-semibold">
                  <span className="text-[#2563EB] uppercase tracking-wider">
                    {guide.categoryLabel}
                  </span>
                  <span className="text-[#64748B]">{guide.readTime}</span>
                </div>
                <h3 className="text-base sm:text-lg font-extrabold text-[#0F172A] leading-snug">
                  <a
                    href={guide.path}
                    onClick={(e) => {
                      e.preventDefault();
                      navigate(guide.path);
                    }}
                    className="hover:text-[#2563EB] transition-colors"
                  >
                    {guide.h1}
                  </a>
                </h3>
                <p className="text-xs sm:text-sm text-[#334155] leading-relaxed flex-1">
                  {guide.metaDescription}
                </p>
                <div className="flex items-center justify-between pt-3 border-t border-[#E5E7EB] text-xs">
                  <span className="text-[#64748B]">Updated {guide.updatedDate}</span>
                  <a
                    href={guide.path}
                    onClick={(e) => {
                      e.preventDefault();
                      navigate(guide.path);
                    }}
                    className="font-bold text-[#2563EB] inline-flex items-center gap-1 hover:underline"
                  >
                    Read Comparison <ArrowRight className="w-3.5 h-3.5" />
                  </a>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* Kit-Specific Build Guides Heading */}
        <div className="pt-2 space-y-1">
          <h2 className="text-lg sm:text-xl font-extrabold text-[#0F172A] tracking-[-0.02em]">
            Kit-Specific Build Guides &amp; BOMs
          </h2>
          <p className="text-xs sm:text-sm text-[#334155]">
            Search individual kit overviews, required parts lists, and viva preparation notes.
          </p>
        </div>

        {/* Search & Filter */}
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Arduino, ESP32, parking, plant guides..."
              aria-label="Search build guides"
              className="w-full h-10 pl-10 pr-3 bg-white border border-[#E5E7EB] focus:border-[#2563EB] rounded-xl text-sm text-[#0F172A] placeholder:text-[#64748B] outline-hidden"
            />
          </div>
          <select
            value={difficultyFilter}
            onChange={(e) => setDifficultyFilter(e.target.value)}
            aria-label="Filter guides by difficulty"
            className="h-10 px-3 bg-white border border-[#E5E7EB] focus:border-[#2563EB] rounded-xl text-xs font-semibold text-[#0F172A] outline-hidden cursor-pointer"
          >
            <option value="all">All Levels</option>
            <option value="Beginner">Beginner</option>
            <option value="Intermediate">Intermediate</option>
            <option value="Advanced">Advanced</option>
          </select>
        </div>

        {/* Guide Cards */}
        {loading && guideEntries.length === 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div
                key={i}
                className="bg-white border border-[#E5E7EB] rounded-2xl overflow-hidden shadow-botanical"
              >
                <div className="aspect-[16/10] skeleton-shimmer" />
                <div className="p-4 space-y-2.5">
                  <div className="h-4 w-3/4 skeleton-shimmer rounded" />
                  <div className="h-3 w-full skeleton-shimmer rounded" />
                  <div className="h-8 w-1/2 skeleton-shimmer rounded-xl mt-2" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredGuides.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredGuides.map((guide) => (
              <article
                key={guide.slug}
                className="bg-white border border-[#E5E7EB] hover:border-[#2563EB]/40 rounded-2xl overflow-hidden shadow-botanical flex flex-col transition-colors"
              >
                <a
                  href={`/guides/${encodeURIComponent(guide.slug)}`}
                  onClick={(e) => {
                    e.preventDefault();
                    navigate(`/guides/${encodeURIComponent(guide.slug)}`);
                  }}
                  className="block aspect-[16/10] bg-[#EFF6FF] overflow-hidden relative"
                >
                  {guide.image ? (
                    <img
                      src={guide.image}
                      alt={`${guide.title} — CraftoLearn DIY Electronics Guide India`}
                      width={400}
                      height={300}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-[#2563EB]">
                      <BookOpen className="w-10 h-10 opacity-40" />
                    </div>
                  )}
                  <span className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-[#0F172A]/85 text-[#C4F82A] text-[11px] font-semibold">
                    {guide.difficulty}
                  </span>
                </a>
                <div className="p-4 flex flex-col flex-1 gap-3">
                  <div className="space-y-1.5 flex-1">
                    <div className="text-[11px] font-semibold text-[#2563EB] uppercase tracking-wider">
                      {guide.category}
                    </div>
                    <h2 className="text-base font-bold text-[#0F172A] leading-snug">
                      <a
                        href={`/guides/${encodeURIComponent(guide.slug)}`}
                        onClick={(e) => {
                          e.preventDefault();
                          navigate(`/guides/${encodeURIComponent(guide.slug)}`);
                        }}
                        className="hover:text-[#2563EB] transition-colors"
                      >
                        {guide.title}
                      </a>
                    </h2>
                    <p className="text-xs text-[#334155] line-clamp-3 leading-relaxed">
                      {guide.description}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#334155] pt-2 border-t border-[#E5E7EB]">
                    {guide.estimatedTime && (
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-[#2563EB]" />
                        {guide.estimatedTime}
                      </span>
                    )}
                    {guide.bomCount > 0 && (
                      <span className="inline-flex items-center gap-1">
                        <Wrench className="w-3.5 h-3.5 text-[#2563EB]" />
                        {guide.bomCount} BOM parts
                      </span>
                    )}
                    <span className="ml-auto font-semibold text-[#2563EB]">
                      <a
                        href={`/guides/${encodeURIComponent(guide.slug)}`}
                        onClick={(e) => {
                          e.preventDefault();
                          navigate(`/guides/${encodeURIComponent(guide.slug)}`);
                        }}
                        className="inline-flex items-center gap-1 hover:underline"
                      >
                        Read Guide <ArrowRight className="w-3 h-3" />
                      </a>
                    </span>
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="max-w-lg mx-auto py-8">
            <EmptyState
              icon={Layers}
              title="No matching build guides found"
              description="Try clearing your search term or explore our complete DIY electronics kits."
              actionText="Browse All Kits"
              onAction={() => navigate('/kits')}
            />
          </div>
        )}

        {/* SEO Category Cross-Links */}
        <section className="bg-white border border-[#E5E7EB] rounded-2xl p-5 sm:p-6 space-y-4 shadow-botanical">
          <h2 className="text-base sm:text-lg font-bold text-[#0F172A]">
            Explore Kits &amp; Electronic Components by Category
          </h2>
          <div className="flex flex-wrap gap-2">
            {[...KIT_SEO_CATEGORIES, ...PART_SEO_CATEGORIES].map((cat) => (
              <a
                key={cat.path}
                href={cat.path}
                onClick={(e) => {
                  e.preventDefault();
                  navigate(cat.path);
                }}
                className="px-3 py-1.5 rounded-xl bg-[#EFF6FF] hover:bg-[#DBEAFE] border border-[#E5E7EB] text-xs font-semibold text-[#2563EB] transition-colors"
              >
                {cat.label}
              </a>
            ))}
          </div>
          <p className="text-xs text-[#334155] leading-relaxed">
            CraftoLearn (Crafto Learn / Crafto), built by Origlena, supplies pre-tested STEM
            project kits and individual components.{' '}
            {getShippingPolicyConfig(BRAND.shippingScope).summaryText}
          </p>
        </section>
      </div>
    </div>
  );
};
