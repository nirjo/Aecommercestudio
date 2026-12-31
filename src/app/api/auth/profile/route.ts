import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

const STATE_CODE_MAP: Record<string, string> = {
  Puducherry: '34',
  'Tamil Nadu': '33',
  Karnataka: '29',
  Kerala: '32',
  Telangana: '36',
  'Andhra Pradesh': '37',
  Maharashtra: '27',
  Delhi: '07',
  'West Bengal': '19',
  Gujarat: '24',
  Rajasthan: '08',
  'Uttar Pradesh': '09',
  Goa: '30',
  Manipur: '14',
};

export async function PATCH(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ error: 'Please sign in to update your profile.' }, { status: 401 });
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const fullName = String(body.full_name || '').trim();
  const phone = String(body.phone || '').trim().replace(/\s+/g, '');
  const gstin = String(body.gstin || '').trim().toUpperCase();

  if (!fullName) {
    return NextResponse.json({ error: 'Full name is required.' }, { status: 400 });
  }
  if (phone && !/^\+?[0-9]{10,13}$/.test(phone)) {
    return NextResponse.json({ error: 'Enter a valid mobile number (10–13 digits).' }, { status: 400 });
  }
  if (gstin && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/.test(gstin)) {
    return NextResponse.json({ error: 'GSTIN must be a valid 15-character Indian GSTIN.' }, { status: 400 });
  }

  // Update only customer-editable fields; never modify `role`.
  const { error: profileError } = await supabase
    .from('profiles')
    .update({
      full_name: fullName,
      phone,
      gstin,
      updated_at: new Date().toISOString(),
    })
    .eq('id', user.id);

  if (profileError) {
    return NextResponse.json({ error: 'Failed to update profile details.' }, { status: 500 });
  }

  // Optional default delivery address upsert
  const line1 = String(body.line1 || '').trim();
  const line2 = String(body.line2 || '').trim();
  const city = String(body.city || '').trim();
  const state = String(body.state || '').trim() || 'Puducherry';
  const pincode = String(body.pincode || '').trim();
  const label = String(body.label || 'Default Address').trim();
  const addressId = String(body.address_id || '').trim();

  let savedAddress = null;
  if (line1 || pincode || city) {
    if (!line1 || !city || !/^[1-9]\d{5}$/.test(pincode)) {
      return NextResponse.json(
        { error: 'To save your delivery address, enter address line 1, city, and a valid 6-digit PIN code.' },
        { status: 400 }
      );
    }
    const stateCode = STATE_CODE_MAP[state] || '34';
    const addressPayload = {
      user_id: user.id,
      label,
      recipient_name: fullName,
      phone,
      line1,
      line2,
      city,
      state,
      state_code: stateCode,
      pincode,
      is_default: true,
    };

    if (addressId) {
      const { data: updatedAddr, error: addrErr } = await supabase
        .from('addresses')
        .update(addressPayload)
        .eq('id', addressId)
        .eq('user_id', user.id)
        .select()
        .maybeSingle();
      if (addrErr) {
        return NextResponse.json({ error: 'Profile saved, but address update failed.' }, { status: 500 });
      }
      savedAddress = updatedAddr;
    } else {
      await supabase.from('addresses').update({ is_default: false }).eq('user_id', user.id);
      const { data: createdAddr, error: addrErr } = await supabase
        .from('addresses')
        .insert(addressPayload)
        .select()
        .single();
      if (addrErr) {
        return NextResponse.json({ error: 'Profile saved, but address could not be saved.' }, { status: 500 });
      }
      savedAddress = createdAddr;
    }
  }

  return NextResponse.json({ ok: true, address: savedAddress });
}

export async function DELETE(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const addressId = new URL(request.url).searchParams.get('id');
  if (!addressId) {
    return NextResponse.json({ error: 'Address ID required.' }, { status: 400 });
  }

  const { error } = await supabase
    .from('addresses')
    .delete()
    .eq('id', addressId)
    .eq('user_id', user.id);

  if (error) {
    return NextResponse.json({ error: 'Could not delete address.' }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
