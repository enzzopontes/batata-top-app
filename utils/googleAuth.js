import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../supabaseConfig';
import { emitAuthUiChange } from './authSession';

WebBrowser.maybeCompleteAuthSession();

const SAVED_USER_KEY = '@batatatop:savedUser';

let GoogleSignin = null;
let statusCodes = {
  SIGN_IN_CANCELLED: 'SIGN_IN_CANCELLED',
  IN_PROGRESS: 'IN_PROGRESS',
  PLAY_SERVICES_NOT_AVAILABLE: 'PLAY_SERVICES_NOT_AVAILABLE',
  SIGN_IN_REQUIRED: 'SIGN_IN_REQUIRED',
};
let isNativeGoogleAvailable = false;

try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const gSignin = require('@react-native-google-signin/google-signin');
  if (gSignin && gSignin.GoogleSignin) {
    GoogleSignin = gSignin.GoogleSignin;
    statusCodes = { ...statusCodes, ...(gSignin.statusCodes || {}) };
    const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
    if (webClientId) {
      GoogleSignin.configure({ webClientId });
      isNativeGoogleAvailable = true;
    }
  }
} catch (nativeErr) {
  // TurboModule nativo não está presente no binário (Expo Go ou dev client sem o módulo nativo compilado)
  console.log('ℹ️ [GoogleAuth] RNGoogleSignin nativo não disponível no binário. Usando fallback Web OAuth.');
}

/**
 * Salva sessão de login e atualiza perfil/storage local
 */
async function finalizeLoginSession(session) {
  if (!session?.user) {
    throw new Error('Sessão não identificada após o login.');
  }

  emitAuthUiChange();

  const user = session.user;
  const name =
    user.user_metadata?.full_name ||
    user.user_metadata?.name ||
    user.email?.split('@')[0] ||
    'Cliente';
  const email = user.email || '';

  await AsyncStorage.setItem(
    SAVED_USER_KEY,
    JSON.stringify({
      name,
      email,
      provider: 'google',
    })
  );

  return { success: true, user: session.user };
}

/**
 * Login nativo com Google Sign-In e fallback para Web OAuth
 */
export async function signInWithNativeGoogle() {
  if (!isNativeGoogleAvailable || !GoogleSignin) {
    return signInWithSocial('google');
  }

  let idToken = null;
  try {
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const response = await GoogleSignin.signIn();
    if (response?.type === 'cancelled') {
      return { success: false, cancelled: true };
    }
    idToken = response?.data?.idToken || response?.idToken;

    if (!idToken) {
      throw new Error('Não foi possível obter o idToken do Google.');
    }
  } catch (error) {
    if (
      error?.code === statusCodes?.SIGN_IN_CANCELLED ||
      error?.code === '13' ||
      error?.message?.includes('cancelled')
    ) {
      return { success: false, cancelled: true };
    }
    console.warn('⚠️ [GoogleAuth] Erro no GoogleSignin nativo, tentando fallback Web OAuth:', error?.message || error);
    return signInWithSocial('google');
  }

  // Token obtido nativamente: autentica no Supabase sem abrir navegador
  try {
    const { data, error } = await supabase.auth.signInWithIdToken({
      provider: 'google',
      token: idToken,
    });

    if (error) {
      if (__DEV__) console.error('❌ [GoogleAuth] Erro signInWithIdToken do Supabase:', error);
      throw error;
    }

    return await finalizeLoginSession(data.session);
  } catch (err) {
    if (__DEV__) console.error('❌ [GoogleAuth] Erro ao autenticar no Supabase:', err);
    return {
      success: false,
      error: err.message || 'Falha ao autenticar conta Google no Supabase.',
    };
  }
}

/**
 * Extrai parâmetros retornados na URL após o redirecionamento OAuth.
 * Lida tanto com fragments (#access_token=...&refresh_token=...) quanto com query (?code=...).
 */
function extractParamsFromUrl(url) {
  const params = {};
  if (!url) return params;

  // 1. Fragment (#access_token=...&refresh_token=...)
  const hashIndex = url.indexOf('#');
  if (hashIndex !== -1) {
    const hash = url.substring(hashIndex + 1);
    const searchParams = new URLSearchParams(hash);
    for (const [key, value] of searchParams.entries()) {
      params[key] = value;
    }
  }

  // 2. Query string (?code=... ou ?error=...)
  const queryIndex = url.indexOf('?');
  if (queryIndex !== -1) {
    const end = hashIndex !== -1 ? hashIndex : undefined;
    const query = url.substring(queryIndex + 1, end);
    const searchParams = new URLSearchParams(query);
    for (const [key, value] of searchParams.entries()) {
      if (!params[key]) {
        params[key] = value;
      }
    }
  }

  return params;
}

/**
 * Executa o fluxo de login social via Browser OAuth (Google ou Facebook).
 * Respeita o padrão de soft-logout (seção 11 do CLAUDE.md) e persiste savedUser.
 */
export async function signInWithSocial(provider = 'google') {
  try {
    // No Expo Go: exp://.../--/auth/callback
    // No Dev Build/Produção: batatatop://auth/callback
    const redirectUrl = Linking.createURL('auth/callback', { scheme: 'batatatop' });

    const { data, error } = await supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: redirectUrl,
        skipBrowserRedirect: true,
      },
    });

    if (error) {
      if (__DEV__) console.error('❌ [GoogleAuth] Erro signInWithOAuth:', error);
      throw error;
    }
    if (!data?.url) throw new Error('Não foi possível obter a URL de autorização do Google.');

    const result = await WebBrowser.openAuthSessionAsync(data.url, redirectUrl);
    if (__DEV__) console.log('📥 [GoogleAuth] Retorno do WebBrowser:', result?.type);

    if (result.type !== 'success' || !result.url) {
      if (result.type === 'cancel' || result.type === 'dismiss') {
        return { success: false, cancelled: true };
      }
      return { success: false, error: 'Autenticação cancelada ou não concluída.' };
    }

    const params = extractParamsFromUrl(result.url);
    if (__DEV__) {
      console.log('🔑 [GoogleAuth] Parâmetros extraídos da URL:', {
        hasCode: !!params.code,
        hasAccessToken: !!params.access_token,
        error: params.error || params.error_description,
      });
    }

    if (params.error_description || params.error) {
      throw new Error(params.error_description || params.error || 'Erro na autenticação.');
    }

    if (params.access_token || params.refresh_token) {
      throw new Error('Fluxo OAuth implícito não permitido.');
    }

    if (!params.code) {
      throw new Error('Código de autorização OAuth ausente no retorno.');
    }

    const { data: codeData, error: codeError } = await supabase.auth.exchangeCodeForSession(params.code);
    if (codeError) throw codeError;
    const session = codeData.session;

    return await finalizeLoginSession(session);
  } catch (err) {
    if (__DEV__) console.error(`Erro em signInWithSocial (${provider}):`, err);
    return {
      success: false,
      error: err.message || `Falha ao autenticar com ${provider}. Tente novamente.`,
    };
  }
}

export const signInWithGoogle = () => {
  if (isNativeGoogleAvailable && GoogleSignin) {
    return signInWithNativeGoogle();
  }
  return signInWithSocial('google');
};
export const signInWithFacebook = () => signInWithSocial('facebook');

