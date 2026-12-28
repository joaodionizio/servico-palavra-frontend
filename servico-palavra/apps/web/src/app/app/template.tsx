export default function AppTemplate({ children }: Readonly<{ children: React.ReactNode }>) {
  return <div className="sp-route-enter">{children}</div>;
}
