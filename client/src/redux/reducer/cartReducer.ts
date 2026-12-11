import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { CartReducerInitialState } from "../../types/reducer.types";
import type { CartItem, ShippingInfo } from "../../types/types";

export const CART_STORAGE_KEY = "ecom-city-cart";

const emptyState: CartReducerInitialState = {
  cartItems: [],
  subtotal: 0,
  tax: 0,
  shippingCharges: 0,
  discount: 0,
  total: 0,
  shippingInfo: {
    address: "",
    city: "",
    state: "",
    country: "",
    pinCode: "",
  },
  couponCode: "",
};

const getInitialState = (): CartReducerInitialState => {
  try {
    if (typeof window === "undefined") return emptyState;

    const savedCart = localStorage.getItem(CART_STORAGE_KEY);

    if (!savedCart) return emptyState;

    const parsed = JSON.parse(savedCart) as {
      cartItems?: CartItem[];
      shippingInfo?: ShippingInfo;
      couponCode?: string;
    };

    const cartItems = Array.isArray(parsed.cartItems)
      ? parsed.cartItems.filter(
          (item) =>
            item &&
            typeof item.productId === "string" &&
            typeof item.name === "string" &&
            typeof item.photo === "string" &&
            Number.isFinite(item.price) &&
            item.price >= 0 &&
            Number.isInteger(item.quantity) &&
            item.quantity > 0 &&
            Number.isInteger(item.stock) &&
            item.stock >= item.quantity,
        )
      : [];

    const savedShippingInfo = parsed.shippingInfo;

    const shippingInfo: ShippingInfo = {
      address:
        typeof savedShippingInfo?.address === "string"
          ? savedShippingInfo.address
          : "",
      city:
        typeof savedShippingInfo?.city === "string"
          ? savedShippingInfo.city
          : "",
      state:
        typeof savedShippingInfo?.state === "string"
          ? savedShippingInfo.state
          : "",
      country:
        typeof savedShippingInfo?.country === "string"
          ? savedShippingInfo.country
          : "",
      pinCode:
        typeof savedShippingInfo?.pinCode === "string"
          ? savedShippingInfo.pinCode
          : "",
    };

    const subtotal = cartItems.reduce(
      (total, item) => total + item.price * item.quantity,
      0,
    );

    const shippingCharges =
      cartItems.length === 0 ? 0 : subtotal > 1000 ? 0 : 200;

    const tax = Math.round(subtotal * 0.18);

    return {
      ...emptyState,
      cartItems,
      shippingInfo,
      couponCode:
        typeof parsed.couponCode === "string" ? parsed.couponCode : "",
      subtotal,
      tax,
      shippingCharges,
      total: subtotal + tax + shippingCharges,
    };
  } catch {
    return emptyState;
  }
};

const initialState = getInitialState();

export const cartReducer = createSlice({
  name: "cartReducer",
  initialState,
  reducers: {
    addToCart: (state, action: PayloadAction<CartItem>) => {
      const existingItem = state.cartItems.find(
        (item) => item.productId === action.payload.productId,
      );

      if (existingItem) {
        existingItem.quantity = Math.min(
          existingItem.quantity + action.payload.quantity,
          action.payload.stock,
        );
        existingItem.stock = action.payload.stock;
        existingItem.price = action.payload.price;
        existingItem.name = action.payload.name;
        existingItem.photo = action.payload.photo;
      } else {
        state.cartItems.push({
          ...action.payload,
          quantity: Math.min(action.payload.quantity, action.payload.stock),
        });
      }
    },

    updateCartItem: (state, action: PayloadAction<CartItem>) => {
      const index = state.cartItems.findIndex(
        (item) => item.productId === action.payload.productId,
      );

      if (index === -1) return;

      const { quantity, stock, price } = action.payload;

      if (
        !Number.isInteger(quantity) ||
        quantity < 1 ||
        !Number.isInteger(stock) ||
        stock < quantity ||
        !Number.isFinite(price) ||
        price < 0
      ) {
        return;
      }

      state.cartItems[index] = action.payload;
    },

    removeCartItem: (state, action: PayloadAction<string>) => {
      state.cartItems = state.cartItems.filter(
        (item) => item.productId !== action.payload,
      );
    },
    calculatePrice: (state) => {
      const subtotal = state.cartItems.reduce(
        (total, item) => total + item.price * item.quantity,
        0,
      );

      state.subtotal = subtotal;
      state.shippingCharges =
        state.cartItems.length === 0 || subtotal > 1000 ? 0 : 200;
      state.tax = Math.round(subtotal * 0.18);

      state.discount = Math.min(Math.max(0, state.discount), subtotal);

      state.total =
        subtotal + state.tax + state.shippingCharges - state.discount;
    },

    discountApplied: (state, action: PayloadAction<number>) => {
      const discount = action.payload;

      state.discount =
        Number.isFinite(discount) && discount >= 0
          ? Math.min(discount, state.subtotal)
          : 0;
    },

    setCouponCode: (state, action: PayloadAction<string>) => {
      state.couponCode = action.payload.trim().toUpperCase();
    },

    saveShippingInfo: (state, action: PayloadAction<ShippingInfo>) => {
      state.shippingInfo = action.payload;
    },
    resetCart: () => emptyState,
  },
});

export const {
  addToCart,
  updateCartItem,
  removeCartItem,
  calculatePrice,
  discountApplied,
  setCouponCode,
  saveShippingInfo,
  resetCart,
} = cartReducer.actions;
