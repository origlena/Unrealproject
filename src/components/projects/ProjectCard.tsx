import React, { useState } from 'react';
import { Project, Product } from '../../types';
import { ArrowRight, Cpu } from 'lucide-react';
import { WishlistButton } from '../common/WishlistButton';

interface ProjectCardProps {
  project: Project;
  connectedProduct?: Product | null;
  onView: (slug: string) => void;
  onOrderKit?: (slug: string) => void;
}

export const ProjectCard: React.FC<ProjectCardProps> = ({ project, connectedProduct, onView }) => {
  const [imgError, setImgError] = useState(false);
  const imageUrl = project.coverImage || project.thumbnail;
  const time = project.estimatedBuildTime || project.estimatedTime;
  const price = connectedProduct ? connectedProduct.price : undefined;

  const rawStock = connectedProduct?.stock !== undefined ? connectedProduct.stock : (project as { stock?: number }).stock;
  const hasStockInfo = rawStock !== undefined && rawStock !== null;
  const stockCount = hasStockInfo ? Number(rawStock) : null;
  const isOutOfStock = stockCount !== null && stockCount <= 0;
  const isLowStock = stockCount !== null && stockCount > 0 && stockCount <= 5;

  const specParts = [project.difficulty, time].filter(Boolean).map((s) => String(s).toUpperCase());

  return (
    <article
      id={`project-card-${project.id}`}
      onClick={() => onView(project.slug)}
      className="group flex flex-col bg-white rounded-xl border border-[#E4E4DF] hover:border-[#C8C8C0] transition-colors overflow-hidden cursor-pointer h-full"
    >
      {/* Media */}
      <div className="relative aspect-[4/3] w-full border-b border-[#E4E4DF] overflow-hidden technical-grid">
        {imageUrl && !imgError ? (
          <img
            src={imageUrl}
            alt={project.title}
            onError={() => setImgError(true)}
            className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
            referrerPolicy="no-referrer"
            loading="lazy"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center gap-2">
            <div className="w-10 h-10 rounded-lg bg-white border border-[#E4E4DF] flex items-center justify-center text-[#5C5C56]">
              <Cpu className="w-5 h-5" />
            </div>
            <span className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[#5C5C56]">
              {project.category || 'STEM HARDWARE KIT'}
            </span>
          </div>
        )}

        {/* Top-Right Wishlist */}
        <div className="absolute top-2.5 right-2.5 z-10">
          <WishlistButton
            type="project"
            id={project.id}
            itemTitle={project.title}
            size="sm"
            className="bg-white/95 border border-[#E4E4DF]"
          />
        </div>

        {/* Bottom-Left Translucent Mono Spec Tag */}
        {specParts.length > 0 && (
          <div className="absolute bottom-2.5 left-2.5 z-10 px-2 py-1 bg-[#111111]/80 backdrop-blur-xs text-white text-[10px] font-mono font-semibold tracking-wider rounded-md">
            {specParts.join(' · ')}
          </div>
        )}
      </div>

      {/* Body */}
      <div className="flex flex-col flex-1 p-4 gap-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-mono font-semibold uppercase tracking-wider text-[#5C5C56] truncate">
            {project.category || 'PROJECT KIT'}
          </span>
          {hasStockInfo && (
            <span className="inline-flex items-center gap-1.5 text-[10px] font-mono text-[#5C5C56] shrink-0">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  isOutOfStock ? 'bg-rose-500' : isLowStock ? 'bg-amber-500' : 'bg-emerald-500'
                }`}
              />
              {isOutOfStock ? 'Out of stock' : isLowStock ? `${stockCount} left` : 'In stock'}
            </span>
          )}
        </div>

        <h3 className="text-[15px] font-bold text-[#111111] leading-snug line-clamp-2 group-hover:text-[#FF4D00] transition-colors">
          {project.title}
        </h3>

        <p className="text-xs text-[#5C5C56] line-clamp-1 leading-relaxed">
          {project.shortDescription || project.description}
        </p>

        {/* Bottom Price + Single Primary Action */}
        <div className="pt-3 mt-auto border-t border-[#E4E4DF] flex items-center justify-between gap-3">
          <div className="min-w-0">
            {price !== undefined ? (
              <span className="text-base font-mono font-bold text-[#111111] tabular-nums">
                ₹{price.toLocaleString('en-IN')}
              </span>
            ) : (
              <span className="text-xs font-mono font-semibold text-[#5C5C56] uppercase">
                Kit + Lab
              </span>
            )}
          </div>

          <button
            type="button"
            id={`view-kit-btn-${project.id}`}
            onClick={(e) => {
              e.stopPropagation();
              onView(project.slug);
            }}
            className="h-9 px-3.5 bg-[#111111] hover:bg-[#262626] text-white rounded-lg text-xs font-semibold transition-colors inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <span>View Kit</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </article>
  );
};
