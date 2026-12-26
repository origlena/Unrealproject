import React, { useEffect, useState } from 'react';
import { Project, Product, Category } from '../types';
import { projectService } from '../services/projectService';
import { productService } from '../services/productService';
import { categoryService } from '../services/categoryService';
import { ProjectCard } from '../components/projects/ProjectCard';
import { getInitialQueryParam } from '../utils/storefront';
import { Search, RefreshCw, Layers, AlertCircle } from 'lucide-react';

interface ProjectsPageProps {
  navigate: (path: string) => void;
}

export const ProjectsPage: React.FC<ProjectsPageProps> = ({ navigate }) => {
  const [projects, setProjects] = useState<Project[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState(() => getInitialQueryParam(window.location.search, 'q'));
  const [selectedCategory, setSelectedCategory] = useState<string>(() => getInitialQueryParam(window.location.search, 'category') || 'all');
  const [selectedDifficulty, setSelectedDifficulty] = useState<string>('all');

  const loadData = async () => {
    try {
      setLoading(true);
      setError(null);

      const [projectsData, productsData, categoriesData] = await Promise.all([
        projectService.getPublishedProjects(),
        productService.getPublishedProducts(),
        categoryService.getCategories().catch(() => [] as Category[]),
      ]);

      setProjects(projectsData || []);
      setProducts(productsData || []);
      setCategories(categoriesData || []);
    } catch (err: any) {
      console.error('Error loading projects:', err);
      setError('Could not load project kits. Please check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const getConnectedProduct = (project: Project): Product | null => {
    if (project.productId) {
      const found = products.find((p) => p.id === project.productId);
      if (found) return found;
    }
    const foundByProjId = products.find((p) => p.projectId === project.id);
    return foundByProjId || null;
  };

  const availableCategoryNames = React.useMemo(() => {
    const names = new Set<string>();
    categories.forEach((c) => {
      if (c.name) names.add(c.name);
    });
    projects.forEach((p) => {
      if (p.category) names.add(p.category);
    });
    return Array.from(names).sort();
  }, [categories, projects]);

  const filteredProjects = projects.filter((p) => {
    const query = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !query ||
      p.title.toLowerCase().includes(query) ||
      (p.shortDescription && p.shortDescription.toLowerCase().includes(query)) ||
      (p.description && p.description.toLowerCase().includes(query)) ||
      (p.category && p.category.toLowerCase().includes(query));

    const matchesCategory =
      selectedCategory === 'all' ||
      (p.category && p.category.toLowerCase() === selectedCategory.toLowerCase());

    const matchesDiff =
      selectedDifficulty === 'all' || p.difficulty === selectedDifficulty;

    return matchesSearch && matchesCategory && matchesDiff;
  });

  const hasFilters = Boolean(searchQuery || selectedCategory !== 'all' || selectedDifficulty !== 'all');

  return (
    <div className="bg-[#F8FAFC] min-h-screen">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 md:py-10 space-y-5">
        {/* Tight Left-Aligned Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 pb-4 border-b border-[#E2E8F0]">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0F172A] tracking-tight">
              Project Kits
            </h1>
            <p className="text-xs sm:text-sm text-[#64748B] mt-1">
              Complete hardware kits paired with wiring diagrams, firmware, and digital lab guides.
            </p>
          </div>
          <span className="text-xs font-mono text-[#64748B] tabular-nums shrink-0">
            {filteredProjects.length} {filteredProjects.length === 1 ? 'KIT' : 'KITS'}
          </span>
        </div>

        {/* Single Compact Search + Difficulty Row */}
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter projects by name or topic..."
              className="w-full h-10 pl-9 pr-3 bg-white border border-[#E2E8F0] focus:border-[#1D4ED8] rounded-xl text-sm text-[#0F172A] placeholder:text-[#64748B] outline-hidden transition-colors"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <select
              value={selectedDifficulty}
              onChange={(e) => setSelectedDifficulty(e.target.value)}
              aria-label="Filter by project difficulty"
              className="h-10 px-3 bg-white border border-[#E2E8F0] focus:border-[#1D4ED8] rounded-xl text-xs font-mono font-semibold text-[#0F172A] outline-hidden cursor-pointer flex-1 sm:flex-none"
            >
              <option value="all">All Levels</option>
              <option value="Beginner">Beginner</option>
              <option value="Intermediate">Intermediate</option>
              <option value="Advanced">Advanced</option>
            </select>

            <button
              type="button"
              onClick={loadData}
              disabled={loading}
              className="h-10 w-10 bg-white border border-[#E2E8F0] hover:border-[#CBD5E1] rounded-xl text-[#64748B] hover:text-[#0F172A] flex items-center justify-center transition-colors cursor-pointer shrink-0"
              title="Refresh Projects"
              aria-label="Refresh Projects"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Horizontal Scrollable Category Strip */}
        {availableCategoryNames.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`h-8 px-3 rounded-lg text-xs font-mono font-semibold whitespace-nowrap border transition-colors cursor-pointer shrink-0 ${
                selectedCategory === 'all'
                  ? 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]'
                  : 'bg-white text-[#334155] border-[#E2E8F0] hover:border-[#CBD5E1] hover:text-[#0F172A]'
              }`}
            >
              All ({projects.length})
            </button>

            {availableCategoryNames.map((catName) => {
              const count = projects.filter(
                (p) => p.category && p.category.toLowerCase() === catName.toLowerCase()
              ).length;
              const isActive = selectedCategory.toLowerCase() === catName.toLowerCase();
              return (
                <button
                  key={catName}
                  type="button"
                  onClick={() => setSelectedCategory(catName)}
                  className={`h-8 px-3 rounded-lg text-xs font-mono font-semibold whitespace-nowrap border transition-colors cursor-pointer shrink-0 ${
                    isActive
                      ? 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]'
                      : 'bg-white text-[#334155] border-[#E2E8F0] hover:border-[#CBD5E1] hover:text-[#0F172A]'
                  }`}
                >
                  {catName}{count > 0 ? ` (${count})` : ''}
                </button>
              );
            })}

            {hasFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategory('all');
                  setSelectedDifficulty('all');
                }}
                className="h-8 px-2.5 text-xs font-mono font-semibold text-[#1D4ED8] hover:underline whitespace-nowrap cursor-pointer shrink-0"
              >
                Reset
              </button>
            )}
          </div>
        )}

        {/* Grid */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="bg-white border border-[#E4E4DF] rounded-xl overflow-hidden animate-pulse">
                <div className="aspect-[4/3] bg-[#F4F4F1] border-b border-[#E4E4DF]" />
                <div className="p-4 space-y-2.5">
                  <div className="h-3 w-20 bg-[#F4F4F1] rounded" />
                  <div className="h-4 w-3/4 bg-[#F4F4F1] rounded" />
                  <div className="h-3 w-full bg-[#F4F4F1] rounded" />
                  <div className="pt-3 border-t border-[#E4E4DF] flex justify-between items-center">
                    <div className="h-5 w-16 bg-[#F4F4F1] rounded" />
                    <div className="h-9 w-24 bg-[#F4F4F1] rounded-lg" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="py-12 text-center bg-white border border-[#E4E4DF] rounded-xl p-6 max-w-md mx-auto space-y-3">
            <AlertCircle className="w-8 h-8 text-rose-500 mx-auto" />
            <h3 className="text-base font-bold text-[#111111]">Unable to load project kits</h3>
            <p className="text-xs text-[#5C5C56]">{error}</p>
            <button
              type="button"
              onClick={loadData}
              className="px-5 py-2 bg-[#111111] hover:bg-[#262626] text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : filteredProjects.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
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
        ) : (
          <div className="py-16 text-center bg-white border border-[#E4E4DF] rounded-xl p-6 max-w-md mx-auto space-y-3">
            <div className="w-10 h-10 rounded-lg bg-[#F4F4F1] border border-[#E4E4DF] flex items-center justify-center mx-auto text-[#5C5C56]">
              <Layers className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-[#111111]">
              {projects.length === 0 ? 'No project kits available' : 'No matching kits found'}
            </h3>
            <p className="text-xs text-[#5C5C56]">
              {projects.length === 0
                ? 'New STEM kits are being prepared. Check back soon.'
                : 'Try adjusting your search or clearing active filters.'}
            </p>
            {hasFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategory('all');
                  setSelectedDifficulty('all');
                }}
                className="px-5 py-2 bg-[#111111] hover:bg-[#262626] text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
              >
                Clear Filters
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
