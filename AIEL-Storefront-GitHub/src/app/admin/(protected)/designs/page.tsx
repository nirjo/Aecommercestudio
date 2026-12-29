'use client';

import React, { useEffect, useState } from 'react';
import { Upload, CheckCircle2, XCircle, Download, Trash2 } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

interface DesignRow {
  id: string;
  folder: string;
  title: string;
  file_name: string;
  file_type: string;
  width_px: number | null;
  height_px: number | null;
  dpi: number | null;
  print_size: string;
  category: string;
  tags: string[];
  dtf_checklist: Record<string, boolean>;
  status: string;
  version: number;
  signedUrl: string;
}

export default function AdminDesignLibraryPage() {
  const supabase = createClient();
  const [designs, setDesigns] = useState<DesignRow[]>([]);
  const [previewBg, setPreviewBg] = useState<'checker' | 'black' | 'white'>('checker');
  const [folderFilter, setFolderFilter] = useState('');
  const [msg, setMsg] = useState('');

  async function load() {
    const qs = folderFilter ? `?folder=${encodeURIComponent(folderFilter)}` : '';
    const res = await fetch(`/api/admin/designs${qs}`);
    if (res.ok) {
      const d = await res.json();
      setDesigns(d.designs || []);
    }
  }

  useEffect(() => { load(); }, [folderFilter]);

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const ext = file.name.split('.').pop()?.toLowerCase() || 'png';
    const fileType = ['png', 'jpg', 'jpeg', 'svg', 'pdf'].includes(ext) ? (ext === 'jpeg' ? 'jpg' : ext) : 'png';
    const storagePath = `studio/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;

    const { error: upErr } = await supabase.storage.from('private-designs').upload(storagePath, file);
    if (upErr) {
      setMsg('Upload failed: ' + upErr.message);
      return;
    }

    let widthPx: number | null = null;
    let heightPx: number | null = null;
    if (file.type.startsWith('image/')) {
      const bmp = await createImageBitmap(file);
      widthPx = bmp.width;
      heightPx = bmp.height;
      bmp.close();
    }

    await fetch('/api/admin/designs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: file.name.replace(/\.[^.]+$/, ''),
        file_name: file.name,
        file_type: fileType,
        storage_path: storagePath,
        width_px: widthPx,
        height_px: heightPx,
        dpi: widthPx && widthPx >= 2400 ? 300 : 150,
        folder: folderFilter || 'General',
      }),
    });
    setMsg(`Uploaded ${file.name} to private-designs bucket.`);
    load();
  }

  async function updateDesign(id: string, patch: Record<string, unknown>) {
    await fetch('/api/admin/designs', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, ...patch }),
    });
    load();
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Private Design Library</h1>
          <p className="text-sm text-slate-500">Private artwork storage (PNG/JPG/SVG/PDF), DTF readiness checks, and tee background previews.</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex rounded-xl border bg-white p-1 text-xs font-semibold">
            {(['checker', 'black', 'white'] as const).map((bg) => (
              <button key={bg} type="button" onClick={() => setPreviewBg(bg)} className={`px-2.5 py-1 rounded-lg capitalize cursor-pointer ${previewBg === bg ? 'bg-[#101127] text-white' : ''}`}>
                {bg === 'checker' ? 'Transparent' : `${bg} Tee`}
              </button>
            ))}
          </div>
          <label className="px-4 py-2 rounded-xl bg-[#D6FF3C] text-[#101127] text-xs font-bold flex items-center gap-1.5 cursor-pointer">
            <Upload className="w-4 h-4" /> Upload Artwork
            <input type="file" accept=".png,.jpg,.jpeg,.svg,.pdf" onChange={handleUpload} className="hidden" />
          </label>
        </div>
      </div>

      {msg && <div className="p-3 rounded-xl bg-[#F2EFFF] text-sm font-medium">{msg}</div>}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {designs.map((d) => {
          const bgClass =
            previewBg === 'black'
              ? 'bg-[#28282f]'
              : previewBg === 'white'
                ? 'bg-white'
                : 'bg-[radial-gradient(#d1d5db_1px,transparent_1px)] [background-size:12px_12px] bg-slate-100';
          return (
            <div key={d.id} className="rounded-2xl bg-white border border-slate-200 overflow-hidden shadow-xs flex flex-col">
              <div className={`h-48 flex items-center justify-center p-4 ${bgClass}`}>
                {d.file_type === 'pdf' || !d.signedUrl ? (
                  <span className="text-xs font-mono px-3 py-1.5 rounded-lg bg-white border">{d.file_type.toUpperCase()} · {d.file_name}</span>
                ) : (
                  <img src={d.signedUrl} alt={d.title} className="max-h-full max-w-full object-contain" />
                )}
              </div>
              <div className="p-4 space-y-2.5 text-xs flex-1 flex flex-col">
                <div className="flex justify-between items-start gap-2">
                  <div>
                    <div className="font-bold text-sm">{d.title}</div>
                    <div className="text-slate-500">{d.folder} · v{d.version} · {d.width_px ? `${d.width_px}×${d.height_px}px` : d.file_type.toUpperCase()} · ~{d.dpi || 300} DPI</div>
                  </div>
                  <span className={`px-2 py-0.5 rounded-full font-semibold ${d.status === 'approved' ? 'bg-emerald-100 text-emerald-800' : d.status === 'rejected' ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-800'}`}>
                    {d.status}
                  </span>
                </div>

                <div className="space-y-1 pt-1 border-t">
                  <div className="font-semibold text-slate-600">DTF Print Readiness Checklist</div>
                  {[
                    ['transparentBg', 'Transparent background'],
                    ['min300Dpi', '300 DPI effective resolution'],
                    ['bleedSafe', 'Margins & bleed verified'],
                  ].map(([k, lbl]) => (
                    <label key={k} className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={Boolean(d.dtf_checklist?.[k])}
                        onChange={(e) => updateDesign(d.id, { dtf_checklist: { ...d.dtf_checklist, [k]: e.target.checked } })}
                      />
                      <span>{lbl}</span>
                    </label>
                  ))}
                </div>

                <div className="flex items-center gap-1.5 pt-2 mt-auto">
                  <button type="button" onClick={() => updateDesign(d.id, { status: 'approved' })} className="px-2.5 py-1.5 rounded-lg bg-[#D6FF3C] text-[#101127] font-bold flex items-center gap-1 cursor-pointer"><CheckCircle2 className="w-3.5 h-3.5" /> Approve</button>
                  <button type="button" onClick={() => updateDesign(d.id, { status: 'rejected' })} className="px-2.5 py-1.5 rounded-lg border font-semibold flex items-center gap-1 cursor-pointer"><XCircle className="w-3.5 h-3.5" /> Reject</button>
                  {d.signedUrl && <a href={d.signedUrl} target="_blank" rel="noopener noreferrer" className="p-1.5 rounded-lg border ml-auto" title="Download private file"><Download className="w-3.5 h-3.5" /></a>}
                  <button type="button" onClick={async () => { await fetch(`/api/admin/designs?id=${d.id}`, { method: 'DELETE' }); load(); }} className="p-1.5 rounded-lg border text-red-600 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              </div>
            </div>
          );
        })}
        {designs.length === 0 && <div className="col-span-full p-8 rounded-2xl bg-white border text-center text-sm text-slate-400">No private designs uploaded yet.</div>}
      </div>
    </div>
  );
}
