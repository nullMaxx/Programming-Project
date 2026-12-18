export function StatePill({ tone = "neutral", children }) {
  const cls =
    tone === "in"
      ? "pill pill--in"
      : tone === "out"
        ? "pill pill--out"
        : tone === "ink"
          ? "pill pill--ink"
          : tone === "danger"
            ? "pill pill--danger"
            : "pill";
  return <span className={cls}>{children}</span>;
}
