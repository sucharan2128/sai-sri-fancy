import type { CustomOrder, Order } from '../src/types/index.ts';

export const ADMIN_WHATSAPP_DISPLAY = '+91 8790234274';
export const ADMIN_WHATSAPP_DIGITS = process.env.WHATSAPP_ADMIN_NUMBER || '918790234274';

export interface WhatsAppDispatchResult {
  sentViaApi: boolean;
  mode: 'cloud_api' | 'click_to_chat_fallback';
  whatsappUrl: string;
  formattedMessage: string;
  apiError?: string;
}

export function buildWhatsAppLink(message: string): string {
  return `https://wa.me/${ADMIN_WHATSAPP_DIGITS}?text=${encodeURIComponent(message)}`;
}

export function formatOrderWhatsAppMessage(order: Order): string {
  const productSummary = order.items
    .map((item) => `${item.name} (x${item.quantity} @ ₹${item.price}) = ₹${item.lineTotal}`)
    .join('\n');
  const totalQty = order.items.reduce((sum, item) => sum + item.quantity, 0);
  const addr = order.delivery_address;
  const addressLine = [addr.line1, addr.line2, addr.city, addr.state, addr.pincode]
    .filter(Boolean)
    .join(', ');

  return [
    'NEW ORDER – SAI SRI FANCY',
    '',
    `Order ID: ${order.order_code}`,
    `Customer: ${order.customer_name}`,
    `Phone: ${order.customer_mobile}`,
    `Products:\n${productSummary}`,
    `Quantity: ${totalQty}`,
    `Total: ₹${order.total_amount}`,
    `Payment: ${order.payment_method === 'ONLINE' ? 'Online Payment' : 'Cash on Delivery'}`,
    `Payment Status: ${order.payment_status}`,
    `Status: ${order.order_status}`,
    `Delivery Address: ${addressLine}`,
    `Order Date & Time: ${new Date(order.created_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}`,
  ].join('\n');
}

export function formatCustomOrderWhatsAppMessage(inquiry: CustomOrder): string {
  return [
    'CUSTOMIZED ORDER INQUIRY – SAI SRI FANCY',
    '',
    `Inquiry ID: ${inquiry.inquiry_code}`,
    `Category: ${inquiry.category}`,
    `Customer: ${inquiry.customer_name}`,
    `Phone: ${inquiry.customer_mobile}`,
    `Quantity: ${inquiry.quantity}`,
    `Required Delivery Date: ${inquiry.required_date}`,
    `Description: ${inquiry.description}`,
    `Customization Details: ${inquiry.customization_details}`,
    inquiry.reference_image_url ? `Reference Photo: Uploaded (${inquiry.reference_image_url})` : 'Reference Photo: None',
  ].join('\n');
}

export async function dispatchAdminWhatsAppMessage(message: string): Promise<WhatsAppDispatchResult> {
  const whatsappUrl = buildWhatsAppLink(message);
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN?.trim();

  if (!phoneNumberId || !accessToken) {
    return {
      sentViaApi: false,
      mode: 'click_to_chat_fallback',
      whatsappUrl,
      formattedMessage: message,
    };
  }

  try {
    const response = await fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(phoneNumberId)}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: ADMIN_WHATSAPP_DIGITS,
        type: 'text',
        text: {
          preview_url: false,
          body: message,
        },
      }),
    });

    if (!response.ok) {
      const errBody = await response.text();
      return {
        sentViaApi: false,
        mode: 'click_to_chat_fallback',
        whatsappUrl,
        formattedMessage: message,
        apiError: `WhatsApp Cloud API returned ${response.status}: ${errBody.slice(0, 140)}`,
      };
    }

    return {
      sentViaApi: true,
      mode: 'cloud_api',
      whatsappUrl,
      formattedMessage: message,
    };
  } catch (err) {
    return {
      sentViaApi: false,
      mode: 'click_to_chat_fallback',
      whatsappUrl,
      formattedMessage: message,
      apiError: err instanceof Error ? err.message : 'Network error dispatching WhatsApp API notification',
    };
  }
}
