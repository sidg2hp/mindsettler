import "@fontsource-variable/dm-sans";
import "@fontsource-variable/fraunces";
import "./portal.css";
export const metadata = { title: "MindSettler | Campus support" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
