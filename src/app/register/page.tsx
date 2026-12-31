import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import CustomerAuthForm from '@/components/auth/CustomerAuthForm';

export const metadata: Metadata = {
  title: 'Register | AIEL Design & Printing Studio',
  description: 'Create your AIEL Studio account with Google or email.',
  robots: { index: false, follow: false },
};

export default function RegisterPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F6F6F9]" />}>
      <CustomerAuthForm mode="register" />
    </Suspense>
  );
}
