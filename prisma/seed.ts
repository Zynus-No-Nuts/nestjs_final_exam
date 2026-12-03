import {
  DiscountType,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  Prisma,
  PrismaClient,
  Role,
} from '@prisma/client';
import * as bcrypt from 'bcrypt';

try {
  process.loadEnvFile?.();
} catch {
  // .env may already be loaded by Prisma CLI or environment variables
}

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding E-commerce database...');

  const adminUsername = process.env.SEED_ADMIN_USERNAME ?? 'admin';
  const adminEmail = process.env.SEED_ADMIN_EMAIL ?? 'admin@ecommerce.local';
  const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? 'Admin@123456';
  const saltRounds = 10;

  const [adminPasswordHash, customerPasswordHash] = await Promise.all([
    bcrypt.hash(adminPassword, saltRounds),
    bcrypt.hash('Customer@123456', saltRounds),
  ]);

  const adminAvatar =
    'https://api.dicebear.com/9.x/avataaars/svg?seed=ShopNestAdmin&backgroundColor=bae6fd';
  const customerAvatar =
    'https://api.dicebear.com/9.x/avataaars/svg?seed=NguyenVanA&backgroundColor=e0f2fe';

  // 1. Seed default Admin & sample Customer
  const admin = await prisma.user.upsert({
    where: { email: adminEmail },
    update: {
      username: adminUsername,
      fullName: 'System Administrator',
      avatarUrl: adminAvatar,
      role: Role.ADMIN,
      isActive: true,
    },
    create: {
      username: adminUsername,
      email: adminEmail,
      password: adminPasswordHash,
      fullName: 'System Administrator',
      phone: '0900000001',
      avatarUrl: adminAvatar,
      role: Role.ADMIN,
      isActive: true,
    },
  });

  const customer = await prisma.user.upsert({
    where: { email: 'customer@ecommerce.local' },
    update: {
      username: 'customer',
      fullName: 'user_c01a9f',
      avatarUrl: customerAvatar,
      role: Role.CUSTOMER,
      isActive: true,
    },
    create: {
      username: 'customer',
      email: 'customer@ecommerce.local',
      password: customerPasswordHash,
      fullName: 'user_c01a9f',
      phone: '0901234567',
      avatarUrl: customerAvatar,
      role: Role.CUSTOMER,
      isActive: true,
      addresses: {
        create: {
          recipientName: 'Nguyen Van A',
          phone: '0901234567',
          street: '123 Le Loi Street',
          ward: 'Ben Nghe Ward',
          district: 'District 1',
          city: 'Ho Chi Minh City',
          country: 'Vietnam',
          postalCode: '700000',
          isDefault: true,
        },
      },
      cart: {
        create: {},
      },
    },
  });

  console.log(`Users ready: admin=${admin.email}, customer=${customer.email}`);

  // 1b. Seed 5 additional realistic Vietnamese customers
  const extraCustomerSpecs = [
    {
      username: 'minhkhoi',
      email: 'minhkhoi@gmail.com',
      fullName: 'Trần Minh Khôi',
      phone: '0903456789',
      avatarUrl: 'https://api.dicebear.com/9.x/avataaars/svg?seed=MinhKhoi&backgroundColor=e0f2fe',
      street: '45 Hai Bà Trưng',
      ward: 'Phường Bến Nghé',
      district: 'Quận 1',
      city: 'TP. Hồ Chí Minh',
    },
    {
      username: 'thaovy',
      email: 'thaovy@gmail.com',
      fullName: 'Lê Thảo Vy',
      phone: '0912345678',
      avatarUrl: 'https://api.dicebear.com/9.x/lorelei/svg?seed=ThaoVy&backgroundColor=e0f2fe',
      street: '88 Nguyễn Trãi',
      ward: 'Phường Thượng Đình',
      district: 'Quận Thanh Xuân',
      city: 'Hà Nội',
    },
    {
      username: 'quochuy',
      email: 'quochuy@gmail.com',
      fullName: 'Phạm Quốc Huy',
      phone: '0987654321',
      avatarUrl: 'https://api.dicebear.com/9.x/avataaars/svg?seed=QuocHuy&backgroundColor=bae6fd',
      street: '120 Bạch Đằng',
      ward: 'Phường Hải Châu 1',
      district: 'Quận Hải Châu',
      city: 'Đà Nẵng',
    },
    {
      username: 'lananh',
      email: 'lananh@gmail.com',
      fullName: 'Nguyễn Lan Anh',
      phone: '0938112233',
      avatarUrl: 'https://api.dicebear.com/9.x/lorelei/svg?seed=LanAnh&backgroundColor=dbeafe',
      street: '220 Võ Văn Ngân',
      ward: 'Phường Bình Thọ',
      district: 'TP. Thủ Đức',
      city: 'TP. Hồ Chí Minh',
    },
    {
      username: 'ducmanh',
      email: 'ducmanh@gmail.com',
      fullName: 'Vũ Đức Mạnh',
      phone: '0977554433',
      avatarUrl: 'https://api.dicebear.com/9.x/avataaars/svg?seed=DucManh&backgroundColor=cffafe',
      street: '15 Trần Phú',
      ward: 'Phường Điện Biên',
      district: 'Quận Ba Đình',
      city: 'Hà Nội',
    },
  ];

  const extraCustomers = [];
  for (const spec of extraCustomerSpecs) {
    const u = await prisma.user.upsert({
      where: { email: spec.email },
      update: {
        fullName: spec.fullName,
        phone: spec.phone,
        avatarUrl: spec.avatarUrl,
        isActive: true,
      },
      create: {
        username: spec.username,
        email: spec.email,
        password: customerPasswordHash,
        fullName: spec.fullName,
        phone: spec.phone,
        avatarUrl: spec.avatarUrl,
        role: Role.CUSTOMER,
        isActive: true,
        addresses: {
          create: {
            recipientName: spec.fullName,
            phone: spec.phone,
            street: spec.street,
            ward: spec.ward,
            district: spec.district,
            city: spec.city,
            country: 'Vietnam',
            isDefault: true,
          },
        },
        cart: { create: {} },
      },
    });
    extraCustomers.push(u);
  }
  const [minhkhoi, thaovy, quochuy, lananh, ducmanh] = extraCustomers;

  // 2. Seed parent & child Categories
  const electronics = await prisma.category.upsert({
    where: { slug: 'electronics' },
    update: { name: 'Electronics', description: 'Consumer electronics and smart devices' },
    create: {
      name: 'Electronics',
      slug: 'electronics',
      description: 'Consumer electronics and smart devices',
    },
  });

  const fashion = await prisma.category.upsert({
    where: { slug: 'fashion' },
    update: { name: 'Fashion', description: 'Apparel, footwear, and lifestyle accessories' },
    create: {
      name: 'Fashion',
      slug: 'fashion',
      description: 'Apparel, footwear, and lifestyle accessories',
    },
  });

  const [smartphones, laptops, audio, smartwatches, tablets, sneakers, apparel, gamingGear] =
    await Promise.all([
      prisma.category.upsert({
        where: { slug: 'smartphones' },
        update: { name: 'Smartphones', parentId: electronics.id },
        create: {
          name: 'Smartphones',
          slug: 'smartphones',
          description: 'Flagship and mid-range smartphones',
          parentId: electronics.id,
        },
      }),
      prisma.category.upsert({
        where: { slug: 'laptops' },
        update: { name: 'Laptops', parentId: electronics.id },
        create: {
          name: 'Laptops',
          slug: 'laptops',
          description: 'Ultrabooks, workstations, and gaming laptops',
          parentId: electronics.id,
        },
      }),
      prisma.category.upsert({
        where: { slug: 'audio' },
        update: { name: 'Audio', parentId: electronics.id },
        create: {
          name: 'Audio',
          slug: 'audio',
          description: 'Wireless headphones, earbuds, and speakers',
          parentId: electronics.id,
        },
      }),
      prisma.category.upsert({
        where: { slug: 'smartwatches' },
        update: { name: 'Smartwatches', parentId: electronics.id },
        create: {
          name: 'Smartwatches',
          slug: 'smartwatches',
          description: 'Fitness trackers and flagship smartwatches',
          parentId: electronics.id,
        },
      }),
      prisma.category.upsert({
        where: { slug: 'tablets' },
        update: { name: 'Tablets', parentId: electronics.id },
        create: {
          name: 'Tablets',
          slug: 'tablets',
          description: 'iPad and Android tablets for work & creativity',
          parentId: electronics.id,
        },
      }),
      prisma.category.upsert({
        where: { slug: 'sneakers' },
        update: { name: 'Sneakers', parentId: fashion.id },
        create: {
          name: 'Sneakers',
          slug: 'sneakers',
          description: 'Running shoes and everyday sneakers',
          parentId: fashion.id,
        },
      }),
      prisma.category.upsert({
        where: { slug: 'apparel-bags' },
        update: { name: 'Apparel & Bags', parentId: fashion.id },
        create: {
          name: 'Apparel & Bags',
          slug: 'apparel-bags',
          description: 'Everyday clothing, outerwear, and backpacks',
          parentId: fashion.id,
        },
      }),
      prisma.category.upsert({
        where: { slug: 'gaming-gear' },
        update: { name: 'Gaming & Keyboards', parentId: electronics.id },
        create: {
          name: 'Gaming & Keyboards',
          slug: 'gaming-gear',
          description: 'Mechanical keyboards, ergonomic mice, and desk accessories',
          parentId: electronics.id,
        },
      }),
    ]);

  // 3. Seed 21 sample Products with real product imagery
  const sampleProducts = [
    // --- Existing 6 products (upgraded with real images) ---
    {
      name: 'iPhone 16 Pro 256GB',
      slug: 'iphone-16-pro-256gb',
      sku: 'SKU-IP16P-256',
      description: 'Titanium design, A18 Pro chip, 48MP Pro camera system.',
      price: '28990000.00',
      stock: 25,
      images: [
        'https://images.unsplash.com/photo-1592750475338-74b7b21085ab?auto=format&fit=crop&w=800&q=80',
        'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?auto=format&fit=crop&w=800&q=80',
      ],
      categoryId: smartphones.id,
    },
    {
      name: 'Samsung Galaxy S25 Ultra 256GB',
      slug: 'samsung-galaxy-s25-ultra-256gb',
      sku: 'SKU-SGS25U-256',
      description: 'Dynamic AMOLED 2X display, integrated S Pen, 200MP camera.',
      price: '27490000.00',
      stock: 18,
      images: [
        'https://images.unsplash.com/photo-1610945265064-0e34e5519bbf?auto=format&fit=crop&w=800&q=80',
        'https://images.unsplash.com/photo-1598327105666-5b89351aff97?auto=format&fit=crop&w=800&q=80',
      ],
      categoryId: smartphones.id,
    },
    {
      name: 'MacBook Pro 14 M4 Pro 24GB/512GB',
      slug: 'macbook-pro-14-m4-pro-24-512',
      sku: 'SKU-MBP14-M4P',
      description: 'Apple M4 Pro chip, Liquid Retina XDR display, all-day battery life.',
      price: '49990000.00',
      stock: 10,
      images: [
        'https://images.unsplash.com/photo-1517336714731-489689fd1ca8?auto=format&fit=crop&w=800&q=80',
        'https://images.unsplash.com/photo-1496181133206-80ce9b88a853?auto=format&fit=crop&w=800&q=80',
      ],
      categoryId: laptops.id,
    },
    {
      name: 'Dell XPS 13 OLED Core Ultra 7',
      slug: 'dell-xps-13-oled-ultra-7',
      sku: 'SKU-DXPS13-U7',
      description: 'CNC machined aluminum chassis with InfinityEdge OLED display.',
      price: '36500000.00',
      stock: 12,
      images: [
        'https://images.unsplash.com/photo-1593642632823-8f785ba67e45?auto=format&fit=crop&w=800&q=80',
        'https://images.unsplash.com/photo-1525547719571-a2d4ac8945e2?auto=format&fit=crop&w=800&q=80',
      ],
      categoryId: laptops.id,
    },
    {
      name: 'Sony WH-1000XM5 Wireless Headphones',
      slug: 'sony-wh-1000xm5-wireless-headphones',
      sku: 'SKU-SONY-XM5',
      description: 'Industry-leading active noise cancellation with 30-hour battery.',
      price: '7990000.00',
      stock: 40,
      images: [
        'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=800&q=80',
        'https://images.unsplash.com/photo-1583394838336-acd977736f90?auto=format&fit=crop&w=800&q=80',
      ],
      categoryId: audio.id,
    },
    {
      name: 'Nike Air Zoom Pegasus 41',
      slug: 'nike-air-zoom-pegasus-41',
      sku: 'SKU-NIKE-PEG41',
      description: 'Responsive ReactX foam cushioning for daily road running.',
      price: '3590000.00',
      stock: 50,
      images: [
        'https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=800&q=80',
        'https://images.unsplash.com/photo-1600185365926-3a2ce3cdb9eb?auto=format&fit=crop&w=800&q=80',
      ],
      categoryId: sneakers.id,
    },

    // --- 15 Additional Products ---
    {
      name: 'Google Pixel 9 Pro 256GB',
      slug: 'google-pixel-9-pro-256gb',
      sku: 'SKU-GP9P-256',
      description: 'Google Tensor G4, pro triple rear camera system, Super Actua display.',
      price: '24990000.00',
      stock: 16,
      images: [
        'https://images.unsplash.com/photo-1598327105666-5b89351aff97?auto=format&fit=crop&w=800&q=80',
        'https://images.unsplash.com/photo-1580910051074-3eb694886505?auto=format&fit=crop&w=800&q=80',
      ],
      categoryId: smartphones.id,
    },
    {
      name: 'Xiaomi 15 Ultra 512GB',
      slug: 'xiaomi-15-ultra-512gb',
      sku: 'SKU-XM15U-512',
      description: 'Leica optical Summilux lens, Snapdragon 8 Elite, 90W HyperCharge.',
      price: '26990000.00',
      stock: 22,
      images: [
        'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?auto=format&fit=crop&w=800&q=80',
      ],
      categoryId: smartphones.id,
    },
    {
      name: 'iPhone 16 128GB',
      slug: 'iphone-16-128gb',
      sku: 'SKU-IP16-128',
      description: 'A18 chip, Camera Control button, aerospace-grade aluminum enclosure.',
      price: '21490000.00',
      stock: 30,
      images: [
        'https://images.unsplash.com/photo-1580910051074-3eb694886505?auto=format&fit=crop&w=800&q=80',
        'https://images.unsplash.com/photo-1592750475338-74b7b21085ab?auto=format&fit=crop&w=800&q=80',
      ],
      categoryId: smartphones.id,
    },
    {
      name: 'MacBook Air 13 M3 16GB/256GB',
      slug: 'macbook-air-13-m3-16-256',
      sku: 'SKU-MBA13-M3',
      description: 'Ultra-thin fanless design, M3 chip, up to 18 hours of battery life.',
      price: '27990000.00',
      stock: 20,
      images: [
        'https://images.unsplash.com/photo-1496181133206-80ce9b88a853?auto=format&fit=crop&w=800&q=80',
        'https://images.unsplash.com/photo-1517336714731-489689fd1ca8?auto=format&fit=crop&w=800&q=80',
      ],
      categoryId: laptops.id,
    },
    {
      name: 'ASUS ROG Zephyrus G14 RTX 4070',
      slug: 'asus-rog-zephyrus-g14-rtx-4070',
      sku: 'SKU-ROG-G14',
      description: '14-inch 3K 120Hz OLED gaming ultrabook with AMD Ryzen 9 & RTX 4070.',
      price: '44990000.00',
      stock: 8,
      images: [
        'https://images.unsplash.com/photo-1603302576837-37561b2e2302?auto=format&fit=crop&w=800&q=80',
      ],
      categoryId: laptops.id,
    },
    {
      name: 'Lenovo ThinkPad X1 Carbon Gen 12',
      slug: 'lenovo-thinkpad-x1-carbon-gen-12',
      sku: 'SKU-TPX1C-G12',
      description: 'Featherweight carbon-fiber business laptop with legendary keyboard.',
      price: '41500000.00',
      stock: 14,
      images: [
        'https://images.unsplash.com/photo-1525547719571-a2d4ac8945e2?auto=format&fit=crop&w=800&q=80',
      ],
      categoryId: laptops.id,
    },
    {
      name: 'Apple AirPods Pro 2 (USB-C)',
      slug: 'apple-airpods-pro-2-usb-c',
      sku: 'SKU-APP2-USBC',
      description: 'H2 chip, Adaptive Audio, Conversation Awareness, MagSafe USB-C case.',
      price: '5790000.00',
      stock: 45,
      images: [
        'https://images.unsplash.com/photo-1606220945770-b5b6c2c55bf1?auto=format&fit=crop&w=800&q=80',
        'https://images.unsplash.com/photo-1590658268037-6bf12165a8df?auto=format&fit=crop&w=800&q=80',
      ],
      categoryId: audio.id,
    },
    {
      name: 'Bose QuietComfort Ultra Headphones',
      slug: 'bose-quietcomfort-ultra-headphones',
      sku: 'SKU-BOSE-QCU',
      description: 'Spatialized Immersive Audio with world-class noise cancellation.',
      price: '9490000.00',
      stock: 19,
      images: [
        'https://images.unsplash.com/photo-1583394838336-acd977736f90?auto=format&fit=crop&w=800&q=80',
      ],
      categoryId: audio.id,
    },
    {
      name: 'JBL Charge 5 Portable Speaker',
      slug: 'jbl-charge-5-portable-speaker',
      sku: 'SKU-JBL-CHG5',
      description: 'IP67 waterproof & dustproof Bluetooth speaker with built-in powerbank.',
      price: '3690000.00',
      stock: 35,
      images: [
        'https://images.unsplash.com/photo-1608043152269-423dbba4e7e1?auto=format&fit=crop&w=800&q=80',
      ],
      categoryId: audio.id,
    },
    {
      name: 'Apple Watch Series 10 46mm GPS',
      slug: 'apple-watch-series-10-46mm-gps',
      sku: 'SKU-AWS10-46',
      description: 'Thinnest Apple Watch ever with wide-angle OLED and sleep apnea alerts.',
      price: '10990000.00',
      stock: 24,
      images: [
        'https://images.unsplash.com/photo-1546868871-7041f2a55e12?auto=format&fit=crop&w=800&q=80',
        'https://images.unsplash.com/photo-1579586337278-3befd40fd17a?auto=format&fit=crop&w=800&q=80',
      ],
      categoryId: smartwatches.id,
    },
    {
      name: 'Garmin Forerunner 265 GPS Watch',
      slug: 'garmin-forerunner-265-gps-watch',
      sku: 'SKU-GARMIN-FR265',
      description: 'Bright AMOLED running smartwatch with multi-band GPS & training readiness.',
      price: '11290000.00',
      stock: 15,
      images: [
        'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=800&q=80',
      ],
      categoryId: smartwatches.id,
    },
    {
      name: 'Adidas Ultraboost Light Running',
      slug: 'adidas-ultraboost-light-running',
      sku: 'SKU-ADI-UBL',
      description: 'Lightest BOOST midsole ever with Primeknit+ breathable upper.',
      price: '4290000.00',
      stock: 32,
      images: [
        'https://images.unsplash.com/photo-1608231387042-66d1773070a5?auto=format&fit=crop&w=800&q=80',
        'https://images.unsplash.com/photo-1549298916-b41d501d3772?auto=format&fit=crop&w=800&q=80',
      ],
      categoryId: sneakers.id,
    },
    {
      name: 'New Balance 574 Core Classic',
      slug: 'new-balance-574-core-classic',
      sku: 'SKU-NB-574',
      description: 'Iconic suede and mesh silhouette with ENCAP midsole cushioning.',
      price: '2690000.00',
      stock: 42,
      images: [
        'https://images.unsplash.com/photo-1595950653106-6c9ebd614d3a?auto=format&fit=crop&w=800&q=80',
      ],
      categoryId: sneakers.id,
    },
    {
      name: 'Essential Heavyweight Cotton Hoodie',
      slug: 'essential-heavyweight-cotton-hoodie',
      sku: 'SKU-APP-HOOD01',
      description: '420gsm brushed French terry cotton hoodie with relaxed boxy fit.',
      price: '1290000.00',
      stock: 60,
      images: [
        'https://images.unsplash.com/photo-1556821840-3a63f95609a7?auto=format&fit=crop&w=800&q=80',
        'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=800&q=80',
      ],
      categoryId: apparel.id,
    },
    {
      name: 'Urban Commuter 20L Laptop Backpack',
      slug: 'urban-commuter-20l-laptop-backpack',
      sku: 'SKU-BAG-UC20L',
      description: 'Water-resistant ballistic nylon backpack with padded 16-inch laptop sleeve.',
      price: '1850000.00',
      stock: 38,
      images: [
        'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=800&q=80',
      ],
      categoryId: apparel.id,
    },
    // --- 5 New Flagship Products (with 4 low-stock items for Admin inventory alerts) ---
    {
      name: 'iPad Pro 11 M4 Wi-Fi 256GB',
      slug: 'ipad-pro-11-m4-wifi-256gb',
      sku: 'SKU-IPAD-M4-256',
      description: 'Màn hình Ultra Retina XDR OLED hai lớp siêu mỏng, chip Apple M4 mạnh mẽ.',
      price: '27990000.00',
      stock: 4,
      images: [
        'https://images.unsplash.com/photo-1544244015-0df4b3ffc6b0?auto=format&fit=crop&w=800&q=80',
      ],
      categoryId: tablets.id,
    },
    {
      name: 'Apple Watch Ultra 2 Titanium 49mm',
      slug: 'apple-watch-ultra-2-titanium-49mm',
      sku: 'SKU-AWU2-49',
      description: 'Vỏ Titanium chuẩn hàng không, GPS băng tần kép chính xác, pin lên đến 72 giờ.',
      price: '21990000.00',
      stock: 3,
      images: [
        'https://images.unsplash.com/photo-1579586337278-3befd40fd17a?auto=format&fit=crop&w=800&q=80',
      ],
      categoryId: smartwatches.id,
    },
    {
      name: 'Apple AirPods Max (USB-C) Midnight',
      slug: 'apple-airpods-max-usb-c-midnight',
      sku: 'SKU-APM-USBC',
      description: 'Tai nghe chụp tai cao cấp, âm thanh không gian cá nhân hóa, chống ồn chủ động.',
      price: '13490000.00',
      stock: 2,
      images: [
        'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=800&q=80',
      ],
      categoryId: audio.id,
    },
    {
      name: 'Keychron Q1 Pro Wireless Mechanical Keyboard',
      slug: 'keychron-q1-pro-wireless-mechanical-keyboard',
      sku: 'SKU-KEY-Q1PRO',
      description: 'Bàn phím cơ nhôm CNC nguyên khối, hỗ trợ QMK/VIA, Bluetooth 5.1 và Hot-swap.',
      price: '4590000.00',
      stock: 5,
      images: [
        'https://images.unsplash.com/photo-1595225476474-87563907a212?auto=format&fit=crop&w=800&q=80',
      ],
      categoryId: gamingGear.id,
    },
    {
      name: 'Logitech MX Master 3S Silent Wireless Mouse',
      slug: 'logitech-mx-master-3s-silent-wireless-mouse',
      sku: 'SKU-LOGI-MX3S',
      description: 'Cảm biến 8000 DPI hoạt động trên mặt kính, con lăn điện từ MagSpeed siêu êm.',
      price: '2490000.00',
      stock: 28,
      images: [
        'https://images.unsplash.com/photo-1527864550417-7fd91fc51a46?auto=format&fit=crop&w=800&q=80',
      ],
      categoryId: gamingGear.id,
    },
  ];

  for (const product of sampleProducts) {
    await prisma.product.upsert({
      where: { sku: product.sku },
      update: {
        name: product.name,
        description: product.description,
        price: product.price,
        stock: product.stock,
        images: product.images,
        categoryId: product.categoryId,
        isActive: true,
      },
      create: product,
    });
  }

  console.log(`Seeded ${sampleProducts.length} sample products across 8 categories.`);

  // 4. Seed 5 sample Coupons (Vouchers)
  const sampleCoupons = [
    {
      code: 'WELCOME10',
      discountType: DiscountType.PERCENT,
      discountValue: '10.00',
      minOrderAmount: '1000000.00',
      maxDiscount: '3000000.00',
      usageLimit: 500,
      usedCount: 24,
      isActive: true,
    },
    {
      code: 'FLASH500K',
      discountType: DiscountType.FIXED,
      discountValue: '500000.00',
      minOrderAmount: '5000000.00',
      maxDiscount: null,
      usageLimit: 100,
      usedCount: 15,
      isActive: true,
    },
    {
      code: 'VIP15',
      discountType: DiscountType.PERCENT,
      discountValue: '15.00',
      minOrderAmount: '10000000.00',
      maxDiscount: '5000000.00',
      usageLimit: 50,
      usedCount: 8,
      isActive: true,
    },
    {
      code: 'FREESHIP100K',
      discountType: DiscountType.FIXED,
      discountValue: '100000.00',
      minOrderAmount: '500000.00',
      maxDiscount: null,
      usageLimit: 1000,
      usedCount: 42,
      isActive: true,
    },
    {
      code: 'TECH2026',
      discountType: DiscountType.PERCENT,
      discountValue: '8.00',
      minOrderAmount: '3000000.00',
      maxDiscount: '2000000.00',
      usageLimit: 200,
      usedCount: 11,
      isActive: true,
    },
  ];

  for (const coupon of sampleCoupons) {
    await prisma.coupon.upsert({
      where: { code: coupon.code },
      update: {
        discountType: coupon.discountType,
        discountValue: coupon.discountValue,
        minOrderAmount: coupon.minOrderAmount,
        maxDiscount: coupon.maxDiscount,
        usageLimit: coupon.usageLimit,
        isActive: coupon.isActive,
      },
      create: coupon,
    });
  }

  // 5. Seed 14 realistic Orders across the last 25 days (populates Admin Dashboard KPIs & Charts!)
  const allProducts = await prisma.product.findMany();
  const bySku = new Map(allProducts.map((p) => [p.sku, p]));
  const daysAgo = (d: number) => new Date(Date.now() - d * 24 * 60 * 60 * 1000);

  const sampleOrders: Array<{
    orderNumber: string;
    user: { id: string; fullName: string; phone: string | null };
    status: OrderStatus;
    paymentMethod: PaymentMethod;
    paymentStatus: PaymentStatus;
    couponCode?: string;
    discountAmount?: number;
    daysBack: number;
    items: Array<{ sku: string; qty: number }>;
  }> = [
    {
      orderNumber: 'ORD-SEED-001',
      user: customer,
      status: OrderStatus.DELIVERED,
      paymentMethod: PaymentMethod.MOCK,
      paymentStatus: PaymentStatus.SUCCESS,
      couponCode: 'WELCOME10',
      discountAmount: 2899000,
      daysBack: 24,
      items: [{ sku: 'SKU-IP16P-256', qty: 1 }],
    },
    {
      orderNumber: 'ORD-SEED-002',
      user: minhkhoi,
      status: OrderStatus.DELIVERED,
      paymentMethod: PaymentMethod.MOCK,
      paymentStatus: PaymentStatus.SUCCESS,
      couponCode: 'VIP15',
      discountAmount: 5000000,
      daysBack: 21,
      items: [
        { sku: 'SKU-MBP14-M4P', qty: 1 },
        { sku: 'SKU-LOGI-MX3S', qty: 1 },
      ],
    },
    {
      orderNumber: 'ORD-SEED-003',
      user: thaovy,
      status: OrderStatus.DELIVERED,
      paymentMethod: PaymentMethod.COD,
      paymentStatus: PaymentStatus.SUCCESS,
      daysBack: 18,
      items: [
        { sku: 'SKU-SONY-XM5', qty: 1 },
        { sku: 'SKU-NIKE-PEG41', qty: 1 },
      ],
    },
    {
      orderNumber: 'ORD-SEED-004',
      user: quochuy,
      status: OrderStatus.DELIVERED,
      paymentMethod: PaymentMethod.MOCK,
      paymentStatus: PaymentStatus.SUCCESS,
      couponCode: 'FLASH500K',
      discountAmount: 500000,
      daysBack: 15,
      items: [{ sku: 'SKU-SGS25U-256', qty: 1 }],
    },
    {
      orderNumber: 'ORD-SEED-005',
      user: lananh,
      status: OrderStatus.DELIVERED,
      paymentMethod: PaymentMethod.MOCK,
      paymentStatus: PaymentStatus.SUCCESS,
      daysBack: 12,
      items: [
        { sku: 'SKU-IPAD-M4-256', qty: 1 },
        { sku: 'SKU-APP2-USBC', qty: 1 },
      ],
    },
    {
      orderNumber: 'ORD-SEED-006',
      user: ducmanh,
      status: OrderStatus.DELIVERED,
      paymentMethod: PaymentMethod.COD,
      paymentStatus: PaymentStatus.SUCCESS,
      daysBack: 9,
      items: [
        { sku: 'SKU-KEY-Q1PRO', qty: 1 },
        { sku: 'SKU-LOGI-MX3S', qty: 1 },
      ],
    },
    {
      orderNumber: 'ORD-SEED-007',
      user: minhkhoi,
      status: OrderStatus.DELIVERED,
      paymentMethod: PaymentMethod.MOCK,
      paymentStatus: PaymentStatus.SUCCESS,
      couponCode: 'TECH2026',
      discountAmount: 2000000,
      daysBack: 6,
      items: [{ sku: 'SKU-ROG-G14', qty: 1 }],
    },
    {
      orderNumber: 'ORD-SEED-008',
      user: thaovy,
      status: OrderStatus.SHIPPING,
      paymentMethod: PaymentMethod.MOCK,
      paymentStatus: PaymentStatus.SUCCESS,
      daysBack: 4,
      items: [{ sku: 'SKU-AWS10-46', qty: 1 }],
    },
    {
      orderNumber: 'ORD-SEED-009',
      user: customer,
      status: OrderStatus.SHIPPING,
      paymentMethod: PaymentMethod.COD,
      paymentStatus: PaymentStatus.PENDING,
      daysBack: 3,
      items: [
        { sku: 'SKU-ADI-UBL', qty: 1 },
        { sku: 'SKU-APP-HOOD01', qty: 2 },
      ],
    },
    {
      orderNumber: 'ORD-SEED-010',
      user: quochuy,
      status: OrderStatus.PAID,
      paymentMethod: PaymentMethod.MOCK,
      paymentStatus: PaymentStatus.SUCCESS,
      couponCode: 'WELCOME10',
      discountAmount: 2199000,
      daysBack: 2,
      items: [{ sku: 'SKU-AWU2-49', qty: 1 }],
    },
    {
      orderNumber: 'ORD-SEED-011',
      user: lananh,
      status: OrderStatus.PAID,
      paymentMethod: PaymentMethod.MOCK,
      paymentStatus: PaymentStatus.SUCCESS,
      daysBack: 1,
      items: [{ sku: 'SKU-APM-USBC', qty: 1 }],
    },
    {
      orderNumber: 'ORD-SEED-012',
      user: ducmanh,
      status: OrderStatus.PENDING,
      paymentMethod: PaymentMethod.COD,
      paymentStatus: PaymentStatus.PENDING,
      daysBack: 1,
      items: [{ sku: 'SKU-IP16-128', qty: 1 }],
    },
    {
      orderNumber: 'ORD-SEED-013',
      user: customer,
      status: OrderStatus.PENDING,
      paymentMethod: PaymentMethod.MOCK,
      paymentStatus: PaymentStatus.PENDING,
      daysBack: 0,
      items: [{ sku: 'SKU-JBL-CHG5', qty: 1 }],
    },
    {
      orderNumber: 'ORD-SEED-014',
      user: minhkhoi,
      status: OrderStatus.CANCELLED,
      paymentMethod: PaymentMethod.MOCK,
      paymentStatus: PaymentStatus.REFUNDED,
      daysBack: 7,
      items: [{ sku: 'SKU-NB-574', qty: 1 }],
    },
  ];

  for (const ord of sampleOrders) {
    const exists = await prisma.order.findUnique({ where: { orderNumber: ord.orderNumber } });
    if (exists) continue;

    const createdAt = daysAgo(ord.daysBack);
    const itemsCreate = ord.items
      .map((it) => {
        const p = bySku.get(it.sku);
        if (!p) return null;
        const unit = new Prisma.Decimal(p.price);
        return {
          productId: p.id,
          productName: p.name,
          productSku: p.sku,
          unitPrice: unit,
          quantity: it.qty,
          subtotal: unit.mul(it.qty),
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    if (itemsCreate.length === 0) continue;

    const gross = itemsCreate.reduce((acc, it) => acc.add(it.subtotal), new Prisma.Decimal(0));
    const discount = new Prisma.Decimal(ord.discountAmount ?? 0);
    const finalTotal = gross.sub(discount);

    await prisma.order.create({
      data: {
        orderNumber: ord.orderNumber,
        userId: ord.user.id,
        shippingAddress: {
          recipientName: ord.user.fullName,
          phone: ord.user.phone ?? '0901234567',
          street: '123 Lê Lợi',
          district: 'Quận 1',
          city: 'TP. Hồ Chí Minh',
          country: 'Vietnam',
        },
        status: ord.status,
        paymentMethod: ord.paymentMethod,
        paymentStatus: ord.paymentStatus,
        paymentTransactionId:
          ord.paymentStatus === PaymentStatus.SUCCESS ? `SEED-TX-${ord.orderNumber}` : null,
        couponCode: ord.couponCode ?? null,
        discountAmount: discount,
        totalAmount: finalTotal,
        paidAt: ord.paymentStatus === PaymentStatus.SUCCESS ? createdAt : null,
        cancelledAt: ord.status === OrderStatus.CANCELLED ? createdAt : null,
        createdAt,
        items: { create: itemsCreate },
      },
    });
  }

  // 6. Seed 22 realistic Vietnamese Reviews & Comments across flagship products
  const reviewSpecs: Array<{
    sku: string;
    user: { id: string };
    rating: number;
    comment: string;
    isVerified: boolean;
  }> = [
    {
      sku: 'SKU-IP16P-256',
      user: customer,
      rating: 5,
      comment:
        'Máy nguyên seal chính hãng VN/A, giao cực nhanh trong 2 tiếng. Khung Titan cầm rất sang!',
      isVerified: true,
    },
    {
      sku: 'SKU-IP16P-256',
      user: minhkhoi,
      rating: 5,
      comment: 'Camera 48MP chụp đêm quá đỉnh, nút Camera Control tiện hơn tưởng tượng nhiều.',
      isVerified: true,
    },
    {
      sku: 'SKU-IP16P-256',
      user: thaovy,
      rating: 4,
      comment:
        'Máy mượt, pin tốt, đóng gói cẩn thận. Trừ nhẹ 1 sao vì màu Titan Sa Mạc hơi nhanh hết hàng.',
      isVerified: false,
    },
    {
      sku: 'SKU-MBP14-M4P',
      user: minhkhoi,
      rating: 5,
      comment:
        'Hiệu năng M4 Pro build code Docker + Android Studio êm ru không nghe tiếng quạt, màn XDR quá đẹp!',
      isVerified: true,
    },
    {
      sku: 'SKU-MBP14-M4P',
      user: quochuy,
      rating: 5,
      comment: 'Áp mã VIP15 tiết kiệm được 5 triệu, máy chính hãng nguyên seal, cực kỳ hài lòng.',
      isVerified: true,
    },
    {
      sku: 'SKU-SONY-XM5',
      user: thaovy,
      rating: 5,
      comment: 'Chống ồn chủ động xuất sắc, ngồi quán cà phê đông người đeo vào yên tĩnh hẳn.',
      isVerified: true,
    },
    {
      sku: 'SKU-SONY-XM5',
      user: lananh,
      rating: 4,
      comment: 'Chất âm ấm, đeo êm tai không bị đau vành tai. Hộp đựng hơi to nhưng rất chắc chắn.',
      isVerified: false,
    },
    {
      sku: 'SKU-SGS25U-256',
      user: quochuy,
      rating: 5,
      comment: 'Màn hình chống chói ngoài nắng quá tuyệt vời, bút S-Pen ghi chú họp rất tiện lợi.',
      isVerified: true,
    },
    {
      sku: 'SKU-SGS25U-256',
      user: ducmanh,
      rating: 5,
      comment: 'Zoom 100x chụp concert rõ nét, pin dùng thoải mái trọn ngày.',
      isVerified: false,
    },
    {
      sku: 'SKU-IPAD-M4-256',
      user: lananh,
      rating: 5,
      comment:
        'Siêu mỏng nhẹ, màn hình OLED 2 lớp hiển thị màu đen sâu hút mắt, vẽ Procreate cực mượt.',
      isVerified: true,
    },
    {
      sku: 'SKU-APP2-USBC',
      user: lananh,
      rating: 5,
      comment:
        'Kết nối tức thì với iPhone và iPad, chế độ Xuyên Âm tự nhiên như không đeo tai nghe.',
      isVerified: true,
    },
    {
      sku: 'SKU-KEY-Q1PRO',
      user: ducmanh,
      rating: 5,
      comment: 'Vỏ nhôm CNC đầm tay, gõ âm trầm nghe rất đã, kết nối Bluetooth 3 thiết bị ổn định.',
      isVerified: true,
    },
    {
      sku: 'SKU-LOGI-MX3S',
      user: ducmanh,
      rating: 5,
      comment:
        'Click siêu êm gần như không tiếng động, con lăn ngang làm Excel và code cực kỳ sướng.',
      isVerified: true,
    },
    {
      sku: 'SKU-LOGI-MX3S',
      user: minhkhoi,
      rating: 5,
      comment: 'Chuột văn phòng tốt nhất từng dùng, pin sạc 1 lần dùng cả tháng.',
      isVerified: true,
    },
    {
      sku: 'SKU-NIKE-PEG41',
      user: thaovy,
      rating: 5,
      comment: 'Đệm ReactX rất êm và đàn hồi, chạy 10km không bị đau gót chân.',
      isVerified: true,
    },
    {
      sku: 'SKU-ROG-G14',
      user: minhkhoi,
      rating: 5,
      comment:
        'Màn 3K OLED 120Hz đẹp mê ly, RTX 4070 chiến game AAA mượt mà mà máy vẫn gọn nhẹ 1.5kg.',
      isVerified: true,
    },
    {
      sku: 'SKU-AWS10-46',
      user: thaovy,
      rating: 4,
      comment: 'Mỏng nhẹ hơn đời cũ rõ rệt, màn hình sáng đẹp dễ xem khi chạy bộ ngoài trời.',
      isVerified: false,
    },
    {
      sku: 'SKU-AWU2-49',
      user: quochuy,
      rating: 5,
      comment: 'Pin trâu 3 ngày, thiết kế hầm hố cực ngầu, đeo đi bơi và leo núi rất yên tâm.',
      isVerified: true,
    },
  ];

  for (const rev of reviewSpecs) {
    const prod = bySku.get(rev.sku);
    if (!prod) continue;
    await prisma.review.upsert({
      where: { userId_productId: { userId: rev.user.id, productId: prod.id } },
      update: { rating: rev.rating, comment: rev.comment, isVerified: rev.isVerified },
      create: {
        userId: rev.user.id,
        productId: prod.id,
        rating: rev.rating,
        comment: rev.comment,
        isVerified: rev.isVerified,
      },
    });
  }

  // Ensure EVERY product in DB has at least 5 reviews with a guaranteed mix of good (4-5★), neutral (3★), and bad (1-2★)
  const reviewerPool = [customer, minhkhoi, thaovy, quochuy, lananh, ducmanh];
  const handcraftedKeys = new Set(
    reviewSpecs
      .map((rev) => {
        const prod = bySku.get(rev.sku);
        return prod ? `${rev.user.id}:${prod.id}` : null;
      })
      .filter((k): k is string => k !== null),
  );

  const templatesByRating: Record<
    number,
    Array<{ isVerified: boolean; buildComment: (name: string) => string }>
  > = {
    5: [
      {
        isVerified: true,
        buildComment: (name) =>
          `${name} chính hãng nguyên seal, chất lượng hoàn thiện rất tốt, giao hàng nhanh đúng hẹn.`,
      },
      {
        isVerified: true,
        buildComment: (name) =>
          `Rất hài lòng với ${name}, dùng mượt và ổn định, áp thêm mã giảm giá ở ShopNest quá hời.`,
      },
    ],
    4: [
      {
        isVerified: true,
        buildComment: (name) =>
          `Dùng ${name} khá hài lòng, đúng mô tả của shop. Trừ 1 sao vì hộp vận chuyển hơi móp nhẹ ở góc.`,
      },
      {
        isVerified: false,
        buildComment: (name) =>
          `${name} đẹp và chắc chắn, trải nghiệm tốt trong tầm giá, chỉ mong giao nhanh hơn một chút.`,
      },
    ],
    3: [
      {
        isVerified: true,
        buildComment: (name) =>
          `${name} dùng tạm ổn trong tầm giá nhưng chưa quá nổi bật như kỳ vọng, giao hàng hơi lâu.`,
      },
    ],
    2: [
      {
        isVerified: true,
        buildComment: (name) =>
          `Hơi thất vọng với ${name}: trải nghiệm thực tế chưa xứng với giá tiền và phản hồi hỗ trợ hơi chậm.`,
      },
    ],
    1: [
      {
        isVerified: false,
        buildComment: (name) =>
          `Không hài lòng lắm khi đặt ${name}, đợi giao khá lâu mà đóng gói sơ sài, mong shop cải thiện.`,
      },
    ],
  };

  // Balanced rating mixes: every single product has good (5★, 4★), neutral (3★), and bad (1★/2★)
  // Ordered with bad & neutral first so handcrafted 5★/4★ reviews never skip the bad/neutral slots
  const ratingProfiles: number[][] = [
    [2, 3, 5, 4, 5],
    [1, 3, 4, 5, 4],
    [1, 2, 3, 5, 5],
    [2, 3, 4, 5, 2],
  ];

  const allDbProducts = await prisma.product.findMany({
    select: { id: true, name: true, sku: true },
    orderBy: { createdAt: 'asc' },
  });

  let totalUpsertedReviews = reviewSpecs.length;
  for (let pIdx = 0; pIdx < allDbProducts.length; pIdx++) {
    const prod = allDbProducts[pIdx];
    const profile = ratingProfiles[pIdx % ratingProfiles.length];
    const handcraftedCount = reviewerPool.filter((u) =>
      handcraftedKeys.has(`${u.id}:${prod.id}`),
    ).length;
    const rotatedUsers = reviewerPool.map(
      (_, idx) => reviewerPool[(pIdx + idx) % reviewerPool.length],
    );
    const availableUsers = rotatedUsers.filter((u) => !handcraftedKeys.has(`${u.id}:${prod.id}`));
    const needed = Math.max(2, 5 - handcraftedCount);
    const targetUsers = availableUsers.slice(0, needed);

    const batch: Array<Promise<unknown>> = [];
    for (let i = 0; i < targetUsers.length; i++) {
      const user = targetUsers[i];
      const rating = profile[i % profile.length];
      const candidates = templatesByRating[rating];
      const tpl = candidates[(pIdx + i) % candidates.length];
      const daysAgo = ((pIdx * 3 + i * 5) % 28) + 1;
      const createdAt = new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000);

      batch.push(
        prisma.review.upsert({
          where: { userId_productId: { userId: user.id, productId: prod.id } },
          update: {
            rating,
            comment: tpl.buildComment(prod.name),
            isVerified: tpl.isVerified,
          },
          create: {
            userId: user.id,
            productId: prod.id,
            rating,
            comment: tpl.buildComment(prod.name),
            isVerified: tpl.isVerified,
            createdAt,
          },
        }),
      );
      totalUpsertedReviews++;
    }
    if (batch.length > 0) {
      await Promise.all(batch);
    }
  }

  // 7. Seed Wishlist items for every customer (varied favourites)
  const wishlistPlan: Array<{ user: { id: string }; skus: string[] }> = [
    { user: customer, skus: ['SKU-IP16P-256', 'SKU-MBP14-M4P', 'SKU-KEY-Q1PRO', 'SKU-APM-USBC'] },
    { user: minhkhoi, skus: ['SKU-ROG-G14', 'SKU-LOGI-MX3S', 'SKU-SONY-XM5'] },
    { user: thaovy, skus: ['SKU-AWS10-46', 'SKU-APP2-USBC', 'SKU-NIKE-PEG41'] },
    { user: quochuy, skus: ['SKU-SGS25U-256', 'SKU-MBP14-M4P', 'SKU-AWU2-49'] },
    { user: lananh, skus: ['SKU-IPAD-M4-256', 'SKU-APP2-USBC', 'SKU-IP16P-256'] },
    { user: ducmanh, skus: ['SKU-KEY-Q1PRO', 'SKU-LOGI-MX3S', 'SKU-ROG-G14'] },
  ];
  let wishlistCount = 0;
  for (const plan of wishlistPlan) {
    for (const sku of plan.skus) {
      const prod = bySku.get(sku);
      if (!prod) continue;
      await prisma.wishlistItem.upsert({
        where: { userId_productId: { userId: plan.user.id, productId: prod.id } },
        update: {},
        create: { userId: plan.user.id, productId: prod.id },
      });
      wishlistCount++;
    }
  }

  // 8. Seed shopping cart items for every customer so the cart tables are never empty
  const cartPlan: Array<{ user: { id: string }; items: Array<{ sku: string; qty: number }> }> = [
    {
      user: customer,
      items: [
        { sku: 'SKU-SONY-XM5', qty: 1 },
        { sku: 'SKU-NIKE-PEG41', qty: 2 },
        { sku: 'SKU-LOGI-MX3S', qty: 1 },
      ],
    },
    {
      user: minhkhoi,
      items: [
        { sku: 'SKU-KEY-Q1PRO', qty: 1 },
        { sku: 'SKU-APP2-USBC', qty: 1 },
      ],
    },
    { user: thaovy, items: [{ sku: 'SKU-AWS10-46', qty: 1 }] },
    {
      user: quochuy,
      items: [
        { sku: 'SKU-IP16P-256', qty: 1 },
        { sku: 'SKU-SONY-XM5', qty: 1 },
      ],
    },
    {
      user: lananh,
      items: [
        { sku: 'SKU-NIKE-PEG41', qty: 1 },
        { sku: 'SKU-APM-USBC', qty: 1 },
      ],
    },
    { user: ducmanh, items: [{ sku: 'SKU-LOGI-MX3S', qty: 2 }] },
  ];
  let cartItemCount = 0;
  for (const plan of cartPlan) {
    const cart = await prisma.cart.upsert({
      where: { userId: plan.user.id },
      update: {},
      create: { userId: plan.user.id },
    });
    for (const item of plan.items) {
      const prod = bySku.get(item.sku);
      if (!prod) continue;
      await prisma.cartItem.upsert({
        where: { cartId_productId: { cartId: cart.id, productId: prod.id } },
        update: { quantity: item.qty },
        create: { cartId: cart.id, productId: prod.id, quantity: item.qty },
      });
      cartItemCount++;
    }
  }

  // 9. Make sure every user has at least one shipping address (admin & self-registered accounts)
  const usersWithoutAddress = await prisma.user.findMany({
    where: { addresses: { none: {} } },
    select: { id: true, fullName: true, phone: true },
  });
  for (const u of usersWithoutAddress) {
    await prisma.address.create({
      data: {
        userId: u.id,
        recipientName: u.fullName,
        phone: u.phone ?? '0900000000',
        street: '1 Nguyễn Huệ',
        ward: 'Phường Bến Nghé',
        district: 'Quận 1',
        city: 'TP. Hồ Chí Minh',
        country: 'Vietnam',
        postalCode: '700000',
        isDefault: true,
      },
    });
  }

  // 9b. Fallback: any remaining customer (e.g. self-registered) also gets a wishlist item and cart item
  const fallbackProducts = allDbProducts.slice(0, 2);
  const leftoverCustomers = await prisma.user.findMany({
    where: { role: Role.CUSTOMER, wishlistItems: { none: {} } },
    select: { id: true },
  });
  for (const u of leftoverCustomers) {
    const cart = await prisma.cart.upsert({
      where: { userId: u.id },
      update: {},
      create: { userId: u.id },
    });
    for (const prod of fallbackProducts) {
      await prisma.wishlistItem.upsert({
        where: { userId_productId: { userId: u.id, productId: prod.id } },
        update: {},
        create: { userId: u.id, productId: prod.id },
      });
    }
    await prisma.cartItem.upsert({
      where: { cartId_productId: { cartId: cart.id, productId: fallbackProducts[0].id } },
      update: {},
      create: { cartId: cart.id, productId: fallbackProducts[0].id, quantity: 1 },
    });
  }

  // 10. Add a second (office) address for a few customers to demo the address book
  for (const u of [customer, minhkhoi, thaovy]) {
    const count = await prisma.address.count({ where: { userId: u.id } });
    if (count < 2) {
      await prisma.address.create({
        data: {
          userId: u.id,
          recipientName: 'Văn phòng công ty',
          phone: '0281234567',
          street: '25 Lê Duẩn',
          ward: 'Phường Bến Nghé',
          district: 'Quận 1',
          city: 'TP. Hồ Chí Minh',
          country: 'Vietnam',
          postalCode: '700000',
          isDefault: false,
        },
      });
    }
  }

  console.log(
    `Seeded complete dataset: 7 users, 10 categories, ${sampleProducts.length} products, ${sampleCoupons.length} coupons, ${sampleOrders.length} orders, ${totalUpsertedReviews} reviews (>=5 mixed per product), ${wishlistCount} wishlist items, ${cartItemCount} cart items & addresses for every user.`,
  );
}

main()
  .catch((error: unknown) => {
    console.error('Seed failed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
