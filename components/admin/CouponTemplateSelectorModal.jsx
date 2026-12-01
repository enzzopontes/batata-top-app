import { View, Text, StyleSheet, Pressable, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import SwipeableBottomSheetModal from '../SwipeableBottomSheetModal';
import { ThemedAlertHost } from '../ThemedAlert';
import { COLORS, RADIUS, SPACING, SHADOWS } from '../../constants/theme';
import { COUPON_TEMPLATES } from '../../constants/couponTemplates';

// Templates guardam nomes Ionicons; o admin usa só Feather (outline, traço único).
const TEMPLATE_ICON_MAP = {
  sparkles: 'user-plus',
  gift: 'gift',
  star: 'star',
  heart: 'heart',
  bicycle: 'truck',
  flame: 'zap',
  people: 'users',
  moon: 'moon',
  sunny: 'sun',
};
const toFeatherIcon = (name) => TEMPLATE_ICON_MAP[name] || 'tag';

// Badge vem em caixa alta dos templates; exibe em sentence case (siglas preservadas).
const toSentenceCase = (label = '') =>
  label
    .toLowerCase()
    .replace(/\bvip\b/g, 'VIP')
    .replace(/^./, (c) => c.toUpperCase());

export default function CouponTemplateSelectorModal({
  visible,
  onClose,
  onSelectTemplate,
  onSelectScratch,
}) {
  const insets = useSafeAreaInsets();
  const handleSelect = (template) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onSelectTemplate(template);
  };

  const handleScratch = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onSelectScratch();
  };

  return (
    <SwipeableBottomSheetModal
      visible={visible}
      onRequestClose={onClose}
      backdropColor="rgba(0,0,0,0.5)"
      contentStyle={[s.sheet, { height: '88%', maxHeight: '88%' }]}
      scrollable
    >
      <View style={s.contentWrapper}>
        {/* Header */}
        <View style={s.header}>
          <View>
            <Text style={s.title}>Como quer criar o cupom?</Text>
            <Text style={s.subtitle}>Escolha uma ideia de sucesso ou configure do zero</Text>
          </View>
          <Pressable onPress={onClose} style={s.closeBtn}>
            <Feather name="x" size={20} color={COLORS.text} />
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
            {/* Opção Criar do Zero */}
            <Pressable style={s.scratchCard} onPress={handleScratch}>
              <View style={s.scratchIconBox}>
                <Feather name="edit-2" size={22} color={COLORS.text} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.scratchTitle}>Criar do Zero</Text>
                <Text style={s.scratchDesc}>Configurar valores, regras e códigos manualmente</Text>
              </View>
              <Feather name="chevron-right" size={18} color={COLORS.textMuted} />
            </Pressable>

            <View style={s.dividerRow}>
              <View style={s.dividerLine} />
              <Text style={s.dividerText}>Ou escolha um template guia</Text>
              <View style={s.dividerLine} />
            </View>

            {/* Templates Cards */}
            {COUPON_TEMPLATES.map((tmpl) => (
              <Pressable
                key={tmpl.id}
                style={s.templateCard}
                onPress={() => handleSelect(tmpl)}
              >
                <View style={s.templateHeader}>
                  <View style={s.iconBox}>
                    <Feather name={toFeatherIcon(tmpl.icon)} size={22} color={COLORS.text} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={s.tagRow}>
                      <Text style={s.templateTitle}>{tmpl.title}</Text>
                      {tmpl.badge ? (
                        <View style={s.badgeWrap}>
                          <Text style={s.badgeText}>{toSentenceCase(tmpl.badge)}</Text>
                        </View>
                      ) : null}
                    </View>
                    <Text style={s.templateSubtitle}>{tmpl.subtitle}</Text>
                  </View>
                </View>

                {/* Preset Chips */}
                <View style={s.presetPills}>
                  <View style={s.pill}>
                    <Feather name="tag" size={14} color={COLORS.textSecondary} />
                    <Text style={s.pillText}>
                      {tmpl.suggestedType === 'percentage'
                        ? `${tmpl.suggestedValue}% OFF`
                        : `R$ ${tmpl.suggestedValue} OFF`}
                    </Text>
                  </View>
                  <View style={s.pill}>
                    <Feather name="shopping-cart" size={14} color={COLORS.textSecondary} />
                    <Text style={s.pillText}>Mínimo R$ {tmpl.suggestedMinOrder}</Text>
                  </View>
                  <View style={s.pill}>
                    <Feather name="clock" size={14} color={COLORS.textSecondary} />
                    <Text style={s.pillText}>{tmpl.suggestedDaysValid} dias</Text>
                  </View>
                </View>

                {/* CTA / Quick Preview */}
                <View style={s.templateFooter}>
                  <Text style={s.codePreview}>Código sugerido: <Text style={s.codeBold}>{tmpl.suggestedCode}</Text></Text>
                  <View style={s.useBtn}>
                    <Text style={s.useBtnText}>Usar Ideia</Text>
                    <Feather name="arrow-right" size={14} color={COLORS.primaryText} />
                  </View>
                </View>
              </Pressable>
            ))}
          </ScrollView>
          <ThemedAlertHost />
        </View>
    </SwipeableBottomSheetModal>
  );
}

const s = StyleSheet.create({
  sheet: {
    backgroundColor: COLORS.background,
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    overflow: 'hidden',
  },
  contentWrapper: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: SPACING[4],
    paddingTop: SPACING[3],
    paddingBottom: SPACING[3],
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.text,
  },
  subtitle: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  closeBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.backgroundElevated,
    borderRadius: RADIUS.full,
  },
  content: {
    padding: SPACING[3],
    paddingBottom: SPACING[6],
    gap: SPACING[2],
  },
  scratchCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.backgroundLight,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.lg,
    padding: SPACING[3],
    gap: SPACING[3],
  },
  scratchIconBox: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scratchTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.text,
  },
  scratchDesc: {
    fontSize: 11,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING[2],
    marginVertical: SPACING[1],
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: COLORS.border,
  },
  dividerText: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.textSecondary,
  },
  templateCard: {
    backgroundColor: COLORS.backgroundCard,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.lg,
    padding: SPACING[3],
    gap: SPACING[2],
  },
  templateHeader: {
    flexDirection: 'row',
    gap: SPACING[3],
    alignItems: 'flex-start',
  },
  iconBox: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING[2],
  },
  templateTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.text,
    flex: 1,
  },
  templateSubtitle: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
    lineHeight: 16,
  },
  badgeWrap: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.backgroundElevated,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  presetPills: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.backgroundElevated,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.sm,
  },
  pillText: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  templateFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderLight,
  },
  codePreview: {
    fontSize: 11,
    color: COLORS.textMuted,
  },
  codeBold: {
    fontWeight: '800',
    color: COLORS.text,
  },
  useBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 40,
  },
  useBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.primaryText,
  },
});
