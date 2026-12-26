import React, { useState } from 'react';
import { Project, Product } from '../../types';
import { ArrowRight, Cpu } from 'lucide-react';
import { WishlistButton } from '../common/WishlistButton';
import { computeDiscountPercent, extractPrimaryPlatformTag, getTechPills } from '../../utils/storefront';

interface ProjectCardProps {
  project: Project;
  connectedProduct?: Product | null;
  onView: (slug: string) => void;
  onOrderKit?: (slug: string) => void;
}

export const ProjectCard: React.FC<ProjectCardProps> = ({ project, connectedProduct, onView }) => {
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
  const isLowStock = stockCount !== null && stockCount > 0 && stockCount <= 5;
  const isNew = Boolean(
    project.createdAt && Date.now() - new Date(project.createdAt).getTime() <= 30 * 24 * 60 * 60 * 1000
  );

  const topLeftBadge = hasDiscount
    ? { label: `SAVE ${discountPercent}%`, className: 'bg-[#059669] text-white' }
    : project.featured
    ? { label: 'TRENDING', className: 'bg-[#0F172A] text-white' }
    : isNew
    ? { label: 'NEW', className: 'bg-[#1D4ED8] text-white' }
    : null;

  const platformTag = extractPrimaryPlatformTag(
    `${project.title} ${project.category || ''} ${(project.tags || []).join(' ')}`
  );
  const techPills = getTechPills(platformTag, project.difficulty, true);

  return (
    <article
      id={`project-card-${project.id}`}
      onClick={() => onView(project.slug)}
      className="group flex flex-col bg-white rounded-2xl border border-[#E2E8F0] hover:border-[#CBD5E1] hover:shadow-[0_10px_28px_rgba(15,23,42,0.06)] transition-all duration-200 overflow-hidden cursor-pointer h-full"
    >
      {/* 4:3 Clean Framed Image */}
      <div className="relative aspect-[4/3] w-full bg-[#F1F5F9] border-b border-[#E2E8F0] overflow-hidden">
        {imageUrl && !imgError ? (
          <img
            src={imageUrl}
            alt={project.title}
            onError={() => setImgError(true)}
            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
            referrerPolicy="no-referrer"
            loading="lazy"
          />
        ) : (
          <div className="w-full h-full technical-grid flex flex-col items-center justify-center p-6 text-center gap-2">
            <div className="w-10 h-10 rounded-xl bg-white border border-[#E2E8F0] flex items-center justify-center text-[#64748B]">
              <Cpu className="w-5 h-5" />
            </div>
            <span className="text-[10px] font-mono font-semibold uppercase tracking-wider text-[#64748B]">
              {project.category || 'STEM HARDWARE KIT'}
            </span>
          </div>
        )}

        {/* Top-Left Compact Badge */}
        {topLeftBadge && (
          <span
            className={`absolute top-2.5 left-2.5 z-10 px-2 py-0.5 rounded-md text-[10px] font-mono font-bold tracking-wider ${topLeftBadge.className}`}
          >
            {topLeftBadge.label}
          </span>
        )}

        {/* Top-Right Circular Wishlist Heart */}
        <div className="absolute top-2.5 right-2.5 z-10">
          <WishlistButton
            type="project"
            id={project.id}
            itemTitle={project.title}
            size="sm"
            className="bg-white/95 border border-[#E2E8F0] text-[#334155]"
          />
        </div>
      </div>

      {/* Body */}
      <div className="flex flex-col flex-1 p-4 gap-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-mono font-semibold uppercase tracking-wider text-[#64748B] truncate">
            {project.category || 'PROJECT KIT'}
          </span>
          {hasStockInfo && (
            <span
              className={`text-[10px] font-mono font-semibold shrink-0 ${
                isOutOfStock
                  ? 'text-[#DC2626]'
                  : isLowStock
                  ? 'text-[#EA580C]'
                  : 'text-[#059669]'
              }`}
            >
              {isOutOfStock ? 'Out of stock' : isLowStock ? `${stockCount} left` : 'In Stock'}
            </span>
          )}
        </div>

        <h3 className="text-[15px] font-bold text-[#0F172A] leading-snug line-clamp-2 min-h-[2.6em] group-hover:text-[#1D4ED8] transition-colors">
          {project.title}
        </h3>

        {/* 2 Crisp Technical Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          {techPills.map((pill) => (
            <span
              key={pill}
              className="px-2 py-0.5 rounded-md bg-[#F1F5F9] text-[#334155] text-[10px] font-mono font-medium"
            >
              {pill}
            </span>
          ))}
        </div>

        {/* Price + Full-Width Deep Slate CTA */}
        <div className="pt-2.5 mt-auto border-t border-[#E2E8F0] space-y-2.5">
          <div className="flex items-baseline flex-wrap gap-2">
            {price !== undefined ? (
              <>
                <span className="text-lg font-mono font-bold text-[#0F172A] tabular-nums leading-none">
                  ₹{price.toLocaleString('en-IN')}
                </span>
                {hasDiscount && compareAtPrice && (
                  <>
                    <span className="text-xs font-mono text-[#64748B] line-through tabular-nums">
                      ₹{compareAtPrice.toLocaleString('en-IN')}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-[#ECFDF5] text-[#059669] text-[10px] font-mono font-bold tabular-nums">
                      {discountPercent}% OFF
                    </span>
                  </>
                )}
              </>
            ) : (
              <span className="text-xs font-mono font-semibold text-[#1D4ED8] uppercase tracking-wide">
                Kit + Digital Lab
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
            className="w-full h-10 px-4 bg-[#0F172A] hover:bg-[#1E293B] text-white rounded-xl text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <span>View Kit</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </article>
  );
};
