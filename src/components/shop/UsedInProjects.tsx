import React, { useEffect, useState } from 'react';
import { Sparkles, Clock, ArrowRight, BookOpen } from 'lucide-react';
import { Product, Project } from '../../types';
import { projectService } from '../../services/projectService';
import { projectShopIntegrationService } from '../../services/projectShopIntegrationService';

interface UsedInProjectsProps {
  product: Product;
  navigate: (path: string) => void;
}

export const UsedInProjects: React.FC<UsedInProjectsProps> = ({ product, navigate }) => {
  const [projects, setProjects] = useState<Project[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;
    const loadProjects = async () => {
      try {
        const allPublished = await projectService.getPublishedProjects();
        if (isMounted) {
          const matched = projectShopIntegrationService.getProjectsUsingProduct(product, allPublished || []);
          setProjects(matched);
        }
      } catch (err) {
        console.error('Error fetching projects for product association:', err);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    loadProjects();
    return () => {
      isMounted = false;
    };
  }, [product.id, product.name, product.projectId]);

  if (isLoading || projects.length === 0) {
    return null;
  }

  return (
    <div id="used-in-projects-section" className="bg-white rounded-2xl border border-stone-200/90 p-6 sm:p-8 shadow-xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-5 border-b border-stone-100">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-teal-50 border border-teal-100 text-teal-800 text-xs font-bold uppercase tracking-wider mb-2">
            <Sparkles className="w-3.5 h-3.5 text-teal-600" />
            Interactive Learning Kits
          </div>
          <h3 className="text-xl font-bold text-stone-900">Featured in STEM Projects</h3>
          <p className="text-stone-600 text-xs sm:text-sm mt-1">
            This component is a core hardware part in {projects.length} guided CraftoLearn build {projects.length === 1 ? 'kit' : 'kits'}.
          </p>
        </div>

        <button
          type="button"
          onClick={() => navigate('/projects')}
          className="text-teal-700 hover:text-teal-900 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
        >
          <span>All STEM Projects</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 mt-6">
        {projects.map((project) => (
          <div
            key={project.id}
            onClick={() => navigate(`/projects/${project.slug}`)}
            className="group rounded-xl border border-stone-200/80 bg-[#FAFAF8] hover:bg-white hover:border-teal-300 hover:shadow-md transition-all cursor-pointer flex flex-col overflow-hidden"
          >
            {/* Image */}
            <div className="relative aspect-16/9 bg-stone-100 overflow-hidden border-b border-stone-200/60">
              {project.coverImage || project.thumbnail ? (
                <img
                  src={project.coverImage || project.thumbnail}
                  alt={project.title}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  loading="lazy"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-stone-400">
                  <BookOpen className="w-8 h-8" />
                </div>
              )}

              <div className="absolute top-2.5 left-2.5">
                <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-white/90 backdrop-blur-xs text-stone-800 shadow-2xs border border-stone-200/80">
                  {project.difficulty}
                </span>
              </div>
            </div>

            {/* Content */}
            <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
              <div>
                <h4 className="font-bold text-stone-900 text-sm group-hover:text-teal-800 transition-colors line-clamp-1">
                  {project.title}
                </h4>
                <p className="text-xs text-stone-600 line-clamp-2 mt-1 leading-relaxed">
                  {project.shortDescription || project.description}
                </p>
              </div>

              <div className="pt-2 border-t border-stone-200/60 flex items-center justify-between text-xs text-stone-500">
                <div className="flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-stone-400" />
                  <span>{project.estimatedBuildTime || project.estimatedTime || '2-3 hrs'}</span>
                </div>

                <span className="text-teal-700 font-bold group-hover:translate-x-0.5 transition-transform inline-flex items-center gap-0.5">
                  View Kit &rarr;
                </span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
