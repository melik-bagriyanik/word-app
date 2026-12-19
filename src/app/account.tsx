import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, TextInput, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Cloud, CloudOff, Mail, X } from '@/components/ui/Icon';
import { Pressable } from '@/components/ui/Pressable';
import { Screen } from '@/components/ui/Screen';
import { Text } from '@/components/ui/Text';
import { showToast } from '@/components/ui/Toast';
import { track } from '@/lib/analytics';
import {
  accountKind,
  AuthFlowError,
  EMAIL_PATTERN,
  type EmailFlow,
  sendEmailCode,
  useAuth,
  verifyEmailCode,
} from '@/services/auth';
import { isBackendConfigured } from '@/services/supabase';
import { lastSyncedAt, syncNow } from '@/sync/engine';
import { family } from '@/theme/fonts';
import { radius, spacing } from '@/theme/tokens';
import { typography } from '@/theme/typography';
import { useTheme } from '@/theme/useTheme';

const RESEND_SECONDS = 60;

/**
 * "İlerlemeni kaydet" (plan §8): an email and a 6-digit code. The anonymous
 * user this device has used so far becomes a permanent one, so every row
 * stays where it is; if the email already has an account, this device signs
 * in to it and the sync merges the two.
 */
export default function AccountScreen() {
  const { c } = useTheme();
  const auth = useAuth();
  const kind = accountKind(auth.session);

  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [flow, setFlow] = useState<EmailFlow | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) {
      return;
    }
    const timer = setTimeout(() => setCooldown(cooldown - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  async function send() {
    setBusy(true);
    setError(null);
    try {
      const next = await sendEmailCode(email);
      setFlow(next);
      setCode('');
      setCooldown(RESEND_SECONDS);
    } catch (e) {
      setError(e instanceof AuthFlowError ? e.message : 'Bir şeyler ters gitti. Tekrar dene.');
    } finally {
      setBusy(false);
    }
  }

  async function verify() {
    if (!flow) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await verifyEmailCode(email, code, flow);
      track('account_linked', { flow });
      const result = await syncNow();
      showToast(result.ok ? 'İlerlemen kaydedildi' : 'Hesabın hazır; ilerlemen ilk bağlantıda yüklenecek', {
        tone: 'neutral',
      });
      router.back();
    } catch (e) {
      setError(e instanceof AuthFlowError ? e.message : 'Bir şeyler ters gitti. Tekrar dene.');
    } finally {
      setBusy(false);
    }
  }

  const close = (
    <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Kapat" style={styles.close}>
      <X color={c.text2} size={22} />
    </Pressable>
  );

  if (!isBackendConfigured) {
    return (
      <Screen>
        {close}
        <View style={styles.center}>
          <CloudOff color={c.text3} size={40} />
          <Text variant="title" center>
            Hesap bu sürümde kapalı
          </Text>
          <Text variant="body" color="text2" center>
            İlerlemen bu telefonda güvende. Sunucu bağlandığında e-postanla kaydedip başka cihazlarda da
            sürdürebileceksin.
          </Text>
        </View>
      </Screen>
    );
  }

  if (kind === 'email') {
    const synced = lastSyncedAt();
    return (
      <Screen>
        {close}
        <View style={styles.center}>
          <Cloud color={c.accent} size={40} />
          <Text variant="title" center>
            İlerlemen kayıtlı
          </Text>
          <Text variant="body" color="text2" center>
            {auth.session?.user.email}
          </Text>
          <Text variant="bodySm" color="text3" center>
            {synced ? `Son eşitleme: ${formatSyncTime(synced)}` : 'Henüz eşitlenmedi'}
          </Text>
          <Button
            label="Şimdi eşitle"
            variant="secondary"
            loading={busy}
            onPress={async () => {
              setBusy(true);
              const result = await syncNow();
              setBusy(false);
              showToast(result.ok ? 'Eşitlendi' : 'Eşitlenemedi; bağlantını kontrol et', {
                tone: result.ok ? 'neutral' : 'error',
              });
            }}
          />
        </View>
      </Screen>
    );
  }

  const emailValid = EMAIL_PATTERN.test(email.trim());
  const inputStyle = [
    styles.input,
    typography.body,
    { color: c.text, backgroundColor: c.surface, borderColor: error ? c.unknown : c.line, fontFamily: family.body },
  ];

  return (
    <Screen>
      {close}
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}>
        <View style={styles.form}>
          <Mail color={c.accent} size={32} />
          <Text variant="title">İlerlemeni kaydet</Text>
          <Text variant="body" color="text2">
            {flow
              ? `${email.trim()} adresine 6 haneli bir kod gönderdik. Gelmediyse gereksiz klasörüne bak.`
              : 'E-postanı yaz, sana bir kod gönderelim. Şifre yok; kelimelerin, tekrar takvimin ve serin hesabına bağlanır.'}
          </Text>

          {flow ? (
            <TextInput
              value={code}
              onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, 6))}
              placeholder="000000"
              placeholderTextColor={c.text3}
              keyboardType="number-pad"
              textContentType="oneTimeCode"
              autoComplete="one-time-code"
              autoFocus
              maxLength={6}
              accessibilityLabel="6 haneli kod"
              style={[inputStyle, styles.code]}
            />
          ) : (
            <TextInput
              value={email}
              onChangeText={setEmail}
              placeholder="ornek@eposta.com"
              placeholderTextColor={c.text3}
              keyboardType="email-address"
              textContentType="emailAddress"
              autoComplete="email"
              autoCapitalize="none"
              autoCorrect={false}
              autoFocus
              accessibilityLabel="E-posta adresi"
              returnKeyType="send"
              onSubmitEditing={() => emailValid && void send()}
              style={inputStyle}
            />
          )}

          {error ? (
            <Text variant="bodySm" color="unknown" accessibilityLiveRegion="polite">
              {error}
            </Text>
          ) : null}

          {flow ? (
            <View style={styles.actions}>
              <Button label="Doğrula" size="lg" fullWidth loading={busy} disabled={code.length !== 6} onPress={verify} />
              <Button
                label={cooldown > 0 ? `Kodu yeniden gönder (${cooldown})` : 'Kodu yeniden gönder'}
                variant="ghost"
                fullWidth
                disabled={cooldown > 0 || busy}
                onPress={send}
              />
              <Button
                label="E-postayı değiştir"
                variant="ghost"
                fullWidth
                onPress={() => {
                  setFlow(null);
                  setError(null);
                }}
              />
            </View>
          ) : (
            <View style={styles.actions}>
              <Button label="Kod gönder" size="lg" fullWidth loading={busy} disabled={!emailValid} onPress={send} />
            </View>
          )}
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

function formatSyncTime(at: number): string {
  const minutes = Math.floor((Date.now() - at) / 60000);
  if (minutes < 1) {
    return 'az önce';
  }
  if (minutes < 60) {
    return `${minutes} dk önce`;
  }
  const hours = Math.floor(minutes / 60);
  return hours < 24 ? `${hours} saat önce` : `${Math.floor(hours / 24)} gün önce`;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  close: { alignSelf: 'flex-end', width: 44, alignItems: 'center' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: spacing[3] },
  form: { gap: spacing[4], paddingTop: spacing[4] },
  input: {
    borderWidth: 1,
    borderRadius: radius.control,
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[3],
    minHeight: 52,
  },
  code: { letterSpacing: 8, textAlign: 'center' },
  actions: { gap: spacing[2], marginTop: spacing[2] },
});
