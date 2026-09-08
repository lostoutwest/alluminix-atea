import type { InputHTMLAttributes } from "react";

type Props = InputHTMLAttributes<HTMLInputElement>;

export default function TextField(props: Props) {
  return (
    <input
      {...props}
      style={{
        width: "100%",
        height: 56,
        padding: "0 18px",
        background: "rgba(255,255,255,.05)",
        border: "1px solid rgba(255,255,255,.08)",
        borderRadius: 18,
        color: "white",
        fontSize: 16,
        outline: "none",
        ...props.style,
      }}
    />
  );
}
