/**
 * Vercel Serverless: POST /api/notify-new-order
 *
 * Copie este arquivo para o projeto da Vercel em:
 *   api/notify-new-order.js
 *
 * Env vars necessarias no painel Vercel (Settings > Environment Variables):
 *   SUPABASE_URL=https://<project-ref>.supabase.co
 *   SUPABASE_SERVICE_ROLE_KEY=... (chave service_role do Supabase, NAO a anon)
 */

const crypto = require('crypto');
const { createClient } = require('@supabase/supabase-js');

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
const ADMIN_ORDERS_CHANNEL_ID = 'new-orders';
const DEFAULT_ALLOWED_ORIGINS = [
  'https://batatatop.vercel.app',
  'http://localhost:3000',
  'http://localhost:8081',
];

function getAllowedOrigins() {
  const envOrigins = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  return envOrigins.length ? envOrigins : DEFAULT_ALLOWED_ORIGINS;
}

function safeEqualSecret(provided, expected) {
  if (!provided || !expected) return false;
  const a = Buffer.from(String(provided), 'utf8');
  const b = Buffer.from(String(expected), 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function getSupabaseAdmin() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    throw new Error('SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY nao configuradas na Vercel');
  }

  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function buildNewOrderPushContent(order, items = []) {
  const orderLabel = order.order_number
    ? `#${order.order_number}`
    : `#${String(order.id).slice(-4).toUpperCase()}`;

  const itemLines = items.slice(0, 5).map((item) => {
    const name = item.product_name || item.name || 'Item';
    const qty = item.quantity || 1;
    const adicionais = (item.adicionais || [])
      .map((a) => (typeof a === 'string' ? a : a?.name))
      .filter(Boolean);
    const adicText = adicionais.length ? `\n   + ${adicionais.join(', ')}` : '';
    return `${qty}x ${name}${adicText}`;
  });

  const extra = items.length > 5 ? `\n+${items.length - 5} item(ns)` : '';
  const customer = order.customer_name || 'Cliente';

  const body = [
    customer,
    '────────────────',
    ...itemLines,
    extra,
    '────────────────',
    'Toque para gerenciar o pedido',
  ].filter(Boolean).join('\n');

  return {
    title: `Novo Pedido ${orderLabel}`,
    subtitle: customer,
    body,
    data: {
      orderId: order.id,
      screen: 'admin/pedidos',
      url: '/admin/pedidos',
    },
  };
}

async function supabaseFetch(path, options = {}) {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    throw new Error('SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY nao configuradas na Vercel');
  }

  const response = await fetch(`${url}/rest/v1/${path}`, {
    ...options,
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Supabase ${response.status}: ${text}`);
  }

  if (response.status === 204) return null;
  return response.json();
}

async function sendExpoPush(messages) {
  if (!messages.length) return { ok: true, sent: 0 };

  const response = await fetch(EXPO_PUSH_URL, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Accept-encoding': 'gzip, deflate',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(messages),
  });

  const result = await response.json();
  return { ok: response.ok, result };
}

module.exports = async function handler(req, res) {
  const origin = req.headers?.origin;
  const allowedOrigins = getAllowedOrigins();
  if (origin && allowedOrigins.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
  }
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Webhook-Secret');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  try {
    const supabase = getSupabaseAdmin();

    const authHeader = req.headers?.authorization || '';
    const bearerToken = authHeader.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : authHeader.trim();
    const token = bearerToken || req.headers?.['x-webhook-secret'] || '';

    const isWebhookAuthorized = safeEqualSecret(token, process.env.NOTIFY_WEBHOOK_SECRET);

    let authData = null;
    if (!isWebhookAuthorized) {
      if (!token) {
        return res.status(401).json({ error: 'Unauthorized' });
      }
      const { data: userRes, error: authErr } = await supabase.auth.getUser(token);
      if (authErr || !userRes?.user) {
        return res.status(401).json({ error: 'Unauthorized' });
      }
      authData = userRes;
    }

    const { orderId } = req.body || {};
    if (!orderId) {
      return res.status(400).json({ success: false, error: 'orderId obrigatorio' });
    }

    const orders = await supabaseFetch(
      `orders?id=eq.${encodeURIComponent(orderId)}&select=*,order_items(*)`,
    );

    const order = orders?.[0];
    if (!order) {
      return res.status(404).json({ success: false, error: 'Pedido nao encontrado' });
    }

    let isAdmin = isWebhookAuthorized;
    if (!isWebhookAuthorized) {
      if (order.user_id !== authData.user.id) {
        const { data: profile } = await supabase
          .from('profiles')
          .select('role')
          .eq('id', authData.user.id)
          .maybeSingle();

        if (profile?.role !== 'admin') {
          return res.status(403).json({ error: 'Forbidden' });
        }
        isAdmin = true;
      }
    }

    if (order.status === 'awaiting_payment') {
      return res.status(200).json({ success: false, skipped: 'awaiting_payment' });
    }

    const { data: claim, error: claimError } = await supabase.rpc('claim_admin_push', {
      p_order_id: order.id,
      p_user_id: isWebhookAuthorized ? null : authData.user.id,
      p_is_admin: isAdmin,
    });
    if (claimError) {
      console.error('[notify-new-order] claim_admin_push falhou:', claimError.message);
      if (claimError.code === '22P02') {
        return res.status(400).json({ success: false, error: 'orderId invalido' });
      }
      return res.status(500).json({ success: false, error: 'Erro interno' });
    }
    if (!claim?.claimed) {
      const reason = claim?.reason;
      if (reason === 'not_found') {
        return res.status(404).json({ success: false, error: 'Pedido nao encontrado' });
      }
      if (reason === 'forbidden') {
        return res.status(403).json({ error: 'Forbidden' });
      }
      if (reason === 'already_sent') {
        return res.status(200).json({ success: true, alreadySent: true });
      }
      if (reason === 'rate_limited') {
        return res.status(429).json({ success: false, skipped: true, error: 'Muitas notificacoes em pouco tempo' });
      }
      if (reason === 'invalid_status') {
        return res.status(409).json({ success: false, skipped: true, error: 'Pedido nao elegivel para notificacao' });
      }
      return res.status(500).json({ success: false, error: 'Erro interno' });
    }

    const releaseClaim = async () => {
      try {
        await supabase.rpc('release_admin_push', { p_order_id: order.id });
      } catch (releaseErr) {
        console.error('[notify-new-order] release_admin_push falhou:', releaseErr?.message || releaseErr);
      }
    };

    let adminMessages = [];
    let customerMessages = [];
    let adminPushResult;
    let customerPushResult;
    try {
      const tokens = await supabaseFetch(
        'admin_push_tokens?select=expo_push_token',
      );

      const uniqueAdminTokens = [...new Set((tokens || []).map((t) => t.expo_push_token).filter(Boolean))];
      const content = buildNewOrderPushContent(order, order.order_items || []);

      adminMessages = uniqueAdminTokens.map((to) => ({
        to,
        title: content.title,
        subtitle: content.subtitle,
        body: content.body,
        sound: 'new_order.mp3',
        priority: 'high',
        channelId: ADMIN_ORDERS_CHANNEL_ID,
        data: content.data,
        android: {
          channelId: ADMIN_ORDERS_CHANNEL_ID,
          priority: 'max',
          sound: 'new_order.mp3',
          color: '#FFB800',
        },
        ios: {
          sound: 'new_order.mp3',
          subtitle: content.subtitle,
        },
      }));

      // Notificação isolada do Cliente (curta, com previsão eta)
      const userTokensData = await supabaseFetch(
        `user_push_tokens?user_id=eq.${encodeURIComponent(order.user_id)}&select=expo_push_token`,
      ).catch(() => []);
      const uniqueUserTokens = [
        ...new Set(
          (userTokensData || [])
            .map((t) => t.expo_push_token)
            .filter(Boolean)
        ),
      ];

      const etaMin = order.metadata?.eta_minutes || 40;
      const etaMax = etaMin + 20;
      customerMessages = uniqueUserTokens.map((to) => ({
        to,
        title: 'Pedido confirmado',
        body: `Estamos preparando seu pedido. Previsão de entrega: ${etaMin} a ${etaMax} min`,
        sound: 'default',
        priority: 'high',
        data: {
          orderId: order.id,
          screen: 'pedidos',
          url: `/pedidos/${order.id}`,
        },
        android: {
          color: '#FFB800',
          priority: 'high',
        },
      }));

      [adminPushResult, customerPushResult] = await Promise.all([
        sendExpoPush(adminMessages),
        sendExpoPush(customerMessages),
      ]);
    } catch (pushErr) {
      await releaseClaim();
      throw pushErr;
    }

    const noMessagesSent = adminMessages.length === 0 && customerMessages.length === 0;
    if ((!adminPushResult.ok && !customerPushResult.ok) || noMessagesSent) {
      await releaseClaim();
    }

    return res.status(200).json({
      success: true,
      sent_admin: adminMessages.length,
      sent_customer: customerMessages.length,
      push_admin: adminPushResult,
      push_customer: customerPushResult,
    });
  } catch (e) {
    console.error('[notify-new-order] erro interno:', e?.message || e);
    return res.status(500).json({
      success: false,
      error: 'Erro interno',
    });
  }
};
