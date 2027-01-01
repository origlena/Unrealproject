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

    void loadProjects();
    return () => {
      isMounted = false;
    };
  }, [product.id, product.name, product.projectId]);

  if (isLoading || projects.length === 0) {
    return null;
  }

  return (
    <div id="used-in-projects-section" className="bg-white rounded-2xl border border-[#E5E7EB] p-5 sm:p-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E5E7EB]">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#DBEAFE] text-[#2563EB] text-[10px] font-bold uppercase tracking-wider mb-1.5">
            <Sparkles className="w-3 h-3" />
            Interactive Learning Kits
          </div>
          <h3 className="text-lg font-extrabold text-[#0F172A]">Featured in STEM Projects</h3>
          <p className="text-[#334155] text-xs mt-0.5">
            Core hardware part inside {projects.length} guided CraftoLearn build {projects.length === 1 ? 'kit' : 'kits'}.
          </p>
        </div>

        <button
          type="button"
          onClick={() => navigate('/projects')}
          className="text-[#2563EB] hover:text-[#1D4ED8] text-xs font-bold inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0"
        >
          <span>All Projects</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mt-5">
        {projects.map((project) => (
          <div
            key={project.id}
            onClick={() => navigate(`/projects/${project.slug}`)}
            className="group rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] hover:bg-white hover:border-[#2563EB]/40 transition-all cursor-pointer flex flex-col overflow-hidden"
          >
            <div className="relative aspect-16/9 bg-[#F1F5F9] overflow-hidden">
              {project.coverImage || project.thumbnail ? (
                <img
                  src={project.coverImage || project.thumbnail}
                  alt={project.title}
                  width={400}
                  height={300}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  loading="lazy"
                  decoding="async"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-[#64748B]">
                  <BookOpen className="w-7 h-7" />
                </div>
              )}

              <div className="absolute top-2 left-2">
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/95 text-[#0F172A] border border-[#E5E7EB]">
                  {project.difficulty}
                </span>
              </div>
            </div>

            <div className="p-3.5 flex-1 flex flex-col justify-between gap-2.5">
              <div>
                <h4 className="font-bold text-[#0F172A] text-sm group-hover:text-[#2563EB] transition-colors line-clamp-1">
                  {project.title}
                </h4>
                <p className="text-xs text-[#334155] line-clamp-2 mt-0.5 leading-relaxed">
                  {project.shortDescription || project.description}
                </p>
              </div>

              <div className="pt-2 border-t border-[#E5E7EB] flex items-center justify-between text-[11px] text-[#334155]">
                <div className="flex items-center gap-1">
                  <Clock className="w-3 h-3 text-[#64748B]" />
                  <span>{project.estimatedBuildTime || project.estimatedTime || '2-3 hrs'}</span>
                </div>

                <span className="text-[#2563EB] font-bold group-hover:translate-x-0.5 transition-transform inline-flex items-center gap-0.5">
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
