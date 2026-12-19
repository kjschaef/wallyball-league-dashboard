import { Metadata } from 'next';
import { Bricolage_Grotesque, DM_Sans, IBM_Plex_Mono } from 'next/font/google';
import { Navbar } from './components/Navbar';
import { Providers } from './components/Providers';
import { AdminProvider } from './components/AdminProvider';
import { AppActionsProvider } from './components/AppActionsProvider';
import './globals.css';

const bricolage = Bricolage_Grotesque({
  subsets: ['latin'],
  weight: ['600', '700', '800'],
  variable: '--font-display',
  display: 'swap',
});

const dmSans = DM_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
  display: 'swap',
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'CFA Wallyball League',
  description: 'Track CFA Wallyball player power rankings, weekly signups, and match history',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${bricolage.variable} ${dmSans.variable} ${ibmPlexMono.variable}`}>
      <body className="min-h-screen bg-[#FAF7F2] text-[#191D23] font-sans antialiased">
        <Providers>
          <AdminProvider>
            <AppActionsProvider>
              <Navbar />
              <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 pb-24 sm:pb-10">
                {children}
              </main>
            </AppActionsProvider>
          </AdminProvider>
        </Providers>
      </body>
    </html>
  );
}