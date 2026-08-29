import type { ButtonHTMLAttributes } from "react";

type Props = ButtonHTMLAttributes<HTMLButtonElement>;

export default function Button(props: Props) {
  return (
    <button
      {...props}
      style={{
        height: 56,
        width: "100%",
        border: 0,
        cursor: "pointer",
        borderRadius: 18,
        fontWeight: 700,
        fontSize: 16,
        color: "white",
        background: "linear-gradient(135deg,#42D7FF,#FF6B57)",
        transition: ".25s",
        ...props.style,
      }}
    >
      {props.children}
    </button>
  );
}
