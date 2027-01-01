import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  Cpu,
  Lock,
  ShoppingBag,
  Wrench,
} from 'lucide-react';
import { useCatalog } from '../context/CatalogContext';
import {
  applyComparisonGuideStructuredData,
  applyGuideStructuredData,
} from '../utils/seoManager';
import { ALL_SEO_CATEGORIES, BRAND_REGIONAL_DISPATCH, matchesSeoCategory } from '../config/seoCategories';
import {
  ComparisonGuideConfig,
  getComparisonGuideBySlug,
  matchInStockGuideProducts,
  SEO_COMPARISON_GUIDES,
} from '../config/seoComparisonGuides';
import { loadMonoFont } from '../utils/lazyFonts';
import { BRAND, getShippingPolicyConfig } from '../config/brand';
import { doesRowMatchSlug } from '../config/slugAliases';

interface GuideDetailPageProps {
  slug: string;
  navigate: (path: string) => void;
}

export const GuideDetailPage: React.FC<GuideDetailPageProps> = ({ slug, navigate }) => {
  useEffect(() => {
    loadMonoFont();
  }, []);
  const decodedSlug = useMemo(() => {
    try {
      return decodeURIComponent(slug || '');
    } catch {
      return slug || '';
    }
  }, [slug]);

  const comparisonGuide = useMemo(
    () => getComparisonGuideBySlug(decodedSlug),
    [decodedSlug]
  );

  if (comparisonGuide) {
    return <ComparisonGuideView guide={comparisonGuide} navigate={navigate} />;
  }

  return <KitGuideDetailView decodedSlug={decodedSlug} navigate={navigate} />;
};

const KitGuideDetailView: React.FC<{
  decodedSlug: string;
  navigate: (path: string) => void;
}> = ({ decodedSlug, navigate }) => {
  const { projects, products, kits, loading } = useCatalog();
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const project = useMemo(
    () =>
      Array.isArray(projects)
        ? projects.find((p) => doesRowMatchSlug('project', p as any, decodedSlug))
        : undefined,
    [projects, decodedSlug]
  );

  const fallbackKit = useMemo(
    () =>
      Array.isArray(kits)
        ? kits.find((k) => doesRowMatchSlug('product', k as any, decodedSlug))
        : undefined,
    [kits, decodedSlug]
  );

  const linkedProduct = useMemo(() => {
    if (!Array.isArray(products)) return undefined;
    if (project?.productId) {
      const byId = products.find((p) => p.id === project.productId);
      if (byId) return byId;
    }
    return products.find(
      (p) =>
        doesRowMatchSlug('product', p as any, decodedSlug) ||
        (project?.id && p.projectId === project.id)
    );
  }, [products, project, decodedSlug]);

  const title = project?.title || fallbackKit?.title || decodedSlug.replace(/-/g, ' ');
  const description =
    project?.shortDescription ||
    project?.description ||
    fallbackKit?.shortDescription ||
    fallbackKit?.description ||
    `Complete DIY electronics build guide and Bill of Materials for ${title} by CraftoLearn.`;
  const image = project?.coverImage || project?.thumbnail || fallbackKit?.image;
  const difficulty = project?.difficulty || fallbackKit?.difficulty || 'Beginner';
  const category = project?.category || fallbackKit?.category || 'DIY Electronics';
  const estimatedTime = project?.estimatedBuildTime || project?.estimatedTime || '2–3 Hours';

  const bomItems = useMemo(() => {
    const out: Array<{ name: string; quantity?: string; description?: string; partSlug?: string }> = [];
    const seen = new Set<string>();
    const matchPartSlug = (name: string): string | undefined => {
      const lower = name.toLowerCase();
      const hit = (Array.isArray(products) ? products : []).find(
        (prod) =>
          prod.status === 'published' &&
          typeof prod.stock === 'number' &&
          prod.stock > 0 &&
          (prod.productType === 'part' || prod.product_type === 'part') &&
          (prod.name.toLowerCase().includes(lower) || lower.includes(prod.name.toLowerCase()))
      );
      return hit?.slug;
    };

    for (const item of project?.kitContents || []) {
      const key = item.name.toLowerCase().trim();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      out.push({
        name: item.name,
        quantity: item.quantity !== undefined ? String(item.quantity) : undefined,
        description: item.description,
        partSlug: matchPartSlug(item.name),
      });
    }
    for (const item of project?.requiredComponents || []) {
      const key = item.name.toLowerCase().trim();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      out.push({
        name: item.name,
        quantity: item.quantity !== undefined ? String(item.quantity) : undefined,
        description: item.description,
        partSlug: matchPartSlug(item.name),
      });
    }
    for (const item of project?.components || []) {
      const key = String(item).toLowerCase().trim();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      out.push({
        name: String(item),
        partSlug: matchPartSlug(String(item)),
      });
    }
    return out;
  }, [project, products]);

  const learningObjectives = useMemo(() => {
    if (Array.isArray(project?.learningObjectives) && project!.learningObjectives.length > 0) {
      return project!.learningObjectives;
    }
    return [
      `Understand how the core microcontroller and sensor modules interact in ${title}.`,
      'Assemble clean, solderless breadboard wiring while preventing polarity mistakes.',
      'Upload, test, and calibrate firmware logic with systematic troubleshooting checks.',
      'Explain the working principle confidently during school science fairs or college vivas.',
    ];
  }, [project, title]);

  const faqs = useMemo(() => {
    const troubleshootingFaqs = (project?.troubleshooting || [])
      .filter((t) => t.problem && t.solution)
      .slice(0, 4)
      .map((t) => ({
        question: t.problem.endsWith('?') ? t.problem : `How to fix: ${t.problem}?`,
        answer: t.solution,
      }));
    if (troubleshootingFaqs.length >= 2) return troubleshootingFaqs;
    return [
      ...troubleshootingFaqs,
      {
        question: `What is included in the public ${title} guide vs 5-Step Learn?`,
        answer:
          'This public guide gives you the project overview, Bill of Materials (BOM), wiring summary, troubleshooting preview, and starter viva questions. Purchasing the complete Project Kit unlocks full 5-Step Learn access with tested firmware code, interactive pinouts, and a verified STEM certificate.',
      },
      {
        question: 'Can I buy individual spare parts listed in the BOM?',
        answer: `Yes. Click any component in the Bill of Materials above to search matching microcontrollers, sensors, or parts in /parts. Orders of ₹${BRAND.freeShippingThreshold} and above qualify for free delivery (${getShippingPolicyConfig(BRAND.shippingScope).shortRegionLabel}).`,
      },
      {
        question: 'Is soldering required to complete this build?',
        answer:
          'CraftoLearn student project kits are engineered for solderless assembly using breadboards, screw terminals, and labeled jumper wires whenever possible.',
      },
    ];
  }, [project, title]);

  const vivaPreview = useMemo(() => {
    const fromModules = (project?.modules || [])
      .flatMap((m) => m.vivaQuestions || [])
      .filter((q) => q.question && q.answer)
      .slice(0, 3);
    if (fromModules.length > 0) return fromModules;
    return [
      {
        question: `What is the primary real-world problem solved by ${title}?`,
        answer:
          'Explain how sensors capture physical input, how the microcontroller processes threshold logic, and how the output actuator or display delivers immediate automated feedback.',
        concept: 'System Architecture',
      },
      {
        question: 'Why should power be disconnected before rearranging jumper wires?',
        answer:
          'Disconnecting power prevents accidental short circuits between VCC and GND rails that can brown out or permanently damage the microcontroller voltage regulator.',
        concept: 'Lab Safety',
      },
    ];
  }, [project, title]);

  const kitHref = linkedProduct
    ? `/product/${encodeURIComponent(linkedProduct.slug)}`
    : project
      ? `/projects/${encodeURIComponent(project.slug)}`
      : '/kits';

  useEffect(() => {
    if (!project && !fallbackKit) return;
    applyGuideStructuredData({
      slug: decodedSlug,
      title,
      description,
      image,
      steps: [
        {
          name: 'Inspect Bill of Materials',
          text: `Verify all required components listed for ${title} before wiring.`,
        },
        {
          name: 'Assemble Circuit Connections',
          text: 'Connect sensors, power rails, and output modules carefully on a solderless breadboard.',
        },
        {
          name: 'Flash Firmware & Calibrate',
          text: 'Upload the tested firmware inside CraftoLearn 5-Step Learn and verify readings.',
        },
        {
          name: 'Troubleshoot & Prepare Viva',
          text: 'Run continuity/polarity checks and practice the viva questions before your demo.',
        },
      ],
      faqs,
    });
  }, [project, fallbackKit, decodedSlug, title, description, image, faqs]);

  if (!loading && !project && !fallbackKit) {
    return (
      <div className="bg-[#F7F8FA] min-h-[70vh] flex items-center justify-center px-4 py-12">
        <div className="max-w-md w-full bg-white border border-[#E5E7EB] rounded-2xl p-6 text-center space-y-4 shadow-botanical">
          <BookOpen className="w-10 h-10 text-[#2563EB] mx-auto" />
          <h1 className="text-xl font-bold text-[#0F172A]">Guide Not Found</h1>
          <p className="text-sm text-[#334155]">
            This build guide may have moved or is still being prepared. Browse all public guides
            or project kits below.
          </p>
          <div className="flex items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => navigate('/guides')}
              className="h-10 px-4 rounded-xl bg-[#2563EB] text-white text-sm font-semibold cursor-pointer"
            >
              All Guides
            </button>
            <button
              type="button"
              onClick={() => navigate('/kits')}
              className="h-10 px-4 rounded-xl bg-[#DBEAFE] text-[#2563EB] text-sm font-semibold cursor-pointer"
            >
              Browse Kits
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-[#F7F8FA] min-h-screen animate-fade-slide-in">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 md:py-10 space-y-8">
        {/* Breadcrumb */}
        <nav aria-label="Breadcrumb" className="text-xs text-[#334155] flex flex-wrap items-center gap-1.5">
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
          <a
            href="/guides"
            onClick={(e) => {
              e.preventDefault();
              navigate('/guides');
            }}
            className="hover:text-[#2563EB]"
          >
            Build Guides
          </a>
          <span>/</span>
          <span className="font-semibold text-[#0F172A]">{title}</span>
        </nav>

        {/* Hero Section */}
        <section className="bg-white border border-[#E5E7EB] rounded-2xl overflow-hidden shadow-botanical grid grid-cols-1 md:grid-cols-12">
          <div className="md:col-span-5 bg-[#EFF6FF] aspect-[4/3] md:aspect-auto flex items-center justify-center overflow-hidden">
            {image ? (
              <img
                src={image}
                alt={`${title} — CraftoLearn DIY Electronics Kit & Build Guide India`}
                width={800}
                height={600}
                fetchPriority="high"
                decoding="async"
                className="w-full h-full object-cover"
              />
            ) : (
              <Cpu className="w-16 h-16 text-[#2563EB]/40" />
            )}
          </div>
          <div className="md:col-span-7 p-5 sm:p-7 flex flex-col justify-between gap-5">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                <span className="px-2.5 py-1 rounded-lg bg-[#DBEAFE] text-[#2563EB]">
                  {category}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-[#F7F8FA] border border-[#E5E7EB] text-[#0F172A]">
                  {difficulty}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-[#F7F8FA] border border-[#E5E7EB] text-[#334155]">
                  Est. {estimatedTime}
                </span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold text-[#0F172A] leading-tight">
                {title} — Build Guide, BOM &amp; Viva Preview
              </h1>
              <p className="text-sm text-[#334155] leading-relaxed">{description}</p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <a
                href={kitHref}
                onClick={(e) => {
                  e.preventDefault();
                  navigate(kitHref);
                }}
                className="h-11 px-5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors"
              >
                <ShoppingBag className="w-4 h-4" />
                {linkedProduct?.price
                  ? `Buy Complete Kit — ₹${linkedProduct.price.toLocaleString('en-IN')}`
                  : 'View Complete Project Kit'}
              </a>
              <a
                href={`/learn/${encodeURIComponent(decodedSlug)}`}
                onClick={(e) => {
                  e.preventDefault();
                  navigate(`/learn/${encodeURIComponent(decodedSlug)}`);
                }}
                className="h-11 px-4 rounded-xl bg-[#EFF6FF] hover:bg-[#DBEAFE] border border-[#E5E7EB] text-[#2563EB] text-sm font-semibold inline-flex items-center gap-1.5 transition-colors"
              >
                Open Project Guide <ArrowRight className="w-4 h-4" />
              </a>
            </div>
          </div>
        </section>

        {/* Learning Outcomes */}
        <section className="bg-white border border-[#E5E7EB] rounded-2xl p-5 sm:p-6 space-y-4 shadow-botanical">
          <h2 className="text-lg font-bold text-[#0F172A]">What You Will Learn</h2>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {learningObjectives.map((obj, idx) => (
              <li key={idx} className="flex items-start gap-2.5 text-sm text-[#0F172A]">
                <CheckCircle2 className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" />
                <span>{obj}</span>
              </li>
            ))}
          </ul>
        </section>

        {/* Bill of Materials */}
        {bomItems.length > 0 && (
          <section className="bg-white border border-[#E5E7EB] rounded-2xl p-5 sm:p-6 space-y-4 shadow-botanical">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <h2 className="text-lg font-bold text-[#0F172A] flex items-center gap-2">
                <Wrench className="w-5 h-5 text-[#2563EB]" />
                Bill of Materials (BOM)
              </h2>
              <a
                href="/parts"
                onClick={(e) => {
                  e.preventDefault();
                  navigate('/parts');
                }}
                className="text-xs font-semibold text-[#2563EB] hover:underline"
              >
                Shop All Spare Parts →
              </a>
            </div>
            <div className="divide-y divide-[#E5E7EB] border border-[#E5E7EB] rounded-xl overflow-hidden">
              {bomItems.map((item, idx) => {
                const targetHref = item.partSlug
                  ? `/product/${encodeURIComponent(item.partSlug)}`
                  : `/parts?q=${encodeURIComponent(item.name)}`;
                return (
                  <div
                    key={idx}
                    className="px-4 py-3 flex items-center justify-between gap-3 bg-white hover:bg-[#F7F8FA] transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#0F172A]">{item.name}</div>
                      {item.description && (
                        <div className="text-xs text-[#334155] truncate">{item.description}</div>
                      )}
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      {item.quantity && (
                        <span className="text-xs font-mono font-semibold text-[#334155]">
                          Qty: {item.quantity}
                        </span>
                      )}
                      <a
                        href={targetHref}
                        onClick={(e) => {
                          e.preventDefault();
                          navigate(targetHref);
                        }}
                        className="text-xs font-semibold text-[#2563EB] hover:underline whitespace-nowrap"
                      >
                        {item.partSlug ? 'View Part →' : 'Search Parts →'}
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Architecture & Gated Lab Notice */}
        <section className="grid grid-cols-1 md:grid-cols-12 gap-5">
          <div className="md:col-span-7 bg-white border border-[#E5E7EB] rounded-2xl p-5 sm:p-6 space-y-3 shadow-botanical">
            <h2 className="text-lg font-bold text-[#0F172A]">
              Architecture &amp; Wiring Overview
            </h2>
            <p className="text-sm text-[#334155] leading-relaxed">
              {project?.wiringInformation?.instructions ||
                `This ${title} build follows a modular three-stage electronics workflow: regulated power distribution, clean sensor/input signal routing into the microcontroller, and controlled actuator or display output. Always keep grounds common between external power rails and the microcontroller board, and verify pin labels before powering up.`}
            </p>
            {project?.safetyNotes && (
              <div className="p-3 rounded-xl bg-[#EFF6FF] border border-[#E5E7EB] text-xs text-[#1D4ED8]">
                <strong>Safety Note:</strong> {project.safetyNotes}
              </div>
            )}
          </div>

          <div className="md:col-span-5 bg-[#0F172A] text-white rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-4 shadow-botanical">
            <div className="space-y-2.5">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C4F82A]">
                <Lock className="w-3.5 h-3.5" />
                Included with Complete Project Kit
              </div>
              <h2 className="text-lg font-bold leading-snug">
                Unlock Full Code, Interactive Pinouts &amp; STEM Certificate
              </h2>
              <p className="text-xs text-white/80 leading-relaxed">
                Every verified {title} Kit purchase unlocks full 5-Step Learn firmware source code,
                interactive pin-by-pin wiring tables, guided troubleshooting, and a publicly
                verifiable student certificate.
              </p>
            </div>
            <a
              href={kitHref}
              onClick={(e) => {
                e.preventDefault();
                navigate(kitHref);
              }}
              className="h-10 px-4 rounded-xl bg-[#C4F82A] hover:bg-[#9BE63B] text-[#0F172A] text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              Get the Kit &amp; Unlock Lab <ArrowRight className="w-4 h-4" />
            </a>
          </div>
        </section>

        {/* Viva Preview */}
        <section className="bg-white border border-[#E5E7EB] rounded-2xl p-5 sm:p-6 space-y-4 shadow-botanical">
          <h2 className="text-lg font-bold text-[#0F172A]">
            Viva Preparation Preview (School &amp; College)
          </h2>
          <div className="space-y-3">
            {vivaPreview.map((item, idx) => (
              <div
                key={idx}
                className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E5E7EB] space-y-1.5"
              >
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#2563EB]">
                  {item.concept || 'Concept'}
                </div>
                <h3 className="text-sm font-bold text-[#0F172A]">{item.question}</h3>
                <p className="text-xs sm:text-sm text-[#334155] leading-relaxed">{item.answer}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Troubleshooting & FAQs */}
        <section className="bg-white border border-[#E5E7EB] rounded-2xl p-5 sm:p-6 space-y-3 shadow-botanical">
          <h2 className="text-lg font-bold text-[#0F172A]">Troubleshooting &amp; Build FAQs</h2>
          <div className="divide-y divide-[#E5E7EB]">
            {faqs.map((faq, idx) => {
              const isOpen = openFaq === idx;
              const panelId = `kit-guide-faq-${decodedSlug}-${idx}`;
              return (
                <div key={idx} className="py-3">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    className="w-full flex items-center justify-between gap-3 text-left text-sm font-semibold text-[#0F172A] cursor-pointer"
                  >
                    <span>{faq.question}</span>
                    <ChevronDown
                      className={`w-4 h-4 text-[#2563EB] shrink-0 transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                  {isOpen && (
                    <p id={panelId} role="region" className="mt-2 text-xs sm:text-sm text-[#334155] leading-relaxed">
                      {faq.answer}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
          <p className="pt-3 border-t border-[#E5E7EB] text-xs text-[#334155]">
            CraftoLearn (Crafto Learn / Crafto) by Origlena — {BRAND_REGIONAL_DISPATCH}
          </p>
        </section>
      </div>
    </div>
  );
};

const ComparisonGuideView: React.FC<{
  guide: ComparisonGuideConfig;
  navigate: (path: string) => void;
}> = ({ guide, navigate }) => {
  const { products } = useCatalog();
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  useEffect(() => {
    applyComparisonGuideStructuredData(guide);
  }, [guide]);

  const liveMatches = useMemo(() => {
    const list = Array.isArray(products) ? products : [];
    return matchInStockGuideProducts(list, guide, 6);
  }, [products, guide]);

  const relatedCategories = useMemo(() => {
    const list = Array.isArray(products) ? products : [];
    return guide.relatedCategoryPaths
      .map((p) => ALL_SEO_CATEGORIES.find((c) => c.path === p))
      .filter((c): c is NonNullable<typeof c> => {
        if (!c) return false;
        if (list.length === 0) return false;
        return list.some((item) => {
          if (item.status !== 'published') return false;
          const itemType = item.productType === 'part' ? 'part' : 'kit';
          if (itemType !== c.type) return false;
          const blob = `${item.name || ''} ${item.categoryName || ''} ${item.shortDescription || ''} ${item.description || ''}`;
          return matchesSeoCategory(blob, c);
        });
      });
  }, [guide, products]);

  const otherGuides = useMemo(
    () => SEO_COMPARISON_GUIDES.filter((g) => g.slug !== guide.slug),
    [guide]
  );

  return (
    <div className="bg-[#F7F8FA] min-h-screen animate-fade-slide-in">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 md:py-10 space-y-8">
        <nav aria-label="Breadcrumb" className="text-xs text-[#334155] flex flex-wrap items-center gap-1.5">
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
          <a
            href="/guides"
            onClick={(e) => {
              e.preventDefault();
              navigate('/guides');
            }}
            className="hover:text-[#2563EB]"
          >
            Guides
          </a>
          <span>/</span>
          <span className="font-semibold text-[#0F172A]">{guide.categoryLabel}</span>
        </nav>

        <article className="space-y-8">
          <header className="bg-white border border-[#E5E7EB] rounded-2xl p-5 sm:p-8 shadow-botanical space-y-4">
            <div className="flex flex-wrap items-center gap-3 text-xs font-semibold">
              <span className="text-[#2563EB] uppercase tracking-wider">{guide.categoryLabel}</span>
              <span className="text-[#475569]">Updated {guide.updatedDate}</span>
              <span className="text-[#475569]">{guide.readTime}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0F172A] tracking-[-0.025em] leading-tight">
              {guide.h1}
            </h1>
            <p className="text-sm sm:text-base text-[#334155] leading-relaxed">{guide.intro}</p>
          </header>

          {guide.tables.map((table, tIdx) => (
            <section
              key={tIdx}
              className="bg-white border border-[#E5E7EB] rounded-2xl p-5 sm:p-7 shadow-botanical space-y-4"
            >
              <div className="space-y-1">
                <h2 className="text-lg sm:text-xl font-extrabold text-[#0F172A]">{table.heading}</h2>
                {table.caption && (
                  <p className="text-xs sm:text-sm text-[#475569]">{table.caption}</p>
                )}
              </div>
              <div className="overflow-x-auto -mx-2 px-2">
                <table className="w-full min-w-[540px] border-collapse text-left text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b-2 border-[#E5E7EB] bg-[#F8FAFC]">
                      {table.columns.map((col, cIdx) => (
                        <th
                          key={cIdx}
                          scope="col"
                          className="py-3 px-3 font-extrabold text-[#0F172A] whitespace-nowrap"
                        >
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7EB]">
                    {table.rows.map((row, rIdx) => (
                      <tr key={rIdx} className="hover:bg-[#F8FAFC]/80">
                        {row.map((cell, cIdx) =>
                          cIdx === 0 ? (
                            <th
                              key={cIdx}
                              scope="row"
                              className="py-3 px-3 font-bold text-[#0F172A] align-top whitespace-nowrap"
                            >
                              {cell}
                            </th>
                          ) : (
                            <td key={cIdx} className="py-3 px-3 text-[#334155] align-top leading-relaxed">
                              {cell}
                            </td>
                          )
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ))}

          {guide.sections.map((sec, sIdx) => (
            <section
              key={sIdx}
              className="bg-white border border-[#E5E7EB] rounded-2xl p-5 sm:p-7 shadow-botanical space-y-3"
            >
              <h2 className="text-lg sm:text-xl font-extrabold text-[#0F172A]">{sec.heading}</h2>
              {sec.paragraphs.map((para, pIdx) => (
                <p key={pIdx} className="text-sm text-[#334155] leading-relaxed">
                  {para}
                </p>
              ))}
              {sec.bullets && sec.bullets.length > 0 && (
                <ul className="space-y-2 pt-1">
                  {sec.bullets.map((bullet, bIdx) => (
                    <li key={bIdx} className="flex items-start gap-2.5 text-sm text-[#334155]">
                      <CheckCircle2 className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" />
                      <span>{bullet}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}

          {guide.decisionCards && guide.decisionCards.length > 0 && (
            <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {guide.decisionCards.map((card, idx) => (
                <div
                  key={idx}
                  className="bg-white border border-[#E5E7EB] rounded-2xl p-5 sm:p-6 shadow-botanical flex flex-col gap-4"
                >
                  <h2 className="text-base sm:text-lg font-extrabold text-[#0F172A]">
                    {card.title}
                  </h2>
                  <ul className="space-y-2 flex-1">
                    {card.points.map((pt, pIdx) => (
                      <li key={pIdx} className="flex items-start gap-2 text-xs sm:text-sm text-[#334155]">
                        <CheckCircle2 className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                  <a
                    href={card.ctaHref}
                    onClick={(e) => {
                      e.preventDefault();
                      navigate(card.ctaHref);
                    }}
                    className="h-10 px-4 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    {card.ctaLabel} <ArrowRight className="w-3.5 h-3.5" />
                  </a>
                </div>
              ))}
            </section>
          )}

          {guide.limitations && guide.limitations.length > 0 && (
            <section
              role="note"
              aria-label="Honest limitations and prototype boundaries"
              className="bg-[#FFFBEB] border border-[#FDE68A] rounded-2xl p-5 sm:p-7 space-y-3"
            >
              <h2 className="text-lg font-extrabold text-[#92400E] flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-[#B45309] shrink-0" aria-hidden="true" />
                Honest Limitations &amp; Prototype Boundaries
              </h2>
              <ul className="space-y-2">
                {guide.limitations.map((lim, idx) => (
                  <li key={idx} className="flex items-start gap-2.5 text-sm text-[#78350F] leading-relaxed">
                    <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[#B45309] shrink-0" aria-hidden="true" />
                    <span>{lim}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {guide.vivaQuestions && guide.vivaQuestions.length > 0 && (
            <section
              aria-labelledby="guide-viva-heading"
              className="bg-white border border-[#E5E7EB] rounded-2xl p-5 sm:p-7 shadow-botanical space-y-4"
            >
              <h2 id="guide-viva-heading" className="text-lg sm:text-xl font-extrabold text-[#0F172A]">
                Viva Questions &amp; Answers (Exhibition Prep)
              </h2>
              <div className="space-y-3">
                {guide.vivaQuestions.map((item, idx) => (
                  <article
                    key={idx}
                    className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E5E7EB] space-y-1.5"
                  >
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[#2563EB]">
                      {item.concept}
                    </div>
                    <h3 className="text-sm font-bold text-[#0F172A]">{item.question}</h3>
                    <p className="text-xs sm:text-sm text-[#334155] leading-relaxed">{item.answer}</p>
                  </article>
                ))}
              </div>
            </section>
          )}

          {guide.checklist && guide.checklist.length > 0 && (
            <section className="bg-white border border-[#E5E7EB] rounded-2xl p-5 sm:p-7 shadow-botanical space-y-3">
              <h2 className="text-lg font-extrabold text-[#0F172A]">
                {guide.checklistTitle || 'Checklist'}
              </h2>
              <ul className="space-y-2.5">
                {guide.checklist.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2.5 text-sm text-[#334155]">
                    <CheckCircle2 className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {liveMatches.length > 0 && (
            <section className="bg-white border border-[#E5E7EB] rounded-2xl p-5 sm:p-7 shadow-botanical space-y-4">
              <h2 className="text-lg font-extrabold text-[#0F172A]">
                Matching Hardware In Stock Now
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {liveMatches.map((item) => (
                  <a
                    key={item.id}
                    href={`/product/${encodeURIComponent(item.slug)}`}
                    onClick={(e) => {
                      e.preventDefault();
                      navigate(`/product/${encodeURIComponent(item.slug)}`);
                    }}
                    className="p-3.5 rounded-xl bg-[#F8FAFC] hover:bg-[#EFF6FF] border border-[#E5E7EB] hover:border-[#BFDBFE] space-y-1.5 transition-colors"
                  >
                    <div className="text-sm font-bold text-[#0F172A] line-clamp-2">{item.name}</div>
                    {typeof item.price === 'number' && item.price > 0 && (
                      <div className="text-xs font-extrabold text-[#2563EB]">
                        ₹{item.price.toLocaleString('en-IN')}
                      </div>
                    )}
                  </a>
                ))}
              </div>
            </section>
          )}

          <section className="bg-[#0F172A] text-white rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
            <div className="space-y-1.5 max-w-xl">
              <h2 className="text-lg sm:text-xl font-extrabold">{guide.cta.heading}</h2>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                {guide.cta.description}
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5 shrink-0">
              <a
                href={guide.cta.primaryHref}
                onClick={(e) => {
                  e.preventDefault();
                  navigate(guide.cta.primaryHref);
                }}
                className="h-10 px-4 rounded-xl bg-[#C4F82A] hover:bg-[#B2E61E] text-[#0F172A] text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors"
              >
                {guide.cta.primaryLabel} <ArrowRight className="w-3.5 h-3.5" />
              </a>
              <a
                href={guide.cta.secondaryHref}
                onClick={(e) => {
                  e.preventDefault();
                  navigate(guide.cta.secondaryHref);
                }}
                className="h-10 px-4 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold inline-flex items-center transition-colors"
              >
                {guide.cta.secondaryLabel}
              </a>
            </div>
          </section>

          {guide.faqs.length > 0 && (
            <section className="bg-white border border-[#E5E7EB] rounded-2xl p-5 sm:p-7 shadow-botanical space-y-3">
              <h2 className="text-lg font-extrabold text-[#0F172A]">Frequently Asked Questions</h2>
              <div className="divide-y divide-[#E5E7EB]">
                {guide.faqs.map((faq, idx) => {
                  const isOpen = openFaq === idx;
                  const panelId = `comp-guide-faq-${guide.slug}-${idx}`;
                  return (
                    <div key={idx} className="py-3">
                      <button
                        type="button"
                        onClick={() => setOpenFaq(isOpen ? null : idx)}
                        aria-expanded={isOpen}
                        aria-controls={panelId}
                        className="w-full flex items-center justify-between gap-3 text-left text-sm font-bold text-[#0F172A] cursor-pointer"
                      >
                        <span>{faq.question}</span>
                        <ChevronDown
                          className={`w-4 h-4 text-[#2563EB] shrink-0 transition-transform ${
                            isOpen ? 'rotate-180' : ''
                          }`}
                          aria-hidden="true"
                        />
                      </button>
                      {isOpen && (
                        <p id={panelId} role="region" className="mt-2 text-xs sm:text-sm text-[#334155] leading-relaxed">
                          {faq.answer}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
              <p className="pt-3 border-t border-[#E5E7EB] text-xs text-[#334155]">
                CraftoLearn by Origlena — {BRAND_REGIONAL_DISPATCH}
              </p>
            </section>
          )}

          <section className="bg-white border border-[#E5E7EB] rounded-2xl p-5 sm:p-6 shadow-botanical space-y-4">
            <h2 className="text-base font-extrabold text-[#0F172A]">Related Categories &amp; Guides</h2>
            <div className="flex flex-wrap gap-2">
              {relatedCategories.map((cat) => (
                <a
                  key={cat.path}
                  href={cat.path}
                  onClick={(e) => {
                    e.preventDefault();
                    navigate(cat.path);
                  }}
                  className="px-3 py-1.5 rounded-xl bg-[#EFF6FF] hover:bg-[#DBEAFE] border border-[#BFDBFE] text-xs font-semibold text-[#2563EB] transition-colors"
                >
                  {cat.label}
                </a>
              ))}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
              {otherGuides.map((g) => (
                <a
                  key={g.slug}
                  href={g.path}
                  onClick={(e) => {
                    e.preventDefault();
                    navigate(g.path);
                  }}
                  className="p-3.5 rounded-xl bg-[#F8FAFC] hover:bg-[#EFF6FF] border border-[#E5E7EB] hover:border-[#BFDBFE] space-y-1 transition-colors"
                >
                  <div className="text-[11px] font-bold text-[#2563EB]">{g.readTime}</div>
                  <div className="text-xs sm:text-sm font-bold text-[#0F172A] leading-snug">{g.h1}</div>
                </a>
              ))}
            </div>
          </section>
        </article>
      </div>
    </div>
  );
};
