import {
  AlertTriangle,
  BarChart3,
  Download,
  FolderTree,
  Package,
  Pencil,
  Plus,
  Receipt,
  Tag,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiClient, getApiErrorMessage } from '../api/client';
import { UserAvatar } from '../components/UserAvatar';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type {
  AnalyticsDashboard,
  ApiEnvelope,
  CategoryFlat,
  Coupon,
  DiscountType,
  Order,
  OrderStatus,
  Product,
  User,
} from '../types';
import { formatDate, formatVnd } from '../utils/format';

type Tab = 'overview' | 'products' | 'categories' | 'orders' | 'users' | 'coupons';

function getNextStatuses(order: Order): OrderStatus[] {
  switch (order.status) {
    case 'PENDING':
      return order.paymentMethod === 'COD'
        ? ['SHIPPING', 'PAID', 'CANCELLED']
        : ['PAID', 'CANCELLED'];
    case 'PAID':
      return ['SHIPPING', 'CANCELLED'];
    case 'SHIPPING':
      return ['DELIVERED'];
    default:
      return [];
  }
}

const STATUS_LABEL: Record<OrderStatus, string> = {
  PENDING: 'Chờ xác nhận',
  PAID: 'Đã thanh toán',
  SHIPPING: 'Đang giao',
  DELIVERED: 'Đã giao',
  CANCELLED: 'Đã hủy',
};

const STATUS_BADGE: Record<OrderStatus, string> = {
  PENDING: 'bg-amber-50 text-amber-700',
  PAID: 'bg-sky-100 text-sky-700',
  SHIPPING: 'bg-cyan-50 text-cyan-700',
  DELIVERED: 'bg-emerald-50 text-emerald-700',
  CANCELLED: 'bg-rose-50 text-rose-700',
};

export function AdminPage() {
  const { user: currentUser } = useAuth();
  const { showToast } = useToast();
  const [tab, setTab] = useState<Tab>('overview');
  const [analytics, setAnalytics] = useState<AnalyticsDashboard | null>(null);
  const [categories, setCategories] = useState<CategoryFlat[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [orderFilter, setOrderFilter] = useState<OrderStatus | ''>('');
  const [prodSearch, setProdSearch] = useState('');

  // Create forms
  const [catForm, setCatForm] = useState({ name: '', description: '', parentId: '' });
  const [prodForm, setProdForm] = useState({
    name: '',
    sku: '',
    price: '',
    stock: '10',
    categoryId: '',
    imageUrl: '',
    description: '',
  });
  const [couponForm, setCouponForm] = useState({
    code: '',
    discountType: 'PERCENT' as DiscountType,
    discountValue: '10',
    minOrderAmount: '0',
    maxDiscount: '',
    usageLimit: '',
  });

  // Edit modals
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [editingCategory, setEditingCategory] = useState<CategoryFlat | null>(null);

  const loadAll = useCallback(async () => {
    const [anaRes, catRes, prodRes, ordRes, usrRes, cpnRes] = await Promise.allSettled([
      apiClient.get<ApiEnvelope<AnalyticsDashboard>>('/admin/analytics?days=30'),
      apiClient.get<ApiEnvelope<CategoryFlat[]>>('/categories'),
      apiClient.get<ApiEnvelope<Product[]>>('/products?limit=100&includeInactive=true'),
      apiClient.get<ApiEnvelope<Order[]>>('/orders?limit=100'),
      apiClient.get<ApiEnvelope<User[]>>('/users?page=1&limit=100'),
      apiClient.get<ApiEnvelope<Coupon[]>>('/coupons'),
    ]);

    if (anaRes.status === 'fulfilled') setAnalytics(anaRes.value.data.data);
    if (catRes.status === 'fulfilled') {
      const cats = catRes.value.data.data;
      setCategories(cats);
      const firstCategoryId = cats[0]?.id ?? '';
      setProdForm((prev) =>
        cats.some((c) => c.id === prev.categoryId) ? prev : { ...prev, categoryId: firstCategoryId },
      );
    }
    if (prodRes.status === 'fulfilled') setProducts(prodRes.value.data.data);
    if (ordRes.status === 'fulfilled') setOrders(ordRes.value.data.data);
    if (usrRes.status === 'fulfilled') setUsers(usrRes.value.data.data);
    if (cpnRes.status === 'fulfilled') setCoupons(cpnRes.value.data.data);

    const anyFailed = [anaRes, catRes, prodRes, ordRes, usrRes, cpnRes].some(
      (r) => r.status === 'rejected',
    );
    if (anyFailed) {
      showToast(
        'Một số API quản trị mới chưa phản hồi — hãy khởi động lại backend (npm run start:dev) nếu chưa restart.',
        'info',
      );
    }
  }, [showToast]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleCreateCategory = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await apiClient.post('/categories', {
        name: catForm.name,
        ...(catForm.description.trim() ? { description: catForm.description.trim() } : {}),
        ...(catForm.parentId ? { parentId: catForm.parentId } : {}),
      });
      setCatForm({ name: '', description: '', parentId: '' });
      showToast('Đã tạo danh mục mới!');
      await loadAll();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Tạo danh mục thất bại'), 'error');
    }
  };

  const handleSaveCategoryEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingCategory) return;
    try {
      await apiClient.patch(`/categories/${editingCategory.id}`, {
        name: editingCategory.name,
        description: editingCategory.description ?? '',
        parentId: editingCategory.parentId || null,
      });
      setEditingCategory(null);
      showToast('Đã cập nhật danh mục!');
      await loadAll();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Cập nhật danh mục thất bại'), 'error');
    }
  };

  const handleDeleteCategory = async (id: string) => {
    try {
      await apiClient.delete(`/categories/${id}`);
      showToast('Đã xóa danh mục!', 'info');
      await loadAll();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Không thể xóa danh mục'), 'error');
    }
  };

  const handleCreateProduct = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await apiClient.post('/products', {
        name: prodForm.name,
        sku: prodForm.sku,
        price: Number(prodForm.price),
        stock: Number(prodForm.stock),
        categoryId: prodForm.categoryId,
        ...(prodForm.description.trim() ? { description: prodForm.description.trim() } : {}),
        ...(prodForm.imageUrl.trim() ? { images: [prodForm.imageUrl.trim()] } : {}),
      });
      setProdForm((prev) => ({
        ...prev,
        name: '',
        sku: '',
        price: '',
        stock: '10',
        imageUrl: '',
        description: '',
      }));
      showToast('Đã tạo sản phẩm mới!');
      await loadAll();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Tạo sản phẩm thất bại'), 'error');
    }
  };

  const handleSaveProductEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;
    try {
      await apiClient.patch(`/products/${editingProduct.id}`, {
        name: editingProduct.name,
        sku: editingProduct.sku,
        price: Number(editingProduct.price),
        stock: Number(editingProduct.stock),
        categoryId: editingProduct.categoryId,
        isActive: editingProduct.isActive,
        description: editingProduct.description ?? '',
        images: editingProduct.images.filter(Boolean),
      });
      setEditingProduct(null);
      showToast('Đã cập nhật sản phẩm!');
      await loadAll();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Cập nhật sản phẩm thất bại'), 'error');
    }
  };

  const handleAdjustStock = async (productId: string, delta: number) => {
    try {
      await apiClient.patch(`/products/${productId}/stock`, { delta });
      await loadAll();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Không thể cập nhật tồn kho'), 'error');
    }
  };

  const handleDeleteProduct = async (id: string) => {
    try {
      await apiClient.delete(`/products/${id}`);
      showToast('Đã xóa sản phẩm!', 'info');
      await loadAll();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Không thể xóa sản phẩm'), 'error');
    }
  };

  const handleUpdateOrderStatus = async (orderId: string, status: OrderStatus) => {
    try {
      await apiClient.patch(`/orders/${orderId}/status`, { status });
      showToast(`Đã chuyển đơn sang "${STATUS_LABEL[status]}"`);
      await loadAll();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Cập nhật trạng thái thất bại'), 'error');
    }
  };

  const handleToggleUserStatus = async (u: User) => {
    try {
      await apiClient.patch(`/users/${u.id}/status`, { isActive: !(u.isActive ?? true) });
      showToast(u.isActive ? `Đã khóa tài khoản ${u.username}` : `Đã mở khóa ${u.username}`, 'info');
      await loadAll();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Không thể thay đổi trạng thái tài khoản'), 'error');
    }
  };

  const handleCreateCoupon = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await apiClient.post('/coupons', {
        code: couponForm.code,
        discountType: couponForm.discountType,
        discountValue: Number(couponForm.discountValue),
        minOrderAmount: Number(couponForm.minOrderAmount || 0),
        ...(couponForm.maxDiscount ? { maxDiscount: Number(couponForm.maxDiscount) } : {}),
        ...(couponForm.usageLimit ? { usageLimit: Number(couponForm.usageLimit) } : {}),
      });
      setCouponForm({
        code: '',
        discountType: 'PERCENT',
        discountValue: '10',
        minOrderAmount: '0',
        maxDiscount: '',
        usageLimit: '',
      });
      showToast('Đã tạo mã giảm giá mới!');
      await loadAll();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Tạo mã giảm giá thất bại'), 'error');
    }
  };

  const handleExportOrdersCsv = () => {
    const header = ['OrderNumber', 'Customer', 'Status', 'PaymentMethod', 'Coupon', 'TotalVND', 'CreatedAt'];
    const rows = orders.map((o) => [
      o.orderNumber,
      o.shippingAddress?.recipientName ?? '',
      o.status,
      o.paymentMethod,
      o.couponCode ?? '',
      o.totalAmount,
      o.createdAt,
    ]);
    const csv = [header, ...rows].map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `shopnest-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    showToast('Đã xuất file CSV đơn hàng!');
  };

  const filteredProducts = products.filter(
    (p) =>
      !prodSearch.trim() ||
      p.name.toLowerCase().includes(prodSearch.toLowerCase()) ||
      p.sku.toLowerCase().includes(prodSearch.toLowerCase()),
  );
  const filteredOrders = orders.filter((o) => !orderFilter || o.status === orderFilter);

  const navItems: Array<{ id: Tab; label: string; icon: typeof BarChart3; count?: number }> = [
    { id: 'overview', label: 'Tổng quan', icon: BarChart3 },
    { id: 'products', label: 'Sản phẩm', icon: Package, count: products.length },
    { id: 'categories', label: 'Danh mục', icon: FolderTree, count: categories.length },
    { id: 'orders', label: 'Đơn hàng', icon: Receipt, count: orders.length },
    { id: 'users', label: 'Khách hàng', icon: Users, count: users.length },
    { id: 'coupons', label: 'Mã giảm giá', icon: Tag, count: coupons.length },
  ];

  // SVG Revenue Sparkline / Area Chart points
  const daily = analytics?.dailyRevenue ?? [];
  const maxRev = Math.max(1, ...daily.map((d) => d.revenue));
  const chartPoints = daily.map((d, idx) => {
    const x = daily.length <= 1 ? 260 : 20 + (idx / (daily.length - 1)) * 500;
    const y = 150 - (d.revenue / maxRev) * 120;
    return `${x},${y}`;
  });

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
      {/* Light Sky-Blue Sidebar */}
      <aside className="rounded-3xl border border-sky-200/80 bg-sky-50/75 p-4 lg:col-span-1 lg:self-start">
        <div className="mb-4 px-2">
          <p className="text-xs font-bold tracking-wider text-sky-600 uppercase">Bảng quản trị</p>
          <h1 className="text-lg font-extrabold text-sky-950">ShopNest Admin</h1>
        </div>
        <nav className="space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
                  active
                    ? 'bg-sky-500 text-white shadow-xs'
                    : 'text-sky-900 hover:bg-sky-100/80'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4" />
                  {item.label}
                </span>
                {item.count !== undefined && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                      active ? 'bg-white/25 text-white' : 'bg-white text-sky-700'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Main Content Area */}
      <div className="space-y-6 lg:col-span-4">
        {/* OVERVIEW TAB */}
        {tab === 'overview' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-2xl border border-sky-100 bg-white p-5 shadow-2xs">
                <p className="text-xs font-bold text-slate-500 uppercase">Doanh thu (30 ngày)</p>
                <p className="mt-2 text-2xl font-extrabold text-sky-950">
                  {formatVnd(analytics?.kpis.totalRevenue ?? 0)}
                </p>
              </div>
              <div className="rounded-2xl border border-sky-100 bg-white p-5 shadow-2xs">
                <p className="text-xs font-bold text-slate-500 uppercase">Tổng đơn hàng</p>
                <p className="mt-2 text-2xl font-extrabold text-sky-950">
                  {analytics?.kpis.totalOrders ?? 0} đơn
                </p>
              </div>
              <div className="rounded-2xl border border-sky-100 bg-white p-5 shadow-2xs">
                <p className="text-xs font-bold text-slate-500 uppercase">Khách hàng mới</p>
                <p className="mt-2 text-2xl font-extrabold text-sky-600">
                  {analytics?.kpis.newCustomers ?? 0}
                </p>
              </div>
              <div className="rounded-2xl border border-amber-200 bg-amber-50/40 p-5 shadow-2xs">
                <p className="flex items-center gap-1.5 text-xs font-bold text-amber-700 uppercase">
                  <AlertTriangle className="h-3.5 w-3.5" /> Sắp hết kho (≤ 5)
                </p>
                <p className="mt-2 text-2xl font-extrabold text-amber-800">
                  {analytics?.kpis.lowStockCount ?? 0} sản phẩm
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
              {/* Revenue Area Chart */}
              <div className="rounded-2xl border border-sky-100 bg-white p-5 xl:col-span-2">
                <h2 className="text-sm font-bold text-sky-950">Biểu đồ doanh thu 30 ngày qua</h2>
                {daily.length === 0 ? (
                  <p className="py-16 text-center text-sm text-slate-400">
                    Chưa có dữ liệu đơn đã thanh toán trong 30 ngày qua.
                  </p>
                ) : (
                  <svg viewBox="0 0 540 175" className="mt-4 w-full">
                    <defs>
                      <linearGradient id="revFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.35" />
                        <stop offset="100%" stopColor="#E0F2FE" stopOpacity="0.02" />
                      </linearGradient>
                    </defs>
                    <line x1="20" y1="150" x2="520" y2="150" stroke="#BAE6FD" />
                    {chartPoints.length > 1 && (
                      <>
                        <polygon
                          points={`20,150 ${chartPoints.join(' ')} 520,150`}
                          fill="url(#revFill)"
                        />
                        <polyline
                          fill="none"
                          stroke="#0EA5E9"
                          strokeWidth="3"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          points={chartPoints.join(' ')}
                        />
                      </>
                    )}
                    {daily.map((d, idx) => {
                      const x = daily.length <= 1 ? 260 : 20 + (idx / (daily.length - 1)) * 500;
                      const y = 150 - (d.revenue / maxRev) * 120;
                      return (
                        <g key={d.date}>
                          <circle cx={x} cy={y} r="4.5" fill="#0284C7" stroke="#fff" strokeWidth="2" />
                          <text x={x} y="168" textAnchor="middle" fontSize="10" fill="#64748B">
                            {d.date.slice(5)}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                )}
              </div>

              {/* Order Status Breakdown */}
              <div className="rounded-2xl border border-sky-100 bg-white p-5">
                <h2 className="text-sm font-bold text-sky-950">Phân bố trạng thái đơn</h2>
                <div className="mt-4 space-y-2.5">
                  {(['PENDING', 'PAID', 'SHIPPING', 'DELIVERED', 'CANCELLED'] as OrderStatus[]).map(
                    (st) => {
                      const count = analytics?.ordersByStatus?.[st] ?? 0;
                      const total = Math.max(1, analytics?.kpis.totalOrders ?? 1);
                      const pct = Math.round((count / total) * 100);
                      return (
                        <div key={st} className="space-y-1 text-xs">
                          <div className="flex justify-between font-semibold">
                            <span className="text-slate-700">{STATUS_LABEL[st]}</span>
                            <span className="text-sky-900">
                              {count} ({pct}%)
                            </span>
                          </div>
                          <div className="h-2 overflow-hidden rounded-full bg-sky-50">
                            <div
                              className="h-full rounded-full bg-sky-400"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    },
                  )}
                </div>
              </div>
            </div>

            {/* Low-Stock Alert Table */}
            {analytics && analytics.lowStockProducts.length > 0 && (
              <div className="rounded-2xl border border-amber-200 bg-white p-5">
                <h2 className="text-sm font-bold text-amber-800">Cảnh báo sản phẩm sắp hết hàng</h2>
                <div className="mt-3 divide-y divide-amber-100">
                  {analytics.lowStockProducts.map((p) => (
                    <div key={p.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-slate-900">{p.name}</p>
                        <p className="text-xs text-slate-500">SKU: {p.sku}</p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2 sm:gap-3">
                        <span className="shrink-0 whitespace-nowrap rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800">
                          Còn {p.stock}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleAdjustStock(p.id, 10)}
                          className="shrink-0 whitespace-nowrap rounded-lg bg-sky-500 px-2.5 py-1 text-xs font-semibold text-white hover:bg-sky-600"
                        >
                          +10 kho
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* PRODUCTS TAB */}
        {tab === 'products' && (
          <div className="space-y-6">
            <form
              onSubmit={handleCreateProduct}
              className="grid grid-cols-1 gap-3 rounded-2xl border border-sky-100 bg-white p-5 md:grid-cols-3"
            >
              <h2 className="text-base font-bold text-sky-950 md:col-span-3">Thêm sản phẩm mới</h2>
              <input
                required
                placeholder="Tên sản phẩm"
                value={prodForm.name}
                onChange={(e) => setProdForm({ ...prodForm, name: e.target.value })}
                className="rounded-xl border border-sky-200 px-3 py-2 text-sm focus:border-sky-400 focus:outline-none"
              />
              <input
                required
                placeholder="SKU (vd: SKU-IP16P)"
                value={prodForm.sku}
                onChange={(e) => setProdForm({ ...prodForm, sku: e.target.value })}
                className="rounded-xl border border-sky-200 px-3 py-2 text-sm focus:border-sky-400 focus:outline-none"
              />
              <select
                required
                value={prodForm.categoryId}
                onChange={(e) => setProdForm({ ...prodForm, categoryId: e.target.value })}
                className="rounded-xl border border-sky-200 px-3 py-2 text-sm focus:border-sky-400 focus:outline-none"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <input
                required
                type="number"
                min={0}
                placeholder="Giá (VNĐ)"
                value={prodForm.price}
                onChange={(e) => setProdForm({ ...prodForm, price: e.target.value })}
                className="rounded-xl border border-sky-200 px-3 py-2 text-sm focus:border-sky-400 focus:outline-none"
              />
              <input
                required
                type="number"
                min={0}
                placeholder="Tồn kho"
                value={prodForm.stock}
                onChange={(e) => setProdForm({ ...prodForm, stock: e.target.value })}
                className="rounded-xl border border-sky-200 px-3 py-2 text-sm focus:border-sky-400 focus:outline-none"
              />
              <input
                type="url"
                placeholder="URL ảnh đại diện (tùy chọn)"
                value={prodForm.imageUrl}
                onChange={(e) => setProdForm({ ...prodForm, imageUrl: e.target.value })}
                className="rounded-xl border border-sky-200 px-3 py-2 text-sm focus:border-sky-400 focus:outline-none"
              />
              <input
                placeholder="Mô tả ngắn"
                value={prodForm.description}
                onChange={(e) => setProdForm({ ...prodForm, description: e.target.value })}
                className="rounded-xl border border-sky-200 px-3 py-2 text-sm focus:border-sky-400 focus:outline-none md:col-span-2"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-600"
              >
                <Plus className="h-4 w-4" /> Tạo sản phẩm
              </button>
            </form>

            <div className="rounded-2xl border border-sky-100 bg-white p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-base font-bold text-sky-950">
                  Danh sách sản phẩm ({filteredProducts.length})
                </h2>
                <input
                  type="text"
                  value={prodSearch}
                  onChange={(e) => setProdSearch(e.target.value)}
                  placeholder="Lọc theo tên hoặc SKU..."
                  className="rounded-xl border border-sky-200 px-3 py-1.5 text-sm focus:border-sky-400 focus:outline-none"
                />
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-sky-50/70 text-xs text-sky-800 uppercase">
                    <tr>
                      <th className="px-3 py-2.5">Sản phẩm</th>
                      <th className="px-3 py-2.5">Giá</th>
                      <th className="px-3 py-2.5">Tồn kho</th>
                      <th className="px-3 py-2.5">Trạng thái</th>
                      <th className="px-3 py-2.5 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-sky-50">
                    {filteredProducts.map((p) => (
                      <tr key={p.id}>
                        <td className="px-3 py-3">
                          <p className="font-semibold text-slate-900">{p.name}</p>
                          <p className="text-xs text-slate-500">{p.sku}</p>
                        </td>
                        <td className="px-3 py-3 font-bold text-sky-900">{formatVnd(p.price)}</td>
                        <td className="px-3 py-3">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleAdjustStock(p.id, -1)}
                              className="rounded-md border border-sky-200 px-2 py-0.5 text-xs hover:bg-sky-50"
                            >
                              -1
                            </button>
                            <span className="w-8 text-center font-bold">{p.stock}</span>
                            <button
                              type="button"
                              onClick={() => void handleAdjustStock(p.id, 5)}
                              className="rounded-md border border-sky-200 px-2 py-0.5 text-xs hover:bg-sky-50"
                            >
                              +5
                            </button>
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                              p.isActive
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {p.isActive ? 'Đang bán' : 'Đang ẩn'}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setEditingProduct({ ...p })}
                              className="rounded-lg p-1.5 text-sky-600 hover:bg-sky-50"
                              title="Chỉnh sửa"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteProduct(p.id)}
                              className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50"
                              title="Xóa"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* CATEGORIES TAB */}
        {tab === 'categories' && (
          <div className="space-y-6">
            <form
              onSubmit={handleCreateCategory}
              className="grid grid-cols-1 gap-3 rounded-2xl border border-sky-100 bg-white p-5 md:grid-cols-4"
            >
              <input
                required
                placeholder="Tên danh mục"
                value={catForm.name}
                onChange={(e) => setCatForm({ ...catForm, name: e.target.value })}
                className="rounded-xl border border-sky-200 px-3 py-2 text-sm focus:border-sky-400 focus:outline-none"
              />
              <select
                value={catForm.parentId}
                onChange={(e) => setCatForm({ ...catForm, parentId: e.target.value })}
                className="rounded-xl border border-sky-200 px-3 py-2 text-sm focus:border-sky-400 focus:outline-none"
              >
                <option value="">-- Danh mục gốc --</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <input
                placeholder="Mô tả"
                value={catForm.description}
                onChange={(e) => setCatForm({ ...catForm, description: e.target.value })}
                className="rounded-xl border border-sky-200 px-3 py-2 text-sm focus:border-sky-400 focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-600"
              >
                <Plus className="h-4 w-4" /> Thêm danh mục
              </button>
            </form>

            <div className="rounded-2xl border border-sky-100 bg-white p-5">
              <div className="divide-y divide-sky-50">
                {categories.map((c) => (
                  <div key={c.id} className="flex items-center justify-between py-3 text-sm">
                    <div>
                      <p className="font-bold text-sky-950">{c.name}</p>
                      <p className="text-xs text-slate-500">
                        /{c.slug} {c.parent ? `• Thuộc: ${c.parent.name}` : '• Danh mục gốc'} •{' '}
                        {c._count?.products ?? 0} sản phẩm
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label={`Chỉnh sửa danh mục ${c.name}`}
                        title="Chỉnh sửa danh mục"
                        onClick={() => setEditingCategory({ ...c })}
                        className="rounded-lg p-1.5 text-sky-600 hover:bg-sky-50"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Xóa danh mục ${c.name}`}
                        title="Xóa danh mục"
                        onClick={() => void handleDeleteCategory(c.id)}
                        className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ORDERS TAB */}
        {tab === 'orders' && (
          <div className="rounded-2xl border border-sky-100 bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-bold text-sky-950">
                Quản lý đơn hàng ({filteredOrders.length})
              </h2>
              <div className="flex items-center gap-2">
                <select
                  value={orderFilter}
                  onChange={(e) => setOrderFilter(e.target.value as OrderStatus | '')}
                  className="rounded-xl border border-sky-200 px-3 py-1.5 text-xs font-semibold text-sky-900"
                >
                  <option value="">Tất cả trạng thái</option>
                  {(['PENDING', 'PAID', 'SHIPPING', 'DELIVERED', 'CANCELLED'] as OrderStatus[]).map(
                    (st) => (
                      <option key={st} value={st}>
                        {STATUS_LABEL[st]}
                      </option>
                    ),
                  )}
                </select>
                <button
                  type="button"
                  onClick={handleExportOrdersCsv}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-bold text-sky-700 hover:bg-sky-100"
                >
                  <Download className="h-3.5 w-3.5" /> Xuất CSV
                </button>
              </div>
            </div>

            <div className="divide-y divide-sky-50">
              {filteredOrders.map((ord) => {
                const nextList = getNextStatuses(ord);
                return (
                  <div
                    key={ord.id}
                    className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-bold text-sky-950">
                          {ord.orderNumber}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${STATUS_BADGE[ord.status]}`}
                        >
                          {STATUS_LABEL[ord.status]}
                        </span>
                        {ord.couponCode && (
                          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                            {ord.couponCode}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        {ord.shippingAddress?.recipientName} • {ord.paymentMethod} •{' '}
                        {formatDate(ord.createdAt)}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="mr-2 text-sm font-extrabold text-sky-900">
                        {formatVnd(ord.totalAmount)}
                      </span>
                      {nextList.map((nextSt) => (
                        <button
                          key={nextSt}
                          type="button"
                          onClick={() => void handleUpdateOrderStatus(ord.id, nextSt)}
                          className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                            nextSt === 'CANCELLED'
                              ? 'border border-rose-200 text-rose-600 hover:bg-rose-50'
                              : 'bg-sky-500 text-white hover:bg-sky-600'
                          }`}
                        >
                          → {STATUS_LABEL[nextSt]}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* USERS TAB */}
        {tab === 'users' && (
          <div className="rounded-2xl border border-sky-100 bg-white p-5">
            <h2 className="mb-4 text-base font-bold text-sky-950">
              Danh sách người dùng ({users.length})
            </h2>
            <div className="divide-y divide-sky-50">
              {users.map((u) => (
                <div key={u.id} className="flex items-center justify-between py-3 text-sm">
                  <div className="flex items-center gap-3">
                    <UserAvatar src={u.avatarUrl} name={u.fullName} size="md" />
                    <div>
                      <p className="font-bold text-slate-900">
                        {u.fullName}{' '}
                        <span className="font-mono text-xs font-normal text-slate-500">
                          (@{u.username})
                        </span>
                      </p>
                      <p className="text-xs text-slate-500">
                        {u.email} • {u.role}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        u.isActive !== false
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-rose-50 text-rose-700'
                      }`}
                    >
                      {u.isActive !== false ? 'Hoạt động' : 'Đã khóa'}
                    </span>
                    <button
                      type="button"
                      disabled={u.id === currentUser?.id}
                      title={
                        u.id === currentUser?.id
                          ? 'Không thể tự khóa tài khoản của bạn'
                          : u.isActive !== false
                            ? 'Khóa tài khoản'
                            : 'Mở khóa tài khoản'
                      }
                      onClick={() => void handleToggleUserStatus(u)}
                      className="rounded-lg border border-sky-200 px-3 py-1 text-xs font-semibold text-sky-700 hover:bg-sky-50 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {u.isActive !== false ? 'Khóa' : 'Mở khóa'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* COUPONS TAB */}
        {tab === 'coupons' && (
          <div className="space-y-6">
            <form
              onSubmit={handleCreateCoupon}
              className="grid grid-cols-1 gap-3 rounded-2xl border border-sky-100 bg-white p-5 md:grid-cols-3"
            >
              <h2 className="text-base font-bold text-sky-950 md:col-span-3">Tạo mã giảm giá</h2>
              <input
                required
                placeholder="Mã (vd: SUMMER15)"
                value={couponForm.code}
                onChange={(e) => setCouponForm({ ...couponForm, code: e.target.value.toUpperCase() })}
                className="rounded-xl border border-sky-200 px-3 py-2 text-sm uppercase focus:border-sky-400 focus:outline-none"
              />
              <select
                value={couponForm.discountType}
                onChange={(e) =>
                  setCouponForm({ ...couponForm, discountType: e.target.value as DiscountType })
                }
                className="rounded-xl border border-sky-200 px-3 py-2 text-sm"
              >
                <option value="PERCENT">Phần trăm (%)</option>
                <option value="FIXED">Số tiền cố định (VNĐ)</option>
              </select>
              <input
                required
                type="number"
                min={1}
                placeholder="Giá trị giảm"
                value={couponForm.discountValue}
                onChange={(e) => setCouponForm({ ...couponForm, discountValue: e.target.value })}
                className="rounded-xl border border-sky-200 px-3 py-2 text-sm"
              />
              <input
                type="number"
                min={0}
                placeholder="Đơn tối thiểu (VNĐ)"
                value={couponForm.minOrderAmount}
                onChange={(e) => setCouponForm({ ...couponForm, minOrderAmount: e.target.value })}
                className="rounded-xl border border-sky-200 px-3 py-2 text-sm"
              />
              <input
                type="number"
                min={0}
                placeholder="Giảm tối đa (tùy chọn)"
                value={couponForm.maxDiscount}
                onChange={(e) => setCouponForm({ ...couponForm, maxDiscount: e.target.value })}
                className="rounded-xl border border-sky-200 px-3 py-2 text-sm"
              />
              <input
                type="number"
                min={1}
                placeholder="Giới hạn lượt dùng (tùy chọn)"
                value={couponForm.usageLimit}
                onChange={(e) => setCouponForm({ ...couponForm, usageLimit: e.target.value })}
                className="rounded-xl border border-sky-200 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-600 md:col-span-3"
              >
                <Plus className="h-4 w-4" /> Tạo Voucher
              </button>
            </form>

            <div className="rounded-2xl border border-sky-100 bg-white p-5">
              <div className="divide-y divide-sky-50">
                {coupons.map((cpn) => (
                  <div key={cpn.id} className="flex items-center justify-between py-3 text-sm">
                    <div>
                      <p className="font-mono font-bold text-sky-900">
                        {cpn.code}{' '}
                        <span className="ml-1 font-sans text-xs font-semibold text-sky-600">
                          (
                          {cpn.discountType === 'PERCENT'
                            ? `-${Number(cpn.discountValue)}%`
                            : `-${formatVnd(cpn.discountValue)}`}
                          )
                        </span>
                      </p>
                      <p className="text-xs text-slate-500">
                        Đơn tối thiểu: {formatVnd(cpn.minOrderAmount)} • Đã dùng: {cpn.usedCount}
                        {cpn.usageLimit ? `/${cpn.usageLimit}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await apiClient.patch(`/coupons/${cpn.id}`, { isActive: !cpn.isActive });
                          await loadAll();
                        }}
                        className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                          cpn.isActive
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {cpn.isActive ? 'Đang bật' : 'Đã tắt'}
                      </button>
                      <button
                        type="button"
                        aria-label={`Xóa mã giảm giá ${cpn.code}`}
                        title="Xóa mã giảm giá"
                        onClick={async () => {
                          await apiClient.delete(`/coupons/${cpn.id}`);
                          showToast('Đã xóa mã giảm giá', 'info');
                          await loadAll();
                        }}
                        className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* EDIT PRODUCT MODAL */}
      {editingProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-sky-950/35 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleSaveProductEdit}
            className="w-full max-w-lg space-y-4 rounded-3xl border border-sky-200 bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-sky-950">Chỉnh sửa sản phẩm</h3>
              <button
                type="button"
                onClick={() => setEditingProduct(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-sky-50"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                required
                value={editingProduct.name}
                onChange={(e) => setEditingProduct({ ...editingProduct, name: e.target.value })}
                placeholder="Tên sản phẩm"
                className="rounded-xl border border-sky-200 px-3 py-2 text-sm sm:col-span-2"
              />
              <input
                required
                value={editingProduct.sku}
                onChange={(e) => setEditingProduct({ ...editingProduct, sku: e.target.value })}
                placeholder="SKU"
                className="rounded-xl border border-sky-200 px-3 py-2 text-sm"
              />
              <select
                value={editingProduct.categoryId}
                onChange={(e) =>
                  setEditingProduct({ ...editingProduct, categoryId: e.target.value })
                }
                className="rounded-xl border border-sky-200 px-3 py-2 text-sm"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <input
                required
                type="number"
                value={editingProduct.price}
                onChange={(e) => setEditingProduct({ ...editingProduct, price: e.target.value })}
                placeholder="Giá"
                className="rounded-xl border border-sky-200 px-3 py-2 text-sm"
              />
              <input
                required
                type="number"
                value={editingProduct.stock}
                onChange={(e) =>
                  setEditingProduct({ ...editingProduct, stock: Number(e.target.value) })
                }
                placeholder="Tồn kho"
                className="rounded-xl border border-sky-200 px-3 py-2 text-sm"
              />
              <textarea
                rows={2}
                value={editingProduct.description ?? ''}
                onChange={(e) =>
                  setEditingProduct({ ...editingProduct, description: e.target.value })
                }
                placeholder="Mô tả"
                className="rounded-xl border border-sky-200 px-3 py-2 text-sm sm:col-span-2"
              />
              <label className="flex items-center gap-2 text-sm font-medium text-slate-700 sm:col-span-2">
                <input
                  type="checkbox"
                  checked={editingProduct.isActive}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, isActive: e.target.checked })
                  }
                />
                Hiển thị bán trên cửa hàng (Active)
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingProduct(null)}
                className="rounded-xl border border-sky-200 px-4 py-2 text-sm font-semibold text-slate-600"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="rounded-xl bg-sky-500 px-5 py-2 text-sm font-semibold text-white hover:bg-sky-600"
              >
                Lưu thay đổi
              </button>
            </div>
          </form>
        </div>
      )}

      {/* EDIT CATEGORY MODAL */}
      {editingCategory && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-sky-950/35 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleSaveCategoryEdit}
            className="w-full max-w-md space-y-4 rounded-3xl border border-sky-200 bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-sky-950">Chỉnh sửa danh mục</h3>
              <button
                type="button"
                onClick={() => setEditingCategory(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-sky-50"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <input
              required
              value={editingCategory.name}
              onChange={(e) => setEditingCategory({ ...editingCategory, name: e.target.value })}
              className="w-full rounded-xl border border-sky-200 px-3 py-2 text-sm"
            />
            <select
              value={editingCategory.parentId ?? ''}
              onChange={(e) =>
                setEditingCategory({ ...editingCategory, parentId: e.target.value || null })
              }
              className="w-full rounded-xl border border-sky-200 px-3 py-2 text-sm"
            >
              <option value="">-- Danh mục gốc --</option>
              {categories
                .filter((c) => c.id !== editingCategory.id)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
            </select>
            <input
              value={editingCategory.description ?? ''}
              onChange={(e) =>
                setEditingCategory({ ...editingCategory, description: e.target.value })
              }
              placeholder="Mô tả"
              className="w-full rounded-xl border border-sky-200 px-3 py-2 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingCategory(null)}
                className="rounded-xl border border-sky-200 px-4 py-2 text-sm font-semibold text-slate-600"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="rounded-xl bg-sky-500 px-5 py-2 text-sm font-semibold text-white hover:bg-sky-600"
              >
                Lưu
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
