import React, { useEffect, useRef, useState } from 'react';
import { Product, Project } from '../types';
import { normalizeProductRecord, productService } from '../services/productService';
import { projectService } from '../services/projectService';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { EmptyState } from '../components/common/EmptyState';
import { PageSkeleton } from '../components/common/PageSkeleton';
import { WishlistButton } from '../components/common/WishlistButton';
import { UsedInProjects } from '../components/shop/UsedInProjects';
import { RecentlyViewedStrip } from '../components/shop/RecentlyViewedStrip';
import { addressService } from '../services/addressService';
import { BRAND, getShippingPolicyConfig } from '../config/brand';
import { checkShippingServiceability } from '../utils/shipping';
import { buildAuthUrl } from '../utils/storefront';
import { buildParentShareMessage, triggerShareWithParent } from '../utils/shareParent';
import { applyProductStructuredData, applySeoSettings } from '../utils/seoManager';
import { trackViewItem } from '../utils/analytics';
import { LiteYouTubeEmbed, extractYouTubeVideoId } from '../components/LiteYouTubeEmbed';
import { ALL_SEO_CATEGORIES, matchesSeoCategory } from '../config/seoCategories';
import { getRelevantComparisonGuidesForProduct } from '../config/seoComparisonGuides';
import { getProductDepth, normalizeSpecRows } from '../config/productDepth';
import { doesRowMatchSlug, isKnownCanonicalOrAliasSlug, resolveCanonicalSlug } from '../config/slugAliases';
import { CONCEPT_IMAGE_LABEL, isConceptImageProduct } from '../config/conceptPartsManifest';
import {
  formatDisplayPrice,
  normalizeDisplayCurrency,
  normalizeItemList,
  normalizeSpecs,
  safeNumber,
  safeOptionalNumber,
  safeString,
} from '../utils/catalog';
import { getProductSafetyWarnings, getRelatedProducts } from '../utils/productSafety';
import { recordRecentlyViewed } from '../utils/shoppingUx';
import { readSsrEntity, safeDecodeSlug } from '../utils/ssrEntity';
import {
  ShoppingBag,
  CheckCircle2,
  Layers,
  ArrowLeft,
  BookOpen,
  QrCode,
  ShieldCheck,
  Truck,
  Check,
  Plus,
  Minus,
  MapPin,
  Loader2,
  AlertCircle,
  AlertTriangle,
  Share2,
  Code2,
  FileText,
  PackageCheck,
  GraduationCap,
  MessageCircle,
  ChevronDown,
  HelpCircle,
} from 'lucide-react';

interface ProductDetailPageProps {
  slug: string;
  navigate: (path: string) => void;
}

const readNormalizedSsrProduct = (slug: string): Product | null => {
  const raw = readSsrEntity<Record<string, any>>('product', slug);
  return raw ? normalizeProductRecord(raw) : null;
};

export const ProductDetailPage: React.FC<ProductDetailPageProps> = ({ slug, navigate }) => {
  const { addToCart } = useCart();
  const { currentUser } = useAuth();
  const decodedSlug = safeDecodeSlug(slug);
  const initialEntity =
    readNormalizedSsrProduct(decodedSlug) ||
    productService.getCachedProductBySlug(decodedSlug);
  const [product, setProduct] = useState<Product | null>(() => initialEntity);
  const [catalogProducts, setCatalogProducts] = useState<Product[]>(
    () => productService.getCachedPublishedProducts() || []
  );
  const [relatedProducts, setRelatedProducts] = useState<Product[]>(() => {
    const cachedList = productService.getCachedPublishedProducts();
    return initialEntity && cachedList
      ? getRelatedProducts(initialEntity, cachedList, 4)
      : [];
  });
  const [relatedProject, setRelatedProject] = useState<Project | null>(() =>
    initialEntity?.projectId ? projectService.getCachedProjectById(initialEntity.projectId) : null
  );
  const [loading, setLoading] = useState(() => !initialEntity);
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [addedMessage, setAddedMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [shareToast, setShareToast] = useState<string | null>(null);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const lastViewedProductIdRef = useRef<string | null>(null);

  const [pincode, setPincode] = useState('');
  const [pincodeLoading, setPincodeLoading] = useState(false);
  const [pincodeResult, setPincodeResult] = useState<{
    success: boolean;
    locationName?: string;
    message: string;
  } | null>(null);

  const checkPincodeDetails = async (pin: string) => {
    const trimmed = pin.trim();
    if (!/^\d{6}$/.test(trimmed)) {
      setPincodeResult({
        success: false,
        message: 'Please enter a valid 6-digit PIN code.',
      });
      return;
    }

    setPincodeLoading(true);
    try {
      const res = await fetch(`https://api.postalpincode.in/pincode/${trimmed}`);
      const data = await res.json();
      if (data && data[0] && data[0].Status === 'Success' && data[0].PostOffice?.length > 0) {
        const po = data[0].PostOffice[0];
        const serviceability = checkShippingServiceability(trimmed, BRAND.shippingScope);
        setPincodeResult(
          serviceability.serviceable
            ? {
                success: true,
                locationName: `${po.Name}, ${po.District}, ${po.State}`,
                message: `Delivery available to ${po.Name}, ${po.District}, ${po.State} (${trimmed}). Estimated ${BRAND.deliveryTimeLabel}.`,
              }
            : {
                success: false,
                locationName: `${po.Name}, ${po.District}, ${po.State}`,
                message: serviceability.reason || `Delivery is unavailable for PIN ${trimmed}.`,
              }
        );
      } else {
        setPincodeResult({
          success: false,
          message: `PIN code ${trimmed} is invalid or non-serviceable.`,
        });
      }
    } catch {
      const serviceability = checkShippingServiceability(trimmed, BRAND.shippingScope);
      setPincodeResult(
        serviceability.serviceable
          ? {
              success: true,
              message: `Delivery available for PIN code ${trimmed}. Estimated ${BRAND.deliveryTimeLabel}.`,
            }
          : {
              success: false,
              message: serviceability.reason || `Delivery is unavailable for PIN ${trimmed}.`,
            }
      );
    } finally {
      setPincodeLoading(false);
    }
  };

  useEffect(() => {
    if (!currentUser?.uid) return;
    let cancelled = false;
    addressService
      .getAddresses()
      .then((list) => {
        if (cancelled) return;
        const def = list.find((a) => a.isDefault) || list[0];
        if (def?.pincode && /^\d{6}$/.test(def.pincode)) {
          setPincode((prev) => {
            if (prev) return prev;
            void checkPincodeDetails(def.pincode);
            return def.pincode;
          });
        }
      })
      .catch(() => {
        // Silent best-effort auto-fill
      });
    return () => {
      cancelled = true;
    };
  }, [currentUser?.uid]);

  const handleCheckPincode = (e: React.FormEvent) => {
    e.preventDefault();
    void checkPincodeDetails(pincode);
  };

  const handleDetectLocation = () => {
    if (!navigator.geolocation) {
      setPincodeResult({
        success: false,
        message: 'Geolocation is not supported by your browser.',
      });
      return;
    }
    setPincodeLoading(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const { latitude, longitude } = pos.coords;
          const res = await fetch(
            `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${latitude}&longitude=${longitude}&localityLanguage=en`
          );
          const data = await res.json();
          const code = data.postcode || '';
          const city = data.city || data.locality || data.principalSubdivision || '';
          if (code && /^\d{6}$/.test(code)) {
            setPincode(code);
            await checkPincodeDetails(code);
          } else if (city) {
            setPincodeResult({
              success: true,
              locationName: city,
              message: `Detected near ${city}. Estimated delivery within ${BRAND.deliveryTimeLabel}.`,
            });
          } else {
            setPincodeResult({
              success: false,
              message: 'Location detected. Please confirm your 6-digit PIN code.',
            });
          }
        } catch {
          setPincodeResult({
            success: false,
            message: 'Could not detect location. Please enter your PIN code manually.',
          });
        } finally {
          setPincodeLoading(false);
        }
      },
      () => {
        setPincodeLoading(false);
        setPincodeResult({
          success: false,
          message: 'Location access denied. Please enter your 6-digit PIN code manually.',
        });
      }
    );
  };

  const handleShare = async () => {
    const shareUrl = window.location.href;
    const shareTitle = product?.name || 'CraftoLearn Kit';
    try {
      if (navigator.share) {
        await navigator.share({ title: shareTitle, url: shareUrl });
        return;
      }
    } catch {
      // User dismissed share or share unavailable; fall back to clipboard
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      setShareToast('Link copied');
      setTimeout(() => setShareToast(null), 2200);
    } catch {
      setShareToast('Unable to copy');
      setTimeout(() => setShareToast(null), 2200);
    }
  };

  const handleShareWithParent = async () => {
    if (!product) return;
    const url = typeof window !== 'undefined' ? window.location.href : '';
    const outcome =
      product.learningOutcomes && product.learningOutcomes.length > 0
        ? product.learningOutcomes[0]
        : undefined;
    const text = buildParentShareMessage({
      items: [{ name: product.name, quantity, price: product.price, outcome }],
      totalInr: product.price * quantity,
      storeUrl: url,
      studentOutcome: outcome,
    });
    await triggerShareWithParent({
      title: `${product.name} — CraftoLearn`,
      text,
      url,
    });
  };

  useEffect(() => {
    let active = true;
    const loadProduct = async () => {
      const immediate =
        readNormalizedSsrProduct(decodedSlug) ||
        productService.getCachedProductBySlug(decodedSlug);
      try {
        if (immediate) {
          setProduct(immediate);
          setLoading(false);
        } else {
          setProduct((prev) =>
            prev && doesRowMatchSlug('product', prev as any, decodedSlug) ? prev : null
          );
          setLoading(true);
        }
        const prod = await productService.getProductBySlug(decodedSlug);
        if (!active) return;

        if (prod) {
          setProduct(prod);
          setSelectedImageIndex(0);

          const cachedList = productService.getCachedPublishedProducts();
          if (cachedList && cachedList.length > 0) {
            if (active) {
              setCatalogProducts(cachedList);
              setRelatedProducts(getRelatedProducts(prod, cachedList, 4));
            }
          } else {
            productService
              .getPublishedProducts()
              .then((list) => {
                if (active) {
                  setCatalogProducts(list);
                  setRelatedProducts(getRelatedProducts(prod, list, 4));
                }
              })
              .catch(() => {
                // Silent best-effort related products fetch
              });
          }

          if (prod.projectId) {
            try {
              const proj = await projectService.getProjectById(prod.projectId);
              if (active) setRelatedProject(proj);
            } catch (e) {
              console.warn('Could not load related project:', e);
            }
          } else {
            setRelatedProject(null);
          }
        } else if (!immediate) {
          setProduct((prev) =>
            prev && doesRowMatchSlug('product', prev as any, decodedSlug) ? prev : null
          );
          setRelatedProducts([]);
          setRelatedProject(null);
        }
      } catch (err) {
        console.error('Error loading product:', err);
        // Preserve valid SSR-hydrated or alias-matched entity on network/API failure
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadProduct();
    return () => {
      active = false;
    };
  }, [decodedSlug]);

  const productStock = product?.stock ?? 0;
  useEffect(() => {
    if (productStock > 0) {
      setQuantity((prev) => Math.max(1, Math.min(productStock, prev)));
    } else {
      setQuantity(1);
    }
  }, [productStock, decodedSlug]);

  useEffect(() => {
    if (loading) return;
    if (!product) {
      if (!isKnownCanonicalOrAliasSlug('product', decodedSlug)) {
        applySeoSettings(
          undefined,
          'Product Not Found | CraftoLearn',
          'The requested hardware kit or spare part was not found.',
          undefined,
          {
            canonicalPath: `/product/${encodeURIComponent(decodedSlug)}`,
            noindex: true,
            robotsDirective: 'noindex, nofollow',
          }
        );
      }
      return;
    }
    const isPart = product.productType === 'part' || product.product_type === 'part';
    const rawProd = product as unknown as Record<string, unknown>;
    const canonicalProductSlug = resolveCanonicalSlug('product', product.slug || slug);
    applyProductStructuredData({
      name: product.name,
      description: product.shortDescription || product.description || product.name,
      slug: canonicalProductSlug,
      pathPrefix: '/product',
      categoryLabel: isPart ? 'Spare Parts' : 'Project Kits',
      categoryPath: isPart ? '/parts' : '/kits',
      sku: product.sku || product.id,
      mpn: typeof rawProd.mpn === 'string' && rawProd.mpn.trim() ? rawProd.mpn.trim() : undefined,
      gtin: typeof rawProd.gtin === 'string' && rawProd.gtin.trim() ? rawProd.gtin.trim() : undefined,
      videoUrl:
        typeof rawProd.demoVideoUrl === 'string' && rawProd.demoVideoUrl.trim()
          ? rawProd.demoVideoUrl.trim()
          : typeof rawProd.videoUrl === 'string' && rawProd.videoUrl.trim()
            ? rawProd.videoUrl.trim()
            : typeof rawProd.youtubeUrl === 'string' && rawProd.youtubeUrl.trim()
              ? rawProd.youtubeUrl.trim()
              : undefined,
      videoUploadDate:
        typeof rawProd.videoUploadDate === 'string' && rawProd.videoUploadDate.trim()
          ? rawProd.videoUploadDate.trim()
          : typeof product.updatedAt === 'string'
            ? product.updatedAt
            : undefined,
      image: product.thumbnail || product.images?.[0],
      images: product.images,
      price: product.price,
      inStock: (product.stock ?? 0) > 0,
      isLearningKit: !isPart && Boolean(product.projectId || relatedProject),
    });
  }, [loading, product, relatedProject, slug]);

  useEffect(() => {
    if (!product?.id) return;
    if (lastViewedProductIdRef.current === product.id) return;
    lastViewedProductIdRef.current = product.id;
    trackViewItem(product);
    if (product.slug) {
      recordRecentlyViewed(product.slug);
    }
  }, [product]);

  if (loading) {
    return <PageSkeleton variant="detail" />;
  }

  if (!product) {
    return (
      <div className="bg-white min-h-screen py-20 px-4">
        <div className="max-w-3xl mx-auto">
          <EmptyState
            title="Product not found"
            description="The requested STEM kit does not exist or has not been published to the store yet."
            actionText="Back to Shop"
            onAction={() => navigate('/shop')}
          />
        </div>
      </div>
    );
  }

  const safePrice = Math.max(0, safeNumber(product.price, 0));
  const safeCompareAtPrice = safeOptionalNumber(product.compareAtPrice);
  const safeStock = Math.max(0, Math.floor(safeNumber(product.stock, 0)));
  const rawImages = Array.isArray(product.images)
    ? product.images.map((img) => safeString(img).trim()).filter(Boolean)
    : [];
  const safeThumbnail = safeString(product.thumbnail).trim();
  const allImages = rawImages.length > 0 ? rawImages : safeThumbnail ? [safeThumbnail] : [];
  const safeLearningOutcomes = normalizeItemList(product.learningOutcomes);
  const safeIncludedItems = normalizeItemList(product.includedItems);
  const safeSpecs = normalizeSpecs(product.specs);
  const safeCategoryLabel = safeString(product.categoryName || (product as unknown as Record<string, unknown>).category);

  const currentImage = allImages[selectedImageIndex] || allImages[0] || '';
  const isConceptImage = isConceptImageProduct(product);
  const hasDiscount = Boolean(safeCompareAtPrice !== undefined && safeCompareAtPrice > safePrice);
  const isOutOfStock = safeStock <= 0;
  const isLowStock = safeStock > 0 && safeStock <= 5;
  const discountPercent =
    hasDiscount && safeCompareAtPrice
      ? Math.round(((safeCompareAtPrice - safePrice) / safeCompareAtPrice) * 100)
      : 0;
  const cartProduct: Product = {
    ...product,
    price: safePrice,
    compareAtPrice: safeCompareAtPrice,
    stock: safeStock,
    currency: normalizeDisplayCurrency(product.currency),
    images: allImages,
    thumbnail: safeThumbnail || allImages[0] || '',
    learningOutcomes: safeLearningOutcomes,
    includedItems: safeIncludedItems,
    specs: safeSpecs.length > 0 ? safeSpecs : undefined,
  };

  const handleAddToCart = () => {
    setErrorMessage(null);
    const res = addToCart(cartProduct, quantity);
    if (res.success) {
      setAddedMessage('Added to cart');
      setTimeout(() => setAddedMessage(null), 3000);
    } else {
      setErrorMessage(res.message || 'Could not add to cart.');
    }
  };

  const handleBuyNow = () => {
    setErrorMessage(null);
    if (isOutOfStock) return;
    const res = addToCart(cartProduct, quantity);
    if (res.success) {
      navigate(currentUser ? '/checkout' : buildAuthUrl('/login', '/checkout'));
    } else {
      setErrorMessage(res.message || 'Could not proceed to checkout.');
    }
  };

  const isPartProduct = product.productType === 'part' || product.product_type === 'part';
  const safetyWarnings = getProductSafetyWarnings(product);
  const productDepth = getProductDepth(product);
  const specRows = normalizeSpecRows(safeSpecs, productDepth.specs);
  const effectiveBoxContents =
    safeIncludedItems.length > 0 ? safeIncludedItems : productDepth.boxContents;
  const FEATURE_TILES = isPartProduct
    ? [
        { icon: ShieldCheck, label: 'Bench-Tested' },
        { icon: PackageCheck, label: `${BRAND.returnWindowDays}-Day DOA` },
        { icon: Truck, label: 'Pan-India Ship' },
        { icon: QrCode, label: 'Instant UPI Only' },
      ]
    : [
        { icon: GraduationCap, label: 'Beginner Friendly' },
        { icon: FileText, label: '5-Step Learn' },
        { icon: Code2, label: 'Code Included' },
        { icon: PackageCheck, label: 'All Parts Included' },
      ];

  return (
    <div className="bg-white min-h-screen">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 sm:pt-7 pb-40 md:pb-16">
        {/* Top Action Bar */}
        <div className="flex items-center justify-between mb-4 sm:mb-6">
          <button
            type="button"
            onClick={() => navigate('/shop')}
            className="inline-flex items-center gap-1.5 min-h-[44px] pr-2 text-xs sm:text-sm font-semibold text-[#334155] hover:text-[#2563EB] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Shop</span>
          </button>

          <div className="flex items-center gap-2 relative">
            <button
              type="button"
              onClick={handleShare}
              aria-label="Share kit link"
              className="min-h-[44px] min-w-[44px] px-3 rounded-lg bg-[#F7F8FA] border border-[#E5E7EB] hover:border-[#2563EB]/40 text-[#334155] hover:text-[#2563EB] inline-flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Share</span>
            </button>
            {shareToast && (
              <span className="absolute -bottom-8 right-0 px-2.5 py-1 rounded-lg bg-[#0F172A] text-white text-[10px] font-semibold whitespace-nowrap shadow-md z-20">
                {shareToast}
              </span>
            )}
            <WishlistButton
              type="product"
              id={product.id}
              itemTitle={product.name}
              size="sm"
              className="min-w-[44px] min-h-[44px] bg-[#F7F8FA] border border-[#E5E7EB] text-[#334155]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-x-10 lg:gap-y-8 items-start">
          {/* Left Column: Gallery */}
          <div className="lg:col-span-7 lg:col-start-1 lg:row-start-1 space-y-3">
            <div className="relative aspect-[4/3] w-full rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] overflow-hidden">
              {currentImage ? (
                <img
                  src={currentImage}
                  alt={
                    isConceptImage
                      ? `${product.name} — concept image (actual product photo coming soon)`
                      : isPartProduct
                        ? `${product.name} — Buy Electronic Components Online India | CraftoLearn`
                        : `${product.name} — CraftoLearn DIY Electronics Kit India`
                  }
                  width={800}
                  height={600}
                  fetchPriority="high"
                  decoding="sync"
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center">
                  <span className="text-2xl font-bold text-[#2563EB]/25">CraftoLearn</span>
                  <span className="text-xs font-medium text-[#475569] mt-1">
                    STEM Hardware Kit
                  </span>
                </div>
              )}

              {/* Counter Pill */}
              {allImages.length > 0 && (
                <span className="absolute bottom-3 right-3 px-2 py-0.5 rounded-md bg-[#0F172A]/80 text-white text-[11px] font-mono font-semibold tabular-nums backdrop-blur-xs">
                  {selectedImageIndex + 1}/{allImages.length}
                </span>
              )}

              {/* Top-Left Badge */}
              <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
                {discountPercent > 0 && (
                  <span className="px-2 py-0.5 text-[10px] font-mono font-bold bg-[#EFF6FF] text-[#2563EB] rounded-md">
                    {discountPercent}% OFF
                  </span>
                )}
              </div>
            </div>

            {isConceptImage && (
              <p className="rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-2 text-xs font-semibold text-[#065F46]">
                {CONCEPT_IMAGE_LABEL}
              </p>
            )}

            {allImages.length > 1 && (
              <div className="flex items-center gap-2.5 overflow-x-auto pb-1 no-scrollbar" role="group" aria-label="Product image gallery">
                {allImages.map((img, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setSelectedImageIndex(idx)}
                    aria-label={`View image ${idx + 1} of ${allImages.length} for ${product.name}`}
                    aria-current={selectedImageIndex === idx ? 'true' : undefined}
                    className={`relative w-16 h-16 sm:w-20 sm:h-20 rounded-lg overflow-hidden shrink-0 cursor-pointer bg-[#F7F8FA] transition-all ${
                      selectedImageIndex === idx
                        ? 'border-2 border-[#2563EB]'
                        : 'border border-[#E5E7EB] hover:border-[#2563EB]/40'
                    }`}
                  >
                    <img
                      src={img}
                      alt={
                        isConceptImage
                          ? `${product.name} — concept view ${idx + 1}`
                          : `${product.name} — CraftoLearn view ${idx + 1}`
                      }
                      width={80}
                      height={80}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right Column: Buy Box */}
          <div className="lg:col-span-5 lg:col-start-8 lg:row-start-1 lg:row-span-2 order-2 lg:order-none">
            <div className="lg:sticky lg:top-24 space-y-4">
              {/* Info Card */}
              <div className="bg-white rounded-xl border border-[#E5E7EB] p-4 sm:p-5 space-y-3.5">
                <div className="flex items-center justify-between gap-2 text-[11px] font-semibold">
                  <span className="text-[#2563EB] uppercase tracking-wider">
                    {product.categoryName || 'STEM Hardware'}
                  </span>
                  {product.sku && (
                    <span className="text-[#475569] font-mono">SKU: {product.sku}</span>
                  )}
                </div>

                <h1 className="text-xl sm:text-2xl font-bold text-[#0F172A] tracking-[-0.02em] leading-snug">
                  {product.name}
                </h1>

                <p className="text-xs sm:text-sm text-[#334155] leading-relaxed">
                  {product.shortDescription}
                </p>

                {/* Honest Meta + Stock Badge */}
                <div className="flex items-center flex-wrap gap-2">
                  <span
                    className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                      isOutOfStock
                        ? 'bg-[#FEF2F2] text-[#DC2626]'
                        : 'bg-[#EFF6FF] text-[#2563EB]'
                    }`}
                  >
                    {isOutOfStock ? 'Out of Stock' : isLowStock ? `Only ${safeStock} Left` : 'In Stock'}
                  </span>
                  {product.difficulty && (
                    <span className="px-2 py-0.5 rounded-md bg-[#F7F8FA] text-[#0F172A] text-[11px] font-semibold">
                      {safeString(product.difficulty)}
                    </span>
                  )}
                </div>

                {/* Price Block */}
                <div className="pt-3 border-t border-[#E5E7EB] space-y-2.5">
                  <div className="flex items-baseline flex-wrap gap-2.5">
                    <span className="text-2xl sm:text-3xl font-mono font-bold text-[#0F172A] tabular-nums">
                      {normalizeDisplayCurrency(product.currency)}{safePrice.toLocaleString('en-IN')}
                    </span>
                    {hasDiscount && safeCompareAtPrice !== undefined && (
                      <span className="text-sm font-mono font-medium text-[#475569] line-through tabular-nums">
                        {normalizeDisplayCurrency(product.currency)}{safeCompareAtPrice.toLocaleString('en-IN')}
                      </span>
                    )}
                    {hasDiscount && (
                      <span className="px-2 py-0.5 rounded-md bg-[#EFF6FF] text-[#2563EB] text-[11px] font-mono font-bold tabular-nums">
                        {discountPercent}% OFF
                      </span>
                    )}
                  </div>

                  {/* Shipping, Returns & Payment Box */}
                  <div
                    role="region"
                    aria-label="Shipping, returns and payment policy"
                    className="rounded-xl border border-[#DCE9E1] bg-[#F8FAFC] p-3 space-y-2"
                  >
                    <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1.5 text-[11px] text-[#0F172A]">
                      <li className="flex items-start gap-1.5">
                        <Truck className="w-3.5 h-3.5 text-[#2563EB] shrink-0 mt-0.5" aria-hidden="true" />
                        <span>
                          <span className="font-bold">₹{BRAND.flatShippingFee} flat</span> pan-India ·{' '}
                          <span className="font-bold text-[#065F46]">Free ₹{BRAND.freeShippingThreshold}+</span>
                        </span>
                      </li>
                      <li className="flex items-start gap-1.5">
                        <PackageCheck className="w-3.5 h-3.5 text-[#2563EB] shrink-0 mt-0.5" aria-hidden="true" />
                        <span>
                          Dispatch <span className="font-bold">{BRAND.dispatchTimeLabel}</span> · Delivery{' '}
                          <span className="font-bold">{BRAND.deliveryTimeLabel}</span>
                        </span>
                      </li>
                      <li className="flex items-start gap-1.5">
                        <ShieldCheck className="w-3.5 h-3.5 text-[#2563EB] shrink-0 mt-0.5" aria-hidden="true" />
                        <span>
                          <span className="font-bold">{BRAND.returnWindowDays}-day DOA</span> replacement
                        </span>
                      </li>
                      <li className="flex items-start gap-1.5">
                        <QrCode className="w-3.5 h-3.5 text-[#2563EB] shrink-0 mt-0.5" aria-hidden="true" />
                        <span>
                          <span className="font-bold">{BRAND.paymentMethodsLabel}</span> (no COD)
                        </span>
                      </li>
                    </ul>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 border-t border-[#E5E7EB] text-[11px] font-semibold">
                      <a
                        href="/shipping"
                        onClick={(e) => {
                          e.preventDefault();
                          navigate('/shipping');
                        }}
                        className="inline-flex items-center min-h-[44px] sm:min-h-0 text-[#2563EB] hover:underline"
                      >
                        Shipping details
                      </a>
                      <a
                        href="/returns"
                        onClick={(e) => {
                          e.preventDefault();
                          navigate('/returns');
                        }}
                        className="inline-flex items-center min-h-[44px] sm:min-h-0 text-[#2563EB] hover:underline"
                      >
                        {BRAND.returnWindowDays}-day DOA policy
                      </a>
                    </div>
                  </div>
                </div>

                {/* 4-Column Feature Tiles */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                  {FEATURE_TILES.map(({ icon: Icon, label }) => (
                    <div
                      key={label}
                      className="rounded-lg bg-[#F7F8FA] border border-[#E5E7EB] p-2 flex flex-col items-center text-center gap-1"
                    >
                      <Icon className="w-4 h-4 text-[#2563EB]" aria-hidden="true" />
                      <span className="text-[10px] font-semibold text-[#0F172A] leading-tight">
                        {label}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Desktop Quantity & Action Buttons */}
                {isOutOfStock ? (
                  <div className="w-full py-3 px-4 rounded-lg bg-[#F7F8FA] text-[#475569] text-sm font-bold text-center">
                    Currently Out of Stock
                  </div>
                ) : (
                  <div className="space-y-2.5 pt-1">
                    <div className="flex items-center gap-2.5">
                      <div className="flex items-center bg-[#F7F8FA] border border-[#E5E7EB] rounded-lg p-0.5">
                        <button
                          type="button"
                          onClick={() => setQuantity(Math.max(1, quantity - 1))}
                          disabled={quantity <= 1}
                          aria-label="Decrease quantity"
                          className="w-11 h-11 flex items-center justify-center text-[#0F172A] hover:bg-white active:scale-[0.94] rounded-md transition-[background-color,transform] duration-150 disabled:opacity-40 cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-9 text-center font-mono font-bold text-sm text-[#0F172A] tabular-nums">
                          {quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => setQuantity(Math.min(product.stock, quantity + 1))}
                          disabled={quantity >= product.stock}
                          aria-label="Increase quantity"
                          className="w-11 h-11 flex items-center justify-center text-[#0F172A] hover:bg-white active:scale-[0.94] rounded-md transition-[background-color,transform] duration-150 disabled:opacity-40 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={handleAddToCart}
                        className="flex-1 min-h-[44px] px-4 rounded-lg border border-[#2563EB] bg-white hover:bg-[#EFF6FF] active:scale-[0.97] text-[#2563EB] text-sm font-semibold transition-[background-color,transform] duration-150 flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <ShoppingBag className="w-4 h-4" />
                        Add to Cart
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={handleBuyNow}
                      className="w-full min-h-[44px] px-6 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] active:scale-[0.97] text-white text-sm font-bold transition-[background-color,transform] duration-150 cursor-pointer"
                    >
                      Buy Now
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleShareWithParent()}
                      className="w-full min-h-[44px] px-4 rounded-lg bg-[#F7F8FA] hover:bg-[#EFF6FF] border border-[#E5E7EB] hover:border-[#2563EB]/30 text-[#0F172A] hover:text-[#2563EB] text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <MessageCircle className="w-3.5 h-3.5 text-[#2563EB]" />
                      <span>Share with Parent</span>
                    </button>
                  </div>
                )}

                {addedMessage && (
                  <div
                    role="status"
                    aria-live="polite"
                    className="p-3 rounded-lg bg-[#EFF6FF] text-xs font-semibold text-[#2563EB] flex items-center justify-between border border-[#DCE9E1]"
                  >
                    <span className="flex items-center gap-1.5">
                      <Check className="w-4 h-4" aria-hidden="true" />
                      {addedMessage}
                    </span>
                    <button type="button" onClick={() => navigate('/cart')} className="underline cursor-pointer">
                      View Cart
                    </button>
                  </div>
                )}
                {errorMessage && (
                  <div
                    role="alert"
                    className="p-3 rounded-lg bg-[#FEF2F2] text-xs font-bold text-[#DC2626] flex items-center gap-1.5"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                    {errorMessage}
                  </div>
                )}
              </div>

              {/* Delivery PIN Checker */}
              <div className="p-4 bg-[#F7F8FA] rounded-xl border border-[#E5E7EB] space-y-2.5">
                <div className="flex items-center justify-between text-xs font-bold text-[#0F172A]">
                  <span className="flex items-center gap-1.5">
                    <Truck className="w-4 h-4 text-[#2563EB]" aria-hidden="true" />
                    Delivery Check
                  </span>
                  <button
                    type="button"
                    onClick={handleDetectLocation}
                    disabled={pincodeLoading}
                    className="min-h-[44px] sm:min-h-0 px-2 -mr-2 text-[11px] text-[#2563EB] hover:text-[#1D4ED8] font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                    Detect
                  </button>
                </div>

                <form onSubmit={handleCheckPincode} className="flex gap-2">
                  <label htmlFor="delivery-pincode-input" className="sr-only">
                    Enter 6-digit PIN code
                  </label>
                  <input
                    id="delivery-pincode-input"
                    type="text"
                    inputMode="numeric"
                    placeholder="Enter 6-digit PIN code"
                    value={pincode}
                    onChange={(e) => setPincode(e.target.value)}
                    maxLength={6}
                    className="flex-1 min-h-[44px] px-3 bg-white border border-[#E5E7EB] rounded-lg text-xs font-mono font-medium text-[#0F172A] placeholder:text-[#475569] focus:outline-hidden focus:border-[#2563EB] focus-visible:ring-2 focus-visible:ring-[#2563EB]"
                  />
                  <button
                    type="submit"
                    disabled={pincodeLoading}
                    className="min-h-[44px] px-4 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                  >
                    {pincodeLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> : 'Check'}
                  </button>
                </form>

                {pincodeResult && (
                  <div
                    role="status"
                    aria-live="polite"
                    className={`p-2.5 rounded-lg text-xs flex items-start gap-2 ${
                      pincodeResult.success
                        ? 'bg-[#EFF6FF] text-[#0F172A]'
                        : 'bg-[#FEF2F2] text-[#DC2626]'
                    }`}
                  >
                    {pincodeResult.success ? (
                      <Check className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" aria-hidden="true" />
                    ) : (
                      <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    )}
                    <p className="leading-relaxed font-medium">{pincodeResult.message}</p>
                  </div>
                )}
              </div>

              {/* Compact Policy Links Strip */}
              <div className="px-4 py-2 bg-white rounded-xl border border-[#E5E7EB] flex flex-wrap items-center gap-x-4 gap-y-0.5 text-[11px] font-semibold text-[#475569]">
                {[
                  { label: 'Shipping Policy', path: '/shipping' },
                  { label: `${BRAND.returnWindowDays}-Day DOA Returns`, path: '/returns' },
                  { label: 'Privacy', path: '/privacy' },
                  { label: 'Terms', path: '/terms' },
                  { label: 'FAQ', path: '/faq' },
                ].map((link) => (
                  <a
                    key={link.path}
                    href={link.path}
                    onClick={(e) => {
                      e.preventDefault();
                      navigate(link.path);
                    }}
                    className="inline-flex items-center min-h-[44px] sm:min-h-[32px] hover:text-[#2563EB] transition-colors"
                  >
                    {link.label}
                  </a>
                ))}
              </div>

              {/* Linked Digital Lab Card (kits only) */}
              {!(product.productType === 'part' || product.product_type === 'part') && relatedProject && (
                <div className="p-4 sm:p-5 rounded-xl border border-[#DCE9E1] bg-[#EFF6FF] relative overflow-hidden">
                  <div className="absolute top-0 right-0 p-3 opacity-10 text-[#2563EB]">
                    <QrCode className="w-20 h-20" />
                  </div>
                  <div className="relative z-10 space-y-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#2563EB]">
                      Interactive Lab Included
                    </span>
                    <p className="text-base font-bold text-[#0F172A] pr-8">
                      {relatedProject.title}
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => navigate(`/projects/${relatedProject.slug}`)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold bg-[#2563EB] text-white hover:bg-[#1D4ED8] transition-colors cursor-pointer"
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                        Preview Lab Guide
                      </button>
                      <a
                        href={`/guides/${encodeURIComponent(relatedProject.slug)}`}
                        onClick={(e) => {
                          e.preventDefault();
                          navigate(`/guides/${encodeURIComponent(relatedProject.slug)}`);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-white border border-[#DCE9E1] text-[#2563EB] hover:bg-[#F7F8FA] transition-colors"
                      >
                        Read Public BOM &amp; Viva →
                      </a>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Left Column Bottom: Details & Box Checklist */}
          <div className="lg:col-span-7 lg:col-start-1 lg:row-start-2 order-3 lg:order-none space-y-5">
            <div className="bg-white rounded-xl border border-[#E5E7EB] p-5 space-y-2.5">
              <h2 className="text-base sm:text-lg font-bold text-[#0F172A] tracking-[-0.02em]">About this Item</h2>
              <div className="text-sm text-[#334155] leading-relaxed whitespace-pre-line">
                {product.description || product.shortDescription}
              </div>
            </div>

            {safeLearningOutcomes.length > 0 && (
              <div className="bg-white rounded-xl border border-[#E5E7EB] p-5 space-y-3.5">
                <h3 className="text-base font-bold text-[#0F172A] flex items-center gap-2">
                  <BookOpen className="w-4.5 h-4.5 text-[#2563EB]" />
                  What You Will Learn
                </h3>
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {safeLearningOutcomes.map((outcome, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-2 bg-[#F7F8FA] p-3 border border-[#E5E7EB] rounded-lg"
                    >
                      <CheckCircle2 className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" />
                      <span className="text-xs sm:text-sm text-[#0F172A] font-medium">{outcome}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="bg-white rounded-xl border border-[#E5E7EB] p-5 space-y-3.5">
              <h2 className="text-base font-bold text-[#0F172A] flex items-center gap-2">
                <Layers className="w-4.5 h-4.5 text-[#2563EB]" aria-hidden="true" />
                What&apos;s in the Box
              </h2>
              <ul className="divide-y divide-[#F2F4F3]">
                {effectiveBoxContents.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-3 text-xs sm:text-sm text-[#0F172A] font-medium py-2">
                    <CheckCircle2 className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{item}</span>
                  </li>
                ))}
                {isPartProduct && safeIncludedItems.length === 0 && (
                  <li className="flex items-start gap-3 text-xs sm:text-sm text-[#475569] font-normal py-2">
                    <span>Standalone spare part — does not include a project kit guide or extra accessories unless listed.</span>
                  </li>
                )}
              </ul>
            </div>

            <section
              aria-labelledby="product-specs-heading"
              className="bg-white rounded-xl border border-[#E5E7EB] p-5 space-y-3"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 id="product-specs-heading" className="text-base font-bold text-[#0F172A]">
                  Technical Specifications
                </h2>
                <span className="text-[11px] font-medium text-[#475569]">
                  Honest generic values — check datasheet for batch tolerances
                </span>
              </div>
              <div className="overflow-x-auto rounded-lg border border-[#E5E7EB]">
                <table className="w-full text-left border-collapse text-xs sm:text-sm">
                  <thead className="bg-[#F8FAFC] border-b border-[#E5E7EB]">
                    <tr>
                      <th scope="col" className="py-2.5 px-3 font-bold text-[#0F172A] w-[40%]">
                        Parameter
                      </th>
                      <th scope="col" className="py-2.5 px-3 font-bold text-[#0F172A]">
                        Value / Note
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7EB]">
                    {specRows.map((row, idx) => (
                      <tr key={`${row.label}-${idx}`} className={idx % 2 === 1 ? 'bg-[#F8FAFC]/60' : 'bg-white'}>
                        <th scope="row" className="py-2.5 px-3 font-semibold text-[#334155] align-top">
                          {row.label}
                        </th>
                        <td className="py-2.5 px-3 text-[#0F172A] align-top">
                          {row.value}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {safetyWarnings.length > 0 && (
              <div
                role="note"
                aria-label="Safety and handling warnings"
                className="bg-[#FFFBEB] rounded-xl border border-[#FDE68A] p-5 space-y-3"
              >
                <h2 className="text-base font-bold text-[#92400E] flex items-center gap-2">
                  <AlertTriangle className="w-4.5 h-4.5 text-[#B45309] shrink-0" aria-hidden="true" />
                  Safety &amp; Handling Warnings
                </h2>
                <ul className="space-y-2">
                  {safetyWarnings.map((warning) => (
                    <li
                      key={warning.id}
                      className="flex items-start gap-2 text-xs sm:text-sm text-[#78350F] leading-relaxed"
                    >
                      <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#B45309] shrink-0" aria-hidden="true" />
                      <span>{warning.text}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="bg-[#EFF6FF] rounded-xl border border-[#E5E7EB] p-5 space-y-2">
              <h2 className="text-base font-bold text-[#0F172A]">
                Ideal For: Class 8–12 / ATL / Diploma / B.Tech
              </h2>
              <p className="text-xs sm:text-sm text-[#334155] leading-relaxed">
                {product.recommendedClass
                  ? `Recommended for ${product.recommendedClass}. `
                  : 'Designed for school students (Class 8–12), Atal Tinkering Labs (ATL), polytechnic diploma labs, and engineering hobbyists across India. '}
                Bench-tested by {BRAND.displayBrand} with Pan-India delivery in {BRAND.deliveryTimeLabel} —
                free shipping on orders of ₹{BRAND.freeShippingThreshold} and above (₹{BRAND.flatShippingFee} flat below ₹{BRAND.freeShippingThreshold}). {BRAND.paymentMethodsLabel} (no COD) · {BRAND.returnWindowDays}-day DOA replacement.
              </p>
            </div>

            {(() => {
              const rawProd = product as unknown as Record<string, unknown>;
              const videoCandidate =
                typeof rawProd.demoVideoUrl === 'string' && rawProd.demoVideoUrl.trim()
                  ? rawProd.demoVideoUrl.trim()
                  : typeof rawProd.videoUrl === 'string' && rawProd.videoUrl.trim()
                    ? rawProd.videoUrl.trim()
                    : typeof rawProd.youtubeUrl === 'string' && rawProd.youtubeUrl.trim()
                      ? rawProd.youtubeUrl.trim()
                      : '';
              if (!videoCandidate || !extractYouTubeVideoId(videoCandidate)) return null;
              return (
                <div className="bg-white rounded-xl border border-[#E5E7EB] p-5 space-y-3">
                  <h2 className="text-base font-bold text-[#0F172A]">Demo &amp; Build Walkthrough</h2>
                  <LiteYouTubeEmbed
                    url={videoCandidate}
                    title={`${product.name} Demo & Build Walkthrough`}
                    thumbnailFallback={product.thumbnail || product.images?.[0]}
                  />
                </div>
              );
            })()}

            {(() => {
              const isPart = product.productType === 'part' || product.product_type === 'part';
              const pType = isPart ? 'part' : 'kit';
              const blob = `${safeString(product.name)} ${safeCategoryLabel} ${safeString(product.shortDescription)} ${safeString(product.description)}`;
              const matchedCat = ALL_SEO_CATEGORIES.find(
                (c) => c.type === pType && matchesSeoCategory(blob, c)
              );
              const catHref = matchedCat ? matchedCat.path : isPart ? '/parts' : '/kits';
              const catLabel = matchedCat ? matchedCat.label : isPart ? 'All Spare Parts' : 'All Project Kits';
              const relevantGuides = getRelevantComparisonGuidesForProduct(
                {
                  slug: product.slug,
                  name: product.name,
                  categoryName: safeCategoryLabel,
                  shortDescription: product.shortDescription,
                  description: product.description,
                },
                catHref,
                2
              );
              return (
                <div className="bg-white rounded-xl border border-[#E5E7EB] p-5 space-y-3">
                  <h2 className="text-base font-bold text-[#0F172A]">Related Guide &amp; Category</h2>
                  <div className="flex flex-wrap gap-2">
                    <a
                      href={catHref}
                      onClick={(e) => {
                        e.preventDefault();
                        navigate(catHref);
                      }}
                      className="inline-flex items-center min-h-[44px] px-3.5 py-2 rounded-xl bg-[#EFF6FF] hover:bg-[#DBEAFE] border border-[#BFDBFE] text-xs font-semibold text-[#2563EB] transition-colors"
                    >
                      Browse {catLabel} →
                    </a>
                    {relevantGuides.slice(0, 2).map((g) => (
                      <a
                        key={g.slug}
                        href={g.path}
                        onClick={(e) => {
                          e.preventDefault();
                          navigate(g.path);
                        }}
                        className="inline-flex items-center min-h-[44px] px-3.5 py-2 rounded-xl bg-[#F8FAFC] hover:bg-[#EFF6FF] border border-[#E5E7EB] hover:border-[#BFDBFE] text-xs font-semibold text-[#0F172A] hover:text-[#2563EB] transition-colors"
                      >
                        {g.h1}
                      </a>
                    ))}
                  </div>
                </div>
              );
            })()}

            {productDepth.faqs.length > 0 && (
              <section
                aria-labelledby="product-category-faq-heading"
                className="bg-white rounded-xl border border-[#E5E7EB] p-5 space-y-3"
              >
                <h2
                  id="product-category-faq-heading"
                  className="text-base font-bold text-[#0F172A] flex items-center gap-2"
                >
                  <HelpCircle className="w-4.5 h-4.5 text-[#2563EB] shrink-0" aria-hidden="true" />
                  <span>{productDepth.faqHeading}</span>
                </h2>
                <div className="divide-y divide-[#E5E7EB]">
                  {productDepth.faqs.map((faq, idx) => {
                    const isOpen = openFaqIdx === idx;
                    const panelId = `product-faq-panel-${idx}`;
                    return (
                      <div key={faq.question} className="py-1.5 first:pt-0 last:pb-0">
                        <button
                          type="button"
                          aria-expanded={isOpen}
                          aria-controls={panelId}
                          onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                          className="w-full min-h-[44px] flex items-center justify-between gap-3 py-2 text-left text-xs sm:text-sm font-bold text-[#0F172A] hover:text-[#2563EB] transition-colors cursor-pointer rounded-lg"
                        >
                          <span>{faq.question}</span>
                          <ChevronDown
                            aria-hidden="true"
                            className={`w-4 h-4 text-[#2563EB] shrink-0 transition-transform duration-200 ${
                              isOpen ? 'rotate-180' : ''
                            }`}
                          />
                        </button>
                        {isOpen && (
                          <div
                            id={panelId}
                            role="region"
                            className="pb-3 pr-6 text-xs sm:text-sm text-[#334155] leading-relaxed"
                          >
                            {faq.answer}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {relatedProducts.length > 0 && (
              <section
                aria-label="Related products"
                className="bg-white rounded-xl border border-[#E5E7EB] p-5 space-y-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-bold text-[#0F172A]">Related Products</h2>
                  <a
                    href={isPartProduct ? '/parts' : '/kits'}
                    onClick={(e) => {
                      e.preventDefault();
                      navigate(isPartProduct ? '/parts' : '/kits');
                    }}
                    className="text-xs font-semibold text-[#2563EB] hover:underline whitespace-nowrap"
                  >
                    View all →
                  </a>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {relatedProducts.map((item) => {
                    const itemImg = item.thumbnail || item.images?.[0] || '';
                    const itemIsConcept = isConceptImageProduct(item);
                    const itemOutOfStock = safeNumber(item.stock, 0) <= 0;
                    const itemPath = `/product/${item.slug || item.id}`;
                    return (
                      <a
                        key={item.id || item.slug}
                        href={itemPath}
                        onClick={(e) => {
                          e.preventDefault();
                          navigate(itemPath);
                        }}
                        className="group flex flex-col rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] hover:border-[#2563EB]/40 overflow-hidden transition-colors"
                      >
                        <div className="aspect-[4/3] w-full bg-white overflow-hidden">
                          {itemImg ? (
                            <img
                              src={itemImg}
                              alt={
                                itemIsConcept
                                  ? `${item.name} — concept image (actual product photo coming soon)`
                                  : `${item.name} — CraftoLearn`
                              }
                              width={400}
                              height={300}
                              loading="lazy"
                              decoding="async"
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-xs font-bold text-[#475569]">
                              CraftoLearn
                            </div>
                          )}
                        </div>
                        {itemIsConcept && (
                          <div className="bg-[#ECFDF5] border-t border-[#A7F3D0] px-2 py-0.5 text-[9px] font-bold text-[#065F46] truncate">
                            {CONCEPT_IMAGE_LABEL}
                          </div>
                        )}
                        <div className="p-2.5 flex-1 flex flex-col justify-between gap-1.5">
                          <p className="text-xs font-bold text-[#0F172A] line-clamp-2 leading-snug group-hover:text-[#2563EB] transition-colors">
                            {item.name}
                          </p>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs sm:text-sm font-mono font-bold text-[#0F172A] tabular-nums">
                              {formatDisplayPrice(item.price, item.currency)}
                            </span>
                            <span
                              className={`text-[10px] font-semibold ${
                                itemOutOfStock ? 'text-[#DC2626]' : 'text-[#065F46]'
                              }`}
                            >
                              {itemOutOfStock ? 'Sold out' : 'In stock'}
                            </span>
                          </div>
                        </div>
                      </a>
                    );
                  })}
                </div>
              </section>
            )}

            <UsedInProjects product={product} navigate={navigate} />
            <RecentlyViewedStrip
              products={catalogProducts}
              excludeSlug={product.slug}
              navigate={navigate}
            />
          </div>
        </div>
      </div>

      {/* Sticky Mobile Dual Action Bar */}
      <div
        role="region"
        aria-label="Quick purchase actions"
        className="md:hidden fixed bottom-[calc(62px+env(safe-area-inset-bottom))] left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#E5E7EB] px-3.5 py-2.5 flex items-center gap-2.5 shadow-[0_-4px_14px_-8px_rgba(15,23,42,0.1)]"
      >
        <div className="shrink-0 pr-1">
          <div className="text-[10px] font-semibold text-[#475569] leading-none">Price</div>
          <div className="text-sm font-mono font-extrabold text-[#0F172A] tabular-nums leading-tight">
            {formatDisplayPrice(safePrice, product.currency)}
          </div>
        </div>
        <button
          type="button"
          onClick={handleAddToCart}
          disabled={isOutOfStock}
          aria-label={`Add ${product.name} to cart`}
          className="flex-1 min-h-[44px] px-3 rounded-lg border border-[#2563EB] bg-white active:scale-[0.97] text-[#2563EB] disabled:border-[#E5E7EB] disabled:text-[#475569] text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-transform duration-150 cursor-pointer"
        >
          <ShoppingBag className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Add to Cart</span>
        </button>
        <button
          type="button"
          onClick={handleBuyNow}
          disabled={isOutOfStock}
          aria-label={isOutOfStock ? `${product.name} is sold out` : `Buy ${product.name} now`}
          className="flex-1 min-h-[44px] px-3 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] active:scale-[0.97] disabled:bg-[#F2F4F3] disabled:text-[#475569] text-white text-xs font-bold inline-flex items-center justify-center whitespace-nowrap transition-[background-color,transform] duration-150 cursor-pointer"
        >
          {isOutOfStock ? 'Sold Out' : 'Buy Now'}
        </button>
      </div>
    </div>
  );
};
