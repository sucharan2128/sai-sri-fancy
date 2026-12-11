import React, { useState } from 'react';
import { Calendar, CheckCircle2, ImagePlus, Loader2, MessageCircle, Upload } from 'lucide-react';
import { apiRequest, uploadImageFile } from '../lib/api';
import type { CustomOrder, User } from '../types';
import { ResilientImage } from './BrandMark';

interface CustomOrderPageProps {
  user: User | null;
}

const CUSTOM_CATEGORIES = [
  'Marriage Coconut Designs',
  'Bride Return Gifts',
  'Groom Return Gifts',
  'Vinayaka Chavithi Utti',
  'Custom Festive Decor',
];

export function CustomOrderPage({ user }: CustomOrderPageProps) {
  const [customerName, setCustomerName] = useState(user?.name || '');
  const [customerMobile, setCustomerMobile] = useState(user?.mobile || '');
  const [category, setCategory] = useState(CUSTOM_CATEGORIES[0]);
  const [quantity, setQuantity] = useState(10);
  const [requiredDate, setRequiredDate] = useState('');
  const [description, setDescription] = useState('');
  const [customizationDetails, setCustomizationDetails] = useState('');
  const [referenceImageUrl, setReferenceImageUrl] = useState<string | null>(null);

  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState<{
    inquiry: CustomOrder;
    whatsappUrl: string;
  } | null>(null);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setUploading(true);
    try {
      const url = await uploadImageFile(file);
      setReferenceImageUrl(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to upload reference image.');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await apiRequest<{
        inquiry: CustomOrder;
        whatsapp: { whatsappUrl: string };
      }>('/api/custom-orders', {
        method: 'POST',
        scope: user ? 'customer' : 'public',
        body: JSON.stringify({
          customerName,
          customerMobile,
          category,
          quantity,
          description,
          customizationDetails,
          requiredDate,
          referenceImageUrl,
        }),
      });
      setSubmitted({
        inquiry: res.inquiry,
        whatsappUrl: res.whatsapp.whatsappUrl,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit inquiry.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-8 items-start">
        <div className="lg:col-span-2 space-y-6">
          <div>
            <p className="text-xs font-semibold tracking-wider uppercase text-[#B45309]">
              Bespoke Craftsmanship
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#3B0764] mt-2 leading-tight">
              Customized Wedding &amp; Festive Orders
            </h1>
            <p className="text-sm text-[#4A3563] mt-3 leading-relaxed">
              Share your vision for bespoke marriage coconut designs, curated bride &amp; groom return
              gifts, or handcrafted Vinayaka Chavithi Utti canopies. Upload a reference picture and our
              artisans will craft it to your color palette and celebration date.
            </p>
          </div>

          <div className="rounded-2xl overflow-hidden border border-[#4C1D95]/10 bg-white">
            <div className="aspect-[4/3]">
              <ResilientImage
                src="/src/assets/images/cat_wedding_coconuts_1796996473464.jpg"
                alt="Custom Marriage Coconut and Return Gift Craftsmanship"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-4 bg-[#FAF6F0] text-xs text-[#4A3563] space-y-1">
              <p className="font-semibold text-[#3B0764]">Direct Artisan Coordination</p>
              <p>Every inquiry is immediately forwarded to +91 8790234274 for quote &amp; design review.</p>
            </div>
          </div>
        </div>

        <div className="lg:col-span-3 bg-white rounded-2xl border border-[#4C1D95]/15 shadow-sm p-6 sm:p-8">
          {submitted ? (
            <div className="space-y-5 py-4">
              <div className="flex items-start gap-3.5 bg-[#F5F0FF] p-5 rounded-xl border border-[#4C1D95]/15">
                <CheckCircle2 className="w-7 h-7 text-[#047857] shrink-0" />
                <div>
                  <h2 className="font-display text-xl font-bold text-[#3B0764]">
                    Customization Inquiry Received — {submitted.inquiry.inquiry_code}
                  </h2>
                  <p className="text-sm text-[#4A3563] mt-1">
                    Thank you, {submitted.inquiry.customer_name}. Our bespoke craft desk has recorded your
                    request for <strong>{submitted.inquiry.category}</strong> (Qty:{' '}
                    {submitted.inquiry.quantity}).
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-3">
                <a
                  href={submitted.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#047857] text-white text-sm font-semibold hover:bg-[#065F46] transition-colors"
                >
                  <MessageCircle className="w-4 h-4" />
                  Send Details &amp; Photos on WhatsApp (+91 8790234274)
                </a>
                <button
                  type="button"
                  onClick={() => {
                    setSubmitted(null);
                    setDescription('');
                    setCustomizationDetails('');
                    setReferenceImageUrl(null);
                  }}
                  className="px-5 py-3 rounded-xl border border-[#4C1D95]/20 text-sm font-semibold text-[#3B0764] hover:bg-[#F5F0FF]"
                >
                  Submit Another Request
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <h2 className="font-display text-2xl font-bold text-[#3B0764]">
                Request Custom Design Quote
              </h2>

              {error && (
                <p className="text-xs bg-[#FFE4E6] text-[#9F1239] px-3.5 py-2.5 rounded-lg font-medium">
                  {error}
                </p>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#4A3563] mb-1">Your Name *</label>
                  <input
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Full Name"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#4C1D95]/20 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#4A3563] mb-1">
                    WhatsApp / Mobile Number *
                  </label>
                  <input
                    required
                    value={customerMobile}
                    onChange={(e) => setCustomerMobile(e.target.value)}
                    placeholder="10-digit Indian mobile"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#4C1D95]/20 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#4A3563] mb-1">
                    Customization Category *
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#4C1D95]/20 text-sm bg-white"
                  >
                    {CUSTOM_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#4A3563] mb-1">Quantity *</label>
                  <input
                    required
                    type="number"
                    min={1}
                    value={quantity}
                    onChange={(e) => setQuantity(Math.max(1, Number(e.target.value)))}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#4C1D95]/20 text-sm font-mono tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#4A3563] mb-1">
                  Required Delivery Date *
                </label>
                <div className="relative">
                  <Calendar className="w-4 h-4 text-[#6B4E8A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    required
                    type="date"
                    value={requiredDate}
                    onChange={(e) => setRequiredDate(e.target.value)}
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-lg border border-[#4C1D95]/20 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#4A3563] mb-1">
                  Design Description *
                </label>
                <textarea
                  required
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe the item style, theme, or ceremony (e.g., Muhurtham coconut pair with bride & groom names)..."
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#4C1D95]/20 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#4A3563] mb-1">
                  Color Palette, Name Engraving &amp; Customization Details *
                </label>
                <textarea
                  required
                  rows={3}
                  value={customizationDetails}
                  onChange={(e) => setCustomizationDetails(e.target.value)}
                  placeholder="Preferred colors (e.g. Royal Purple, Baby Pink & Gold), ribbon style, gift pouch contents, or Utti size..."
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#4C1D95]/20 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#4A3563] mb-1.5">
                  Upload Reference Picture (Optional, PNG/JPG/WebP up to 3MB)
                </label>
                <div className="flex flex-wrap items-center gap-4">
                  <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-dashed border-[#4C1D95]/35 bg-[#FAF6F0] hover:bg-[#F5F0FF] cursor-pointer text-xs font-semibold text-[#3B0764] transition-colors">
                    {uploading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Upload className="w-4 h-4" />
                    )}
                    <span>{uploading ? 'Uploading...' : 'Choose Reference Photo'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleImageUpload}
                      className="hidden"
                    />
                  </label>
                  {referenceImageUrl ? (
                    <div className="flex items-center gap-3">
                      <img
                        src={referenceImageUrl}
                        alt="Uploaded reference"
                        className="w-14 h-14 rounded-lg object-cover border border-[#4C1D95]/15"
                      />
                      <button
                        type="button"
                        onClick={() => setReferenceImageUrl(null)}
                        className="text-xs text-[#9F1239] hover:underline"
                      >
                        Remove
                      </button>
                    </div>
                  ) : (
                    <span className="text-xs text-[#6B4E8A] inline-flex items-center gap-1">
                      <ImagePlus className="w-3.5 h-3.5" /> Share inspiration photos directly
                    </span>
                  )}
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting || uploading}
                className="w-full py-3 px-5 rounded-xl bg-gradient-to-r from-[#4C1D95] to-[#6D28D9] text-white text-sm font-semibold hover:from-[#3B0764] hover:to-[#5B21B6] shadow-md disabled:opacity-50 inline-flex items-center justify-center gap-2"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                Submit &amp; Send Inquiry to Store WhatsApp
              </button>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
