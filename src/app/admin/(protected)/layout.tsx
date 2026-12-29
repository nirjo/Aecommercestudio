import React from 'react';
import { requireOwnerPage } from '@/lib/auth/owner';
import AdminShell from '@/components/admin/AdminShell';

export const dynamic = 'force-dynamic';

export default async function ProtectedAdminLayout({ children }: { children: React.ReactNode }) {
  const owner = await requireOwnerPage();
  return (
    <AdminShell ownerEmail={owner.email} ownerName={owner.fullName}>
      {children}
    </AdminShell>
  );
}
