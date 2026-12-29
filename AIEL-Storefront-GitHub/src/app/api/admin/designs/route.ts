import { NextRequest, NextResponse } from 'next/server';
import { requireOwnerApi } from '@/lib/auth/owner';
import { createClient } from '@/lib/supabase/server';

export async function GET(req: NextRequest) {
  const auth = await requireOwnerApi();
  if ('error' in auth) return auth.error;

  const supabase = await createClient();
  const folder = req.nextUrl.searchParams.get('folder') || '';
  const status = req.nextUrl.searchParams.get('status') || '';

  let query = supabase.from('design_assets').select('*').order('created_at', { ascending: false });
  if (folder) query = query.eq('folder', folder);
  if (status) query = query.eq('status', status);

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // Generate short-lived signed URLs for private artwork
  const designsWithUrls = await Promise.all(
    (data || []).map(async (d) => {
      let signedUrl = '';
      if (d.storage_path) {
        const { data: signed } = await supabase.storage.from('private-designs').createSignedUrl(d.storage_path, 3600);
        signedUrl = signed?.signedUrl || '';
      }
      return { ...d, signedUrl };
    })
  );

  return NextResponse.json({ designs: designsWithUrls });
}

export async function POST(req: NextRequest) {
  const auth = await requireOwnerApi();
  if ('error' in auth) return auth.error;

  const supabase = await createClient();
  const body = await req.json();

  const { data, error } = await supabase
    .from('design_assets')
    .insert({
      customer_id: body.customer_id || null,
      folder: String(body.folder || 'General'),
      title: String(body.title || body.file_name || 'Untitled Design'),
      file_name: String(body.file_name || 'artwork.png'),
      file_type: ['png', 'jpg', 'svg', 'pdf'].includes(body.file_type) ? body.file_type : 'png',
      storage_path: String(body.storage_path || ''),
      width_px: body.width_px ? Number(body.width_px) : null,
      height_px: body.height_px ? Number(body.height_px) : null,
      dpi: body.dpi ? Number(body.dpi) : 300,
      print_size: String(body.print_size || 'A4'),
      category: String(body.category || 'Custom'),
      tags: Array.isArray(body.tags) ? body.tags : [],
      dtf_checklist: body.dtf_checklist || { transparentBg: false, min300Dpi: false, colorProfileChecked: false, bleedSafe: false },
      status: body.status || 'pending',
      version: Number(body.version || 1),
      parent_id: body.parent_id || null,
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ design: data });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireOwnerApi();
  if ('error' in auth) return auth.error;

  const supabase = await createClient();
  const body = await req.json();
  if (!body.id) return NextResponse.json({ error: 'Design id required' }, { status: 400 });

  const updates: Record<string, unknown> = {};
  if (body.status) updates.status = body.status;
  if (body.dtf_checklist) updates.dtf_checklist = body.dtf_checklist;
  if (body.folder) updates.folder = body.folder;

  const { data, error } = await supabase.from('design_assets').update(updates).eq('id', body.id).select().single();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ design: data });
}

export async function DELETE(req: NextRequest) {
  const auth = await requireOwnerApi();
  if ('error' in auth) return auth.error;
  const supabase = await createClient();
  const id = req.nextUrl.searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 });

  const { data: existing } = await supabase.from('design_assets').select('storage_path').eq('id', id).single();
  if (existing?.storage_path) {
    await supabase.storage.from('private-designs').remove([existing.storage_path]);
  }
  await supabase.from('design_assets').delete().eq('id', id);
  return NextResponse.json({ deleted: true });
}
