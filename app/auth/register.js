import ThreeDotsLoader from '../../components/ThreeDotsLoader';
import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  ScrollView,
  Image,
} from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { useReanimatedKeyboardAnimation } from 'react-native-keyboard-controller';
import { useRouter } from 'expo-router';
import { supabase } from '../../supabaseConfig';
import { Ionicons } from '@expo/vector-icons';
import { SHADOWS } from '../../constants/theme';
import { ThemedAlertHost, showThemedAlert } from '../../components/ThemedAlert';
import { signInWithGoogle } from '../../utils/googleAuth';

const SUPABASE_URL = (process.env.EXPO_PUBLIC_SUPABASE_URL || '').replace(/\/$/, '');
const LOGO_URL = SUPABASE_URL ? `${SUPABASE_URL}/storage/v1/object/public/logo/logo.png` : null;

const getSignUpErrorMessage = (error) => {
  const code = String(error?.code || '').toLowerCase();
  const message = String(error?.message || '').toLowerCase();

  if (
    code === 'user_already_exists' ||
    code === 'email_exists' ||
    message.includes('already registered') ||
    message.includes('already exists')
  ) {
    return 'Este e-mail já está cadastrado. Tente entrar na sua conta.';
  }

  if (
    code === 'email_address_invalid' ||
    message.includes('invalid email') ||
    message.includes('unable to validate email') ||
    (message.includes('email address') && message.includes('invalid'))
  ) {
    return 'O endereço de e-mail informado não é válido.';
  }

  if (
    code === 'weak_password' ||
    (message.includes('password') &&
      (message.includes('weak') || message.includes('short') || message.includes('least')))
  ) {
    return 'A senha escolhida é muito fraca. Use uma senha mais forte com pelo menos 8 caracteres.';
  }

  if (
    code === 'over_email_send_rate_limit' ||
    code === 'over_request_rate_limit' ||
    error?.status === 429 ||
    message.includes('rate limit') ||
    message.includes('too many requests') ||
    message.includes('for security purposes')
  ) {
    return 'Muitas tentativas em pouco tempo. Aguarde alguns instantes e tente novamente.';
  }

  if (
    error?.name === 'AuthRetryableFetchError' ||
    message.includes('network') ||
    message.includes('fetch') ||
    message.includes('timeout')
  ) {
    return 'Sem conexão com a internet. Verifique sua rede e tente novamente.';
  }

  return 'Não foi possível concluir o cadastro. Tente novamente em instantes.';
};

export default function RegisterScreen() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const { height: keyboardHeight } = useReanimatedKeyboardAnimation();
  const keyboardPaddingStyle = useAnimatedStyle(() => ({
    paddingBottom: Math.abs(keyboardHeight.value),
  }));

  const handleRegister = async () => {
    if (!name || !email || !password || !confirmPassword) {
      showThemedAlert('Erro', 'Por favor, preencha todos os campos.');
      return;
    }

    if (!acceptedTerms) {
      showThemedAlert('Termos e Privacidade', 'Você deve aceitar os Termos de Uso e a Política de Privacidade para criar sua conta.');
      return;
    }

    if (password !== confirmPassword) {
      showThemedAlert('Erro', 'As senhas não coincidem.');
      return;
    }

    if (password.length < 8) {
      showThemedAlert('Erro', 'A senha deve ter pelo menos 8 caracteres.');
      return;
    }

    setLoading(true);
    try {
      const { error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            full_name: name,
          },
        },
      });

      if (error) {
        console.error('[Register] Erro no signUp:', error);
        showThemedAlert('Erro no Cadastro', getSignUpErrorMessage(error));
        return;
      }

      showThemedAlert('Sucesso', 'Conta criada com sucesso! Verifique seu e-mail para confirmar o cadastro.', [
        { text: 'OK', onPress: () => router.replace({ pathname: '/auth/login', params: { email } }) }
      ]);
    } catch (err) {
      console.error('[Register] Exceção no signUp:', err);
      showThemedAlert('Erro no Cadastro', getSignUpErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setLoading(true);
    const result = await signInWithGoogle();
    setLoading(false);
    if (result.success) {
      router.replace('/');
    } else if (!result.cancelled) {
      showThemedAlert('Erro no login', result.error || 'Não foi possível conectar com o Google.');
    }
  };

  return (
    <View style={styles.container}>
      <Animated.View style={[{ flex: 1 }, keyboardPaddingStyle]}>
        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={24} color="#333" />
          </TouchableOpacity>

          <View style={styles.header}>
            {LOGO_URL ? (
              <Image
                source={{ uri: LOGO_URL }}
                style={styles.logo}
                resizeMode="contain"
              />
            ) : null}
            <Text style={styles.title}>Criar Conta</Text>
            <Text style={styles.subtitle}>Cadastre-se para começar a acumular pontos e receber ofertas exclusivas.</Text>
          </View>

          <View style={styles.form}>
            <Text style={styles.inputLabel}>Nome Completo</Text>
            <View style={styles.inputWrapper}>
              <Ionicons name="person-outline" size={20} color="#999" style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                placeholder="Como quer ser chamado?"
                value={name}
                onChangeText={setName}
              />
            </View>

            <Text style={styles.inputLabel}>E-mail</Text>
            <View style={styles.inputWrapper}>
              <Ionicons name="mail-outline" size={20} color="#999" style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                placeholder="seu@email.com"
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                keyboardType="email-address"
              />
            </View>

            <Text style={styles.inputLabel}>Senha</Text>
            <View style={styles.inputWrapper}>
              <Ionicons name="lock-closed-outline" size={20} color="#999" style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                placeholder="Mínimo 8 caracteres"
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPassword}
              />
              <TouchableOpacity onPress={() => setShowPassword(!showPassword)}>
                <Ionicons name={showPassword ? "eye-off-outline" : "eye-outline"} size={20} color="#999" />
              </TouchableOpacity>
            </View>

            <Text style={styles.inputLabel}>Confirmar Senha</Text>
            <View style={styles.inputWrapper}>
              <Ionicons name="shield-checkmark-outline" size={20} color="#999" style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                placeholder="Repita sua senha"
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                secureTextEntry={!showPassword}
              />
            </View>

            <TouchableOpacity
              style={styles.termsRow}
              onPress={() => setAcceptedTerms(!acceptedTerms)}
              activeOpacity={0.7}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: acceptedTerms }}
              accessibilityLabel="Aceitar os Termos de Uso e a Política de Privacidade"
            >
              <Ionicons
                name={acceptedTerms ? 'checkbox' : 'square-outline'}
                size={22}
                color={acceptedTerms ? '#FFB500' : '#999'}
                style={styles.termsCheckboxIcon}
              />
              <Text style={styles.termsText}>
                Li e aceito os{' '}
                <Text
                  style={styles.termsLink}
                  onPress={(e) => {
                    e?.stopPropagation?.();
                    router.push({
                      pathname: '/ajuda/artigo/termos-de-uso',
                      params: { headerTitle: 'TERMOS DE USO' },
                    });
                  }}
                >
                  Termos de Uso
                </Text>{' '}
                e a{' '}
                <Text
                  style={styles.termsLink}
                  onPress={(e) => {
                    e?.stopPropagation?.();
                    router.push({
                      pathname: '/ajuda/artigo/declaracao-de-privacidade',
                      params: { headerTitle: 'DECLARAÇÃO DE PRIVACIDADE' },
                    });
                  }}
                >
                  Política de Privacidade
                </Text>
                .
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.registerButton}
              onPress={handleRegister}
              disabled={loading}
            >
              {loading ? (
                <ThreeDotsLoader color="#FFFFFF" dotSize={7} />
              ) : (
                <Text style={styles.registerButtonText}>Criar minha conta</Text>
              )}
            </TouchableOpacity>

            <View style={styles.divider}>
              <View style={styles.line} />
              <Text style={styles.dividerText}>OU</Text>
              <View style={styles.line} />
            </View>

            <TouchableOpacity style={styles.googleButton} onPress={handleGoogleLogin}>
              <Ionicons name="logo-google" size={20} color="#333" style={{ marginRight: 10 }} />
              <Text style={styles.googleButtonText}>Cadastrar com Google</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.loginLink} onPress={() => router.push('/auth/login')}>
              <Text style={styles.loginLinkText}>Já tem uma conta? <Text style={{ color: '#EA1D2C', fontWeight: '800' }}>Faça Login</Text></Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </Animated.View>
      <ThemedAlertHost />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  scrollContent: {
    padding: 30,
    paddingTop: 60,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#f5f5f5',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 30,
  },
  header: {
    alignItems: 'center',
    marginBottom: 16,
  },
  logo: {
    width: 260,
    height: 310,
    marginBottom: -90,
  },
  title: {
    fontSize: 28,
    fontWeight: '900',
    color: '#1A1A1A',
    marginBottom: 10,
  },
  subtitle: {
    fontSize: 14,
    color: '#666',
    lineHeight: 22,
    textAlign: 'center',
    paddingHorizontal: 10,
  },
  form: {
    width: '100%',
  },
  inputLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: '#333',
    marginBottom: 8,
    marginLeft: 4,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8F9FA',
    borderRadius: 15,
    borderWidth: 1,
    borderColor: '#EEE',
    paddingHorizontal: 15,
    height: 55,
    marginBottom: 20,
  },
  inputIcon: {
    marginRight: 12,
  },
  input: {
    flex: 1,
    fontSize: 16,
    color: '#1A1A1A',
  },
  termsRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginTop: 4,
    marginBottom: 4,
    paddingVertical: 6,
  },
  termsCheckboxIcon: {
    marginRight: 10,
    marginTop: 1,
  },
  termsText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 20,
    color: '#666',
  },
  termsLink: {
    color: '#1A1A1A',
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
  registerButton: {
    backgroundColor: '#FFB500',
    height: 55,
    borderRadius: 15,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 16,
    ...SHADOWS.sm,
  },
  registerButtonText: {
    color: '#1A1A1A',
    fontSize: 16,
    fontWeight: '800',
  },
  divider: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 20,
  },
  line: {
    flex: 1,
    height: 1,
    backgroundColor: '#EEE',
  },
  dividerText: {
    marginHorizontal: 15,
    color: '#999',
    fontSize: 12,
    fontWeight: '700',
  },
  googleButton: {
    flexDirection: 'row',
    height: 55,
    borderRadius: 15,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#DDD',
    marginBottom: 15,
  },
  googleButtonText: {
    color: '#333',
    fontSize: 15,
    fontWeight: '700',
  },
  loginLink: {
    marginTop: 20,
    alignItems: 'center',
  },
  loginLinkText: {
    color: '#666',
    fontSize: 14,
    fontWeight: '600',
  },
});
