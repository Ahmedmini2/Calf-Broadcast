import Link from 'next/link';
import { auth, signOut } from '@/lib/auth';

async function logoutAction() {
  'use server';
  await signOut({ redirectTo: '/login' });
}

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  return (
    <div className="min-h-screen flex flex-col">
      <header className="bg-emerald-700 text-white shadow">
        <div className="max-w-7xl mx-auto flex items-center px-4 h-14">
          <Link href="/" className="font-semibold text-lg">
            WhatsApp Console
          </Link>
          <nav className="ml-8 flex gap-6 text-sm">
            <Link href="/" className="hover:text-emerald-100">
              Dashboard
            </Link>
            <Link href="/whatsapp" className="hover:text-emerald-100">
              Inbox
            </Link>
            <Link href="/broadcast" className="hover:text-emerald-100">
              Broadcasts
            </Link>
            <Link href="/broadcast/templates" className="hover:text-emerald-100">
              Templates
            </Link>
          </nav>
          <div className="ml-auto flex items-center gap-3 text-sm">
            {session?.user && <span className="text-emerald-100">{session.user.email}</span>}
            <form action={logoutAction}>
              <button type="submit" className="text-emerald-100 hover:text-white underline">
                Sign out
              </button>
            </form>
          </div>
        </div>
      </header>
      <main className="flex-1 min-h-0">{children}</main>
    </div>
  );
}
