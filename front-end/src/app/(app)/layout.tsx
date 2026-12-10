import "@/widgets/layout/app-shell.css";
import { AppShell } from "@/widgets/layout/AppShell";

export default function Layout({ children }: { children: React.ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
