"use client";

import { useCallback, useState } from "react";
import MobileSidebar from "@/components/mobile-sidebar";
import Navbar from "@/components/navbar";
import Sidebar from "@/components/sidebar";
import AuthProvider from "@/providers/auth-provider";
import { QueryProvider } from "@/providers/query-provider";

export default function AdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const [isOpen, setIsOpen] = useState(false);
  const toggle = useCallback(() => setIsOpen((prev) => !prev), []);

  return (
    <AuthProvider>
      <QueryProvider>
        <div className="min-h-screen bg-background">
          <Sidebar />
          <MobileSidebar isOpen={isOpen} toggle={toggle} />
          <div className="flex min-h-screen min-w-0 flex-col lg:pl-64">
            <Navbar toggle={toggle} />
            <main className="flex-1 px-4 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] md:px-8 md:py-8">
              <div className="mx-auto w-full max-w-[1440px]">{children}</div>
            </main>
          </div>
        </div>
      </QueryProvider>
    </AuthProvider>
  );
}
