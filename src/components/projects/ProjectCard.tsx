import React, { memo, useState } from 'react';
import { Project, Product } from '../../types';
import { ArrowRight, Cpu, Sparkles } from 'lucide-react';
import { WishlistButton } from '../common/WishlistButton';
import { computeDiscountPercent } from '../../utils/storefront';
import { getPrefetchHandlers } from '../../utils/prefetch';

interface ProjectCardProps {
  project: Project;
  connectedProduct?: Product | null;
  onView: (slug: string) => void;
  onOrderKit?: (slug: string) => void;
}

export const ProjectCard: React.FC<ProjectCardProps> = memo(({ project, connectedProduct, onView }) => {
  const [imgError, setImgError] = useState(false);
  const imageUrl = project.coverImage || project.thumbnail;
  const price = connectedProduct ? connectedProduct.price : undefined;
  const compareAtPrice = connectedProduct?.compareAtPrice;
  const discountPercent = computeDiscountPercent(price, compareAtPrice);
  const hasDiscount = discountPercent > 0;

  const rawStock = connectedProduct?.stock !== undefined ? connectedProduct.stock : (project as { stock?: number }).stock;
  const hasStockInfo = rawStock !== undefined && rawStock !== null;
  const stockCount = hasStockInfo ? Number(rawStock) : null;
  const isOutOfStock = stockCount !== null && stockCount <= 0;
  const isNew = Boolean(
    project.createdAt && Date.now() - new Date(project.createdAt).getTime() <= 30 * 24 * 60 * 60 * 1000
  );

  const topLeftBadge = project.featured
    ? { label: 'Bestseller', className: 'bg-[#FFFBEB] text-[#92400E]' }
    : isNew
    ? { label: 'New', className: 'bg-[#ECFDF5] text-[#065F46]' }
    : hasDiscount
    ? { label: `${discountPercent}% OFF`, className: 'bg-[#FEF2F2] text-[#DC2626]' }
    : null;

  return (
    <article
      id={`project-card-${project.id}`}
      onClick={() => onView(project.slug)}
      {...getPrefetchHandlers(`/projects/${project.slug}`)}
      className="group flex flex-col bg-white rounded-2xl border border-[#E5E7EB] shadow-botanical hover:shadow-botanical-hover hover:border-[#2563EB]/30 active:scale-[0.985] transition-[border-color,box-shadow,transform] duration-200 overflow-hidden cursor-pointer h-full"
    >
      {/* Clean 4:3 Image */}
      <div className="relative aspect-[4/3] w-full bg-[#F1F5F9] overflow-hidden">
        {imageUrl && !imgError ? (
          <img
            src={imageUrl}
            alt={`${project.title} — CraftoLearn DIY Electronics Kit India`}
            width={400}
            height={300}
            onError={() => setImgError(true)}
            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
            referrerPolicy="no-referrer"
            loading="lazy"
            decoding="async"
          />
        ) : (
          <div className="w-full h-full technical-grid flex flex-col items-center justify-center p-4 text-center gap-1.5">
            <div className="w-10 h-10 rounded-xl bg-white border border-[#E5E7EB] flex items-center justify-center text-[#2563EB]">
              <Cpu className="w-5 h-5" />
            </div>
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
              {project.category || 'Project Kit'}
            </span>
          </div>
        )}

        {/* Top-Left Pill Badge */}
        {topLeftBadge && (
          <span
            className={`absolute top-2.5 left-2.5 z-10 px-2.5 py-0.5 rounded-full text-[10px] font-bold tracking-wide ${topLeftBadge.className}`}
          >
            {topLeftBadge.label}
          </span>
        )}

        {/* Top-Right Wishlist Heart */}
        <div className="absolute top-2 right-2 z-10">
          <WishlistButton
            type="project"
            id={project.id}
            itemTitle={project.title}
            size="sm"
          />
        </div>
      </div>

      {/* Body */}
      <div className="flex flex-col flex-1 p-3 sm:p-3.5 gap-1.5">
        <h3 className="text-[13px] sm:text-sm font-bold text-[#0F172A] leading-snug line-clamp-2 min-h-[2.45em] group-hover:text-[#2563EB] transition-colors">
          {project.title}
        </h3>

        <p className="text-[11px] text-[#334155] line-clamp-1">
          {project.shortDescription || project.category || 'Complete kit + 5-step guide'}
        </p>

        {/* Honest Meta Line */}
        <div className="flex items-center justify-between gap-1.5 pt-0.5">
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#334155] truncate">
            {isNew ? (
              <>
                <Sparkles className="w-3 h-3 text-[#10B981] shrink-0" />
                <span className="text-[#065F46]">New Launch</span>
              </>
            ) : (
              <span>{project.difficulty || 'Kit + Lab'}</span>
            )}
          </span>
          {hasStockInfo && (
            <span
              className={`text-[10px] font-semibold shrink-0 ${
                isOutOfStock ? 'text-[#DC2626]' : 'text-[#065F46]'
              }`}
            >
              {isOutOfStock ? 'Out of stock' : stockCount !== null && stockCount <= 5 ? `${stockCount} left` : 'In Stock'}
            </span>
          )}
        </div>

        {/* Price + Stacked Full-Width View Kit Button */}
        <div className="pt-2 mt-auto space-y-2 border-t border-[#F1F5F9]">
          <div className="flex items-baseline gap-1.5 flex-wrap">
            {price !== undefined ? (
              <>
                <span className="text-sm sm:text-base font-mono font-extrabold text-[#0F172A] tabular-nums leading-none">
                  ₹{price.toLocaleString('en-IN')}
                </span>
                {hasDiscount && compareAtPrice && (
                  <span className="text-[11px] font-mono text-[#64748B] line-through tabular-nums leading-none">
                    ₹{compareAtPrice.toLocaleString('en-IN')}
                  </span>
                )}
                {hasDiscount && (
                  <span className="ml-auto px-1.5 py-0.5 rounded-full bg-[#FEF2F2] text-[#DC2626] text-[9px] font-bold tabular-nums leading-none">
                    -{discountPercent}%
                  </span>
                )}
              </>
            ) : (
              <span className="text-xs font-bold text-[#2563EB]">
                Kit + Guide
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
            className="w-full h-9 px-3 bg-[#2563EB] hover:bg-[#1D4ED8] active:scale-[0.97] text-white rounded-xl text-xs font-bold transition-[background-color,transform] duration-150 inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <span>View Kit</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </article>
  );
});

ProjectCard.displayName = 'ProjectCard';
