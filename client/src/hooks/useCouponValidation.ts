import { useEffect, useState } from "react";
import { useAppDispatch } from "../redux/hooks";
import axios from "axios";
import { calculatePrice, discountApplied } from "../redux/reducer/cartReducer";
import server from "../config";

export type CouponStatus = "idle" | "checking" | "valid" | "invalid" | "error";

const useCouponValidation = (couponCode: string, cartItemCount: number) => {
  const dispatch = useAppDispatch();

  const [couponStatus, setCouponStatus] = useState<CouponStatus>("idle");

  useEffect(() => {
    const code = couponCode.trim();
    const { token, cancel } = axios.CancelToken.source();

    if (!code || cartItemCount === 0) {
      dispatch(discountApplied(0));
      setCouponStatus("idle");

      return () => cancel();
    }

    dispatch(discountApplied(0));
    setCouponStatus("checking");

    const timeOutId = setTimeout(() => {
      axios
        .get(`${server}/api/v1/payment/discount`, {
          params: { coupon: code },
          cancelToken: token,
        })
        .then((response) => {
          const discountAmount = response.data.discount;

          if (
            typeof discountAmount !== "number" ||
            !Number.isFinite(discountAmount) ||
            discountAmount < 0
          ) {
            throw new Error("Invalid discount response");
          }

          dispatch(discountApplied(discountAmount));
          dispatch(calculatePrice());
          setCouponStatus("valid");
        })
        .catch((error) => {
          if (axios.isCancel(error)) return;

          dispatch(discountApplied(0));
          dispatch(calculatePrice());

          if (axios.isAxiosError(error) && error.response?.status === 400) {
            setCouponStatus("invalid");
          } else {
            setCouponStatus("error");
          }
        });
    }, 700);

    return () => {
      clearTimeout(timeOutId);
      cancel();
    };
  }, [couponCode, cartItemCount, dispatch]);

  return couponStatus;
};

export default useCouponValidation;
