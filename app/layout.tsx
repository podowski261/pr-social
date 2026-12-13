export const metadata = { title: "PR.SOCIAL Desk" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="mg">
      <body>{children}</body>
    </html>
  );
}
