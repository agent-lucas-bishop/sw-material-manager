import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'SolidWorks Material Database Manager',
  description: 'Upload, edit, merge, and export SolidWorks .sldmat material databases',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen">{children}</body>
    </html>
  );
}
