type StatusChipProps = {
  active?: boolean;
  label: string;
};

export default function StatusChip({ active = false, label }: StatusChipProps) {
  return (
    <span
      style={{
        alignItems: "center",
        background: active ? "rgba(91,206,250,0.16)" : "rgba(255,255,255,0.08)",
        border: `1px solid ${active ? "rgba(91,206,250,0.28)" : "rgba(255,255,255,0.12)"}`,
        borderRadius: 999,
        color: active ? "#5bacea" : "#8aacbf",
        display: "inline-flex",
        fontSize: 12,
        fontWeight: 800,
        gap: 8,
        padding: "8px 12px",
      }}
    >
      <span
        style={{
          background: active ? "#5bacea" : "#8aacbf",
          borderRadius: "50%",
          display: "inline-block",
          height: 8,
          width: 8,
        }}
      />
      {label}
    </span>
  );
}
