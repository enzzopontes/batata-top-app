import { useEffect, useState } from 'react';
import { View, Text, Pressable, StyleSheet, Keyboard, Platform, AppState } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS } from '../../constants/theme';
import { supabase } from '../../supabaseConfig';
import SwipeableBottomSheetModal from '../SwipeableBottomSheetModal';

// Sistema de ícones do admin: Feather (traço único 2px), tamanho fixo, cor neutra.
// Cor só para significado: âmbar escuro = ativo, terracota = pendente.
const ICON_SIZE = 22;

// Abas fixas do painel admin (acesso em 1 toque de qualquer tela)
const TABS = [
  { key: 'home', label: 'Início', href: '/admin', icon: 'home' },
  { key: 'pedidos', label: 'Pedidos', href: '/admin/pedidos', icon: 'clipboard' },
  { key: 'produtos', label: 'Cardápio', href: '/admin/produtos', icon: 'book-open' },
  { key: 'caixa', label: 'Caixa', href: '/admin/caixa', icon: 'dollar-sign' },
];

// Demais páginas, abertas pelo botão "Mais" (ícones Feather, sem cor própria)
export const ADMIN_MORE_PAGES = [
  { label: 'Cupons', desc: 'Códigos e descontos', href: '/admin/cupons', icon: 'tag' },
  { label: 'Campanhas', desc: 'Push em massa', href: '/admin/campanhas', icon: 'send' },
  { label: 'Fotos', desc: 'Banners e pratos', href: '/admin/imagens', icon: 'image' },
  { label: 'Promoções', desc: 'Prato da semana', href: '/admin/promocoes', icon: 'percent' },
  { label: 'Avaliações', desc: 'Notas e comentários', href: '/admin/feedbacks', icon: 'star' },
  { label: 'Equipe', desc: 'Acessos de admin', href: '/admin/administradores', icon: 'users' },
];

function isActive(pathname, href) {
  if (href === '/admin') return pathname === '/admin' || pathname === '/admin/index';
  return pathname === href || pathname.startsWith(href + '/');
}

// Navega mantendo a pilha rasa: Início -> página (push); página -> página (replace)
export function useAdminNavigate() {
  const router = useRouter();
  const pathname = usePathname();
  return (href) => {
    if (isActive(pathname, href)) return;
    const onHome = isActive(pathname, '/admin');
    if (href === '/admin') {
      if (router.canDismiss?.()) router.dismissTo('/admin');
      else router.replace('/admin');
      return;
    }
    if (onHome) router.push(href);
    else router.replace(href);
  };
}

function usePendingOrdersCount() {
  const [count, setCount] = useState(0);
  useEffect(() => {
    let mounted = true;
    const load = async () => {
      try {
        const { count: c } = await supabase
          .from('orders')
          .select('id', { count: 'exact', head: true })
          .eq('status', 'pending');
        if (mounted) setCount(c || 0);
      } catch {
        // silencioso
      }
    };
    load();
    let interval = setInterval(load, 20000);
    const appStateSub = AppState.addEventListener('change', (state) => {
      clearInterval(interval);
      if (state === 'active') {
        load();
        interval = setInterval(load, 20000);
      }
    });
    const channel = supabase
      .channel('admin-tabbar-pending')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, load)
      .subscribe();
    return () => {
      mounted = false;
      clearInterval(interval);
      appStateSub.remove();
      supabase.removeChannel(channel);
    };
  }, []);
  return count;
}

export default function AdminTabBar() {
  const pathname = usePathname();
  const navigate = useAdminNavigate();
  const insets = useSafeAreaInsets();
  const pending = usePendingOrdersCount();
  const [moreOpen, setMoreOpen] = useState(false);
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  useEffect(() => {
    const showEvt = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvt = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const a = Keyboard.addListener(showEvt, () => setKeyboardOpen(true));
    const b = Keyboard.addListener(hideEvt, () => setKeyboardOpen(false));
    return () => {
      a.remove();
      b.remove();
    };
  }, []);

  const moreActive = ADMIN_MORE_PAGES.some((p) => isActive(pathname, p.href));

  if (keyboardOpen) return null;

  return (
    <>
      <View style={[s.bar, { paddingBottom: Math.max(insets.bottom, 8) }]}>
        {TABS.map((tab) => {
          const active = isActive(pathname, tab.href);
          return (
            <Pressable
              key={tab.key}
              style={s.tab}
              onPress={() => navigate(tab.href)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              accessibilityLabel={tab.label}
            >
              <View style={[s.indicator, active && s.indicatorActive]} />
              <View style={s.iconWrap}>
                <Feather
                  name={tab.icon}
                  size={ICON_SIZE}
                  color={active ? COLORS.primaryText : COLORS.textSecondary}
                />
                {tab.key === 'pedidos' && pending > 0 && (
                  <View style={s.badge}>
                    <Text style={s.badgeText}>{pending > 99 ? '99+' : pending}</Text>
                  </View>
                )}
              </View>
              <Text style={[s.label, active && s.labelActive]}>{tab.label}</Text>
            </Pressable>
          );
        })}

        <Pressable
          style={s.tab}
          onPress={() => setMoreOpen(true)}
          accessibilityRole="tab"
          accessibilityState={{ selected: moreActive }}
          accessibilityLabel="Mais páginas"
        >
          <View style={[s.indicator, moreActive && s.indicatorActive]} />
          <View style={s.iconWrap}>
            <Feather
              name="menu"
              size={ICON_SIZE}
              color={moreActive ? COLORS.primaryText : COLORS.textSecondary}
            />
          </View>
          <Text style={[s.label, moreActive && s.labelActive]}>Mais</Text>
        </Pressable>
      </View>

      <SwipeableBottomSheetModal
        visible={moreOpen}
        onRequestClose={() => setMoreOpen(false)}
        backdropColor="rgba(0,0,0,0.5)"
        contentStyle={s.sheet}
      >
        <View style={s.sheetBody}>
          <Text style={s.sheetTitle}>Mais páginas</Text>
          <View style={s.list}>
            {ADMIN_MORE_PAGES.map((p, i) => {
              const active = isActive(pathname, p.href);
              return (
                <Pressable
                  key={p.href}
                  style={({ pressed }) => [
                    s.row,
                    i > 0 && s.rowDivider,
                    active && s.rowActive,
                    pressed && s.rowPressed,
                  ]}
                  onPress={() => {
                    setMoreOpen(false);
                    navigate(p.href);
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={`${p.label}: ${p.desc}`}
                >
                  <Feather
                    name={p.icon}
                    size={20}
                    color={active ? COLORS.primaryText : COLORS.text}
                  />
                  <View style={s.rowText}>
                    <Text style={[s.rowLabel, active && s.rowLabelActive]} numberOfLines={1}>{p.label}</Text>
                    <Text style={s.rowDesc} numberOfLines={1}>{p.desc}</Text>
                  </View>
                  <Feather name="chevron-right" size={18} color={COLORS.textMuted} />
                </Pressable>
              );
            })}
          </View>
        </View>
      </SwipeableBottomSheetModal>
    </>
  );
}

const s = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    backgroundColor: COLORS.white,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingHorizontal: 4,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-start',
    minHeight: 56,
  },
  // Traço âmbar no topo da aba ativa (sem pílula colorida)
  indicator: {
    width: 28,
    height: 3,
    borderBottomLeftRadius: 3,
    borderBottomRightRadius: 3,
    backgroundColor: 'transparent',
    marginBottom: 6,
  },
  indicatorActive: {
    backgroundColor: COLORS.primary,
  },
  iconWrap: {
    width: 40,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  labelActive: {
    color: COLORS.primaryText,
    fontWeight: '700',
  },
  badge: {
    position: 'absolute',
    top: -5,
    right: -2,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: COLORS.secondary,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: COLORS.white,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.white,
  },
  sheet: {
    backgroundColor: COLORS.white,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    overflow: 'hidden',
  },
  sheetBody: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 12,
  },
  sheetTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: 8,
    paddingLeft: 4,
  },
  // Lista sóbria: ícone neutro + rótulo + descrição + chevron
  list: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 56,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: COLORS.white,
  },
  rowDivider: {
    borderTopWidth: 1,
    borderTopColor: COLORS.borderLight,
  },
  rowActive: {
    backgroundColor: COLORS.warningBg,
  },
  rowPressed: {
    backgroundColor: COLORS.backgroundElevated,
  },
  rowText: {
    flex: 1,
  },
  rowLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.text,
  },
  rowLabelActive: {
    color: COLORS.primaryText,
    fontWeight: '700',
  },
  rowDesc: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
});
