import DashboardCard from "./DashboardCard";

export default function StatusCard({
  title,
  value,
}: {
  title: string;
  value: string;
}) {
  return (
    <DashboardCard title={title}>
      <div
        style={{
          fontSize: 28,
          fontWeight: 700,
          color: "white",
        }}
      >
        {value}
      </div>
    </DashboardCard>
  );
}
