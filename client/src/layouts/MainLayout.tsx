import { Outlet } from "react-router-dom";
import Footer from "../components/Footer";
import Header from "../components/Header";
import ScrollToTop from "../components/ScrollToTop";
import { useAppSelector } from "../redux/hooks";

const MainLayout = () => {
  const user = useAppSelector((state) => state.userReducer.user);

  return (
    <>
      <ScrollToTop />
      <Header user={user} />
      <Outlet />
      <Footer />
    </>
  );
};

export default MainLayout;
