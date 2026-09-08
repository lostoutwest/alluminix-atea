import { useNavigate } from "react-router-dom";
import DashboardCard from "./DashboardCard";

export default function RoofCard() {
  const navigate = useNavigate();

  return (
    <DashboardCard title="Roof">
      <div
        onClick={() => navigate("/roof")}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            navigate("/roof");
          }
        }}
        role="button"
        style={{
          cursor: "pointer",
          outline: "none",
          textAlign: "center",
        }}
        tabIndex={0}
      >
        <div
          style={{
            fontSize: 54,
            fontWeight: 700,
            color: "#5bacea",
          }}
        >
          62%
        </div>

        <p
          style={{
            color: "#8aacbf",
          }}
        >
          Open
        </p>
      </div>
    </DashboardCard>
  );
}
