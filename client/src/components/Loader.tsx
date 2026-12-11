const Loader = () => {
  return (
    <section className="loader" role="status" aria-label="Loading">
      <div className="loader__spinner" />
      <span className="loader__text">Loading</span>
    </section>
  );
};

export default Loader;

interface SkeletonProps {
  width?: string;
  length?: number;
  height?: string;
  containerHeight?: string;
}

export const SkeletonLoader = ({
  width = "100%",
  length = 3,
  height = "30px",
  containerHeight = "unset",
}: SkeletonProps) => {
  return (
    <div
      className="skeleton-loader"
      style={{ width, minHeight: containerHeight }}
      aria-hidden="true"
    >
      {Array.from({ length }, (_, idx) => (
        <div key={idx} className="skeleton-shape" style={{ height }}></div>
      ))}
    </div>
  );
};
