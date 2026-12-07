import React, { useRef } from 'react';
import {
  Sliders,
  Type,
  Maximize2,
  Palette,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Upload,
  Image as ImageIcon,
  Trash2,
  QrCode,
} from 'lucide-react';
import { compressImageFile } from '../../utils/imageProcessor';

const FONT_GROUPS = [
  {
    label: 'Corporate & Modern Sans',
    fonts: ['Inter', 'Montserrat', 'Poppins', 'Outfit', 'Roboto', 'Open Sans', 'Raleway', 'Space Grotesk', 'Arial'],
  },
  {
    label: 'Bengali Typography (বাংলা)',
    fonts: ['Noto Sans Bengali', 'Hind Siliguri', 'Tiro Bangla', 'Anek Bangla', 'Mina', 'Galada'],
  },
  {
    label: 'Impact & Badges',
    fonts: ['Oswald', 'Bebas Neue'],
  },
  {
    label: 'Executive & Serif',
    fonts: ['Playfair Display', 'Cinzel', 'Georgia'],
  },
  {
    label: 'Monospace & Tech',
    fonts: ['Roboto Mono', 'Fira Code', 'Space Mono', 'Courier New'],
  },
];

const FONT_FAMILIES = FONT_GROUPS.flatMap((g) => g.fonts);

export default function PropertyInspector({
  selectedElement,
  onUpdateElement,
  background,
  onUpdateBackground,
  companyObj = null,
}) {
  const bgFileInputRef = useRef(null);
  const elemFileInputRef = useRef(null);

  const handleElementImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !selectedElement) return;
    e.target.value = '';

    try {
      const { dataUrl } = await compressImageFile(file, 900, 900, 0.92, true);
      onUpdateElement({ ...selectedElement, src: dataUrl });
    } catch (err) {
      console.error('Failed to load element image:', err);
    }
  };

  const handleBgImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      // Compress to 300 DPI canvas dimensions under reasonable size
      const { dataUrl } = await compressImageFile(file, 1011, 1011, 0.9);
      onUpdateBackground({
        ...background,
        type: 'image',
        value: dataUrl,
        opacity: background?.opacity !== undefined ? background.opacity : 1,
      });
    } catch (err) {
      console.error('Failed to load background image:', err);
    }
  };

  if (!selectedElement) {
    // Show card canvas / background properties
    return (
      <div className="w-80 bg-slate-900 border-l border-slate-800 p-4 space-y-5 text-xs text-slate-300 overflow-y-auto">
        <div className="flex items-center gap-2 font-semibold text-slate-200 pb-2 border-b border-slate-800">
          <Palette className="w-4 h-4 text-indigo-400" />
          <span>Card Background</span>
        </div>

        <div className="space-y-3">
          <div>
            <label className="block text-[11px] font-medium text-slate-400 mb-1">Background Style</label>
            <select
              value={background?.type || 'color'}
              onChange={(e) => onUpdateBackground({ ...background, type: e.target.value })}
              className="w-full bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-200 focus:outline-none focus:border-indigo-500"
            >
              <option value="color">Solid Color</option>
              <option value="gradient">Linear Gradient</option>
              <option value="image">Custom Uploaded Image</option>
            </select>
          </div>

          {/* Solid Color */}
          {background?.type === 'color' && (
            <div>
              <label className="block text-[11px] font-medium text-slate-400 mb-1">Color</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={background?.value || '#ffffff'}
                  onChange={(e) => onUpdateBackground({ ...background, value: e.target.value })}
                  className="w-9 h-8 rounded border border-slate-700 cursor-pointer bg-slate-800"
                />
                <input
                  type="text"
                  value={background?.value || '#ffffff'}
                  onChange={(e) => onUpdateBackground({ ...background, value: e.target.value })}
                  className="flex-1 bg-slate-800 border border-slate-700 rounded-lg px-2 py-1 font-mono text-slate-200"
                />
              </div>
            </div>
          )}

          {/* Gradient */}
          {background?.type === 'gradient' && (
            <>
              <div>
                <label className="block text-[11px] font-medium text-slate-400 mb-1">Primary Color</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={background?.value || '#ffffff'}
                    onChange={(e) => onUpdateBackground({ ...background, value: e.target.value })}
                    className="w-9 h-8 rounded border border-slate-700 cursor-pointer bg-slate-800"
                  />
                  <input
                    type="text"
                    value={background?.value || '#ffffff'}
                    onChange={(e) => onUpdateBackground({ ...background, value: e.target.value })}
                    className="flex-1 bg-slate-800 border border-slate-700 rounded-lg px-2 py-1 font-mono text-slate-200"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-400 mb-1">Secondary Color</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={background?.secondaryValue || '#e2e8f0'}
                    onChange={(e) => onUpdateBackground({ ...background, secondaryValue: e.target.value })}
                    className="w-9 h-8 rounded border border-slate-700 cursor-pointer bg-slate-800"
                  />
                  <input
                    type="text"
                    value={background?.secondaryValue || '#e2e8f0'}
                    onChange={(e) => onUpdateBackground({ ...background, secondaryValue: e.target.value })}
                    className="flex-1 bg-slate-800 border border-slate-700 rounded-lg px-2 py-1 font-mono text-slate-200"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-400 mb-1">
                  Angle ({background?.gradientAngle || 135}°)
                </label>
                <input
                  type="range"
                  min="0"
                  max="360"
                  value={background?.gradientAngle || 135}
                  onChange={(e) => onUpdateBackground({ ...background, gradientAngle: Number(e.target.value) })}
                  className="w-full accent-indigo-500"
                />
              </div>
            </>
          )}

          {/* Custom Uploaded Background Image */}
          {background?.type === 'image' && (
            <div className="space-y-3 pt-1">
              <input
                ref={bgFileInputRef}
                type="file"
                accept="image/*"
                onChange={handleBgImageUpload}
                className="hidden"
              />

              {background?.value ? (
                <div className="space-y-2">
                  <div className="relative rounded-xl border border-slate-700 overflow-hidden h-28 bg-slate-800 flex items-center justify-center">
                    <img
                      src={background.value}
                      alt="Background Preview"
                      className="w-full h-full object-cover"
                    />
                    <button
                      onClick={() =>
                        onUpdateBackground({
                          ...background,
                          type: 'color',
                          value: '#ffffff',
                        })
                      }
                      title="Remove background image"
                      className="absolute top-2 right-2 p-1.5 rounded-lg bg-red-600/80 hover:bg-red-600 text-white shadow-md transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <button
                    onClick={() => bgFileInputRef.current?.click()}
                    className="w-full py-2 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-medium flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Upload className="w-3.5 h-3.5 text-indigo-400" />
                    <span>Replace Image</span>
                  </button>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-400 mb-1">
                      Image Opacity ({Math.round((background.opacity ?? 1) * 100)}%)
                    </label>
                    <input
                      type="range"
                      min="0.1"
                      max="1"
                      step="0.05"
                      value={background.opacity ?? 1}
                      onChange={(e) =>
                        onUpdateBackground({ ...background, opacity: parseFloat(e.target.value) })
                      }
                      className="w-full accent-indigo-500"
                    />
                  </div>
                </div>
              ) : (
                <button
                  onClick={() => bgFileInputRef.current?.click()}
                  className="w-full py-6 rounded-xl border-2 border-dashed border-slate-700 hover:border-indigo-500/50 bg-slate-800/40 hover:bg-slate-800/60 flex flex-col items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <ImageIcon className="w-6 h-6 text-indigo-400" />
                  <span className="font-medium text-slate-200">Upload Background Graphic</span>
                  <span className="text-[10px] text-slate-400">PNG, JPG, SVG template art</span>
                </button>
              )}
            </div>
          )}
        </div>

        <div className="pt-4 border-t border-slate-800 text-slate-400 text-[11px] leading-relaxed">
          💡 Click any element on the card canvas or in the layer list to inspect and adjust its properties.
        </div>
      </div>
    );
  }

  const handleChange = (key, value) => {
    onUpdateElement({ ...selectedElement, [key]: value });
  };

  return (
    <div className="w-80 bg-slate-900 border-l border-slate-800 p-4 space-y-5 text-xs text-slate-300 overflow-y-auto">
      <div className="flex items-center justify-between pb-2 border-b border-slate-800">
        <div className="flex items-center gap-2 font-semibold text-slate-200">
          <Sliders className="w-4 h-4 text-indigo-400" />
          <span className="capitalize">{selectedElement.type} Inspector</span>
        </div>
        <span className="text-[10px] text-slate-400 font-mono">#{selectedElement.id}</span>
      </div>

      {/* Geometry / Dimensions */}
      <div className="space-y-2">
        <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
          <Maximize2 className="w-3.5 h-3.5" />
          <span>Coordinates & Size (300 DPI)</span>
        </label>
        <div className="grid grid-cols-2 gap-2 font-mono">
          <div>
            <span className="text-[10px] text-slate-400">X:</span>
            <input
              type="number"
              value={Math.round(selectedElement.x || 0)}
              onChange={(e) => handleChange('x', Number(e.target.value))}
              className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1 text-slate-200"
            />
          </div>
          <div>
            <span className="text-[10px] text-slate-400">Y:</span>
            <input
              type="number"
              value={Math.round(selectedElement.y || 0)}
              onChange={(e) => handleChange('y', Number(e.target.value))}
              className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1 text-slate-200"
            />
          </div>
          <div>
            <span className="text-[10px] text-slate-400">Width:</span>
            <input
              type="number"
              value={Math.round(selectedElement.width || 100)}
              onChange={(e) => handleChange('width', Number(e.target.value))}
              className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1 text-slate-200"
            />
          </div>
          <div>
            <span className="text-[10px] text-slate-400">Height:</span>
            <input
              type="number"
              value={Math.round(selectedElement.height || 100)}
              onChange={(e) => handleChange('height', Number(e.target.value))}
              className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1 text-slate-200"
            />
          </div>
        </div>
      </div>

      {/* Dynamic Field Key Binding */}
      {(selectedElement.type === 'dynamicText' ||
        selectedElement.type === 'barcode' ||
        (selectedElement.type === 'qrCode' && (selectedElement.qrMode || 'verify') === 'verify')) && (
        <div className="space-y-1.5 pt-2 border-t border-slate-800">
          <label className="block text-[11px] font-semibold text-indigo-400 uppercase tracking-wider">
            Data Binding Key
          </label>
          <input
            type="text"
            value={selectedElement.fieldKey || ''}
            onChange={(e) => handleChange('fieldKey', e.target.value)}
            placeholder="e.g. fullName, idNumber, department"
            className="w-full bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-200 font-mono"
          />
          <p className="text-[10px] text-slate-400">
            Automatically populated from CSV roster or Firestore record.
          </p>
        </div>
      )}

      {/* QR Code Settings */}
      {selectedElement.type === 'qrCode' && (
        <div className="space-y-3 pt-2 border-t border-slate-800">
          <label className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-400 uppercase tracking-wider">
            <QrCode className="w-3.5 h-3.5" />
            <span>QR Code Mode &amp; Styling</span>
          </label>

          <div className="space-y-1.5">
            <label className="block text-[10px] text-slate-400">QR Type</label>
            <select
              value={selectedElement.qrMode === 'vcard' ? 'vcard' : 'verify'}
              onChange={(e) => handleChange('qrMode', e.target.value)}
              className="w-full bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-200 focus:outline-none focus:border-indigo-500"
            >
              <option value="verify">Live Verification URL (Website + Company Data)</option>
              <option value="vcard">vCard Contact QR (Save Name, Phone, Title, Company)</option>
            </select>
          </div>

          {(selectedElement.qrMode || 'verify') === 'vcard' ? (
            <div className="p-2.5 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-[11px] text-indigo-200 space-y-1">
              <p className="font-semibold text-indigo-300">Auto-Mapped Contact Fields (vCard 3.0)</p>
              <ul className="list-disc pl-4 space-y-0.5 text-[10px] text-slate-300">
                <li>Name: <code className="text-indigo-300">fullName</code></li>
                <li>Phone: <code className="text-indigo-300">phone / mobile</code></li>
                <li>Designation: <code className="text-indigo-300">designation</code></li>
                <li>Company Name: active organization name</li>
              </ul>
              <p className="text-[10px] text-slate-400 pt-0.5">
                Scanning opens the phone&apos;s Add Contact / Save Number prompt automatically.
              </p>
            </div>
          ) : (
            <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-[11px] text-emerald-200 space-y-1">
              <p className="font-semibold text-emerald-300">Live Portal Verification</p>
              <p className="text-[10px] text-slate-300 leading-relaxed">
                Scans directly to <span className="font-mono text-emerald-300">/verify/&lt;recordId&gt;</span> showing active card status, photo, expiry &amp; full issuing company details.
              </p>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[10px] text-slate-400 mb-1">Foreground Color</label>
              <div className="flex items-center gap-1.5">
                <input
                  type="color"
                  value={selectedElement.darkColor || '#000000'}
                  onChange={(e) => handleChange('darkColor', e.target.value)}
                  className="w-8 h-7 rounded border border-slate-700 bg-slate-800 cursor-pointer"
                />
                <input
                  type="text"
                  value={selectedElement.darkColor || '#000000'}
                  onChange={(e) => handleChange('darkColor', e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded px-1.5 py-1 text-slate-200 font-mono text-[10px]"
                />
              </div>
            </div>
            <div>
              <label className="block text-[10px] text-slate-400 mb-1">Background Color</label>
              <div className="flex items-center gap-1.5">
                <input
                  type="color"
                  value={selectedElement.lightColor || '#ffffff'}
                  onChange={(e) => handleChange('lightColor', e.target.value)}
                  className="w-8 h-7 rounded border border-slate-700 bg-slate-800 cursor-pointer"
                />
                <input
                  type="text"
                  value={selectedElement.lightColor || '#ffffff'}
                  onChange={(e) => handleChange('lightColor', e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded px-1.5 py-1 text-slate-200 font-mono text-[10px]"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Static Text Content */}
      {selectedElement.type === 'text' && (
        <div className="space-y-1.5 pt-2 border-t border-slate-800">
          <label className="block text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
            Text Content
          </label>
          <textarea
            rows={3}
            value={selectedElement.content || ''}
            onChange={(e) => handleChange('content', e.target.value)}
            className="w-full bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-200 resize-none"
          />
        </div>
      )}

      {/* Dynamic Text Prefix / Suffix / Fallback */}
      {selectedElement.type === 'dynamicText' && (
        <div className="space-y-2 pt-2 border-t border-slate-800">
          <div>
            <label className="block text-[10px] text-slate-400">Prefix (optional)</label>
            <input
              type="text"
              value={selectedElement.prefix || ''}
              onChange={(e) => handleChange('prefix', e.target.value)}
              placeholder="e.g. 'ID: '"
              className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1 text-slate-200"
            />
          </div>
          <div>
            <label className="block text-[10px] text-slate-400">Fallback Preview</label>
            <input
              type="text"
              value={selectedElement.fallback || ''}
              onChange={(e) => handleChange('fallback', e.target.value)}
              className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1 text-slate-200"
            />
          </div>
        </div>
      )}

      {/* Typography Controls for text elements */}
      {(selectedElement.type === 'text' || selectedElement.type === 'dynamicText') && (
        <div className="space-y-3 pt-2 border-t border-slate-800">
          <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
            <Type className="w-3.5 h-3.5" />
            <span>Typography</span>
          </label>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[10px] text-slate-400">Font</label>
              <select
                value={selectedElement.fontFamily || 'Inter'}
                onChange={(e) => handleChange('fontFamily', e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1 text-slate-200"
              >
                {FONT_GROUPS.map((group) => (
                  <optgroup key={group.label} label={group.label} className="bg-slate-900 text-slate-300 font-semibold">
                    {group.fonts.map((f) => (
                      <option key={f} value={f} style={{ fontFamily: `"${f}", sans-serif` }}>
                        {f}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] text-slate-400">Size (px)</label>
              <input
                type="number"
                value={selectedElement.fontSize || 24}
                onChange={(e) => handleChange('fontSize', Number(e.target.value))}
                className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1 text-slate-200"
              />
            </div>
          </div>

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1 bg-slate-800 p-0.5 rounded border border-slate-700">
              <button
                type="button"
                onClick={() => handleChange('align', 'left')}
                className={`p-1.5 rounded ${
                  (selectedElement.align || 'left') === 'left' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                <AlignLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleChange('align', 'center')}
                className={`p-1.5 rounded ${
                  selectedElement.align === 'center' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                <AlignCenter className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleChange('align', 'right')}
                className={`p-1.5 rounded ${
                  selectedElement.align === 'right' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                <AlignRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <select
              value={selectedElement.fontStyle || 'normal'}
              onChange={(e) => handleChange('fontStyle', e.target.value)}
              className="bg-slate-800 border border-slate-700 rounded px-2 py-1 text-slate-200"
            >
              <option value="normal">Regular</option>
              <option value="bold">Bold</option>
              <option value="italic">Italic</option>
            </select>
          </div>

          <div>
            <label className="block text-[10px] text-slate-400 mb-1">Text Color</label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={selectedElement.fill || '#000000'}
                onChange={(e) => handleChange('fill', e.target.value)}
                className="w-8 h-7 rounded border border-slate-700 bg-slate-800 cursor-pointer"
              />
              <input
                type="text"
                value={selectedElement.fill || '#000000'}
                onChange={(e) => handleChange('fill', e.target.value)}
                className="flex-1 bg-slate-800 border border-slate-700 rounded px-2 py-1 text-slate-200 font-mono"
              />
            </div>
          </div>
        </div>
      )}

      {/* Company Logo, Signature & Add Photo Properties + Transparency Control */}
      {['companyLogo', 'signature', 'image'].includes(selectedElement.type) && (() => {
        const isLogo = selectedElement.type === 'companyLogo';
        const isSig = selectedElement.type === 'signature';
        const orgFallbackSrc = isLogo
          ? companyObj?.logoUrl || ''
          : isSig
          ? companyObj?.signatorySignatureUrl || ''
          : '';
        const effectivePreview = selectedElement.src || orgFallbackSrc;
        const opacityValue =
          selectedElement.opacity !== undefined ? Number(selectedElement.opacity) : 1;
        const transparencyPct = Math.round((1 - opacityValue) * 100);

        return (
          <div className="space-y-3.5 pt-2 border-t border-slate-800">
            <label className="flex items-center gap-1.5 text-[11px] font-semibold text-cyan-400 uppercase tracking-wider">
              <ImageIcon className="w-3.5 h-3.5" />
              <span>
                {isLogo
                  ? 'Company Logo & Transparency'
                  : isSig
                  ? 'Signature & Transparency'
                  : 'Custom Photo & Transparency'}
              </span>
            </label>

            <input
              ref={elemFileInputRef}
              type="file"
              accept="image/*"
              onChange={handleElementImageUpload}
              className="hidden"
            />

            {effectivePreview ? (
              <div className="space-y-2">
                <div className="relative rounded-xl border border-slate-700 bg-slate-950 p-2 h-28 flex items-center justify-center overflow-hidden">
                  <img
                    src={effectivePreview}
                    alt={selectedElement.type}
                    style={{ opacity: opacityValue }}
                    className="max-w-full max-h-full object-contain transition-opacity"
                  />
                  {selectedElement.src && (
                    <button
                      type="button"
                      onClick={() => handleChange('src', '')}
                      title={
                        orgFallbackSrc
                          ? 'Clear custom upload & use Company Info default'
                          : 'Clear uploaded image'
                      }
                      className="absolute top-2 right-2 p-1 rounded-lg bg-red-600/80 hover:bg-red-600 text-white shadow"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => elemFileInputRef.current?.click()}
                    className="flex-1 py-1.5 px-2.5 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/30 text-indigo-300 font-medium flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{selectedElement.src ? 'Replace File' : 'Upload Custom'}</span>
                  </button>
                </div>

                {!selectedElement.src && orgFallbackSrc && (
                  <p className="text-[10px] text-emerald-400/90">
                    Auto-linked from Company Info profile. Uploading a file overrides it for this template.
                  </p>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => elemFileInputRef.current?.click()}
                className="w-full py-5 rounded-xl border-2 border-dashed border-slate-700 hover:border-indigo-500/50 bg-slate-800/40 hover:bg-slate-800/60 flex flex-col items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <Upload className="w-5 h-5 text-indigo-400" />
                <span className="font-medium text-slate-200">
                  {isLogo
                    ? 'Upload Company Logo (PNG)'
                    : isSig
                    ? 'Upload Signature Image (PNG)'
                    : 'Upload Photo / Graphic'}
                </span>
                <span className="text-[10px] text-slate-400">
                  Supports transparent PNG, JPG, WEBP
                </span>
              </button>
            )}

            {/* Transparency / Opacity Slider */}
            <div className="p-3 rounded-xl bg-slate-800/50 border border-slate-800 space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-slate-200">Opacity / Transparency</span>
                <span className="font-mono text-indigo-300">
                  {Math.round(opacityValue * 100)}% ({transparencyPct}% transparent)
                </span>
              </div>
              <input
                type="range"
                min="0"
                max="1"
                step="0.01"
                value={opacityValue}
                onChange={(e) => handleChange('opacity', Number(e.target.value))}
                className="w-full accent-indigo-500"
              />
              <div className="grid grid-cols-4 gap-1.5 pt-0.5">
                {[0.25, 0.5, 0.75, 1].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => handleChange('opacity', preset)}
                    className={`py-1 rounded-md text-[10px] font-mono border transition-colors ${
                      Math.abs(opacityValue - preset) < 0.02
                        ? 'bg-indigo-600 text-white border-indigo-400'
                        : 'bg-slate-900 text-slate-300 border-slate-700 hover:bg-slate-800'
                    }`}
                  >
                    {Math.round(preset * 100)}%
                  </button>
                ))}
              </div>
            </div>

            {!isSig && (
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">
                  Corner Radius ({selectedElement.borderRadius || 0}px)
                </label>
                <input
                  type="range"
                  min="0"
                  max="160"
                  value={selectedElement.borderRadius || 0}
                  onChange={(e) => handleChange('borderRadius', Number(e.target.value))}
                  className="w-full accent-indigo-500"
                />
              </div>
            )}
          </div>
        );
      })()}

      {/* Photo Frame Properties */}
      {selectedElement.type === 'photo' && (
        <div className="space-y-3 pt-2 border-t border-slate-800">
          <label className="block text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
            Photo Frame Styling
          </label>
          <div>
            <label className="block text-[10px] text-slate-400 mb-1">
              Opacity ({Math.round((selectedElement.opacity ?? 1) * 100)}%)
            </label>
            <input
              type="range"
              min="0"
              max="1"
              step="0.01"
              value={selectedElement.opacity ?? 1}
              onChange={(e) => handleChange('opacity', Number(e.target.value))}
              className="w-full accent-indigo-500"
            />
          </div>
          <div>
            <label className="block text-[10px] text-slate-400 mb-1">
              Corner Radius ({selectedElement.borderRadius || 0}px)
            </label>
            <input
              type="range"
              min="0"
              max="160"
              value={selectedElement.borderRadius || 0}
              onChange={(e) => handleChange('borderRadius', Number(e.target.value))}
              className="w-full accent-indigo-500"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[10px] text-slate-400">Border Width</label>
              <input
                type="number"
                value={selectedElement.borderWidth || 0}
                onChange={(e) => handleChange('borderWidth', Number(e.target.value))}
                className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1 text-slate-200"
              />
            </div>
            <div>
              <label className="block text-[10px] text-slate-400">Border Color</label>
              <input
                type="color"
                value={selectedElement.borderColor || '#cbd5e1'}
                onChange={(e) => handleChange('borderColor', e.target.value)}
                className="w-full h-7 rounded border border-slate-700 bg-slate-800 cursor-pointer"
              />
            </div>
          </div>
        </div>
      )}

      {/* Shape Properties */}
      {selectedElement.type === 'shape' && (
        <div className="space-y-3 pt-2 border-t border-slate-800">
          <label className="block text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
            Shape Styling
          </label>
          <div>
            <label className="block text-[10px] text-slate-400 mb-1">Fill Color</label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={selectedElement.fill || '#1e40af'}
                onChange={(e) => handleChange('fill', e.target.value)}
                className="w-8 h-7 rounded border border-slate-700 bg-slate-800 cursor-pointer"
              />
              <input
                type="text"
                value={selectedElement.fill || '#1e40af'}
                onChange={(e) => handleChange('fill', e.target.value)}
                className="flex-1 bg-slate-800 border border-slate-700 rounded px-2 py-1 text-slate-200 font-mono"
              />
            </div>
          </div>
          {selectedElement.shapeType === 'rect' && (
            <div>
              <label className="block text-[10px] text-slate-400">Corner Radius (px)</label>
              <input
                type="number"
                value={selectedElement.cornerRadius || 0}
                onChange={(e) => handleChange('cornerRadius', Number(e.target.value))}
                className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1 text-slate-200"
              />
            </div>
          )}
        </div>
      )}

      {/* Keyboard Controls Hint */}
      <div className="pt-3 border-t border-slate-800 text-[10px] text-slate-400 space-y-1">
        <p className="font-semibold text-slate-300 uppercase tracking-wider">Keyboard Shortcuts</p>
        <p>&bull; <span className="font-mono text-slate-200">Arrows</span>: Move 1px</p>
        <p>&bull; <span className="font-mono text-slate-200">Shift + Arrows</span>: Move 10px</p>
        <p>&bull; <span className="font-mono text-slate-200">Alt + Arrows</span>: Resize W/H</p>
        <p>&bull; <span className="font-mono text-slate-200">Del / Esc</span>: Remove / Deselect</p>
      </div>
    </div>
  );
}
