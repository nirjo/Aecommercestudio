import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'AIEL Design & Printing Studio | Owner Admin',
  description: 'Owner-only business management system for AIEL Design & Printing Studio, Puducherry.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" suppressHydrationWarning>
      <body className="antialiased bg-[#F6F6F9] text-[#101127]">{children}</body>
    </html>
  );
}
