import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import CustomerAuthForm from '@/components/auth/CustomerAuthForm';

export const metadata: Metadata = {
  title: 'Login | AIEL Design & Printing Studio',
  description: 'Sign in with Google or email to manage your AIEL custom T-shirt orders and saved addresses.',
  robots: { index: false, follow: false },
};

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F6F6F9]" />}>
      <CustomerAuthForm mode="login" />
    </Suspense>
  );
}
