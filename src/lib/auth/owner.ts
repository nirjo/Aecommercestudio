import { redirect } from 'next/navigation';
import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export interface OwnerSession {
  userId: string;
  email: string;
  fullName: string;
  aal: string;
  mfaEnrolled: boolean;
}

export async function getVerifiedOwner(): Promise<OwnerSession | null> {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user || !user.email) return null;

  // Enforce single authorized owner email if OWNER_EMAIL is configured in env
  const allowedOwnerEmail = (process.env.OWNER_EMAIL || '').trim().toLowerCase();
  if (allowedOwnerEmail && user.email.toLowerCase() !== allowedOwnerEmail) {
    return null;
  }

  // Enforce DB-level role === 'owner'
  const { data: profile } = await supabase
    .from('profiles')
    .select('id, email, full_name, role')
    .eq('id', user.id)
    .single();

  if (!profile || profile.role !== 'owner') {
    return null;
  }

  // Check MFA (TOTP) assurance level
  const { data: aalData } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  const { data: factors } = await supabase.auth.mfa.listFactors();
  const verifiedTotp = (factors?.totp || []).filter((f) => f.status === 'verified');
  const mfaEnrolled = verifiedTotp.length > 0;
  const currentAal = aalData?.currentLevel || 'aal1';

  // If 2FA is enrolled, require aal2 for owner access
  if (mfaEnrolled && currentAal !== 'aal2') {
    return null;
  }

  return {
    userId: user.id,
    email: user.email,
    fullName: profile.full_name || 'Studio Owner',
    aal: currentAal,
    mfaEnrolled,
  };
}

export async function requireOwnerPage(): Promise<OwnerSession> {
  const owner = await getVerifiedOwner();
  if (!owner) {
    redirect('/admin/login');
  }
  return owner;
}

export async function requireOwnerApi(): Promise<{ owner: OwnerSession } | { error: NextResponse }> {
  const owner = await getVerifiedOwner();
  if (!owner) {
    return {
      error: NextResponse.json(
        { error: 'Unauthorized: Owner authentication and 2FA verification required.' },
        { status: 401 }
      ),
    };
  }
  return { owner };
}
