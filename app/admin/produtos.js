import ThreeDotsLoader from '../../components/ThreeDotsLoader';
import {
  View, Text, ScrollView, StyleSheet, Pressable,
  ActivityIndicator, Modal, TextInput,
  Image, Switch,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useState, useEffect, useCallback, useMemo } from 'react';
import { Feather } from '@expo/vector-icons';
import { COLORS } from '../../constants/theme';
import { useSafeAreaInsets, SafeAreaProvider } from 'react-native-safe-area-context';
import { supabase } from '../../supabaseConfig';
import * as Haptics from 'expo-haptics';
import { AdminListSkeleton } from '../../components/Skeleton';
import { ThemedAlertHost, showThemedAlert } from '../../components/ThemedAlert';
import SwipeableBottomSheetModal from '../../components/SwipeableBottomSheetModal';
import ProductImagePicker from '../../components/admin/ProductImagePicker';
import { resolveProductImage } from '../../utils/resolveProductImage';

function resolveImageUrl(image_url) {
  return resolveProductImage(image_url, null);
}

const TABS = [
  { key: 'batata', label: 'Batatas' },
  { key: 'macarrao', label: 'Macarrão' },
  { key: 'bebida', label: 'Bebidas' },
  { key: 'adicionais', label: 'Adicionais' },
];

const EMPTY_PRODUCT = { name: '', description: '', price: '', image_url: '', category: 'batata', available: true };
const EMPTY_ADICIONAL = { name: '', price: '', adicional_categoria: 'proteinas' };

export const ADIC_CATEGORIAS = [
  { key: 'proteinas', label: 'Proteínas extra' },
  { key: 'queijos', label: 'Queijos e recheios' },
  { key: 'molhos', label: 'Molhos e cremes' },
  { key: 'complementos', label: 'Complementos' },
];

export function getAdicionalCategory(a) {
  if (a.adicional_categoria) return a.adicional_categoria;
  const lower = (a.name || '').toLowerCase();
  if (
    lower.includes('bacon') ||
    lower.includes('frango') ||
    lower.includes('carne') ||
    lower.includes('alcatra') ||
    lower.includes('calabresa') ||
    lower.includes('costela') ||
    lower.includes('camarão')
  )
    return 'proteinas';
  if (
    lower.includes('catupiry') ||
    lower.includes('cheddar') ||
    lower.includes('mussarela') ||
    lower.includes('queijo') ||
    lower.includes('parmesão') ||
    lower.includes('provolone') ||
    lower.includes('gorgonzola')
  )
    return 'queijos';
  if (
    lower.includes('molho') ||
    lower.includes('maionese') ||
    lower.includes('barbecue') ||
    lower.includes('creme') ||
    lower.includes('alho') ||
    lower.includes('rosé')
  )
    return 'molhos';
  return 'complementos';
}

export default function AdminProdutos() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [activeTab, setActiveTab] = useState('batata');
  const [products, setProducts] = useState([]);
  const [adicionais, setAdicionais] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  // Modal produto
  const [prodModalVisible, setProdModalVisible] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [prodForm, setProdForm] = useState(EMPTY_PRODUCT);
  const [selectedAdicionais, setSelectedAdicionais] = useState([]);
  const [saving, setSaving] = useState(false);

  // Modal adicional
  const [adicModalVisible, setAdicModalVisible] = useState(false);
  const [editingAdic, setEditingAdic] = useState(null);
  const [adicForm, setAdicForm] = useState(EMPTY_ADICIONAL);

  // ─── Carregar dados ──────────────────────────────────────────────
  const loadProducts = useCallback(async () => {
    try {
      setLoading(true);

      const { data: prods, error: e1 } = await supabase
        .from('products')
        .select('*, product_adicionais(adicional_id, adicionais(*))')
        .order('name');
      if (e1) throw e1;

      const { data: adics, error: e2 } = await supabase
        .from('adicionais')
        .select('*')
        .order('name');
      if (e2) throw e2;

      setProducts(prods || []);
      setAdicionais(adics || []);
    } catch (e) {
      showThemedAlert('Erro', 'Não foi possível carregar os produtos.');
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  // ─── Produto: Abrir modal ────────────────────────────────────────
  const openProdModal = (product = null) => {
    if (product) {
      setEditingProduct(product);
      setProdForm({
        name: product.name || '',
        description: product.description || '',
        price: String(product.price || ''),
        image_url: product.image_url || '',
        category: product.category || 'batata',
        available: product.available !== false,
      });
      const adicsIds = (product.product_adicionais || []).map((pa) => pa.adicional_id);
      setSelectedAdicionais(adicsIds);
    } else {
      setEditingProduct(null);
      setProdForm({ ...EMPTY_PRODUCT, category: activeTab === 'adicionais' ? 'batata' : activeTab });
      setSelectedAdicionais([]);
    }
    setProdModalVisible(true);
  };

  // ─── Produto: Salvar ────────────────────────────────────────────
  const handleSaveProduct = async () => {
    const { name, description, price, image_url, category, available } = prodForm;
    if (!name.trim()) {
      showThemedAlert('Atenção', 'Informe o nome do produto.');
      return;
    }
    const priceNum = parseFloat(price.replace(',', '.'));
    if (isNaN(priceNum) || priceNum <= 0) {
      showThemedAlert('Atenção', 'Preço inválido.');
      return;
    }
    const trimmedImageUrl = image_url.trim();
    if (trimmedImageUrl) {
      const isAllowedImageUrl =
        !trimmedImageUrl.includes('..') &&
        (/^https:\/\//i.test(trimmedImageUrl) ||
          /^\/products\//i.test(trimmedImageUrl) ||
          /^\/api\/images\//i.test(trimmedImageUrl) ||
          (!trimmedImageUrl.includes(':') &&
            !trimmedImageUrl.startsWith('/') &&
            !trimmedImageUrl.includes('\\') &&
            !/[\r\n\t]/.test(trimmedImageUrl)));

      if (!isAllowedImageUrl) {
        showThemedAlert(
          'URL de imagem inválida',
          'Informe uma URL https://, um caminho /products/ ou /api/images/, ou um nome de arquivo válido.'
        );
        return;
      }
    }

    setSaving(true);
    try {
      let productId;
      if (editingProduct) {
        const { error } = await supabase
          .from('products')
          .update({
            name: name.trim(),
            description: description.trim(),
            price: priceNum,
            image_url: image_url.trim(),
            category,
            available,
          })
          .eq('id', editingProduct.id);
        if (error) throw error;
        productId = editingProduct.id;
      } else {
        const { data, error } = await supabase
          .from('products')
          .insert({
            name: name.trim(),
            description: description.trim(),
            price: priceNum,
            image_url: image_url.trim(),
            category,
            available: true,
          })
          .select()
          .single();
        if (error) throw error;
        if (!data?.id) throw new Error('Não foi possível obter o ID do produto criado.');
        productId = data.id;
      }

      const { error: deleteAdicErr } = await supabase
        .from('product_adicionais')
        .delete()
        .eq('product_id', productId);
      if (deleteAdicErr) {
        console.error('Erro ao atualizar adicionais do produto:', deleteAdicErr);
        const safeErr = new Error('Produto salvo, mas não foi possível atualizar os adicionais.');
        safeErr.isUserSafe = true;
        throw safeErr;
      }
      if (selectedAdicionais.length > 0) {
        const { error: insertAdicErr } = await supabase.from('product_adicionais').insert(
          selectedAdicionais.map((aid) => ({ product_id: productId, adicional_id: aid }))
        );
        if (insertAdicErr) {
          console.error('Erro ao vincular adicionais do produto:', insertAdicErr);
          const safeErr = new Error('Produto salvo, mas não foi possível vincular os adicionais.');
          safeErr.isUserSafe = true;
          throw safeErr;
        }
      }

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setProdModalVisible(false);
      await loadProducts();
    } catch (e) {
      console.error(e);
      showThemedAlert(
        'Erro',
        e?.isUserSafe ? e.message : 'Não foi possível salvar o produto. Tente novamente.'
      );
    } finally {
      setSaving(false);
    }
  };

  // ─── Produto: Deletar ───────────────────────────────────────────
  const handleDeleteProduct = (product) => {
    showThemedAlert('Deletar Produto', `Excluir "${product.name}" do cardápio?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Deletar',
        style: 'destructive',
        onPress: async () => {
          try {
            const { error: deleteAdicErr } = await supabase
              .from('product_adicionais')
              .delete()
              .eq('product_id', product.id);
            if (deleteAdicErr) throw deleteAdicErr;

            const { error } = await supabase.from('products').delete().eq('id', product.id);
            if (error) throw error;
            await loadProducts();
          } catch (e) {
            console.error(e);
            showThemedAlert('Erro', 'Não foi possível deletar o produto. Tente novamente.');
          }
        },
      },
    ]);
  };

  // ─── Produto: Fast Stock Pause Toggle ───────────────────────────
  const handleToggleAvailable = async (product) => {
    const nextStatus = !product.available;
    // Optimistic update
    setProducts((prev) => prev.map((p) => (p.id === product.id ? { ...p, available: nextStatus } : p)));
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    try {
      const { error } = await supabase
        .from('products')
        .update({ available: nextStatus })
        .eq('id', product.id);
      if (error) throw error;
    } catch (e) {
      console.error(e);
      showThemedAlert('Erro', 'Não foi possível alterar a disponibilidade. Tente novamente.');
      await loadProducts();
    }
  };

  // ─── Adicional: Abrir modal ──────────────────────────────────────
  const openAdicModal = (a = null) => {
    if (a) {
      setEditingAdic(a);
      setAdicForm({
        name: a.name,
        price: String(a.price),
        adicional_categoria: a.adicional_categoria || getAdicionalCategory(a),
      });
    } else {
      setEditingAdic(null);
      setAdicForm(EMPTY_ADICIONAL);
    }
    setAdicModalVisible(true);
  };

  // ─── Adicional: Salvar ───────────────────────────────────────────
  const handleSaveAdic = async () => {
    if (!adicForm.name.trim()) {
      showThemedAlert('Atenção', 'Informe o nome do adicional.');
      return;
    }
    const priceNum = parseFloat(adicForm.price.replace(',', '.'));
    if (isNaN(priceNum) || priceNum < 0) {
      showThemedAlert('Atenção', 'Preço inválido.');
      return;
    }
    setSaving(true);
    try {
      if (editingAdic) {
        const { error } = await supabase
          .from('adicionais')
          .update({
            name: adicForm.name.trim(),
            price: priceNum,
            adicional_categoria: adicForm.adicional_categoria,
          })
          .eq('id', editingAdic.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('adicionais').insert({
          name: adicForm.name.trim(),
          price: priceNum,
          adicional_categoria: adicForm.adicional_categoria,
        });
        if (error) throw error;
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setAdicModalVisible(false);
      await loadProducts();
    } catch (e) {
      console.error(e);
      showThemedAlert('Erro', 'Não foi possível salvar o adicional. Tente novamente.');
    } finally {
      setSaving(false);
    }
  };

  // ─── Adicional: Deletar ──────────────────────────────────────────
  const handleDeleteAdic = (a) => {
    showThemedAlert('Deletar Adicional', `Excluir "${a.name}"?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Deletar',
        style: 'destructive',
        onPress: async () => {
          try {
            const { error: deleteRelErr } = await supabase
              .from('product_adicionais')
              .delete()
              .eq('adicional_id', a.id);
            if (deleteRelErr) throw deleteRelErr;

            const { error: deleteAdicErr } = await supabase
              .from('adicionais')
              .delete()
              .eq('id', a.id);
            if (deleteAdicErr) throw deleteAdicErr;

            await loadProducts();
          } catch (e) {
            console.error(e);
            showThemedAlert('Erro', 'Não foi possível deletar o adicional. Tente novamente.');
          }
        },
      },
    ]);
  };

  const toggleAdic = (id) =>
    setSelectedAdicionais((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );

  const toggleAllCategory = (catKey) => {
    const catAdics = adicionais.filter((a) => getAdicionalCategory(a) === catKey);
    const catIds = catAdics.map((a) => a.id);
    const allSelected = catIds.every((id) => selectedAdicionais.includes(id));
    if (allSelected) {
      setSelectedAdicionais((prev) => prev.filter((id) => !catIds.includes(id)));
    } else {
      setSelectedAdicionais((prev) => Array.from(new Set([...prev, ...catIds])));
    }
  };

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      const matchCat = p.category === activeTab;
      if (!matchCat) return false;
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (p.name || '').toLowerCase().includes(q) || (p.description || '').toLowerCase().includes(q);
    });
  }, [products, activeTab, searchQuery]);

  const filteredAdicionais = useMemo(() => {
    if (!searchQuery.trim()) return adicionais;
    const q = searchQuery.toLowerCase();
    return adicionais.filter((a) => (a.name || '').toLowerCase().includes(q));
  }, [adicionais, searchQuery]);

  const counts = useMemo(() => {
    return {
      batata: products.filter((p) => p.category === 'batata').length,
      macarrao: products.filter((p) => p.category === 'macarrao').length,
      bebida: products.filter((p) => p.category === 'bebida').length,
      adicionais: adicionais.length,
    };
  }, [products, adicionais]);

  const usedImageUrls = useMemo(
    () =>
      products
        .filter((p) => p.image_url && p.image_url.trim() && p.id !== editingProduct?.id)
        .map((p) => p.image_url),
    [products, editingProduct]
  );

  return (
    <View style={[s.container, { paddingTop: insets.top }]}>
      {/* Header */}
      <View style={s.header}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/admin'))} style={({ pressed }) => [s.backBtn, pressed && s.iconBtnPressed]} accessibilityRole="button" accessibilityLabel="Voltar">
          <Feather name="arrow-left" size={22} color={COLORS.text} />
        </Pressable>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={s.headerTitle} numberOfLines={1}>Cardápio <Text style={s.headerSub}>· {products.length} itens</Text></Text>
        </View>
        <Pressable
          style={s.addBtn}
          onPress={() => (activeTab === 'adicionais' ? openAdicModal() : openProdModal())}
        >
          <Feather name="plus" size={16} color={COLORS.text} />
          <Text style={s.addBtnText}>{activeTab === 'adicionais' ? 'Adicional' : 'Produto'}</Text>
        </Pressable>
      </View>

      {/* Sticky iFood Category Pills Bar */}
      <View style={s.stickyPillBar}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={s.tabContent}
        >
          {TABS.map((tab) => {
            const isActive = activeTab === tab.key;
            const count = counts[tab.key] || 0;
            return (
              <Pressable
                key={tab.key}
                style={[s.tabPill, isActive && s.tabPillActive]}
                onPress={() => {
                  setActiveTab(tab.key);
                  Haptics.selectionAsync();
                }}
              >
                <Text style={[s.tabText, isActive && s.tabTextActive]}>{tab.label}</Text>
                <View style={[s.badgeCount, isActive && s.badgeCountActive]}>
                  <Text style={[s.badgeCountText, isActive && s.badgeCountTextActive]}>
                    {count}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Live Search Bar */}
        <View style={s.searchBarContainer}>
          <Feather name="search" size={16} color={COLORS.textSecondary} style={{ marginRight: 6 }} />
          <TextInput
            placeholder="Buscar item no cardápio..."
            value={searchQuery}
            onChangeText={setSearchQuery}
            style={s.searchInput}
            placeholderTextColor="#9CA3AF"
          />
          {!!searchQuery && (
            <Pressable onPress={() => setSearchQuery('')} hitSlop={12} accessibilityRole="button" accessibilityLabel="Limpar busca">
              <Feather name="x" size={16} color={COLORS.textSecondary} />
            </Pressable>
          )}
        </View>
      </View>

      {/* Lista */}
      {loading ? (
        <AdminListSkeleton count={5} />
      ) : (
        <ScrollView contentContainerStyle={s.listContent}>
          {activeTab === 'adicionais' ? (
            filteredAdicionais.length === 0 ? (
              <EmptyState icon="layers" text="Nenhum adicional cadastrado" />
            ) : (
              ADIC_CATEGORIAS.map((cat) => {
                const groupItems = filteredAdicionais.filter((a) => getAdicionalCategory(a) === cat.key);
                if (groupItems.length === 0) return null;
                return (
                  <View key={cat.key} style={s.adicSectionCard}>
                    <View style={s.adicSectionHeader}>
                      <Text style={s.adicSectionTitle}>{cat.label}</Text>
                      <Text style={s.adicSectionCount}>{groupItems.length} itens</Text>
                    </View>

                    {groupItems.map((a) => (
                      <View key={a.id} style={s.adicItemRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={s.adicName}>{a.name}</Text>
                          <Text style={s.adicPrice}>+ R$ {Number(a.price).toFixed(2).replace('.', ',')}</Text>
                        </View>
                        <View style={s.cardActionsRow}>
                          <Pressable style={({ pressed }) => [s.iconBtn, pressed && s.iconBtnPressed]} onPress={() => openAdicModal(a)} accessibilityRole="button" accessibilityLabel={`Editar ${a.name}`}>
                            <Feather name="edit-2" size={20} color={COLORS.text} />
                          </Pressable>
                          <Pressable
                            style={({ pressed }) => [s.iconBtn, pressed && s.iconBtnPressed]}
                            onPress={() => handleDeleteAdic(a)}
                            accessibilityRole="button"
                            accessibilityLabel={`Excluir ${a.name}`}
                          >
                            <Feather name="trash-2" size={20} color="#B91C1C" />
                          </Pressable>
                        </View>
                      </View>
                    ))}
                  </View>
                );
              })
            )
          ) : filteredProducts.length === 0 ? (
            <EmptyState icon="book-open" text="Nenhum produto nesta categoria" />
          ) : (
            filteredProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                onEdit={() => openProdModal(product)}
                onDelete={() => handleDeleteProduct(product)}
                onToggle={() => handleToggleAvailable(product)}
              />
            ))
          )}
        </ScrollView>
      )}

      {/* Modal Produto */}
      <SwipeableBottomSheetModal
        visible={prodModalVisible}
        onRequestClose={() => setProdModalVisible(false)}
        backdropColor="rgba(0,0,0,0.5)"
        contentStyle={[s.sheet, { height: '92%', maxHeight: '92%' }]}
        scrollable
      >
        <View style={s.modalContainer}>
          <View style={s.modalHeader}>
            <Text style={s.modalTitle}>{editingProduct ? 'Editar Produto' : 'Novo Produto'}</Text>
            <Pressable onPress={() => setProdModalVisible(false)} style={s.modalCloseBtn} accessibilityRole="button" accessibilityLabel="Fechar">
              <Feather name="x" size={20} color={COLORS.text} />
            </Pressable>
          </View>
            <ScrollView contentContainerStyle={s.modalBody} keyboardShouldPersistTaps="handled">
              <Field
                label="Nome *"
                placeholder="Ex: Batata Strogonoff"
                value={prodForm.name}
                onChangeText={(v) => setProdForm((f) => ({ ...f, name: v }))}
              />
              <Field
                label="Descrição"
                placeholder="Ingredientes e detalhes..."
                value={prodForm.description}
                onChangeText={(v) => setProdForm((f) => ({ ...f, description: v }))}
                multiline
              />
              <Field
                label="Preço (R$) *"
                placeholder="0,00"
                value={prodForm.price}
                onChangeText={(v) => setProdForm((f) => ({ ...f, price: v }))}
                keyboardType="decimal-pad"
              />
              <ProductImagePicker
                value={prodForm.image_url}
                onChange={(url) => setProdForm((p) => ({ ...p, image_url: url }))}
                usedUrls={usedImageUrls}
                visible={prodModalVisible}
              />
              <Field
                label="Ou cole a URL manualmente (opcional)"
                placeholder="/products/foto.jpg ou https://..."
                value={prodForm.image_url}
                onChangeText={(v) => setProdForm((f) => ({ ...f, image_url: v }))}
                compact
              />

              <Text style={s.fieldLabel}>Categoria *</Text>
              <View style={s.categoryRow}>
                {TABS.filter((t) => t.key !== 'adicionais').map((tab) => (
                  <Pressable
                    key={tab.key}
                    style={[
                      s.categoryBtn,
                      prodForm.category === tab.key && s.categoryBtnActive,
                    ]}
                    onPress={() => setProdForm((f) => ({ ...f, category: tab.key }))}
                  >
                    <Text
                      style={[
                        s.categoryBtnText,
                        prodForm.category === tab.key && s.categoryBtnTextActive,
                      ]}
                    >
                      {tab.label}
                    </Text>
                  </Pressable>
                ))}
              </View>

              {prodForm.category !== 'bebida' && adicionais.length > 0 && (
                <View style={{ marginTop: 10 }}>
                  <Text style={s.fieldLabel}>
                    Adicionais Permitidos ({selectedAdicionais.length})
                  </Text>
                  {ADIC_CATEGORIAS.map((cat) => {
                    const grupo = adicionais.filter((a) => getAdicionalCategory(a) === cat.key);
                    if (grupo.length === 0) return null;
                    const allSelected = grupo.every((a) => selectedAdicionais.includes(a.id));

                    return (
                      <View key={cat.key} style={s.adicGroupCard}>
                        <View style={s.adicGroupHeader}>
                          <Text style={s.adicGroupLabel}>{cat.label}</Text>
                          <Pressable onPress={() => toggleAllCategory(cat.key)} hitSlop={12}>
                            <Text style={s.adicSelectAllText}>
                              {allSelected ? 'Desmarcar todos' : 'Marcar todos'}
                            </Text>
                          </Pressable>
                        </View>
                        <View style={s.adicGrid}>
                          {grupo.map((a) => {
                            const isChecked = selectedAdicionais.includes(a.id);
                            return (
                              <Pressable
                                key={a.id}
                                style={[s.adicPill, isChecked && s.adicPillSelected]}
                                onPress={() => toggleAdic(a.id)}
                              >
                                <Feather
                                  name={isChecked ? 'check-square' : 'square'}
                                  size={16}
                                  color={isChecked ? COLORS.primaryText : COLORS.textMuted}
                                />
                                <Text
                                  style={[s.adicPillText, isChecked && s.adicPillTextSelected]}
                                  numberOfLines={1}
                                >
                                  {a.name}
                                </Text>
                              </Pressable>
                            );
                          })}
                        </View>
                      </View>
                    );
                  })}
                </View>
              )}

              <Pressable
                style={[s.saveBtn, saving && { opacity: 0.7 }]}
                onPress={handleSaveProduct}
                disabled={saving}
              >
                {saving ? (
                  <ThreeDotsLoader color={COLORS.text} dotSize={7} />
                ) : (
                  <Text style={s.saveBtnText}>
                    {editingProduct ? 'Salvar Alterações' : 'Criar Produto'}
                  </Text>
                )}
              </Pressable>
            </ScrollView>
            <ThemedAlertHost />
          </View>
      </SwipeableBottomSheetModal>

      {/* Modal Adicional */}
      <SwipeableBottomSheetModal
        visible={adicModalVisible}
        onRequestClose={() => setAdicModalVisible(false)}
        backdropColor="rgba(0,0,0,0.5)"
        contentStyle={[s.sheet, { height: '72%', maxHeight: '72%' }]}
      >
        <View style={s.modalContainer}>
          <View style={s.modalHeader}>
            <Text style={s.modalTitle}>{editingAdic ? 'Editar Adicional' : 'Novo Adicional'}</Text>
            <Pressable onPress={() => setAdicModalVisible(false)} style={s.modalCloseBtn} accessibilityRole="button" accessibilityLabel="Fechar">
              <Feather name="x" size={20} color={COLORS.text} />
            </Pressable>
          </View>
            <View style={s.modalBody}>
              <Field
                label="Nome *"
                placeholder="Ex: Bacon Crocante"
                value={adicForm.name}
                onChangeText={(v) => setAdicForm((f) => ({ ...f, name: v }))}
              />
              <Field
                label="Preço (R$) *"
                placeholder="0,00"
                value={adicForm.price}
                onChangeText={(v) => setAdicForm((f) => ({ ...f, price: v }))}
                keyboardType="decimal-pad"
              />

              <Text style={s.fieldLabel}>Categoria</Text>
              <View style={s.categoryRowWrap}>
                {ADIC_CATEGORIAS.map((cat) => (
                  <Pressable
                    key={cat.key}
                    style={[
                      s.categoryChip,
                      adicForm.adicional_categoria === cat.key && s.categoryChipActive,
                    ]}
                    onPress={() =>
                      setAdicForm((f) => ({
                        ...f,
                        adicional_categoria: cat.key,
                      }))
                    }
                  >
                    <Text
                      style={[
                        s.categoryChipText,
                        adicForm.adicional_categoria === cat.key && s.categoryChipTextActive,
                      ]}
                    >
                      {cat.label}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <Pressable
                style={[s.saveBtn, saving && { opacity: 0.7 }]}
                onPress={handleSaveAdic}
                disabled={saving}
              >
                {saving ? (
                  <ThreeDotsLoader color={COLORS.text} dotSize={7} />
                ) : (
                  <Text style={s.saveBtnText}>{editingAdic ? 'Salvar' : 'Criar Adicional'}</Text>
                )}
              </Pressable>
            </View>
            <ThemedAlertHost />
          </View>
      </SwipeableBottomSheetModal>
    </View>
  );
}

function ProductCard({ product, onEdit, onDelete, onToggle }) {
  const resolvedImage = resolveImageUrl(product.image_url);
  const isAvailable = product.available !== false;

  return (
    <View style={[s.prodCard, !isAvailable && s.prodCardPaused]}>
      {/* Thumbnail */}
      <View style={s.prodImageWrapper}>
        {resolvedImage ? (
          <Image
            source={{ uri: resolvedImage }}
            style={[s.prodImage, !isAvailable && { opacity: 0.5 }]}
          />
        ) : (
          <View style={[s.prodImage, s.prodImagePlaceholder]}>
            <Feather name="image" size={22} color={COLORS.textMuted} />
          </View>
        )}
        {!isAvailable && (
          <View style={s.pausedBadgeOverlay}>
            <Text style={s.pausedBadgeText}>Pausado</Text>
          </View>
        )}
      </View>

      {/* Info Column */}
      <View style={s.prodInfoCol}>
        <Text style={s.prodName} numberOfLines={1}>
          {product.name}
        </Text>
        {!!product.description && (
          <Text style={s.prodDesc} numberOfLines={1}>
            {product.description}
          </Text>
        )}
        <View style={s.priceRow}>
          <Text style={s.prodPrice}>
            R$ {Number(product.price).toFixed(2).replace('.', ',')}
          </Text>
          {product.product_adicionais && product.product_adicionais.length > 0 && (
            <View style={s.adicsCountPill}>
              <Text style={s.adicsCountText}>
                {product.product_adicionais.length} adics
              </Text>
            </View>
          )}
        </View>

        {/* Quick Pause & Actions */}
        <View style={s.bottomRow}>
          <View style={s.switchWrapper}>
            <Switch
              value={isAvailable}
              onValueChange={onToggle}
              trackColor={{ false: '#D1D5DB', true: '#15803D' }}
              thumbColor="#FFFFFF"
              style={{ transform: [{ scaleX: 0.8 }, { scaleY: 0.8 }] }}
            />
            <Text style={[s.switchLabel, { color: isAvailable ? '#15803D' : COLORS.textSecondary }]}>
              {isAvailable ? 'Disponível' : 'Pausado'}
            </Text>
          </View>

          <View style={s.cardActionsRow}>
            <Pressable style={({ pressed }) => [s.iconBtn, pressed && s.iconBtnPressed]} onPress={onEdit} accessibilityRole="button" accessibilityLabel={`Editar ${product.name}`}>
              <Feather name="edit-2" size={20} color={COLORS.text} />
            </Pressable>
            <Pressable style={({ pressed }) => [s.iconBtn, pressed && s.iconBtnPressed]} onPress={onDelete} accessibilityRole="button" accessibilityLabel={`Excluir ${product.name}`}>
              <Feather name="trash-2" size={20} color="#B91C1C" />
            </Pressable>
          </View>
        </View>
      </View>
    </View>
  );
}

function Field({ label, placeholder, value, onChangeText, multiline, keyboardType, compact }) {
  return (
    <View style={{ marginBottom: 10 }}>
      <Text style={[s.fieldLabel, compact && s.fieldLabelCompact]}>{label}</Text>
      <TextInput
        style={[
          s.input,
          compact && s.inputCompact,
          multiline && { height: 75, textAlignVertical: 'top' },
        ]}
        placeholder={placeholder}
        value={value}
        onChangeText={onChangeText}
        multiline={multiline}
        keyboardType={keyboardType || 'default'}
        placeholderTextColor="#9CA3AF"
        autoCapitalize={compact ? 'none' : undefined}
        autoCorrect={compact ? false : undefined}
      />
    </View>
  );
}

function EmptyState({ icon, text }) {
  return (
    <View style={s.empty}>
      <Feather name={icon} size={32} color={COLORS.textMuted} />
      <Text style={s.emptyText}>{text}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8F9FA' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F0F0F0',
    gap: 8,
  },
  backBtn: { width: 40, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 18, fontWeight: '800', color: '#1A1A1A' },
  headerSub: { fontSize: 13, fontWeight: '600', color: '#6B7280' },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    height: 40,
    borderRadius: 10,
    backgroundColor: COLORS.primary,
  },
  addBtnText: { color: COLORS.text, fontWeight: '800', fontSize: 13 },

  // Sticky Pills Bar
  stickyPillBar: {
    backgroundColor: '#FFF',
    borderBottomWidth: 1,
    borderBottomColor: '#F0F0F0',
    paddingVertical: 8,
    paddingHorizontal: 12,
    gap: 8,
  },
  tabContent: { gap: 6, flexDirection: 'row', paddingRight: 8 },
  tabPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    minHeight: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    backgroundColor: '#FFF',
  },
  tabPillActive: {
    backgroundColor: COLORS.warningBg,
    borderColor: COLORS.primary,
  },
  tabText: { fontSize: 12, fontWeight: '700', color: '#6B7280' },
  tabTextActive: { color: COLORS.primaryText },
  badgeCount: {
    backgroundColor: '#F3F4F6',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 10,
  },
  badgeCountActive: {
    backgroundColor: COLORS.primary,
  },
  badgeCountText: { fontSize: 11, fontWeight: '800', color: '#6B7280' },
  badgeCountTextActive: { color: COLORS.text },

  searchBarContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F3F4F6',
    borderRadius: 10,
    paddingHorizontal: 10,
    height: 40,
  },
  searchInput: { flex: 1, fontSize: 14, color: '#1A1A1A', paddingVertical: 0 },

  listContent: { padding: 12, gap: 8, paddingBottom: 24 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: 40 },
  empty: { alignItems: 'center', paddingVertical: 28, gap: 6 },
  emptyText: { fontSize: 13, color: COLORS.textSecondary, fontWeight: '600' },

  // Product Card (iFood style)
  prodCard: {
    backgroundColor: '#FFF',
    borderRadius: 12,
    padding: 10,
    flexDirection: 'row',
    gap: 10,
    borderWidth: 1,
    borderColor: '#ECE7E0',
  },
  prodCardPaused: {
    backgroundColor: '#FAFAFA',
    opacity: 0.85,
  },
  prodImageWrapper: { position: 'relative', width: 52, height: 52 },
  prodImage: { width: 52, height: 52, borderRadius: 8, backgroundColor: '#F3F4F6' },
  prodImagePlaceholder: { alignItems: 'center', justifyContent: 'center' },
  pausedBadgeOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    alignItems: 'center',
    backgroundColor: '#B91C1C',
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8,
    paddingVertical: 1,
  },
  pausedBadgeText: { color: '#FFF', fontSize: 11, fontWeight: '800' },

  prodInfoCol: { flex: 1, minWidth: 0, justifyContent: 'space-between' },
  prodName: { fontSize: 14, fontWeight: '800', color: '#1A1A1A' },
  prodDesc: { fontSize: 12, color: '#6B7280', marginTop: 1, lineHeight: 16 },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  prodPrice: { fontSize: 14, fontWeight: '900', color: '#1A1A1A' },
  adicsCountPill: {
    backgroundColor: COLORS.backgroundElevated,
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 6,
  },
  adicsCountText: { fontSize: 11, fontWeight: '700', color: COLORS.textSecondary },

  bottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  switchWrapper: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  switchLabel: { fontSize: 12, fontWeight: '700' },
  cardActionsRow: { flexDirection: 'row', gap: 4 },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtnPressed: { backgroundColor: COLORS.backgroundElevated },

  // Adicionais Sections
  adicSectionCard: {
    backgroundColor: '#FFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    overflow: 'hidden',
    marginBottom: 8,
  },
  adicSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F9FAFB',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F0F0F0',
  },
  adicSectionTitle: { fontSize: 13, fontWeight: '800', color: COLORS.text },
  adicSectionCount: { fontSize: 11, fontWeight: '600', color: COLORS.textSecondary },
  adicItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#F5F2ED',
  },
  adicName: { fontSize: 14, fontWeight: '700', color: '#1A1A1A' },
  adicPrice: { fontSize: 12, fontWeight: '800', color: COLORS.primaryText, marginTop: 1 },

  // Modals
  sheet: {
    backgroundColor: '#F8F9FA',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    overflow: 'hidden',
  },
  modalContainer: { flex: 1, backgroundColor: '#F8F9FA' },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#FFF',
    borderBottomWidth: 1,
    borderBottomColor: '#F0F0F0',
  },
  modalTitle: { fontSize: 18, fontWeight: '900', color: '#1A1A1A' },
  modalCloseBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F3F4F6', borderRadius: 10 },
  modalBody: { padding: 12, paddingBottom: 24 },

  fieldLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: '#374151',
    marginBottom: 6,
  },
  fieldLabelCompact: {
    fontSize: 11,
    fontWeight: '700',
    color: '#6B7280',
    textTransform: 'none',
    letterSpacing: 0,
  },
  input: {
    backgroundColor: '#FFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    color: '#1A1A1A',
    fontWeight: '600',
  },
  inputCompact: {
    paddingVertical: 8,
    fontSize: 12,
    fontWeight: '500',
    color: '#4B5563',
    backgroundColor: '#F9FAFB',
  },

  categoryRow: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  categoryBtn: {
    flex: 1,
    minHeight: 40,
    justifyContent: 'center',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    backgroundColor: '#FFF',
    alignItems: 'center',
  },
  categoryBtnActive: { backgroundColor: COLORS.warningBg, borderColor: COLORS.primary },
  categoryBtnText: { fontSize: 12, fontWeight: '700', color: '#6B7280' },
  categoryBtnTextActive: { color: COLORS.primaryText },

  categoryRowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 },
  categoryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    minHeight: 36,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    backgroundColor: '#FFF',
  },
  categoryChipText: { fontSize: 12, fontWeight: '600', color: '#4B5563' },
  categoryChipActive: { backgroundColor: COLORS.warningBg, borderColor: COLORS.primary },
  categoryChipTextActive: { color: COLORS.primaryText, fontWeight: '800' },

  // Adicionais selection groups inside product modal
  adicGroupCard: {
    backgroundColor: '#FFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    padding: 10,
    marginBottom: 8,
  },
  adicGroupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  adicGroupLabel: { fontSize: 12, fontWeight: '800', color: '#1A1A1A' },
  adicSelectAllText: { fontSize: 12, fontWeight: '700', color: COLORS.primaryText },
  adicGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  adicPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    minHeight: 36,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    backgroundColor: '#F9FAFB',
  },
  adicPillSelected: {
    backgroundColor: COLORS.warningBg,
    borderColor: COLORS.primary,
  },
  adicPillText: { fontSize: 12, fontWeight: '600', color: '#4B5563', maxWidth: 120 },
  adicPillTextSelected: { color: COLORS.primaryText, fontWeight: '700' },

  saveBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: 10,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
  },

  saveBtnText: { color: COLORS.text, fontWeight: '900', fontSize: 15 },
});