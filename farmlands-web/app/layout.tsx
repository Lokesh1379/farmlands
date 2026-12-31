import "@fontsource-variable/manrope";
import "@fontsource-variable/fraunces/wght.css";
import "@fontsource-variable/fraunces/wght-italic.css";
import "./globals.css";
export const metadata = {
  title: "FarmLand · Direct from Indian farms",
  description:
    "Discover produce, manage your harvest and trade directly with growers.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
