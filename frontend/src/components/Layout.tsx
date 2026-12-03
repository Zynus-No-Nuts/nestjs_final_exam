import {
  Heart,
  LogOut,
  Package,
  Search,
  Shield,
  ShoppingBag,
  ShoppingCart,
} from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useWishlist } from '../context/WishlistContext';
import { CartDrawer } from './CartDrawer';
import { UserAvatar } from './UserAvatar';

export function Layout() {
  const { user, isAdmin, logout } = useAuth();
  const { cart } = useCart();
  const { items: wishlistItems } = useWishlist();
  const navigate = useNavigate();
  const location = useLocation();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [quickQuery, setQuickQuery] = useState(
    () => new URLSearchParams(location.search).get('search') ?? '',
  );
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const urlSearch = new URLSearchParams(location.search).get('search') ?? '';
    setQuickQuery(urlSearch);
  }, [location.search]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleGlobalSearch = (e: FormEvent) => {
    e.preventDefault();
    const q = quickQuery.trim();
    navigate(q ? `/?search=${encodeURIComponent(q)}` : '/');
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-xl px-2 py-1.5 text-sm font-medium transition sm:gap-1.5 sm:px-3 sm:py-2 ${
      isActive
        ? 'bg-sky-100/90 text-sky-800'
        : 'text-slate-600 hover:bg-sky-50 hover:text-sky-800'
    }`;

  return (
    <div className="flex min-h-screen flex-col overflow-x-clip bg-[#F8FBFF]">
      <header className="sticky top-0 z-30 border-b border-sky-100 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-3 sm:gap-3 sm:px-6 lg:px-8">
          <Link
            to="/"
            className="flex shrink-0 items-center gap-1.5 text-base font-extrabold tracking-tight text-sky-600 transition hover:opacity-90 sm:gap-2.5 sm:text-xl"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-400 text-white shadow-xs sm:h-9 sm:w-9">
              <ShoppingBag className="h-4 w-4 sm:h-5 sm:w-5" />
            </div>
            <span>ShopNest</span>
          </Link>

          {/* Global Instant Search (⌘K / Ctrl+K) */}
          <form
            onSubmit={handleGlobalSearch}
            className="hidden max-w-md flex-1 items-center rounded-xl border border-sky-200/80 bg-sky-50/70 px-3 py-1.5 transition focus-within:border-sky-400 focus-within:bg-white md:flex"
          >
            <Search className="h-4 w-4 shrink-0 text-sky-500" />
            <input
              ref={searchRef}
              id="global-search"
              name="search"
              aria-label="Tìm sản phẩm, thương hiệu"
              type="text"
              value={quickQuery}
              onChange={(e) => setQuickQuery(e.target.value)}
              placeholder="Tìm sản phẩm, thương hiệu..."
              className="w-full bg-transparent px-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none"
            />
            <kbd className="shrink-0 whitespace-nowrap rounded-md border border-sky-200 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-sky-600">
              Ctrl K
            </kbd>
          </form>

          <nav className="flex min-w-0 items-center gap-0.5 sm:gap-1.5">
            {user ? (
              <>
                <NavLink to="/wishlist" className={navLinkClass} title="Sản phẩm yêu thích">
                  <Heart className="h-4 w-4" />
                  <span className="hidden lg:inline">Yêu thích</span>
                  {wishlistItems.length > 0 && (
                    <span className="rounded-full bg-sky-100 px-1.5 py-0.5 text-[11px] font-semibold text-sky-700">
                      {wishlistItems.length}
                    </span>
                  )}
                </NavLink>

                <button
                  type="button"
                  aria-label="Mở giỏ hàng"
                  onClick={() => setDrawerOpen(true)}
                  className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-xl bg-sky-500 px-2 py-1.5 text-sm font-semibold text-white shadow-xs transition hover:bg-sky-600 sm:gap-1.5 sm:px-3 sm:py-2"
                >
                  <ShoppingCart className="h-4 w-4" />
                  <span className="hidden sm:inline">Giỏ hàng</span>
                  {(cart?.totalItems ?? 0) > 0 && (
                    <span className="rounded-full bg-white/25 px-1.5 py-0.5 text-[11px] font-bold text-white">
                      {cart?.totalItems}
                    </span>
                  )}
                </button>

                <NavLink to="/orders" className={navLinkClass} title="Đơn mua">
                  <Package className="h-4 w-4" />
                  <span className="hidden sm:inline">Đơn mua</span>
                </NavLink>

                {isAdmin && (
                  <NavLink to="/admin" className={navLinkClass} title="Quản trị">
                    <Shield className="h-4 w-4" />
                    <span className="hidden sm:inline">Quản trị</span>
                  </NavLink>
                )}

                <NavLink to="/profile" className={navLinkClass} title={user.fullName}>
                  <UserAvatar
                    key={user.avatarUrl ?? user.fullName}
                    src={user.avatarUrl}
                    name={user.fullName}
                    size="sm"
                  />
                  <span className="hidden max-w-28 truncate xl:inline">{user.fullName}</span>
                </NavLink>

                <button
                  type="button"
                  aria-label="Đăng xuất"
                  onClick={handleLogout}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl p-1.5 text-sm font-medium text-slate-500 transition hover:bg-rose-50 hover:text-rose-600 sm:px-2.5 sm:py-2"
                  title="Đăng xuất"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </>
            ) : (
              <>
                <NavLink to="/login" className={navLinkClass}>
                  Đăng nhập
                </NavLink>
                <Link
                  to="/register"
                  className="shrink-0 whitespace-nowrap rounded-xl bg-sky-500 px-3 py-1.5 text-sm font-semibold text-white shadow-xs transition hover:bg-sky-600 sm:px-4 sm:py-2"
                >
                  Đăng ký
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
        <Outlet />
      </main>

      <footer className="mt-12 border-t border-sky-100 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-4 py-6 text-sm text-slate-500 sm:flex-row sm:px-6 lg:px-8">
          <div className="flex items-center gap-2 font-semibold text-sky-900">
            <ShoppingBag className="h-4 w-4 text-sky-500" />
            <span>ShopNest</span>
          </div>
          <p className="text-center text-xs sm:text-sm">
            © {new Date().getFullYear()} ShopNest. Sản phẩm chính hãng • Giao hàng toàn quốc • Đổi trả dễ dàng.
          </p>
        </div>
      </footer>

      <CartDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} />
    </div>
  );
}
