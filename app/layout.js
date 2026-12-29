import "@fontsource-variable/dm-sans";
import "./globals.css";

export const metadata = {
  title: "Smart Warehouse Firaza",
  description:
    "Sistem manajemen persediaan hampers handuk pernikahan Firaza.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}
