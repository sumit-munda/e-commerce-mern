import { configureStore } from "@reduxjs/toolkit";
import { productAPI } from "./api/productAPI";
import { userAPI } from "./api/userAPI";
import { userReducer } from "./reducer/userReducer";
import { CART_STORAGE_KEY, cartReducer } from "./reducer/cartReducer";
import { orderAPI } from "./api/orderAPI";
import { dashboardAPI } from "./api/dashboardAPI";

export const store = configureStore({
  reducer: {
    [userAPI.reducerPath]: userAPI.reducer,
    [productAPI.reducerPath]: productAPI.reducer,
    [userReducer.name]: userReducer.reducer,
    [cartReducer.name]: cartReducer.reducer,
    [orderAPI.reducerPath]: orderAPI.reducer,
    [dashboardAPI.reducerPath]: dashboardAPI.reducer,
  },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware().concat(
      userAPI.middleware,
      productAPI.middleware,
      orderAPI.middleware,
      dashboardAPI.middleware,
    ),
});

// Persist cart items and shipping information after every Redux update.
if (typeof window !== "undefined") {
  let previousCartItems = store.getState().cartReducer.cartItems;
  let previousShippingInfo = store.getState().cartReducer.shippingInfo;
  let previousCouponCode = store.getState().cartReducer.couponCode;

  store.subscribe(() => {
    const { cartItems, shippingInfo, couponCode } =
      store.getState().cartReducer;

    if (
      cartItems === previousCartItems &&
      shippingInfo === previousShippingInfo &&
      couponCode === previousCouponCode
    ) {
      return;
    }

    previousCartItems = cartItems;
    previousShippingInfo = shippingInfo;
    previousCouponCode = couponCode;

    try {
      localStorage.setItem(
        CART_STORAGE_KEY,
        JSON.stringify({ cartItems, shippingInfo, couponCode }),
      );
    } catch (error) {
      console.error("Unable to persist cart:", error);
    }
  });
}

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
