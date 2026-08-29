type LogoProps = {
  size?: number;
  variant?: "mark" | "lockup" | "wordmark";
};

export default function Logo({ size = 88, variant = "mark" }: LogoProps) {
  const wordmark = (
    <img
      alt="Atea Automation"
      src="/brand/atea-wordmark.png"
      style={{ display: "block", height: "auto", width: Math.max(80, size * 2.45) }}
    />
  );

  if (variant === "wordmark") return wordmark;

  return (
    <div
      style={{
        alignItems: "center",
        display: "inline-flex",
        flexDirection: "column",
        gap: variant === "lockup" ? Math.max(12, size * 0.16) : 0,
      }}
    >
      <img
        alt=""
        aria-hidden="true"
        height={size}
        src="/brand/atea-mark.svg"
        style={{
          display: "block",
          filter: "drop-shadow(0 20px 42px rgba(0,0,0,.38))",
        }}
        width={size}
      />
      {variant === "lockup" && wordmark}
    </div>
  );
}
