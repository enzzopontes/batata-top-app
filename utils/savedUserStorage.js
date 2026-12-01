import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

// Chave antiga (AsyncStorage, texto puro). '@' e ':' não são válidos no SecureStore.
export const LEGACY_SAVED_USER_KEY = '@batatatop:savedUser';
export const SAVED_USER_SECURE_KEY = 'batatatop.savedUser';

// Lê o savedUser (JSON string). Tolera valor antigo em AsyncStorage:
// migra para o SecureStore e remove o antigo.
export async function getSavedUserRaw() {
  try {
    const secure = await SecureStore.getItemAsync(SAVED_USER_SECURE_KEY);
    if (secure) return secure;
  } catch {}
  const legacy = await AsyncStorage.getItem(LEGACY_SAVED_USER_KEY);
  if (!legacy) return null;
  try {
    await SecureStore.setItemAsync(SAVED_USER_SECURE_KEY, legacy);
    await AsyncStorage.removeItem(LEGACY_SAVED_USER_KEY);
  } catch {}
  return legacy;
}

export async function setSavedUser(userData) {
  const json = typeof userData === 'string' ? userData : JSON.stringify(userData);
  await SecureStore.setItemAsync(SAVED_USER_SECURE_KEY, json);
  try {
    await AsyncStorage.removeItem(LEGACY_SAVED_USER_KEY);
  } catch {}
}

export async function removeSavedUser() {
  try {
    await SecureStore.deleteItemAsync(SAVED_USER_SECURE_KEY);
  } catch {}
  await AsyncStorage.removeItem(LEGACY_SAVED_USER_KEY);
}
