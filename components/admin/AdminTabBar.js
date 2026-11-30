import { useEffect, useState } from 'react';
import { View, Text, Pressable, StyleSheet, Keyboard, Platform, AppState } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS } from '../../constants/theme';
import { supabase } from '../../supabaseConfig';
import SwipeableBottomSheetModal from '../SwipeableBottomSheetModal';

// Abas fixas do painel admin (acesso em 1 toque de qualquer tela)
const TABS = [
  { key: 'home', label: 'Início', href: '/admin', icon: 'grid', iconOff: 'grid-outline' },
  { key: 'pedidos', label: 'Pedidos', href: '/admin/pedidos', icon: 'receipt', iconOff: 'receipt-outline' },
  { key: 'produtos', label: 'Cardápio', href: '/admin/produtos', icon: 'fast-food', iconOff: 'fast-food-outline' },
  { key: 'caixa', label: 'Caixa', href: '/admin/caixa', icon: 'cash', iconOff: 'cash-outline' },
];

// Demais páginas, abertas pelo botão "Mais"
export const ADMIN_MORE_PAGES = [
  { label: 'Cupons', desc: 'Códigos e descontos', href: '/admin/cupons', icon: 'pricetag', color: '#9333EA', bg: '#F3E8FF' },
  { label: 'Campanhas', desc: 'Push em massa', href: '/admin/campanhas', icon: 'megaphone', color: '#D97706', bg: '#FEF3C7' },
  { label: 'Fotos', desc: 'Banners e pratos', href: '/admin/imagens', icon: 'images', color: '#2563EB', bg: '#EFF6FF' },
  { label: 'Promoções', desc: 'Prato da semana', href: '/admin/promocoes', icon: 'flame', color: COLORS.secondary, bg: '#FFEDD5' },
  { label: 'Avaliações', desc: 'Notas e comentários', href: '/admin/feedbacks', icon: 'star', color: '#CA8A04', bg: '#FEF9C3' },
  { label: 'Equipe', desc: 'Acessos de admin', href: '/admin/administradores', icon: 'shield-checkmark', color: '#4F46E5', bg: '#EEF2FF' },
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
              <View style={[s.iconPill, active && s.iconPillActive]}>
                <Ionicons
                  name={active ? tab.icon : tab.iconOff}
                  size={21}
                  color={active ? COLORS.text : COLORS.textSecondary}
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
          <View style={[s.iconPill, moreActive && s.iconPillActive]}>
            <Ionicons
              name={moreActive ? 'apps' : 'apps-outline'}
              size={21}
              color={moreActive ? COLORS.text : COLORS.textSecondary}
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
          <View style={s.grid}>
            {ADMIN_MORE_PAGES.map((p) => {
              const active = isActive(pathname, p.href);
              return (
                <Pressable
                  key={p.href}
                  style={[s.gridItem, active && s.gridItemActive]}
                  onPress={() => {
                    setMoreOpen(false);
                    navigate(p.href);
                  }}
                >
                  <View style={[s.gridIcon, { backgroundColor: p.bg }]}>
                    <Ionicons name={p.icon} size={22} color={p.color} />
                  </View>
                  <Text style={s.gridLabel} numberOfLines={1}>{p.label}</Text>
                  <Text style={s.gridDesc} numberOfLines={1}>{p.desc}</Text>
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
    paddingTop: 6,
    paddingHorizontal: 4,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 2,
    minHeight: 52,
  },
  iconPill: {
    width: 56,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconPillActive: {
    backgroundColor: '#FCE8C3',
  },
  label: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  labelActive: {
    color: COLORS.text,
    fontWeight: '800',
  },
  badge: {
    position: 'absolute',
    top: -3,
    right: 6,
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
    fontSize: 10,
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
    fontWeight: '800',
    color: COLORS.text,
    marginBottom: 14,
    paddingLeft: 4,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  gridItem: {
    width: '30%',
    flexGrow: 1,
    backgroundColor: COLORS.backgroundLight,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  gridItemActive: {
    borderColor: COLORS.primary,
    backgroundColor: '#FEF8EC',
  },
  gridIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  gridLabel: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.text,
  },
  gridDesc: {
    fontSize: 10.5,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
});
