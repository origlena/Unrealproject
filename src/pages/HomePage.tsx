import React, { useEffect, useState } from 'react';
import { Category, Product, Project } from '../types';
import { productService } from '../services/productService';
import { projectService } from '../services/projectService';
import { categoryService } from '../services/categoryService';
import { ProjectCard } from '../components/projects/ProjectCard';
import { ProductCard } from '../components/shop/ProductCard';
import { HomeBannerCarousel } from '../components/home/HomeBannerCarousel';
import { HomeIncludedFeatures } from '../components/home/HomeIncludedFeatures';
import { HomeReviewsSection } from '../components/home/HomeReviewsSection';
import { BRAND, getWhatsAppHref } from '../config/brand';
import {
  ArrowRight,
  ShoppingBag,
  BookOpen,
  ShieldCheck,
  Award,
  Cpu,
  MessageCircle,
  Zap,
} from 'lucide-react';

interface HomePageProps {
  navigate: (path: string) => void;
}

export const HomePage: React.FC<HomePageProps> = ({ navigate }) => {
  const [featuredProjects, setFeaturedProjects] = useState<Project[]>([]);
  const [featuredProducts, setFeaturedProducts] = useState<Product[]>([]);
  const [allProducts, setAllProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadHomeData = async () => {
      try {
        setLoading(true);
        const [projs, prods, cats] = await Promise.all([
          projectService.getPublishedProjects(),
          productService.getPublishedProducts(),
          categoryService.getCategories(),
        ]);

        setFeaturedProjects(projs);
        setAllProducts(prods);
        setFeaturedProducts(prods.slice(0, 4));
        setCategories(cats);
      } catch (err) {
        console.error('Error loading homepage data:', err);
      } finally {
        setLoading(false);
      }
    };

    loadHomeData();
  }, []);

  const getConnectedProduct = (project: Project): Product | null => {
    if (project.productId) {
      const found = allProducts.find((p) => p.id === project.productId);
      if (found) return found;
    }
    const foundByProjId = allProducts.find((p) => p.projectId === project.id);
    return foundByProjId || null;
  };

  const filteredProjects =
    selectedCategory === 'all'
      ? featuredProjects
      : featuredProjects.filter((p) => p.category === selectedCategory || p.tags?.includes(selectedCategory));

  return (
    <div className="flex flex-col min-h-screen bg-[#F7F7F5] text-[#111111] font-sans">
      {/* 1. HERO BANNER + INCLUDED STRIP */}
      <section className="bg-white border-b border-[#E4E4DF] pt-4 pb-8 md:py-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6 md:space-y-8">
          <HomeBannerCarousel navigate={navigate} />
          <HomeIncludedFeatures navigate={navigate} />
        </div>
      </section>

      {/* 2. FEATURED PROJECTS */}
      <section className="py-8 md:py-12 px-4 sm:px-6 lg:px-8 border-b border-[#E4E4DF] bg-[#F7F7F5]">
        <div className="max-w-7xl mx-auto space-y-5">
          <div className="flex items-end justify-between gap-4">
            <div>
              <span className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[#FF4D00]">
                Hardware Kits
              </span>
              <h2 className="text-xl sm:text-3xl font-extrabold text-[#111111] tracking-tight mt-0.5">
                Projects Worth Building
              </h2>
            </div>

            {featuredProjects.length > 0 && (
              <button
                type="button"
                onClick={() => navigate('/projects')}
                className="text-xs font-mono font-semibold text-[#111111] hover:text-[#FF4D00] inline-flex items-center gap-1 cursor-pointer shrink-0 transition-colors"
              >
                <span>View all</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {categories.length > 0 && (
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
              <button
                type="button"
                onClick={() => setSelectedCategory('all')}
                className={`h-8 px-3 rounded-lg text-xs font-mono font-semibold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  selectedCategory === 'all'
                    ? 'bg-[#111111] text-white border-[#111111]'
                    : 'bg-white text-[#5C5C56] border-[#E4E4DF] hover:border-[#C8C8C0] hover:text-[#111111]'
                }`}
              >
                All
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.name)}
                  className={`h-8 px-3 rounded-lg text-xs font-mono font-semibold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    selectedCategory === cat.name
                      ? 'bg-[#111111] text-white border-[#111111]'
                      : 'bg-white text-[#5C5C56] border-[#E4E4DF] hover:border-[#C8C8C0] hover:text-[#111111]'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          )}

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
              {[1, 2, 3].map((i) => (
                <div key={i} className="bg-white border border-[#E4E4DF] rounded-xl overflow-hidden animate-pulse">
                  <div className="aspect-[4/3] bg-[#F4F4F1] border-b border-[#E4E4DF]" />
                  <div className="p-4 space-y-2.5">
                    <div className="h-3 w-20 bg-[#F4F4F1] rounded" />
                    <div className="h-4 w-3/4 bg-[#F4F4F1] rounded" />
                    <div className="h-3 w-full bg-[#F4F4F1] rounded" />
                  </div>
                </div>
              ))}
            </div>
          ) : filteredProjects.length > 0 ? (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
                {filteredProjects.map((project) => (
                  <ProjectCard
                    key={project.id}
                    project={project}
                    connectedProduct={getConnectedProduct(project)}
                    onView={(slug) => navigate(`/projects/${slug}`)}
                    onOrderKit={(slug) => navigate(`/order-kit/${slug}`)}
                  />
                ))}
              </div>
              <button
                type="button"
                onClick={() => navigate('/projects')}
                className="w-full h-10 bg-white hover:bg-[#F4F4F1] border border-[#E4E4DF] hover:border-[#C8C8C0] rounded-lg text-xs font-mono font-semibold text-[#111111] transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span>Browse All Kits</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </>
          ) : (
            <div className="py-12 text-center border border-[#E4E4DF] bg-white rounded-xl p-6 space-y-3">
              <h3 className="text-sm font-bold text-[#111111]">No projects found in this category</h3>
              <button
                type="button"
                onClick={() => setSelectedCategory('all')}
                className="px-4 py-2 bg-[#111111] hover:bg-[#262626] text-white rounded-lg text-xs font-semibold cursor-pointer"
              >
                Show All Projects
              </button>
            </div>
          )}
        </div>
      </section>

      {/* 3. HOW IT WORKS */}
      <section className="py-8 md:py-12 px-4 sm:px-6 lg:px-8 border-b border-[#E4E4DF] bg-white">
        <div className="max-w-7xl mx-auto space-y-6">
          <div>
            <span className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[#FF4D00]">
              Workflow
            </span>
            <h2 className="text-xl sm:text-3xl font-extrabold text-[#111111] tracking-tight mt-0.5">
              How CraftoLearn Works
            </h2>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {[
              { step: '01', icon: ShoppingBag, title: 'Choose a Kit', desc: 'Pick a hardware kit matched to your track and skill level.' },
              { step: '02', icon: Cpu, title: 'Build Hardware', desc: 'Assemble tested boards, sensors, and custom enclosures.' },
              { step: '03', icon: BookOpen, title: 'Digital Lab', desc: 'Follow interactive pinouts, wiring checks, and code guides.' },
              { step: '04', icon: Award, title: 'Get Certified', desc: 'Submit build evidence to earn a verifiable certificate.' },
            ].map((item) => (
              <div
                key={item.step}
                className="p-4 sm:p-5 rounded-xl border border-[#E4E4DF] bg-[#F7F7F5] space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono font-bold text-[#5C5C56]">{item.step}</span>
                  <item.icon className="w-4 h-4 text-[#FF4D00]" />
                </div>
                <h3 className="text-sm font-bold text-[#111111]">{item.title}</h3>
                <p className="text-xs text-[#5C5C56] leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 4. FEATURED SHOP PARTS */}
      <section className="py-8 md:py-12 px-4 sm:px-6 lg:px-8 border-b border-[#E4E4DF] bg-[#F7F7F5]">
        <div className="max-w-7xl mx-auto space-y-5">
          <div className="flex items-end justify-between gap-4">
            <div>
              <span className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[#FF4D00]">
                Components
              </span>
              <h2 className="text-xl sm:text-3xl font-extrabold text-[#111111] tracking-tight mt-0.5">
                Parts &amp; Spares
              </h2>
            </div>

            {featuredProducts.length > 0 && (
              <button
                type="button"
                onClick={() => navigate('/shop')}
                className="text-xs font-mono font-semibold text-[#111111] hover:text-[#FF4D00] inline-flex items-center gap-1 cursor-pointer shrink-0 transition-colors"
              >
                <span>View all</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="bg-white border border-[#E4E4DF] rounded-xl overflow-hidden animate-pulse">
                  <div className="aspect-[4/3] bg-[#F4F4F1] border-b border-[#E4E4DF]" />
                  <div className="p-4 space-y-2.5">
                    <div className="h-3 w-16 bg-[#F4F4F1] rounded" />
                    <div className="h-4 w-3/4 bg-[#F4F4F1] rounded" />
                  </div>
                </div>
              ))}
            </div>
          ) : featuredProducts.length > 0 ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
                {featuredProducts.map((prod) => (
                  <ProductCard
                    key={prod.id}
                    product={prod}
                    onView={(slug) => navigate(`/products/${slug}`)}
                  />
                ))}
              </div>
              <button
                type="button"
                onClick={() => navigate('/shop')}
                className="w-full h-10 bg-white hover:bg-[#F4F4F1] border border-[#E4E4DF] hover:border-[#C8C8C0] rounded-lg text-xs font-mono font-semibold text-[#111111] transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span>Browse All Components</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </>
          ) : (
            <div className="py-12 text-center border border-[#E4E4DF] bg-white rounded-xl p-6 space-y-3">
              <h3 className="text-sm font-bold text-[#111111]">Components catalog coming soon</h3>
              <button
                type="button"
                onClick={() => navigate('/projects')}
                className="px-4 py-2 bg-[#111111] hover:bg-[#262626] text-white font-semibold text-xs rounded-lg cursor-pointer"
              >
                Explore Projects
              </button>
            </div>
          )}
        </div>
      </section>

      {/* 5. VALUE PILLARS */}
      <section className="py-8 md:py-12 px-4 sm:px-6 lg:px-8 border-b border-[#E4E4DF] bg-white">
        <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
          {[
            { icon: Zap, title: 'Pre-Tested Hardware', desc: 'Every sensor, board, and enclosure is checked before dispatch so builds work out of the box.' },
            { icon: BookOpen, title: 'Interactive Documentation', desc: 'Pinout maps, wiring steps, and annotated firmware inside your unlocked digital lab.' },
            { icon: ShieldCheck, title: 'Direct Support', desc: 'Reach our team directly for wiring checks, replacement parts, or school inquiries.' },
          ].map((pillar) => (
            <div key={pillar.title} className="p-5 rounded-xl border border-[#E4E4DF] bg-[#F7F7F5] space-y-2">
              <pillar.icon className="w-4 h-4 text-[#FF4D00]" />
              <h3 className="text-sm font-bold text-[#111111]">{pillar.title}</h3>
              <p className="text-xs text-[#5C5C56] leading-relaxed">{pillar.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 6. REVIEWS */}
      <section className="px-4 sm:px-6 lg:px-8 bg-[#F7F7F5]">
        <div className="max-w-7xl mx-auto">
          <HomeReviewsSection navigate={navigate} />
        </div>
      </section>

      {/* 7. FINAL CTA */}
      <section className="py-10 md:py-14 px-4 sm:px-6 lg:px-8 bg-[#111111] text-white border-t border-zinc-800">
        <div className="max-w-3xl mx-auto text-center space-y-4">
          <h2 className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight">
            Ready to build something real?
          </h2>
          <p className="text-xs sm:text-sm text-zinc-400 max-w-lg mx-auto">
            Order a complete hardware kit, unlock its digital lab, and earn a verified project credential.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => navigate('/projects')}
              className="h-10 px-6 bg-[#FF4D00] hover:bg-[#E04400] text-white font-semibold text-xs rounded-lg transition-colors inline-flex items-center gap-1.5 cursor-pointer"
            >
              <span>Explore Kits</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            {getWhatsAppHref() ? (
              <a
                href={getWhatsAppHref()!}
                target="_blank"
                rel="noopener noreferrer"
                className="h-10 px-5 bg-zinc-900 hover:bg-zinc-800 text-white border border-zinc-700 font-semibold text-xs rounded-lg transition-colors inline-flex items-center gap-1.5 cursor-pointer"
              >
                <MessageCircle className="w-3.5 h-3.5 text-[#FF4D00]" />
                <span>WhatsApp Support</span>
              </a>
            ) : (
              <button
                type="button"
                onClick={() => navigate('/contact')}
                className="h-10 px-5 bg-zinc-900 hover:bg-zinc-800 text-white border border-zinc-700 font-semibold text-xs rounded-lg transition-colors inline-flex items-center gap-1.5 cursor-pointer"
              >
                <MessageCircle className="w-3.5 h-3.5 text-[#FF4D00]" />
                <span>Contact {BRAND.name}</span>
              </button>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};
