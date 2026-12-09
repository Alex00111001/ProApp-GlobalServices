import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { COLORS, LAYOUT, RADIUS, SHADOWS, SPACING } from '@/constants/theme';
import { useAuthStore } from '@/store/authStore';

export default function LoginScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const { login, loading, error } = useAuthStore();
  const submit = async () => {
    if (!email.trim() || password.length < 8) return;
    try { await login(email, password); router.replace('/(tabs)'); } catch { /* store exposes message */ }
  };
  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView style={styles.keyboard} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView style={styles.scroll} contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <View style={styles.brandIcon}><Ionicons name="briefcase-outline" size={25} color={COLORS.primary} /></View>
          <View style={styles.brandCopy}>
            <Text style={styles.brand}>Home Services</Text>
            <Text style={styles.brandAccent}>Para profesionales</Text>
          </View>
        </View>
        <View style={styles.form}>
          <Text style={styles.title}>Accede a tu cuenta</Text>
          <Text style={styles.subtitle}>Consulta tu agenda y gestiona tus solicitudes.</Text>
          <Text style={styles.label}>Correo electrónico</Text>
          <View style={styles.inputWrap}><Ionicons name="mail-outline" size={20} color={COLORS.muted} /><TextInput style={styles.input} value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" placeholder="profesional@correo.com" placeholderTextColor="#9CA3AF" /></View>
          <Text style={styles.label}>Contraseña</Text>
          <View style={styles.inputWrap}><Ionicons name="lock-closed-outline" size={20} color={COLORS.muted} /><TextInput style={styles.input} value={password} onChangeText={setPassword} secureTextEntry={!showPassword} placeholder="Mínimo 8 caracteres" placeholderTextColor={COLORS.subtle} /><Pressable style={styles.iconButton} onPress={() => setShowPassword(!showPassword)} accessibilityRole="button" accessibilityLabel={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}><Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={21} color={COLORS.muted} /></Pressable></View>
          {!!error && <View style={styles.errorBox}><Ionicons name="alert-circle-outline" size={18} color={COLORS.danger} /><Text style={styles.error}>{error}</Text></View>}
          <Pressable accessibilityRole="button" accessibilityState={{ busy: loading, disabled: loading || !email.trim() || password.length < 8 }} style={[styles.button, (loading || !email.trim() || password.length < 8) && styles.buttonDisabled]} onPress={submit} disabled={loading || !email.trim() || password.length < 8}>
            {loading ? <ActivityIndicator color={COLORS.white} /> : <><Text style={styles.buttonText}>Iniciar sesión</Text><Ionicons name="arrow-forward" size={20} color={COLORS.white} /></>}
          </Pressable>
        </View>
        <Pressable style={styles.registerLink} onPress={() => router.push('/auth/register' as any)}><Text style={styles.registerText}>Crear cuenta profesional</Text></Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background }, keyboard: { flex: 1 }, scroll: { flex: 1 }, container: { width: '100%', maxWidth: 560, alignSelf: 'center', flexGrow: 1, padding: LAYOUT.screenPadding, paddingVertical: SPACING.xl, justifyContent: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md, padding: SPACING.lg, marginBottom: SPACING.lg, borderRadius: RADIUS.xl, backgroundColor: COLORS.primarySoft },
  brandIcon: { width: 52, height: 52, borderRadius: 18, backgroundColor: COLORS.surface, alignItems: 'center', justifyContent: 'center' },
  brandCopy: { flex: 1 },
  brand: { fontSize: 22, fontWeight: '800', color: COLORS.ink },
  brandAccent: { color: COLORS.primary, fontWeight: '700', fontSize: 14 },
  title: { fontSize: 26, lineHeight: 32, fontWeight: '800', color: COLORS.text },
  subtitle: { color: COLORS.muted, fontSize: 15, lineHeight: 22, marginTop: SPACING.sm, marginBottom: SPACING.md },
  form: { backgroundColor: COLORS.surface, borderRadius: RADIUS.xl, padding: SPACING.xl, borderWidth: 1, borderColor: COLORS.border, ...SHADOWS.md },
  label: { color: COLORS.text, fontSize: 13, fontWeight: '700', marginBottom: SPACING.sm, marginTop: SPACING.sm },
  inputWrap: { minHeight: 54, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.borderStrong, paddingLeft: SPACING.md, flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.surfaceMuted }, input: { flex: 1, color: COLORS.text, fontSize: 15, marginLeft: SPACING.sm, paddingVertical: 0 }, iconButton: { width: LAYOUT.touchTarget, height: LAYOUT.touchTarget, alignItems: 'center', justifyContent: 'center' },
  errorBox: { flexDirection: 'row', backgroundColor: COLORS.dangerSoft, borderRadius: RADIUS.sm, padding: SPACING.md, marginTop: SPACING.md }, error: { color: COLORS.danger, flex: 1, marginLeft: SPACING.sm, fontSize: 13 },
  button: { minHeight: 54, borderRadius: RADIUS.full, backgroundColor: COLORS.primary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACING.sm, marginTop: SPACING.lg, ...SHADOWS.sm },
  buttonDisabled: { opacity: 0.5, elevation: 0, shadowOpacity: 0 },
  buttonText: { color: COLORS.white, fontSize: 16, fontWeight: '700' },
  registerLink: { minHeight: LAYOUT.touchTarget, alignItems: 'center', justifyContent: 'center', marginTop: SPACING.lg },
  registerText: { color: COLORS.primary, fontWeight: '700' },
});
