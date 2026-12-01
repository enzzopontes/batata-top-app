import { supabase } from '../supabaseConfig';
import { getEffectiveSession } from './authSession';

const RAW_API_BASE_URL = (process.env.EXPO_PUBLIC_API_BASE_URL || 'https://batatatopiacanga.com.br').trim().replace(/\/+$/, '');
const API_BASE_URL =
  /^https:\/\//i.test(RAW_API_BASE_URL) || (__DEV__ && /^http:\/\/localhost(:\d+)?$/i.test(RAW_API_BASE_URL))
    ? RAW_API_BASE_URL
    : 'https://batatatopiacanga.com.br';

async function fetchWithTimeout(url, options = {}, timeoutMs = 12000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Dispara push notification para todos os admins registrados.
 * 1. Busca dados completos do pedido + itens no Supabase.
 * 2. Pede ao servidor (/api/notify-new-order, Bearer) o envio para admins e cliente.
 * Sem fallback no cliente (tokens/Expo Push só no servidor); falha não bloqueia o pedido.
 */
export async function notifyAdminNewOrder(orderId) {
  if (!orderId) return;

  try {
    // 1. Busca dados do pedido e itens
    let order = null;
    let items = [];

    const { data: orderData, error: orderErr } = await supabase
      .from('orders')
      .select(`
        id, order_number, status, customer_name, customer_phone,
        delivery_type, customer_address, customer_complement, customer_neighborhood,
        payment_method, total_amount, discount_amount, notes, created_at,
        order_items (
          id, product_name, quantity, product_price, adicionais
        )
      `)
      .eq('id', orderId)
      .maybeSingle();

    if (!orderErr && orderData) {
      order = orderData;
      items = orderData.order_items || [];
    } else {
      // Fallback: busca pedido simples e itens separados
      const { data: simpleOrder } = await supabase
        .from('orders')
        .select('*')
        .eq('id', orderId)
        .maybeSingle();

      if (simpleOrder) {
        order = simpleOrder;
        const { data: itemRows } = await supabase
          .from('order_items')
          .select('*')
          .eq('order_id', orderId);
        items = itemRows || [];
      }
    }

    if (!order) {
      console.warn('[notify] Pedido não encontrado para notificação:', orderId);
      return;
    }

    if (order.status === 'awaiting_payment') {
      console.log('[notify] Pedido aguardando pagamento, push ignorado:', orderId);
      return;
    }

    // 3. Disparo unificado via servidor (/api/notify-new-order). Sem fallback no cliente:
    // tokens de admin e Expo Push ficam só no servidor. Falha não bloqueia o pedido.
    try {
      const session = await getEffectiveSession();
      const token = session?.access_token;
      if (!token) {
        if (__DEV__) console.log('[notify] Sem sessão; push não disparado.');
        return;
      }
      const res = await fetchWithTimeout(`${API_BASE_URL}/api/notify-new-order`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ orderId }),
      });
      if (__DEV__) {
        const resJson = await res.json().catch(() => null);
        console.log('[notify] /api/notify-new-order status', res.status, resJson);
      }
    } catch (apiErr) {
      if (__DEV__) console.warn('[notify] Falha ao chamar /api/notify-new-order:', apiErr?.message);
    }
  } catch (globalErr) {
    console.error('[notify] Erro crítico ao notificar admin:', globalErr?.message || globalErr);
  }
}
