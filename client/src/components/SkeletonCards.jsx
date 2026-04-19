const SkeletonCards = ({ count = 4 }) => {
  return (
    <div className="card-list" aria-hidden="true">
      {Array.from({ length: count }).map((_, index) => (
        <div className="skeleton-card" key={index} />
      ))}
    </div>
  );
};

export default SkeletonCards;

