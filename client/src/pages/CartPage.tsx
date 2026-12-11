import { useEffect } from "react";
import { FaArrowRight, FaShoppingBag, FaTag } from "react-icons/fa";
import { Link } from "react-router-dom";
import CartItemCard from "../components/CartItemCard";
import useCouponValidation from "../hooks/useCouponValidation";
import { useAppDispatch, useAppSelector } from "../redux/hooks";
import {
  calculatePrice,
  removeCartItem,
  setCouponCode,
  updateCartItem,
} from "../redux/reducer/cartReducer";
import type { CartItem } from "../types/types";

const formatPrice = (amount: number) => `₹${amount.toLocaleString("en-IN")}`;

const CartPage = () => {
  const {
    cartItems,
    subtotal,
    tax,
    total,
    shippingCharges,
    discount,
    couponCode,
  } = useAppSelector((state) => state.cartReducer);

  const dispatch = useAppDispatch();

  const incrementHandler = (cartItem: CartItem) => {
    if (cartItem.quantity >= cartItem.stock) return;

    dispatch(updateCartItem({ ...cartItem, quantity: cartItem.quantity + 1 }));
  };

  const decrementHandler = (cartItem: CartItem) => {
    if (cartItem.quantity <= 1) return;

    dispatch(updateCartItem({ ...cartItem, quantity: cartItem.quantity - 1 }));
  };

  const removeHandler = (productId: string) => {
    dispatch(removeCartItem(productId));
  };

  const couponStatus = useCouponValidation(couponCode, cartItems.length);

  useEffect(() => {
    dispatch(calculatePrice());
  }, [cartItems, discount, dispatch]);

  const itemCount = cartItems.reduce((count, item) => count + item.quantity, 0);

  return (
    <div className="cart-page">
      <header className="cart-page__header">
        <div>
          <span className="cart-page__eyebrow">YOUR SHOPPING BAG</span>
          <h1>Shopping Cart</h1>
          <p>
            {itemCount} {itemCount === 1 ? "item" : "items"} in your cart
          </p>
        </div>

        <Link to="/shop" className="cart-page__continue">
          Continue shopping <FaArrowRight />
        </Link>
      </header>

      {cartItems.length > 0 ? (
        <div className="cart-page__content">
          <main className="cart-page__items">
            <div className="cart-page__section-heading">
              <h2>Your Items</h2>
              <span>{itemCount} items</span>
            </div>

            {cartItems.map((item) => (
              <CartItemCard
                key={item.productId}
                cartItem={item}
                incrementHandler={incrementHandler}
                decrementHandler={decrementHandler}
                removeHandler={removeHandler}
              />
            ))}
          </main>

          <aside className="cart-summary">
            <h2>Order Summary</h2>

            <div className="cart-summary__coupon">
              <label htmlFor="coupon-code">
                <FaTag /> Apply coupon
              </label>

              <input
                type="text"
                id="coupon-code"
                placeholder="Enter coupon code"
                value={couponCode}
                onChange={(event) =>
                  dispatch(setCouponCode(event.target.value))
                }
                autoComplete="off"
                aria-describedby="coupon-feedback"
              />

              <div
                id="coupon-feedback"
                className={`cart-summary__coupon-feedback cart-summary__coupon-feedback--${couponStatus}`}
                aria-live="polite"
              >
                {couponStatus === "checking" && "Checking coupon..."}
                {couponStatus === "valid" &&
                  `${formatPrice(discount)} discount applied.`}
                {couponStatus === "invalid" && "Invalid coupon code."}
                {couponStatus === "error" &&
                  "Unable to verify coupon. Please try again."}
              </div>
            </div>

            <div className="cart-summary__breakdown">
              <div>
                <span>Subtotal</span>
                <span>{formatPrice(subtotal)}</span>
              </div>

              <div>
                <span>Shipping</span>
                <span>
                  {shippingCharges === 0
                    ? "FREE"
                    : formatPrice(shippingCharges)}
                </span>
              </div>

              <div>
                <span>Tax (18%)</span>
                <span>{formatPrice(tax)}</span>
              </div>

              <div className="cart-summary__discount">
                <span>Discount</span>
                <span>- {formatPrice(discount)}</span>
              </div>
            </div>

            <div className="cart-summary__total">
              <span>Total</span>
              <strong>{formatPrice(total)}</strong>
            </div>

            <Link to="/shipping" className="cart-summary__checkout">
              Proceed to checkout <FaArrowRight />
            </Link>

            <p className="cart-summary__note">
              Shipping and taxes are calculated based on your order.
            </p>
          </aside>
        </div>
      ) : (
        <div className="cart-page__empty">
          <div className="cart-page__empty-icon">
            <FaShoppingBag />
          </div>

          <h2>Your cart is empty</h2>
          <p>Looks like you haven't added anything to your cart yet.</p>

          <Link to="/shop">
            Explore products <FaArrowRight />
          </Link>
        </div>
      )}
    </div>
  );
};

export default CartPage;
