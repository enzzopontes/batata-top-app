import ThreeDotsLoader from '../../components/ThreeDotsLoader';
import {
  View, Text, ScrollView, StyleSheet, Pressable,
  ActivityIndicator, TextInput, RefreshControl,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useState, useEffect, useCallback, useMemo } from 'react';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../../supabaseConfig';
import { isAdminUser, checkIsAdmin } from '../../utils/isAdmin';
import { AdminListSkeleton } from '../../components/Skeleton';
import { showThemedAlert } from '../../components/ThemedAlert';
import { COLORS } from '../../constants/theme';

const OWNER_EMAILS = ['enzzobaraldo2008@gmail.com', 'maraysis9010@gmail.com'];

const ERROR_MESSAGES_ADD = {
  forbidden: 'Você não tem permissão para adicionar administradores.',
  invalid_email: 'E-mail inválido. Verifique o formato digitado.',
  not_found: 'Usuário não encontrado. O usuário precisa criar uma conta antes.',
  already_admin: 'Este usuário já é um administrador.',
};

const ERROR_MESSAGES_REMOVE = {
  forbidden: 'Você não tem permissão para remover administradores.',
  invalid_email: 'E-mail inválido.',
  not_admin: 'Este usuário não é um administrador.',
  owner_protected: 'O proprietário principal não pode ser removido.',
  self: 'Você não pode remover o seu próprio acesso.',
};

function getInitials(email) {
  if (!email) return 'AD';
  const prefix = email.split('@')[0].replace(/[._-]/g, ' ');
  const parts = prefix.trim().split(/\s+/);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return email.slice(0, 2).toUpperCase();
}

export default function AdminAdministradores() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [checkingAdmin, setCheckingAdmin] = useState(true);
  const [currentEmail, setCurrentEmail] = useState('');
  const [admins, setAdmins] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  const [newEmail, setNewEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [removingEmail, setRemovingEmail] = useState(null);

  useEffect(() => {
    let mounted = true;

    async function verify() {
      const { data: { session } } = await supabase.auth.getSession();
      const user = session?.user;

      if (user?.email) {
        setCurrentEmail(user.email.toLowerCase());
      }

      const isInstant = isAdminUser(user);
      let isDb = false;
      if (!isInstant && user) {
        isDb = await checkIsAdmin(user.id);
      }

      if (!isInstant && !isDb) {
        if (mounted) {
          showThemedAlert('Acesso Negado', 'Você não tem permissão para acessar esta área.');
          router.replace('/');
        }
        return;
      }

      if (mounted) {
        setCheckingAdmin(false);
        loadAdmins();
      }
    }

    verify();

    return () => {
      mounted = false;
    };
  }, []);

  const loadAdmins = useCallback(async () => {
    try {
      setLoading(true);
      setLoadError(false);
      const { data, error } = await supabase.rpc('admin_list_admins');

      if (error) {
        console.error('Erro ao listar administradores:', error);
        setAdmins([]);
        setLoadError(true);
      } else if (Array.isArray(data)) {
        setAdmins(data);
      } else {
        setAdmins([]);
      }
    } catch (err) {
      console.error('Erro ao buscar administradores:', err);
      setLoadError(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  const onRefresh = () => {
    setRefreshing(true);
    loadAdmins();
  };

  const handleAddAdmin = async () => {
    const emailTrimmed = newEmail.trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(emailTrimmed)) {
      showThemedAlert('Atenção', 'Digite um e-mail válido.');
      return;
    }

    setSubmitting(true);
    try {
      const { data, error } = await supabase.rpc('admin_add_admin', {
        p_email: emailTrimmed,
      });

      if (error) {
        console.error('Erro ao adicionar administrador:', error);
        const msg = ERROR_MESSAGES_ADD[error.message] || 'Erro ao adicionar administrador.';
        showThemedAlert('Erro', msg);
      } else if (data && !data.ok) {
        const code = data.error || 'unknown';
        const msg = ERROR_MESSAGES_ADD[code] || 'Não foi possível adicionar o administrador.';
        showThemedAlert('Atenção', msg);
      } else {
        showThemedAlert('Sucesso', `Administrador ${emailTrimmed} adicionado com sucesso!`);
        setNewEmail('');
        await loadAdmins();
      }
    } catch (err) {
      console.error('Erro ao adicionar admin:', err);
      showThemedAlert('Erro', 'Não foi possível completar a operação. Tente novamente mais tarde.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmRemove = (adm) => {
    const targetEmail = adm.email;
    showThemedAlert(
      'Revogar Acesso',
      `Tem certeza que deseja remover o acesso administrativo de ${targetEmail}?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Revogar',
          style: 'destructive',
          onPress: () => executeRemoveAdmin(targetEmail),
        },
      ]
    );
  };

  const executeRemoveAdmin = async (targetEmail) => {
    setRemovingEmail(targetEmail);
    try {
      const { data, error } = await supabase.rpc('admin_remove_admin', {
        p_email: targetEmail,
      });

      if (error) {
        console.error('Erro ao remover administrador:', error);
        const msg = ERROR_MESSAGES_REMOVE[error.message] || 'Erro ao remover administrador.';
        showThemedAlert('Erro', msg);
      } else if (data && !data.ok) {
        const code = data.error || 'unknown';
        const msg = ERROR_MESSAGES_REMOVE[code] || 'Não foi possível remover o administrador.';
        showThemedAlert('Atenção', msg);
      } else {
        showThemedAlert('Sucesso', `Administrador ${targetEmail} removido.`);
        await loadAdmins();
      }
    } catch (err) {
      console.error('Erro ao remover admin:', err);
      showThemedAlert('Erro', 'Não foi possível completar a remoção.');
    } finally {
      setRemovingEmail(null);
    }
  };

  const isCurrentUserOwner = Boolean(
    currentEmail &&
      (OWNER_EMAILS.includes(currentEmail) ||
        admins.some((adm) => adm.is_owner === true && adm.email?.toLowerCase() === currentEmail) ||
        (admins.length > 0 && admins[0]?.email?.toLowerCase() === currentEmail))
  );

  const filteredAdmins = useMemo(() => {
    if (!searchTerm.trim()) return admins;
    const term = searchTerm.toLowerCase().trim();
    return admins.filter(
      (adm) =>
        adm.email?.toLowerCase().includes(term) ||
        adm.user_id?.toLowerCase().includes(term)
    );
  }, [admins, searchTerm]);

  const ownersCount = useMemo(() => admins.filter((a) => a.is_owner || OWNER_EMAILS.includes(a.email?.toLowerCase())).length, [admins]);
  const teamCount = admins.length - ownersCount;

  if (checkingAdmin) {
    return <AdminListSkeleton count={3} />;
  }

  return (
    <View style={s.container}>
      {/* Header — padrão iFood Partner com paleta Batata Top */}
      <View style={[s.header, { paddingTop: insets.top + 6 }]}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/admin'))} style={({ pressed }) => [s.backBtn, pressed && s.iconBtnPressed]} hitSlop={10} accessibilityLabel="Voltar">
          <Feather name="arrow-left" size={22} color={COLORS.text} />
        </Pressable>
        <View style={s.headerTitleContainer}>
          <Text style={s.headerTitle} numberOfLines={1}>
            Acessos <Text style={s.headerSubtitle}>· {admins.length} membro(s)</Text>
          </Text>
        </View>
        <Pressable style={({ pressed }) => [s.headerRefreshBtn, pressed && s.iconBtnPressed]} onPress={loadAdmins} disabled={loading} hitSlop={6} accessibilityLabel="Atualizar lista">
          <Feather name="refresh-cw" size={20} color={COLORS.text} />
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={s.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#C1440E', '#E3A008']} />}
      >
        {/* Quick Stats Bar */}
        <View style={s.statsRow}>
          <View style={s.statCard}>
            <Text style={s.statLabel}>Total</Text>
            <Text style={s.statValue}>{admins.length}</Text>
          </View>
          <View style={s.statCard}>
            <Text style={s.statLabel}>Donos</Text>
            <Text style={s.statValue}>{ownersCount}</Text>
          </View>
          <View style={s.statCard}>
            <Text style={s.statLabel}>Admins</Text>
            <Text style={s.statValue}>{teamCount < 0 ? 0 : teamCount}</Text>
          </View>
        </View>

        {/* Card: Adicionar Administrador (Apenas Donos) */}
        {isCurrentUserOwner ? (
          <View style={s.sectionCard}>
            <Text style={s.sectionTitle}>Convidar administrador</Text>

            <View style={s.inviteRow}>
            <View style={s.inputContainer}>
              <Feather name="mail" size={16} color={COLORS.textMuted} style={s.inputIcon} />
              <TextInput
                style={s.input}
                value={newEmail}
                onChangeText={setNewEmail}
                placeholder="novo.administrador@email.com"
                placeholderTextColor="#9CA3AF"
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                editable={!submitting}
              />
            </View>

            <Pressable
              style={[s.addBtn, (submitting || !newEmail.trim()) && s.btnDisabled]}
              onPress={handleAddAdmin}
              disabled={submitting || !newEmail.trim()}
            >
              {submitting ? (
                <ThreeDotsLoader color="#FFFFFF" dotSize={7} />
              ) : (
                <>
                  <Feather name="key" size={16} color="#FFFFFF" />
                  <Text style={s.addBtnText}>Conceder</Text>
                </>
              )}
            </Pressable>
            </View>
          </View>
        ) : (
          <View style={[s.sectionCard, s.ownerWarningCard]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Feather name="lock" size={16} color={COLORS.textSecondary} />
              <Text style={s.ownerWarningText}>
                Só proprietários podem adicionar ou remover acessos.
              </Text>
            </View>
          </View>
        )}

        {/* Search & List Header */}
        <View style={s.listHeaderRow}>
          <Text style={s.listSectionTitle}>Membros com acesso</Text>
          <Pressable style={({ pressed }) => [s.refreshBtn, pressed && s.iconBtnPressed]} onPress={loadAdmins} disabled={loading}>
            <Feather name="refresh-cw" size={14} color={COLORS.text} />
            <Text style={s.refreshBtnText}>Atualizar</Text>
          </Pressable>
        </View>

        {/* Search Input */}
        <View style={s.searchContainer}>
          <Feather name="search" size={16} color={COLORS.textMuted} style={{ marginRight: 8 }} />
          <TextInput
            style={s.searchInput}
            value={searchTerm}
            onChangeText={setSearchTerm}
            placeholder="Filtrar por e-mail..."
            placeholderTextColor="#9CA3AF"
            autoCapitalize="none"
            autoCorrect={false}
          />
          {searchTerm.length > 0 && (
            <Pressable onPress={() => setSearchTerm('')} hitSlop={8} style={s.clearBtn} accessibilityLabel="Limpar busca">
              <Feather name="x" size={16} color={COLORS.textMuted} />
            </Pressable>
          )}
        </View>

        {/* Admin List */}
        {loading ? (
          <View style={s.emptyContainer}>
            <ThreeDotsLoader color="#C1440E" dotSize={6} />
            <Text style={s.emptySub}>Sincronizando administradores...</Text>
          </View>
        ) : loadError ? (
          <View style={s.emptyContainer}>
            <Feather name="alert-circle" size={28} color="#B91C1C" />
            <Text style={s.emptyTitle}>Erro ao carregar administradores</Text>
            <Text style={s.emptySub}>Verifique a conexão e tente novamente.</Text>
            <Pressable style={({ pressed }) => [s.refreshBtn, { marginTop: 8 }, pressed && s.iconBtnPressed]} onPress={loadAdmins}>
              <Feather name="refresh-cw" size={14} color={COLORS.text} />
              <Text style={s.refreshBtnText}>Tentar novamente</Text>
            </Pressable>
          </View>
        ) : filteredAdmins.length === 0 ? (
          <View style={s.emptyContainer}>
            <Feather name="users" size={28} color={COLORS.textMuted} />
            <Text style={s.emptyTitle}>
              {searchTerm ? 'Nenhum resultado para a busca' : 'Nenhum administrador encontrado'}
            </Text>
            <Text style={s.emptySub}>
              {searchTerm
                ? 'Verifique se digitou o e-mail corretamente.'
                : 'Lista vazia.'}
            </Text>
          </View>
        ) : (
          <View style={s.adminList}>
            {filteredAdmins.map((adm) => {
              const isSelf = currentEmail && adm.email?.toLowerCase() === currentEmail;
              const isOwner = adm.is_owner === true || OWNER_EMAILS.includes(adm.email?.toLowerCase());
              const isRemoving = removingEmail === adm.email;
              const initials = getInitials(adm.email);

              return (
                <View key={adm.user_id || adm.email} style={s.adminCard}>
                  <View style={s.adminInfoRow}>
                    {/* Avatar Initials Badge */}
                    <View style={[s.avatarBg, isOwner ? s.avatarOwner : s.avatarAdmin]}>
                      <Text style={[s.avatarInitials, isOwner ? s.avatarInitialsOwner : s.avatarInitialsAdmin]}>
                        {initials}
                      </Text>
                    </View>

                    <View style={s.adminTextCol}>
                      <View style={s.emailBadgeRow}>
                        <Text style={s.adminEmail} numberOfLines={1}>
                          {adm.email}
                        </Text>
                      </View>

                      {/* Status and Roles Badges */}
                      <View style={s.badgesRow}>
                        {isOwner ? (
                          <View style={s.ownerBadge}>
                            <Text style={s.ownerBadgeText}>Proprietário</Text>
                          </View>
                        ) : (
                          <View style={s.adminBadge}>
                            <Text style={s.adminBadgeText}>Administrador</Text>
                          </View>
                        )}

                        {isSelf && (
                          <View style={s.selfBadge}>
                            <Text style={s.selfBadgeText}>Você</Text>
                          </View>
                        )}

                        <View style={s.activeBadge}>
                          <View style={s.activeDot} />
                          <Text style={s.activeBadgeText}>Ativo</Text>
                        </View>

                        <Text style={s.permChipText} numberOfLines={1}>
                          {isOwner ? 'Acesso total' : 'Operação & Cardápio'}
                        </Text>
                      </View>
                    </View>

                    {/* Botão Revogar Acesso */}
                    {isCurrentUserOwner && !isOwner && !isSelf && (
                      <Pressable
                        style={({ pressed }) => [s.removeBtn, pressed && s.iconBtnPressed, isRemoving && s.btnDisabled]}
                        onPress={() => handleConfirmRemove(adm)}
                        disabled={isRemoving}
                        hitSlop={6}
                        accessibilityLabel="Revogar acesso"
                      >
                        {isRemoving ? (
                          <ThreeDotsLoader color="#B91C1C" dotSize={6} />
                        ) : (
                          <Feather name="trash-2" size={16} color="#B91C1C" />
                        )}
                      </Pressable>
                    )}
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8F9FA',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F8F9FA',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F0F0F0',
    gap: 8,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerRefreshBtn: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtnPressed: {
    backgroundColor: COLORS.backgroundElevated,
  },
  clearBtn: {
    width: 40,
    height: 40,
    marginRight: -10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    minWidth: 0,
  },
  headerIconBg: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#1A1A1A',
  },
  partnerBadge: {
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  partnerBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#92400E',
  },
  headerSubtitle: {
    fontSize: 13,
    fontWeight: '600',
    color: '#6B7280',
  },
  scrollContent: {
    padding: 12,
    paddingBottom: 24,
  },

  // Stats Counters Row
  statsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  statCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    alignItems: 'center',
  },
  statLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  statValue: {
    fontSize: 17,
    fontWeight: '800',
    color: '#1A1A1A',
    marginTop: 2,
  },

  // Section Card
  sectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#ECE7E0',
  },
  inviteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
  },
  sectionIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: '#FFEDD5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#1A1A1A',
  },
  sectionDesc: {
    fontSize: 11,
    color: '#6B7280',
    marginTop: 1,
  },
  ownerWarningCard: {
    paddingVertical: 10,
  },
  ownerWarningText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
    flex: 1,
    lineHeight: 16,
  },
  inputContainer: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 10,
    backgroundColor: '#FAFAFA',
    paddingHorizontal: 10,
  },
  inputIcon: {
    marginRight: 8,
  },
  input: {
    flex: 1,
    height: 40,
    fontSize: 14,
    color: '#1A1A1A',
  },
  addBtn: {
    height: 40,
    paddingHorizontal: 12,
    backgroundColor: '#C1440E',
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  btnDisabled: {
    opacity: 0.5,
  },
  addBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },

  // Search and List Headers
  listHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  listSectionTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#1A1A1A',
  },
  refreshBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 40,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: '#FFFFFF',
  },
  refreshBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.text,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    paddingHorizontal: 10,
    height: 40,
    marginBottom: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: '#1A1A1A',
  },

  // Admin Cards
  adminList: {
    gap: 6,
  },
  adminCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#ECE7E0',
  },
  adminInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  avatarBg: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarOwner: {
    backgroundColor: COLORS.backgroundElevated,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  avatarAdmin: {
    backgroundColor: COLORS.backgroundElevated,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  avatarInitials: {
    fontSize: 13,
    fontWeight: '900',
  },
  avatarInitialsOwner: {
    color: COLORS.primaryText,
  },
  avatarInitialsAdmin: {
    color: COLORS.textSecondary,
  },
  adminTextCol: {
    flex: 1,
    minWidth: 0,
  },
  emailBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  adminEmail: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1A1A1A',
  },
  badgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
    flexWrap: 'wrap',
  },
  ownerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.warningBg,
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: COLORS.warningBorder,
  },
  ownerBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.primaryText,
  },
  adminBadge: {
    backgroundColor: '#F3F4F6',
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  adminBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#4B5563',
  },
  selfBadge: {
    backgroundColor: '#F3F4F6',
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 6,
  },
  selfBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#4B5563',
  },
  activeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 2,
    paddingVertical: 1.5,
  },
  activeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#15803D',
  },
  activeBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#15803D',
  },
  permissionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 4,
  },
  permChip: {
    backgroundColor: '#F9FAFB',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
  },
  permChipText: {
    fontSize: 11,
    color: '#57534E',
    fontWeight: '500',
    flexShrink: 1,
  },
  removeBtn: {
    width: 40,
    height: 40,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyContainer: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingVertical: 20,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#ECE7E0',
    marginVertical: 4,
  },
  emptyTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#374151',
    marginTop: 6,
  },
  emptySub: {
    fontSize: 12,
    color: '#78716C',

    textAlign: 'center',
    marginTop: 3,
  },
});
