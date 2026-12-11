import axios from "axios";
import { type ReactElement, useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { FaPlus, FaTicketAlt } from "react-icons/fa";
import {
  Link,
  NavLink,
} from "react-router-dom";
import type { Column } from "react-table";
import AdminSidebar from "../../components/admin/AdminSidebar";
import TableHOC from "../../components/admin/TableHOC";
import { SkeletonLoader } from "../../components/Loader";
import server from "../../config";
import { useAppSelector } from "../../redux/hooks";
import type { AllDiscountResponse } from "../../types/api.types";
import getAuthHeaders from "../../utils/authHeaders";

interface DataType {
  code: string;
  amount: number;
  _id: string;
  action: ReactElement;
}

const columns: Column<DataType>[] = [
  {
    Header: "ID",
    accessor: "_id",
  },
  {
    Header: "Coupon Code",
    accessor: "code",
  },
  {
    Header: "Discount Amount",
    accessor: "amount",
  },
  {
    Header: "Action",
    accessor: "action",
  },
];

const Discount = () => {
  const { user } = useAppSelector((state) => state.userReducer);

  const [data, setData] = useState<AllDiscountResponse>();
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isActive = true;

    const fetchCoupons = async () => {
      if (!user?._id) {
        setData(undefined);
        setError("Unable to identify the administrator.");
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      setError(null);

      try {
        const { data: couponData } = await axios.get<AllDiscountResponse>(
          `${server}/api/v1/payment/coupons/all?id=${user._id}`,
          {
            headers: await getAuthHeaders(),
            withCredentials: true,
          },
        );

        if (isActive) {
          setData(couponData);
        }
      } catch (error) {
        if (isActive) {
          setData(undefined);

          const message = axios.isAxiosError(error)
            ? error.response?.data?.message
            : undefined;

          const errorMessage =
            message || "Unable to load discount codes.";

          setError(errorMessage);
          toast.error(errorMessage);
        }
      } finally {
        if (isActive) {
          setIsLoading(false);
        }
      }
    };

    void fetchCoupons();

    return () => {
      isActive = false;
    };
  }, [user?._id]);

  const rows = useMemo<DataType[]>(
    () =>
      data?.allCoupons.map((coupon) => ({
        _id: coupon._id,
        code: coupon.code,
        amount: coupon.amount,
        action: (
          <NavLink
            to={`/admin/discounts/${coupon._id}`}
            className="discount-manage-link"
          >
            Manage
          </NavLink>
        ),
      })) ?? [],
    [data],
  );

  const Table = useMemo(
    () =>
      TableHOC<DataType>(
        columns,
        rows,
        "dashboard-product-box",
        "Discount Codes",
        rows.length > 6,
      ),
    [rows],
  );

  return (
    <div className="admin-container">
      <AdminSidebar />

      <main className="discount-list-page">
        <header className="discount-list-header">
          <div>
            <span className="discount-eyebrow">STORE MANAGEMENT</span>
            <h1>Discount Codes</h1>
            <p>Manage promotional codes and their discount amounts.</p>
          </div>

          <Link to="/admin/discounts/new" className="discount-list-add-btn">
            <FaPlus />
            <span>Create Coupon</span>
          </Link>
        </header>

        <section className="discount-list-content">
          <div className="discount-list-summary">
            <div className="discount-list-summary__icon">
              <FaTicketAlt />
            </div>

            <div>
              <span>Total Coupons</span>
              <strong>{rows.length}</strong>
            </div>
          </div>

          {isLoading ? (
            <SkeletonLoader length={8} />
          ) : error ? (
            <div className="discount-list-state">
              <h3>Unable to load discount codes</h3>
              <p>{error}</p>
            </div>
          ) : rows.length === 0 ? (
            <div className="discount-list-state">
              <div className="discount-list-state__icon">
                <FaTicketAlt />
              </div>
              <h3>No discount codes yet</h3>
              <p>Create your first coupon to offer discounts to customers.</p>
              <Link to="/admin/discounts/new">Create your first coupon</Link>
            </div>
          ) : (
            <Table />
          )}
        </section>
      </main>
    </div>
  );
};

export default Discount;