'use client';

import React, { useEffect, useState } from 'react';
import { GripVertical, Plus, Trash2, Upload, Eye, Rocket } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

interface Slide {
  id: string;
  slug: string;
  eyebrow: string;
  heading: string;
  description: string;
  bg_color: string;
  button_text: string;
  button_href: string;
  promo_price: string;
  desktop_image_url: string;
  mobile_image_url: string;
  sort_order: number;
  enabled: boolean;
  starts_at: string | null;
  ends_at: string | null;
  is_published: boolean;
}

interface CmsSection {
  key: string;
  title: string;
  draft_data: Record<string, unknown>;
  published_data: Record<string, unknown>;
  published_at: string | null;
}

export default function AdminWebsiteCmsPage() {
  const supabase = createClient();
  const [slides, setSlides] = useState<Slide[]>([]);
  const [sections, setSections] = useState<CmsSection[]>([]);
  const [autoplayMs, setAutoplayMs] = useState(5000);
  const [editingSlide, setEditingSlide] = useState<Partial<Slide> | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [msg, setMsg] = useState('');

  async function load() {
    const res = await fetch('/api/admin/cms');
    if (res.ok) {
      const d = await res.json();
      setSlides(d.slides || []);
      setSections(d.sections || []);
      setAutoplayMs(d.autoplayMs || 5000);
    }
  }

  useEffect(() => { load(); }, []);

  async function uploadBannerImage(file: File, target: 'desktop_image_url' | 'mobile_image_url') {
    const path = `carousel/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    const { error } = await supabase.storage.from('public-media').upload(path, file, { upsert: true });
    if (error) {
      setMsg('Upload error: ' + error.message);
      return;
    }
    const { data } = supabase.storage.from('public-media').getPublicUrl(path);
    setEditingSlide((prev) => (prev ? { ...prev, [target]: data.publicUrl } : prev));
    setMsg('Image uploaded to public-media bucket.');
  }

  async function saveSlide(e: React.FormEvent) {
    e.preventDefault();
    if (!editingSlide) return;
    const res = await fetch('/api/admin/cms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(editingSlide),
    });
    if (res.ok) {
      setMsg('Carousel slide saved.');
      setEditingSlide(null);
      load();
    }
  }

  async function handleDrop(targetId: string) {
    if (!dragId || dragId === targetId) return;
    const next = [...slides];
    const fromIdx = next.findIndex((s) => s.id === dragId);
    const toIdx = next.findIndex((s) => s.id === targetId);
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    setSlides(next);
    setDragId(null);
    await fetch('/api/admin/cms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'reorder_slides', orderedIds: next.map((s) => s.id) }),
    });
    setMsg('Slide order updated.');
  }

  async function publishAll() {
    await fetch('/api/admin/cms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'publish_all' }),
    });
    setMsg('All carousel & website CMS changes published live to storefront!');
    load();
  }

  async function saveSection(sec: CmsSection, rawJson: string, publish: boolean) {
    try {
      const parsed = JSON.parse(rawJson);
      await fetch('/api/admin/cms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'save_section', key: sec.key, title: sec.title, draft_data: parsed, publish }),
      });
      setMsg(`${sec.title} ${publish ? 'published live' : 'saved as draft'}.`);
      load();
    } catch {
      setMsg('Invalid JSON in section editor.');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Website &amp; Carousel CMS</h1>
          <p className="text-sm text-slate-500">Manage all 5+ homepage banners (including Pondy in Bloom &amp; Wear the Coast) and live storefront sections.</p>
        </div>
        <div className="flex items-center gap-2">
          <a href="/" target="_blank" rel="noopener noreferrer" className="px-3.5 py-2 rounded-xl border bg-white text-xs font-semibold flex items-center gap-1.5">
            <Eye className="w-3.5 h-3.5" /> Preview Storefront
          </a>
          <button type="button" onClick={publishAll} className="px-4 py-2 rounded-xl bg-[#D6FF3C] text-[#101127] text-xs font-bold flex items-center gap-1.5 cursor-pointer">
            <Rocket className="w-3.5 h-3.5" /> Publish All Immediately
          </button>
        </div>
      </div>

      {msg && <div className="p-3 rounded-xl bg-[#F2EFFF] text-[#101127] text-sm font-medium">{msg}</div>}

      {/* Autoplay & Add Slide */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2 text-sm">
          <label className="font-semibold">Autoplay Duration (ms):</label>
          <input type="number" step={500} min={1500} value={autoplayMs} onChange={(e) => setAutoplayMs(Number(e.target.value))} className="w-28 px-3 py-1.5 rounded-lg border text-sm" />
          <button
            type="button"
            onClick={async () => {
              await fetch('/api/admin/cms', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'update_autoplay', autoplayMs }) });
              setMsg('Autoplay duration updated.');
            }}
            className="px-3 py-1.5 rounded-lg bg-[#101127] text-white text-xs font-semibold cursor-pointer"
          >
            Save
          </button>
        </div>
        <button
          type="button"
          onClick={() =>
            setEditingSlide({
              eyebrow: 'New Campaign',
              heading: 'New Hero Banner',
              description: '',
              bg_color: '#D9CDFC',
              button_text: 'Start customizing',
              button_href: '#shop',
              promo_price: 'FROM ₹499',
              desktop_image_url: '/assets/studio.webp',
              mobile_image_url: '/assets/studio.webp',
              sort_order: slides.length + 1,
              enabled: true,
            })
          }
          className="px-3.5 py-2 rounded-xl bg-[#101127] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" /> Add Carousel Banner
        </button>
      </div>

      {editingSlide && (
        <form onSubmit={saveSlide} className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4">
          <div className="flex justify-between items-center">
            <h2 className="font-bold text-base">{editingSlide.id ? `Edit Banner: ${editingSlide.heading}` : 'New Carousel Banner'}</h2>
            <button type="button" onClick={() => setEditingSlide(null)} className="text-xs underline text-slate-500">Cancel</button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-sm">
            <div><label className="block text-xs font-semibold mb-1">Eyebrow</label><input value={editingSlide.eyebrow || ''} onChange={(e) => setEditingSlide({ ...editingSlide, eyebrow: e.target.value })} className="w-full px-3 py-2 rounded-xl border" /></div>
            <div><label className="block text-xs font-semibold mb-1">Heading</label><input required value={editingSlide.heading || ''} onChange={(e) => setEditingSlide({ ...editingSlide, heading: e.target.value })} className="w-full px-3 py-2 rounded-xl border" /></div>
            <div><label className="block text-xs font-semibold mb-1">Promo Price Badge</label><input value={editingSlide.promo_price || ''} onChange={(e) => setEditingSlide({ ...editingSlide, promo_price: e.target.value })} className="w-full px-3 py-2 rounded-xl border" /></div>
            <div className="md:col-span-3"><label className="block text-xs font-semibold mb-1">Description</label><input value={editingSlide.description || ''} onChange={(e) => setEditingSlide({ ...editingSlide, description: e.target.value })} className="w-full px-3 py-2 rounded-xl border" /></div>
            <div><label className="block text-xs font-semibold mb-1">Background Colour</label><input type="color" value={editingSlide.bg_color || '#D9CDFC'} onChange={(e) => setEditingSlide({ ...editingSlide, bg_color: e.target.value })} className="w-full h-10 rounded-xl border p-1" /></div>
            <div><label className="block text-xs font-semibold mb-1">Button Text</label><input value={editingSlide.button_text || ''} onChange={(e) => setEditingSlide({ ...editingSlide, button_text: e.target.value })} className="w-full px-3 py-2 rounded-xl border" /></div>
            <div><label className="block text-xs font-semibold mb-1">Button Destination</label><input value={editingSlide.button_href || ''} onChange={(e) => setEditingSlide({ ...editingSlide, button_href: e.target.value })} className="w-full px-3 py-2 rounded-xl border" /></div>
            <div>
              <label className="block text-xs font-semibold mb-1">Desktop Image URL</label>
              <div className="flex gap-2">
                <input value={editingSlide.desktop_image_url || ''} onChange={(e) => setEditingSlide({ ...editingSlide, desktop_image_url: e.target.value })} className="w-full px-3 py-2 rounded-xl border" />
                <label className="px-3 py-2 rounded-xl border bg-slate-50 text-xs font-semibold cursor-pointer flex items-center gap-1 shrink-0"><Upload className="w-3.5 h-3.5" /><input type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && uploadBannerImage(e.target.files[0], 'desktop_image_url')} /></label>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Mobile Image URL</label>
              <div className="flex gap-2">
                <input value={editingSlide.mobile_image_url || ''} onChange={(e) => setEditingSlide({ ...editingSlide, mobile_image_url: e.target.value })} className="w-full px-3 py-2 rounded-xl border" />
                <label className="px-3 py-2 rounded-xl border bg-slate-50 text-xs font-semibold cursor-pointer flex items-center gap-1 shrink-0"><Upload className="w-3.5 h-3.5" /><input type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && uploadBannerImage(e.target.files[0], 'mobile_image_url')} /></label>
              </div>
            </div>
            <div><label className="block text-xs font-semibold mb-1">Schedule Start / End</label><div className="flex gap-1"><input type="datetime-local" value={editingSlide.starts_at ? editingSlide.starts_at.slice(0, 16) : ''} onChange={(e) => setEditingSlide({ ...editingSlide, starts_at: e.target.value ? new Date(e.target.value).toISOString() : null })} className="w-1/2 px-2 py-2 rounded-xl border text-xs" /><input type="datetime-local" value={editingSlide.ends_at ? editingSlide.ends_at.slice(0, 16) : ''} onChange={(e) => setEditingSlide({ ...editingSlide, ends_at: e.target.value ? new Date(e.target.value).toISOString() : null })} className="w-1/2 px-2 py-2 rounded-xl border text-xs" /></div></div>
          </div>
          <label className="flex items-center gap-2 text-xs font-semibold"><input type="checkbox" checked={editingSlide.enabled !== false} onChange={(e) => setEditingSlide({ ...editingSlide, enabled: e.target.checked })} /> Enabled on carousel</label>
          <button type="submit" className="px-5 py-2.5 rounded-xl bg-[#D6FF3C] text-[#101127] text-xs font-bold cursor-pointer">Save &amp; Publish Banner</button>
        </form>
      )}

      {/* Drag-and-drop slides */}
      <div className="space-y-2.5">
        {slides.map((s) => (
          <div
            key={s.id}
            draggable
            onDragStart={() => setDragId(s.id)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => handleDrop(s.id)}
            className="rounded-2xl bg-white border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-4 shadow-xs"
          >
            <div className="flex items-center gap-3 min-w-0">
              <GripVertical className="w-4 h-4 text-slate-400 cursor-grab shrink-0" />
              <div className="w-12 h-12 rounded-xl border shrink-0 overflow-hidden" style={{ backgroundColor: s.bg_color }}>
                <img src={s.desktop_image_url} alt={s.heading} className="w-full h-full object-cover" />
              </div>
              <div>
                <div className="font-bold text-sm">{s.heading} <span className="text-xs font-normal text-slate-500">({s.promo_price})</span></div>
                <div className="text-xs text-slate-500 truncate max-w-md">{s.eyebrow} · {s.description}</div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${s.enabled ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>
                {s.enabled ? 'Enabled' : 'Disabled'}
              </span>
              <button type="button" onClick={() => setEditingSlide(s)} className="px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer">Edit</button>
              <button
                type="button"
                onClick={async () => {
                  await fetch(`/api/admin/cms?id=${s.id}`, { method: 'DELETE' });
                  load();
                }}
                className="p-1.5 rounded-lg border text-red-600 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* CMS Sections */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {sections.map((sec) => (
          <SectionCard key={sec.key} sec={sec} onSave={saveSection} />
        ))}
      </div>
    </div>
  );
}

function SectionCard({ sec, onSave }: { sec: CmsSection; onSave: (s: CmsSection, raw: string, pub: boolean) => void }) {
  const [raw, setRaw] = useState(JSON.stringify(sec.draft_data, null, 2));
  return (
    <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3">
      <div className="flex justify-between items-center">
        <div>
          <h3 className="font-bold text-sm">{sec.title}</h3>
          <div className="text-[11px] text-slate-400">Key: {sec.key} · Published: {sec.published_at ? new Date(sec.published_at).toLocaleString('en-IN') : 'Never'}</div>
        </div>
      </div>
      <textarea rows={6} value={raw} onChange={(e) => setRaw(e.target.value)} className="w-full p-2.5 rounded-xl border font-mono text-xs bg-[#F6F6F9]" />
      <div className="flex gap-2">
        <button type="button" onClick={() => onSave(sec, raw, false)} className="px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer">Save Draft</button>
        <button type="button" onClick={() => onSave(sec, raw, true)} className="px-3 py-1.5 rounded-lg bg-[#101127] text-white text-xs font-semibold cursor-pointer">Publish Live</button>
      </div>
    </div>
  );
}
