import type {
  Bar,
  CouponType,
  Line,
  Order,
  Pie,
  Product,
  Review,
  Stats,
  User
} from "./types";

export type MessageResponse = {
  success: boolean;
  message: string;
};

export type AllUsersResponse = {
  success: boolean;
  users: User[];
};

export type UserResponse = {
  success: boolean;
  user: User;
};

export type AllProductsResponse = {
  success: boolean;
  latestProducts: Product[];
};

export type AllReviewsResponse = {
  success: boolean;
  productReviews: Review[];
};

export type AdminProductsResponse = {
  success: boolean;
  adminProducts: Product[];
};

export type CategoriesResponse = {
  success: boolean;
  categories: string[];
};

export type SearchProductsResponse = {
  success: boolean;
  allProducts: Product[];
  totalPages: number;
};

export type SearchProductsRequest = {
  search: string;
  sort: string;
  maxPrice: number;
  category: string;
  page: number;
};

export type ProductDetailsResponse = {
  success: boolean;
  product: Product;
};

export type NewProductRequest = {
  id: string;
  formData: FormData;
};

export type NewReviewRequest = {
  rating: number;
  comment: string;
  userId?: string;
  productId: string;
};

export type UpdateProductRequest = {
  userId: string;
  productId: string;
  formData: FormData;
};
export type DeleteProductRequest = {
  userId: string;
  productId: string;
};

export type NewOrderRequest = {
  paymentIntentId: string;
};

export type UpdateOrderRequest = {
  orderId: string;
  userId: string;
};

export type UserOrdersResponse = {
  success: boolean;
  userOrders: Order[];
};

export type DeleteUserRequest = {
  userId: string;
  adminUserId: string;
};

export type AllOrdersResponse = {
  success: boolean;
  allOrders: Order[];
};
export type OrderDetailsResponse = {
  success: boolean;
  order: Order;
};

export type StatsResponse = {
  success: boolean;
  stats: Stats;
};

export type PieResponse = {
  success: boolean;
  charts: Pie;
};

export type BarResponse = {
  success: boolean;
  charts: Bar;
};

export type LineResponse = {
  success: boolean;
  charts: Line;
};

export type AllDiscountResponse = {
  success: boolean;
  allCoupons: CouponType[];
};

export type SingleDiscountResponse = {
  success: boolean;
  coupon: CouponType;
};
