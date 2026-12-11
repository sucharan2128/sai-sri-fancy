export type SectionTag =
  | 'featured'
  | 'bestseller'
  | 'new_arrival'
  | 'wedding'
  | 'festival'
  | 'standard';

export interface Category {
  id: number;
  slug: string;
  name: string;
  description: string;
  sort_order: number;
}

export interface Product {
  id: number;
  category_slug: string;
  category_name?: string;
  name: string;
  description: string;
  price: number;
  original_price: number | null;
  stock: number;
  image_url: string;
  section_tag: SectionTag;
  is_active: number;
  created_at: string;
}

export interface Offer {
  id: number;
  title: string;
  code: string;
  discount_percent: number;
  min_order: number;
  description: string;
  is_active: number;
}

export interface User {
  id: number;
  name: string;
  email: string;
  mobile: string;
  role: 'customer' | 'admin';
  is_verified: number;
  created_at: string;
}

export interface Address {
  id: number;
  user_id: number;
  full_name: string;
  mobile: string;
  line1: string;
  line2: string;
  city: string;
  state: string;
  pincode: string;
  is_default: number;
}

export interface CartItem {
  productId: number;
  name: string;
  price: number;
  imageUrl: string;
  categoryName: string;
  quantity: number;
  stock: number;
}

export interface OrderItemSnapshot {
  productId: number;
  name: string;
  price: number;
  quantity: number;
  lineTotal: number;
  imageUrl?: string;
}

export interface DeliveryAddress {
  fullName: string;
  mobile: string;
  email: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  pincode: string;
}

export interface Order {
  id: number;
  order_code: string;
  user_id: number | null;
  customer_name: string;
  customer_mobile: string;
  customer_email: string;
  delivery_address: DeliveryAddress;
  items: OrderItemSnapshot[];
  subtotal: number;
  discount_amount: number;
  total_amount: number;
  offer_code: string | null;
  payment_method: 'COD' | 'ONLINE';
  payment_status: 'Pending' | 'Paid' | 'Failed' | 'Refunded';
  order_status: 'New' | 'Confirmed' | 'Preparing' | 'Shipped' | 'Completed' | 'Cancelled';
  razorpay_order_id: string | null;
  razorpay_payment_id: string | null;
  whatsapp_status: string;
  whatsapp_url: string;
  created_at: string;
  updated_at: string;
}

export interface CustomOrder {
  id: number;
  inquiry_code: string;
  user_id: number | null;
  customer_name: string;
  customer_mobile: string;
  category: string;
  quantity: number;
  description: string;
  customization_details: string;
  required_date: string;
  reference_image_url: string | null;
  status: 'New' | 'Quoted' | 'In Progress' | 'Completed' | 'Cancelled';
  admin_notes: string | null;
  whatsapp_url?: string;
  created_at: string;
}

export interface AdminDashboardData {
  kpis: {
    totalOrders: number;
    newOrders: number;
    pendingOrders: number;
    completedOrders: number;
    cancelledOrders: number;
    totalSales: number;
  };
  customers: Array<{
    id: number;
    name: string;
    email: string;
    mobile: string;
    is_verified: number;
    created_at: string;
    order_count: number;
    total_spent: number;
  }>;
  products: Product[];
  categories: Category[];
  offers: Offer[];
  orders: Order[];
  customOrders: CustomOrder[];
}
