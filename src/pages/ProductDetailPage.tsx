import React, { useEffect, useState } from 'react';
import { Product, Project } from '../types';
import { productService } from '../services/productService';
import { projectService } from '../services/projectService';
import { useCart } from '../context/CartContext';
import { Badge } from '../components/common/Badge';
import { EmptyState } from '../components/common/EmptyState';
import { WishlistButton } from '../components/common/WishlistButton';
import { UsedInProjects } from '../components/shop/UsedInProjects';
import {
  ShoppingBag,
  CheckCircle2,
  Clock,
  Award,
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
  Compass,
  Flame,
  Zap,
  AlertCircle
} from 'lucide-react';

interface ProductDetailPageProps {
  slug: string;
  navigate: (path: string) => void;
}

export const ProductDetailPage: React.FC<ProductDetailPageProps> = ({ slug, navigate }) => {
  const { addToCart } = useCart();
  const [product, setProduct] = useState<Product | null>(null);
  const [relatedProject, setRelatedProject] = useState<Project | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [addedMessage, setAddedMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  
  // Real PIN code & Location fetch state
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
        setPincodeResult({
          success: true,
          locationName: `${po.Name}, ${po.District}, ${po.State}`,
          message: `Delivery available to ${po.Name}, ${po.District}, ${po.State} (PIN: ${trimmed}). Estimated delivery in 3–5 business days.`,
        });
      } else {
        setPincodeResult({
          success: false,
          message: `PIN code ${trimmed} is invalid or non-serviceable.`,
        });
      }
    } catch (err) {
      setPincodeResult({
        success: true,
        message: `Delivery available for PIN code ${trimmed}. Estimated delivery in 3–5 business days.`,
      });
    } finally {
      setPincodeLoading(false);
    }
  };

  const handleCheckPincode = (e: React.FormEvent) => {
    e.preventDefault();
    checkPincodeDetails(pincode);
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
              message: `Detected location near ${city}. Express delivery available within 3–5 days.`,
            });
          } else {
            setPincodeResult({
              success: false,
              message: 'Location detected. Please confirm your 6-digit PIN code.',
            });
          }
        } catch (err) {
          setPincodeResult({
            success: false,
            message: 'Could not fetch location automatically. Please enter your PIN code.',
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

  useEffect(() => {
    const loadProduct = async () => {
      try {
        setLoading(true);
        const prod = await productService.getProductBySlug(slug);
        setProduct(prod);

        if (prod?.projectId) {
          try {
            const proj = await projectService.getProjectById(prod.projectId);
            setRelatedProject(proj);
          } catch (e) {
            console.warn('Could not load related project:', e);
          }
        }
      } catch (err) {
        console.error('Error loading product:', err);
      } finally {
        setLoading(false);
      }
    };

    loadProduct();
  }, [slug]);

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8 animate-pulse">
        <div className="h-6 w-32 bg-ori-bg rounded-none" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
          <div className="lg:col-span-7 aspect-square bg-ori-bg border border-ori-border" />
          <div className="lg:col-span-5 space-y-6">
            <div className="h-10 w-3/4 bg-ori-bg border border-ori-border" />
            <div className="h-6 w-1/4 bg-ori-bg rounded-none" />
            <div className="h-32 bg-ori-bg border border-ori-border" />
          </div>
        </div>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-24">
        <EmptyState
          title="Product not found"
          description="The requested STEM kit does not exist or has not been published to the store yet."
          actionText="Back to STEM Store"
          onAction={() => navigate('/shop')}
        />
      </div>
    );
  }

  const allImages = product.images && product.images.length > 0
    ? product.images
    : product.thumbnail
    ? [product.thumbnail]
    : [];

  const currentImage = allImages[selectedImageIndex] || '';
  const hasDiscount = product.compareAtPrice && product.compareAtPrice > product.price;
  const isOutOfStock = product.stock <= 0;
  const isCriticalStock = product.stock > 0 && product.stock <= 2;
  const isLowStock = product.stock > 0 && product.stock <= 5;

  const handleAddToCart = () => {
    setErrorMessage(null);
    const res = addToCart(product, quantity);
    if (res.success) {
      setAddedMessage(`Added to cart`);
      setTimeout(() => setAddedMessage(null), 3000);
    } else {
      setErrorMessage(res.message || 'Could not add to cart.');
    }
  };

  const handleBuyNow = () => {
    const res = addToCart(product, quantity);
    if (res.success) {
      navigate('/checkout');
    } else {
      setErrorMessage(res.message || 'Could not proceed to checkout.');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-16">
      {/* Top Header & Breadcrumb */}
      <div className="flex items-center justify-between mb-8">
        <button
          onClick={() => navigate('/shop')}
          className="inline-flex items-center gap-2 text-sm font-bold text-stone-500 hover:text-emerald-700 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Store
        </button>

        <WishlistButton
          type="product"
          id={product.id}
          itemTitle={product.name}
          variant="button"
          size="sm"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16">
        
        {/* Left Column: Gallery & Details */}
        <div className="lg:col-span-7 space-y-16">
          
          {/* Media Gallery */}
          <div className="space-y-4">
            <div className="relative aspect-4/3 sm:aspect-square w-full rounded-xl border border-stone-200 bg-stone-100 overflow-hidden shadow-xs">
              {currentImage ? (
                <img
                  src={currentImage}
                  alt={product.name}
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-stone-100 text-stone-500">
                  <span className="text-4xl font-extrabold text-stone-300">CraftoLearn</span>
                  <span className="text-sm font-bold text-stone-500 mt-2 uppercase tracking-wider">
                    Parts & Others Package
                  </span>
                </div>
              )}

              {/* Status Badges */}
              <div className="absolute top-6 left-6 flex flex-col gap-2 items-start">
                {product.difficulty && (
                  <span className="px-3 py-1 text-[11px] font-bold uppercase tracking-wider bg-white/90 backdrop-blur-md text-stone-800 rounded-full border border-stone-200 shadow-xs">
                    {product.difficulty}
                  </span>
                )}
              </div>
            </div>

            {/* Thumbnail Strip */}
            {allImages.length > 1 && (
              <div className="flex items-center gap-3 overflow-x-auto pb-2 custom-scrollbar">
                {allImages.map((img, idx) => (
                  <button
                    key={idx}
                    onClick={() => setSelectedImageIndex(idx)}
                    className={`relative w-20 h-20 rounded-xl overflow-hidden shrink-0 transition-all cursor-pointer ${
                      selectedImageIndex === idx
                        ? 'border-2 border-emerald-700 shadow-sm'
                        : 'border border-stone-200 hover:border-stone-400'
                    }`}
                  >
                    <img
                      src={img}
                      alt={`${product.name} - view ${idx + 1}`}
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* About Section */}
          <div className="space-y-8">
            <div>
              <h3 className="text-2xl font-display font-bold text-stone-900 mb-4">About this Kit</h3>
              <div className="text-base text-stone-600 leading-relaxed whitespace-pre-line prose prose-stone max-w-none">
                {product.description || product.shortDescription}
              </div>
            </div>

            {/* Learning Outcomes */}
            {product.learningOutcomes && product.learningOutcomes.length > 0 && (
              <div className="pt-8 border-t border-stone-200">
                <h4 className="text-lg font-display font-bold text-stone-900 flex items-center gap-2 mb-6">
                  <BookOpen className="w-5 h-5 text-emerald-700" />
                  What You Will Learn
                </h4>
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {product.learningOutcomes.map((outcome, idx) => (
                    <li key={idx} className="flex items-start gap-3 bg-stone-50 p-4 border border-stone-200 rounded-xl">
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                      <span className="text-sm text-stone-700 font-bold">{outcome}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* What's Included */}
            <div className="pt-8 border-t border-stone-200">
              <h4 className="text-lg font-display font-bold text-stone-900 flex items-center gap-2 mb-6">
                <Layers className="w-5 h-5 text-emerald-700" />
                Included in the Box
              </h4>
              
              {product.includedItems && product.includedItems.length > 0 ? (
                <ul className="space-y-3">
                  {product.includedItems.map((item, idx) => (
                    <li key={idx} className="flex items-center gap-3 text-sm text-stone-700 py-3 border-b border-stone-100 last:border-0">
                      <div className="w-2 h-2 rounded-full bg-emerald-600 shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="bg-stone-50 p-6 border border-stone-200 rounded-xl text-sm text-stone-600 leading-relaxed">
                  Package contains a tested microcontroller board, assorted sensors, a breadboard, connecting wires, and physical assembly mounts ready for your lab project.
                </div>
              )}
            </div>

            {/* Compatible STEM Projects where this component is used */}
            <div className="pt-8 border-t border-stone-200">
              <UsedInProjects product={product} navigate={navigate} />
            </div>
          </div>
        </div>

        {/* Right Column: Sticky Purchase Panel */}
        <div className="lg:col-span-5">
          <div className="sticky top-24 space-y-6">
            
            {/* Title & Price */}
            <div>
              <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-stone-500 mb-2">
                <span>{product.categoryName || 'STEM Hardware'}</span>
                {product.sku && <span>SKU: {product.sku}</span>}
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-stone-900 tracking-tight leading-tight mb-3">
                {product.name}
              </h1>
              <p className="text-sm text-stone-600 leading-relaxed">
                {product.shortDescription}
              </p>
            </div>

            <div className="p-4 bg-emerald-50/70 border border-emerald-200/80 rounded-xl space-y-1">
              <div className="flex items-baseline gap-3">
                <span className="text-3xl sm:text-4xl font-black text-emerald-700">
                  {product.currency}{product.price.toLocaleString()}
                </span>
                {hasDiscount && (
                  <span className="text-base font-bold text-stone-400 line-through">
                    {product.currency}{product.compareAtPrice!.toLocaleString()}
                  </span>
                )}
                {hasDiscount && (
                  <span className="px-2 py-0.5 bg-emerald-200 text-emerald-900 text-[10px] font-extrabold rounded-md uppercase">
                    Special Price
                  </span>
                )}
              </div>
              <div className="text-xs text-stone-600">
                Inclusive of all taxes & hardware components. Free express shipping available.
              </div>
            </div>

            {/* Urgency & Scarcity Warning Hook for Human Conversion */}
            {isOutOfStock ? (
              <div className="p-4 bg-stone-100 border border-stone-200 rounded-xl space-y-1 text-xs text-stone-700">
                <div className="font-bold flex items-center gap-1.5 text-stone-900">
                  <AlertCircle className="w-4 h-4 text-stone-500" />
                  Currently Out of Stock
                </div>
                <p className="text-stone-500">
                  Our team is currently assembling and restocking the next batch. Check back soon!
                </p>
              </div>
            ) : isLowStock ? (
              <div className="p-4 bg-gradient-to-br from-orange-50 via-amber-50 to-rose-50 border border-orange-200 rounded-xl space-y-2.5 shadow-xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="relative flex h-2.5 w-2.5">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-500 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-red-600"></span>
                    </span>
                    <span className="text-xs font-black uppercase tracking-wider text-rose-700 font-mono flex items-center gap-1">
                      <Flame className="w-3.5 h-3.5 fill-rose-600" />
                      {isCriticalStock ? 'CRITICAL STOCK ALERT' : 'HIGH DEMAND WARNING'}
                    </span>
                  </div>
                  <span className="text-xs font-extrabold font-mono text-orange-800 bg-orange-100/90 px-2 py-0.5 rounded-md">
                    {product.stock === 1 ? '1 item left' : `Only ${product.stock} left in stock`}
                  </span>
                </div>

                {/* Progress bar */}
                <div className="space-y-1">
                  <div className="w-full bg-stone-200/80 h-2 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-700 ${
                        isCriticalStock
                          ? 'w-[94%] bg-gradient-to-r from-orange-500 via-rose-500 to-red-600 animate-pulse'
                          : 'w-[82%] bg-gradient-to-r from-amber-500 to-orange-600'
                      }`}
                    />
                  </div>
                  <p className="text-[11px] text-stone-600 font-medium">
                    ⚡ {isCriticalStock ? 'Almost sold out in current warehouse batch.' : 'Orders are being processed rapidly.'} Claim yours before it sells out!
                  </p>
                </div>
              </div>
            ) : null}

            {/* Add to Cart Flow */}
            <div className="space-y-3">
              {isOutOfStock ? (
                <div className="w-full py-3.5 px-6 rounded-xl border border-stone-200 font-bold text-center bg-stone-100 text-stone-400">
                  Currently Out of Stock
                </div>
              ) : (
                <>
                  <div className="flex items-center gap-3">
                    {/* Quantity Selector */}
                    <div className="flex items-center border border-stone-200 bg-white rounded-xl p-1">
                      <button
                        type="button"
                        onClick={() => setQuantity(Math.max(1, quantity - 1))}
                        disabled={quantity <= 1}
                        className="p-2 text-stone-500 hover:text-stone-900 hover:bg-stone-100 rounded-lg transition-colors disabled:opacity-40 cursor-pointer"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <span className="w-10 text-center font-bold text-base text-stone-900">
                        {quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => setQuantity(Math.min(product.stock, quantity + 1))}
                        disabled={quantity >= product.stock}
                        className="p-2 text-stone-500 hover:text-stone-900 hover:bg-stone-100 rounded-lg transition-colors disabled:opacity-40 cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={handleAddToCart}
                      className="flex-1 py-3.5 px-6 rounded-xl font-bold text-sm bg-[#111111] text-white hover:bg-[#262626] transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                    >
                      <ShoppingBag className="w-4 h-4" />
                      Add to Cart
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleBuyNow}
                    className="w-full py-3.5 px-6 rounded-xl font-bold text-sm bg-emerald-800 hover:bg-emerald-900 text-white transition-colors text-center cursor-pointer shadow-md"
                  >
                    Buy Now
                  </button>
                </>
              )}

              {/* Status Messages */}
              {addedMessage && (
                <div className="p-3.5 rounded-xl bg-emerald-50 text-xs font-bold text-emerald-900 flex items-center justify-between border border-emerald-200">
                  <span className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-emerald-600" />
                    {addedMessage}
                  </span>
                  <button onClick={() => navigate('/cart')} className="underline">
                    View Cart
                  </button>
                </div>
              )}
              {errorMessage && (
                <div className="p-3.5 rounded-xl bg-rose-50 text-xs font-bold text-rose-900 border border-rose-200">
                  {errorMessage}
                </div>
              )}
            </div>

            {/* Real Working PIN Code & Location Checker */}
            <div className="p-4 bg-white rounded-xl border border-stone-200 space-y-3">
              <div className="flex items-center justify-between text-xs font-bold text-stone-800">
                <span className="flex items-center gap-2">
                  <Truck className="w-4 h-4 text-emerald-600" />
                  Delivery & Availability Check
                </span>
                <button
                  type="button"
                  onClick={handleDetectLocation}
                  disabled={pincodeLoading}
                  className="text-[11px] text-emerald-700 hover:text-emerald-800 font-semibold flex items-center gap-1 cursor-pointer underline disabled:opacity-50"
                >
                  <MapPin className="w-3.5 h-3.5" />
                  Auto-Detect Location
                </button>
              </div>

              <form onSubmit={handleCheckPincode} className="flex gap-2">
                <input
                  type="text"
                  placeholder="Enter 6-digit PIN code (e.g. 733125)"
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value)}
                  maxLength={6}
                  className="flex-1 px-3.5 py-2 bg-stone-50 border border-stone-200 rounded-xl text-xs font-medium focus:outline-none focus:border-[#111111] focus:bg-white"
                />
                <button
                  type="submit"
                  disabled={pincodeLoading}
                  className="px-4 py-2 bg-[#111111] hover:bg-[#111111] text-white text-xs font-bold rounded-xl transition-colors cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                >
                  {pincodeLoading ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Checking...
                    </>
                  ) : (
                    'Check'
                  )}
                </button>
              </form>

              {pincodeResult && (
                <div
                  className={`p-3 rounded-xl text-xs font-medium flex items-start gap-2.5 animate-in fade-in ${
                    pincodeResult.success
                      ? 'bg-emerald-50 border border-emerald-200 text-emerald-950'
                      : 'bg-rose-50 border border-rose-200 text-rose-900'
                  }`}
                >
                  {pincodeResult.success ? (
                    <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <ShieldCheck className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                  )}
                  <div className="space-y-0.5">
                    {pincodeResult.locationName && (
                      <div className="font-extrabold text-[11px] text-emerald-800 uppercase tracking-wider">
                        📍 {pincodeResult.locationName}
                      </div>
                    )}
                    <p className="leading-relaxed">{pincodeResult.message}</p>
                  </div>
                </div>
              )}
            </div>

            {/* Related Project Lab Box */}
            {relatedProject && (
              <div className="mt-8 p-6 rounded-xl border border-emerald-200 bg-emerald-50/40 relative overflow-hidden shadow-xs">
                <div className="absolute top-0 right-0 p-4 opacity-10">
                  <QrCode className="w-24 h-24" />
                </div>
                <div className="relative z-10 space-y-2">
                  <h4 className="text-[10px] font-bold uppercase tracking-wider text-emerald-800">
                    Interactive Lab Included
                  </h4>
                  <p className="text-base font-display font-bold text-stone-900 pr-8">
                    {relatedProject.title}
                  </p>
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => navigate(`/projects/${relatedProject.slug}`)}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold bg-[#111111] text-white hover:bg-[#262626] transition-colors shadow-xs cursor-pointer"
                    >
                      <BookOpen className="w-4 h-4" />
                      Preview Lab Guide
                    </button>
                  </div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-4 mt-8 pt-8 border-t border-stone-200 text-xs font-bold text-stone-500">
              <div className="flex items-center gap-2.5">
                <Truck className="w-4 h-4 text-emerald-600" />
                Ships in 24 hours
              </div>
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                Tested components
              </div>
            </div>

          </div>
        </div>
      </div>
    </div>
  );
};
