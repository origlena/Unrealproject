import React, { useEffect, useMemo, useState } from 'react';
import {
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
import { applyGuideStructuredData } from '../utils/seoManager';
import { BRAND_REGIONAL_DISPATCH } from '../config/seoCategories';

interface GuideDetailPageProps {
  slug: string;
  navigate: (path: string) => void;
}

export const GuideDetailPage: React.FC<GuideDetailPageProps> = ({ slug, navigate }) => {
  const { projects, products, kits, loading } = useCatalog();
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const decodedSlug = useMemo(() => {
    try {
      return decodeURIComponent(slug || '');
    } catch {
      return slug || '';
    }
  }, [slug]);

  const project = useMemo(
    () => (Array.isArray(projects) ? projects.find((p) => p.slug === decodedSlug) : undefined),
    [projects, decodedSlug]
  );

  const fallbackKit = useMemo(
    () => (Array.isArray(kits) ? kits.find((k) => k.slug === decodedSlug) : undefined),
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
        p.slug === decodedSlug ||
        (project?.id && p.projectId === project.id) ||
        p.linkedProjectSlug === decodedSlug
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
        question: `What is included in the public ${title} guide vs the Digital Lab?`,
        answer:
          'This public guide gives you the project overview, Bill of Materials (BOM), wiring summary, troubleshooting preview, and starter viva questions. Purchasing the complete Project Kit unlocks the full Digital Lab with tested firmware code, interactive pinouts, offline Workbench mode, and a verified STEM certificate.',
      },
      {
        question: 'Can I buy individual spare parts listed in the BOM?',
        answer:
          'Yes. Click any component in the Bill of Materials above to search matching microcontrollers, sensors, drivers, or wires in /parts. Orders above ₹999 qualify for free Pan-India delivery.',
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
          text: 'Upload the tested firmware inside the CraftoLearn Digital Lab and verify readings.',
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
                        Find Part →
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
                Every verified {title} Kit purchase unlocks full Digital Lab firmware source code,
                interactive pin-by-pin wiring tables, offline Workbench mode, and a publicly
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
              return (
                <div key={idx} className="py-3">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full flex items-center justify-between gap-3 text-left text-sm font-semibold text-[#0F172A] cursor-pointer"
                  >
                    <span>{faq.question}</span>
                    <ChevronDown
                      className={`w-4 h-4 text-[#2563EB] shrink-0 transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <p className="mt-2 text-xs sm:text-sm text-[#334155] leading-relaxed">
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
