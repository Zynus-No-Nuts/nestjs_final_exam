import {
  ChevronLeft,
  ChevronRight,
  Heart,
  Search,
  ShoppingCart,
  SlidersHorizontal,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { apiClient, getApiErrorMessage } from '../api/client';
import { ProductImage } from '../components/ProductImage';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { useWishlist } from '../context/WishlistContext';
import type { ApiEnvelope, CategoryTreeNode, PaginationMeta, Product } from '../types';
import { formatVnd } from '../utils/format';

const CATEGORY_VI: Record<string, string> = {
  electronics: 'Thiết bị điện tử',
  fashion: 'Thời trang & Phụ kiện',
  smartphones: 'Điện thoại',
  laptops: 'Laptop',
  audio: 'Âm thanh',
  smartwatches: 'Đồng hồ thông minh',
  sneakers: 'Giày thể thao',
  'apparel-bags': 'Trang phục & Balo',
};

function displayCategoryName(slug?: string, fallback?: string): string {
  if (slug && CATEGORY_VI[slug]) return CATEGORY_VI[slug];
  return fallback ?? 'Sản phẩm';
}

export function HomePage() {
  const { user } = useAuth();
  const { addToCart } = useCart();
  const { isWishlisted, toggleWishlist } = useWishlist();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [categories, setCategories] = useState<CategoryTreeNode[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [meta, setMeta] = useState<PaginationMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // URL-synced filters
  const search = searchParams.get('search') ?? '';
  const categoryId = searchParams.get('categoryId') ?? '';
  const minPrice = searchParams.get('minPrice') ?? '';
  const maxPrice = searchParams.get('maxPrice') ?? '';
  const inStockOnly = searchParams.get('inStock') === 'true';
  const sortBy = (searchParams.get('sortBy') as 'createdAt' | 'price' | 'name') || 'createdAt';
  const sortOrder = (searchParams.get('sortOrder') as 'asc' | 'desc') || 'desc';
  const page = Math.max(1, Number(searchParams.get('page') ?? '1') || 1);

  const [searchInput, setSearchInput] = useState(search);
  const [minPriceInput, setMinPriceInput] = useState(minPrice);
  const [maxPriceInput, setMaxPriceInput] = useState(maxPrice);
  const fetchSeqRef = useRef(0);

  useEffect(() => {
    setSearchInput(search);
  }, [search]);

  useEffect(() => {
    setMinPriceInput(minPrice);
    setMaxPriceInput(maxPrice);
  }, [minPrice, maxPrice]);

  const trimmedMin = minPriceInput.trim();
  const trimmedMax = maxPriceInput.trim();
  const minNum = trimmedMin !== '' ? Number(trimmedMin) : null;
  const maxNum = trimmedMax !== '' ? Number(trimmedMax) : null;
  const priceRangeError =
    (minNum !== null && (Number.isNaN(minNum) || minNum < 0)) ||
    (maxNum !== null && (Number.isNaN(maxNum) || maxNum < 0))
      ? 'Mức giá không được nhỏ hơn 0'
      : minNum !== null && maxNum !== null && minNum > maxNum
        ? 'Giá từ không được lớn hơn đến giá'
        : '';

  const updateParams = useCallback(
    (patch: Record<string, string | null>, resetPage = true) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [k, v] of Object.entries(patch)) {
            if (v === null || v === '') next.delete(k);
            else next.set(k, v);
          }
          if (resetPage) next.delete('page');
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const resetAllFilters = useCallback(() => {
    setSearchInput('');
    setMinPriceInput('');
    setMaxPriceInput('');
    setSearchParams({}, { replace: true });
  }, [setSearchParams]);

  // Debounce price inputs & validate client-side before updating URL/API
  useEffect(() => {
    if (priceRangeError) return;
    if (trimmedMin === minPrice && trimmedMax === maxPrice) return;

    const timer = window.setTimeout(() => {
      updateParams({
        minPrice: trimmedMin || null,
        maxPrice: trimmedMax || null,
      });
    }, 350);

    return () => window.clearTimeout(timer);
  }, [trimmedMin, trimmedMax, minPrice, maxPrice, priceRangeError, updateParams]);

  useEffect(() => {
    apiClient
      .get<ApiEnvelope<CategoryTreeNode[]>>('/categories?tree=true')
      .then((res) => setCategories(res.data.data))
      .catch(() => {});
  }, []);

  const fetchProducts = useCallback(async () => {
    const seq = ++fetchSeqRef.current;
    setLoading(true);
    setError('');
    try {
      const params: Record<string, string | number | boolean> = {
        page,
        limit: 9,
        sortBy,
        sortOrder,
      };
      if (search) params.search = search;
      if (categoryId) params.categoryId = categoryId;
      if (minPrice) params.minPrice = Number(minPrice);
      if (maxPrice) params.maxPrice = Number(maxPrice);
      if (inStockOnly) params.inStock = true;

      const res = await apiClient.get<ApiEnvelope<Product[]>>('/products', { params });
      if (seq !== fetchSeqRef.current) return;
      setProducts(res.data.data);
      setMeta(res.data.meta);
      setError('');
    } catch (err) {
      if (seq !== fetchSeqRef.current) return;
      setError(getApiErrorMessage(err, 'Không thể tải danh sách sản phẩm'));
      setMeta(null);
    } finally {
      if (seq === fetchSeqRef.current) {
        setLoading(false);
      }
    }
  }, [page, search, categoryId, minPrice, maxPrice, inStockOnly, sortBy, sortOrder]);

  useEffect(() => {
    void fetchProducts();
  }, [fetchProducts]);

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    updateParams({ search: searchInput.trim() || null });
  };

  const handleQuickAdd = async (product: Product) => {
    if (!user) {
      navigate('/login');
      return;
    }
    try {
      await addToCart(product.id, 1);
      showToast(`Đã thêm "${product.name}" vào giỏ hàng`);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Không thể thêm vào giỏ hàng'), 'error');
    }
  };

  const handleToggleWishlist = async (product: Product) => {
    if (!user) {
      navigate('/login');
      return;
    }
    try {
      const added = await toggleWishlist(product.id);
      showToast(
        added ? `Đã lưu "${product.name}" vào Yêu thích` : `Đã bỏ lưu "${product.name}"`,
        'info',
      );
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Không thể cập nhật yêu thích'), 'error');
    }
  };

  const hasActiveFilter = Boolean(search || categoryId || minPrice || maxPrice || inStockOnly);
  const flatQuickCats = categories.flatMap((c) => (c.children.length > 0 ? c.children : [c]));

  return (
    <div className="space-y-7">
      {/* Airy Sky-Blue Hero Banner (60-30-10) */}
      <section className="relative overflow-hidden rounded-3xl border border-sky-200/80 bg-gradient-to-br from-sky-100 via-sky-200/75 to-sky-300/60 px-6 py-9 shadow-xs sm:px-10 sm:py-11">
        <div className="pointer-events-none absolute -top-16 -right-16 h-64 w-64 rounded-full bg-white/40 blur-2xl" />
        <div className="relative mx-auto max-w-2xl space-y-4 text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/90 px-3.5 py-1 text-xs font-bold text-sky-700 shadow-2xs">
            <Sparkles className="h-3.5 w-3.5 text-sky-500" />
            BỘ SƯU TẬP CHÍNH HÃNG 2026
          </span>
          <h1 className="text-2xl font-extrabold tracking-tight text-sky-950 sm:text-4xl">
            Công nghệ &amp; Thời trang Chính hãng
          </h1>
          <p className="mx-auto max-w-xl text-sm text-sky-800 sm:text-base">
            Giá minh bạch • Giao nhanh toàn quốc • Nhập mã{' '}
            <span className="inline-flex items-center gap-1 rounded-md bg-white/90 px-2 py-0.5 font-mono text-xs font-bold text-sky-700">
              <Tag className="h-3 w-3" /> WELCOME10
            </span>{' '}
            giảm ngay 10%.
          </p>

          <form
            onSubmit={handleSearch}
            className="mx-auto flex max-w-xl items-center gap-2 rounded-2xl border border-sky-200 bg-white p-1.5 shadow-md shadow-sky-900/5"
          >
            <div className="relative flex flex-1 items-center">
              <Search className="pointer-events-none ml-3 h-4 w-4 shrink-0 text-sky-500" />
              <input
                id="hero-search"
                name="heroSearch"
                aria-label="Tìm kiếm sản phẩm"
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Bạn đang tìm iPhone 16, MacBook M4, Sony XM5...?"
                className="w-full bg-transparent py-2 pr-8 pl-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput('');
                    updateParams({ search: null });
                  }}
                  aria-label="Xóa từ khóa"
                  className="absolute right-2 rounded-full p-1 text-slate-400 hover:bg-sky-50 hover:text-sky-600"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <button
              type="submit"
              className="shrink-0 rounded-xl bg-sky-500 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-sky-600"
            >
              Tìm kiếm
            </button>
          </form>
        </div>
      </section>

      {/* Quick Category Pills */}
      {flatQuickCats.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => updateParams({ categoryId: null })}
            className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-semibold transition ${
              categoryId === ''
                ? 'bg-sky-500 text-white shadow-xs'
                : 'border border-sky-200 bg-white text-sky-800 hover:bg-sky-50'
            }`}
          >
            Tất cả
          </button>
          {flatQuickCats.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => updateParams({ categoryId: cat.id })}
              className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                categoryId === cat.id
                  ? 'bg-sky-500 text-white shadow-xs'
                  : 'border border-sky-200 bg-white text-sky-800 hover:bg-sky-50'
              }`}
            >
              {displayCategoryName(cat.slug, cat.name)}
            </button>
          ))}
        </div>
      )}

      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-4">
        {/* Sidebar Filters */}
        <aside className="space-y-6 rounded-2xl border border-sky-100 bg-white p-5 shadow-2xs lg:col-span-1 lg:self-start">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-bold text-sky-950">
              <SlidersHorizontal className="h-4 w-4 text-sky-500" />
              Danh mục &amp; Bộ lọc
            </h2>
            {hasActiveFilter && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="text-xs font-semibold text-sky-600 hover:underline"
              >
                Xóa lọc
              </button>
            )}
          </div>

          <div className="space-y-1.5">
            <button
              type="button"
              onClick={() => updateParams({ categoryId: null })}
              className={`block w-full rounded-xl px-3 py-2 text-left text-sm transition ${
                categoryId === ''
                  ? 'bg-sky-100/80 font-semibold text-sky-800'
                  : 'font-medium text-slate-700 hover:bg-sky-50'
              }`}
            >
              Tất cả sản phẩm
            </button>
            {categories.map((parent) => (
              <div key={parent.id} className="space-y-1 pt-1">
                <button
                  type="button"
                  onClick={() => updateParams({ categoryId: parent.id })}
                  className={`block w-full rounded-xl px-3 py-1.5 text-left text-sm font-semibold transition ${
                    categoryId === parent.id
                      ? 'bg-sky-100/80 text-sky-800'
                      : 'text-slate-800 hover:bg-sky-50'
                  }`}
                >
                  {displayCategoryName(parent.slug, parent.name)}
                </button>
                {parent.children.length > 0 && (
                  <div className="ml-3 space-y-0.5 border-l-2 border-sky-100 pl-2.5">
                    {parent.children.map((child) => (
                      <button
                        key={child.id}
                        type="button"
                        onClick={() => updateParams({ categoryId: child.id })}
                        className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition ${
                          categoryId === child.id
                            ? 'bg-sky-100/80 font-semibold text-sky-800'
                            : 'text-slate-600 hover:bg-sky-50 hover:text-sky-900'
                        }`}
                      >
                        <span>{displayCategoryName(child.slug, child.name)}</span>
                        <span className="text-[11px] text-slate-400">{child.productCount}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Price Range */}
          <div className="space-y-3 border-t border-sky-100 pt-5">
            <p className="text-xs font-bold tracking-wider text-slate-500 uppercase">Mức giá</p>
            <div className="flex flex-wrap gap-1.5">
              {[
                { label: 'Dưới 5 triệu', min: '', max: '5000000' },
                { label: '5 - 20 triệu', min: '5000000', max: '20000000' },
                { label: 'Trên 20 triệu', min: '20000000', max: '' },
              ].map((preset) => {
                const active = minPrice === preset.min && maxPrice === preset.max;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() =>
                      active
                        ? updateParams({ minPrice: null, maxPrice: null })
                        : updateParams({
                            minPrice: preset.min || null,
                            maxPrice: preset.max || null,
                          })
                    }
                    className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                      active
                        ? 'border-sky-500 bg-sky-50 text-sky-700'
                        : 'border-sky-100 text-slate-600 hover:border-sky-200 hover:bg-sky-50/50'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <input
                id="filter-min-price"
                name="minPrice"
                aria-label="Giá tối thiểu"
                type="number"
                min={0}
                placeholder="Giá từ"
                value={minPriceInput}
                onChange={(e) => setMinPriceInput(e.target.value)}
                className="w-full rounded-xl border border-sky-200/80 px-3 py-2 text-xs focus:border-sky-400 focus:outline-none"
              />
              <input
                id="filter-max-price"
                name="maxPrice"
                aria-label="Giá tối đa"
                type="number"
                min={0}
                placeholder="Đến giá"
                value={maxPriceInput}
                onChange={(e) => setMaxPriceInput(e.target.value)}
                className="w-full rounded-xl border border-sky-200/80 px-3 py-2 text-xs focus:border-sky-400 focus:outline-none"
              />
            </div>
            {priceRangeError && (
              <p className="text-xs font-medium text-rose-600">{priceRangeError}</p>
            )}
          </div>

          {/* In-stock Toggle */}
          <label
            htmlFor="filter-in-stock"
            className="flex cursor-pointer items-center gap-2.5 border-t border-sky-100 pt-4 text-xs font-medium text-slate-700"
          >
            <input
              id="filter-in-stock"
              name="inStockOnly"
              type="checkbox"
              checked={inStockOnly}
              onChange={(e) => updateParams({ inStock: e.target.checked ? 'true' : null })}
              className="h-4 w-4 rounded border-sky-300 text-sky-500 focus:ring-sky-400"
            />
            Chỉ hiện sản phẩm còn hàng
          </label>
        </aside>

        {/* Product Grid Area */}
        <div className="space-y-5 lg:col-span-3">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-100 bg-white px-4 py-3">
            <p className="text-sm text-slate-600">
              {loading ? (
                'Đang tải sản phẩm...'
              ) : error ? (
                'Không thể tải danh sách sản phẩm'
              ) : meta ? (
                <>
                  Hiển thị <strong className="text-sky-950">{products.length}</strong> trên tổng số{' '}
                  <strong className="text-sky-950">{meta.total}</strong> sản phẩm
                </>
              ) : null}
            </p>
            <div className="flex items-center gap-2">
              <label htmlFor="sort-select" className="text-xs font-medium text-slate-500">
                Sắp xếp:
              </label>
              <select
                id="sort-select"
                value={`${sortBy}:${sortOrder}`}
                onChange={(e) => {
                  const [field, order] = e.target.value.split(':');
                  updateParams({ sortBy: field, sortOrder: order });
                }}
                className="rounded-xl border border-sky-200 bg-sky-50/50 px-3 py-1.5 text-sm font-medium text-sky-900 focus:border-sky-400 focus:bg-white focus:outline-none"
              >
                <option value="createdAt:desc">Mới ra mắt</option>
                <option value="price:asc">Giá thấp đến cao</option>
                <option value="price:desc">Giá cao đến thấp</option>
                <option value="name:asc">Tên A → Z</option>
              </select>
            </div>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-80 animate-pulse rounded-2xl border border-sky-100 bg-white p-4"
                />
              ))}
            </div>
          ) : error ? null : products.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-sky-200 bg-white p-14 text-center">
              <p className="text-base font-semibold text-sky-950">
                Không tìm thấy sản phẩm phù hợp
              </p>
              <p className="mt-1 text-sm text-slate-500">
                Bạn hãy thử từ khóa khác hoặc xóa bớt bộ lọc để xem thêm sản phẩm nhé.
              </p>
              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="mt-4 rounded-xl bg-sky-500 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-600"
                >
                  Xem tất cả sản phẩm
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {products.map((product) => {
                const outOfStock = product.stock <= 0;
                const lowStock = product.stock > 0 && product.stock <= 5;
                const liked = isWishlisted(product.id);
                return (
                  <article
                    key={product.id}
                    className="group flex flex-col overflow-hidden rounded-2xl border border-sky-100 bg-white shadow-2xs transition duration-200 hover:-translate-y-0.5 hover:border-sky-200 hover:shadow-md"
                  >
                    <div className="relative w-full shrink-0">
                      <Link to={`/products/${product.id}`} className="block">
                        <ProductImage
                          src={product.images[0]}
                          alt={product.name}
                          ratio="4/3"
                          hoverZoom
                        />
                      </Link>
                      <button
                        type="button"
                        onClick={() => void handleToggleWishlist(product)}
                        aria-label={liked ? 'Bỏ yêu thích' : 'Lưu yêu thích'}
                        className={`absolute top-3 left-3 flex h-8 w-8 items-center justify-center rounded-full bg-white/90 shadow-xs backdrop-blur-xs transition hover:scale-105 ${
                          liked ? 'text-rose-500' : 'text-slate-400 hover:text-rose-500'
                        }`}
                      >
                        <Heart className={`h-4 w-4 ${liked ? 'fill-current' : ''}`} />
                      </button>
                      {outOfStock && (
                        <span className="absolute top-3 right-3 rounded-full bg-slate-900/80 px-2.5 py-1 text-xs font-semibold text-white">
                          Tạm hết hàng
                        </span>
                      )}
                      {lowStock && (
                        <span className="absolute top-3 right-3 rounded-full bg-amber-500/95 px-2.5 py-1 text-xs font-semibold text-white">
                          Còn {product.stock}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-1 flex-col p-4">
                      <span className="mb-1 text-xs font-semibold text-sky-600">
                        {displayCategoryName(product.category?.slug, product.category?.name)}
                      </span>

                      <Link
                        to={`/products/${product.id}`}
                        className="line-clamp-2 text-[15px] leading-snug font-bold text-slate-900 transition hover:text-sky-600"
                      >
                        {product.name}
                      </Link>

                      <p className="mt-1.5 line-clamp-2 flex-1 text-xs leading-relaxed text-slate-500">
                        {product.description}
                      </p>

                      <div className="mt-4 flex items-center justify-between gap-2 border-t border-sky-50 pt-3.5">
                        <span className="text-base font-extrabold text-sky-900">
                          {formatVnd(product.price)}
                        </span>
                        <button
                          type="button"
                          disabled={outOfStock}
                          onClick={() => void handleQuickAdd(product)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-sky-600 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
                        >
                          <ShoppingCart className="h-3.5 w-3.5" />
                          Chọn mua
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* Pagination */}
          {!error && products.length > 0 && meta && meta.totalPages > 1 && (
            <div className="flex items-center justify-between rounded-2xl border border-sky-100 bg-white px-4 py-3 text-sm">
              <span className="text-slate-600">
                Trang <strong className="text-sky-900">{meta.page}</strong> / {meta.totalPages}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => updateParams({ page: String(Math.max(1, page - 1)) }, false)}
                  className="inline-flex items-center gap-1 rounded-xl border border-sky-200 px-3.5 py-1.5 font-medium text-sky-800 transition hover:bg-sky-50 disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" /> Trang trước
                </button>
                <button
                  type="button"
                  disabled={page >= meta.totalPages}
                  onClick={() => updateParams({ page: String(page + 1) }, false)}
                  className="inline-flex items-center gap-1 rounded-xl border border-sky-200 px-3.5 py-1.5 font-medium text-sky-800 transition hover:bg-sky-50 disabled:opacity-40"
                >
                  Trang sau <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
