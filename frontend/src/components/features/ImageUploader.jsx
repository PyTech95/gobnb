import React, { useRef, useState } from 'react';
import { Upload, X, Loader2, Star } from 'lucide-react';
import { toast } from 'sonner';
import { api, errorMessage } from '../../lib/api';

/** Upload photos (from gallery or camera on phones). `value` is a list of image URLs; first = cover photo. */
export default function ImageUploader({ value = [], onChange, max = 20 }) {
  const input = useRef(null);
  const [uploading, setUploading] = useState(0);

  const pick = async (files) => {
    const list = Array.from(files || []).slice(0, Math.max(0, max - value.length));
    if (!list.length) return;
    setUploading(list.length);
    const urls = [];
    for (const f of list) {
      try {
        const fd = new FormData();
        fd.append('file', f);
        const { data } = await api.post('/uploads', fd, { timeout: 120000 });
        urls.push(data.url);
      } catch (e) {
        toast.error(`${f.name}: ${errorMessage(e)}`);
      } finally {
        setUploading((n) => n - 1);
      }
    }
    if (urls.length) { onChange([...value, ...urls]); toast.success(`${urls.length} photo${urls.length > 1 ? 's' : ''} added`); }
    if (input.current) input.current.value = '';
  };

  const remove = (i) => onChange(value.filter((_, j) => j !== i));
  const makeCover = (i) => onChange([value[i], ...value.filter((_, j) => j !== i)]);

  return (
    <div className="space-y-3">
      <button
        type="button"
        onClick={() => input.current?.click()}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => { e.preventDefault(); pick(e.dataTransfer.files); }}
        className="w-full border-2 border-dashed border-stone-300 rounded-xl p-6 text-center bg-stone-50 hover:border-primary hover:bg-primary/5 transition-colors"
        data-testid="photo-upload"
      >
        {uploading > 0 ? <Loader2 className="h-8 w-8 mx-auto mb-2 text-primary animate-spin" /> : <Upload className="h-8 w-8 mx-auto mb-2 text-stone-400" />}
        <p className="text-sm font-medium text-stone-700">{uploading > 0 ? `Uploading ${uploading}…` : 'Tap to add photos'}</p>
        <p className="text-xs text-stone-500 mt-1">JPG, PNG, WEBP or HEIC, up to 8 MB each. Drag & drop works on computers.</p>
      </button>
      <input ref={input} type="file" accept="image/*" multiple hidden onChange={(e) => pick(e.target.files)} />
      {value.length > 0 && (
        <div className="grid grid-cols-3 gap-2">
          {value.map((url, i) => (
            <div key={url + i} className="relative aspect-square rounded-lg overflow-hidden group bg-stone-100">
              <img src={url} alt={`Photo ${i + 1}`} className="w-full h-full object-cover" />
              {i === 0 && <span className="absolute bottom-1 left-1 text-[10px] bg-white/90 rounded px-1.5 py-0.5 font-medium">Cover</span>}
              <button type="button" onClick={() => remove(i)} aria-label="Remove photo" className="absolute top-1 right-1 h-7 w-7 rounded-full bg-black/60 text-white flex items-center justify-center"><X className="h-4 w-4" /></button>
              {i > 0 && <button type="button" onClick={() => makeCover(i)} aria-label="Make cover photo" className="absolute bottom-1 right-1 h-7 w-7 rounded-full bg-white/90 flex items-center justify-center"><Star className="h-4 w-4" /></button>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
