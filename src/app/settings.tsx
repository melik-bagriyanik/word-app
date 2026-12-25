import Constants from 'expo-constants';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';

import { ReminderPicker } from '@/components/onboarding/ReminderPicker';
import { BlockRow, Row, Section, SwitchRow } from '@/components/settings/Rows';
import { Chip } from '@/components/ui/Chip';
import {
  Cloud,
  Code,
  Database,
  ImageOff,
  LogOut,
  MessageSquareWarning,
  RefreshCw,
  RotateCcw,
  Trash2,
} from '@/components/ui/Icon';
import { Screen } from '@/components/ui/Screen';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Text } from '@/components/ui/Text';
import { showToast } from '@/components/ui/Toast';
import { db } from '@/db';
import { notebookCount } from '@/db/notebook';
import { goalMinutes } from '@/lib/format';
import { LEVEL_INFO } from '@/lib/placement';
import {
  deleteAccountAndData,
  flushBeforeSignOut,
  resetAllProgress,
  signOutAndWipe,
} from '@/services/accountActions';
import { accountKind, useAuth } from '@/services/auth';
import { rescheduleReminders } from '@/services/notifications';
import { isBackendConfigured } from '@/services/supabase';
import {
  DAILY_GOALS,
  LEARNER_LEVELS,
  REASON_LABELS,
  REASONS,
  useSettingsStore,
} from '@/store/useSettingsStore';
import { lastSyncedAt, syncNow } from '@/sync/engine';
import { spacing } from '@/theme/tokens';

/** Settings (plan §6, screen 12). Every change applies at once; there is no save button. */
export default function SettingsScreen() {
  const settings = useSettingsStore();
  const { update } = settings;
  const auth = useAuth();
  const kind = accountKind(auth.session);
  const [busy, setBusy] = useState(false);
  const [synced, setSynced] = useState(() => (isBackendConfigured ? lastSyncedAt() : null));

  async function run(task: () => Promise<void>) {
    setBusy(true);
    try {
      await task();
    } finally {
      setBusy(false);
    }
  }

  function confirmReset() {
    Alert.alert(
      'İlerleme sıfırlansın mı?',
      'Öğrendiğin kelimeler, kelime defterin, tekrar takvimin, serin ve istatistiklerin silinir. Bu geri alınamaz.',
      [
        { text: 'Vazgeç', style: 'cancel' },
        {
          text: 'Sıfırla',
          style: 'destructive',
          onPress: () =>
            void run(async () => {
              await resetAllProgress(isBackendConfigured && kind === 'anonymous');
              showToast('İlerleme sıfırlandı');
            }),
        },
      ],
    );
  }

  function confirmSignOut() {
    void run(async () => {
      const flushed = await flushBeforeSignOut();
      // The notebook never goes to the account (src/db/notebook.ts), so signing out deletes it.
      const notebook =
        db.read((sql) => notebookCount(sql)) > 0 ? ' Kelime defterin hesaba kaydedilmez; bu cihazdan silinir.' : '';
      Alert.alert(
        'Çıkış yapılsın mı?',
        (flushed
          ? 'İlerlemen hesabında kayıtlı; tekrar giriş yaptığında geri gelir. Bu cihaz sıfırdan başlar.'
          : 'Son değişikliklerin henüz eşitlenemedi. Şimdi çıkarsan bu cihazdaki son ilerleme kaybolur.') + notebook,
        [
          { text: 'Vazgeç', style: 'cancel' },
          {
            text: flushed ? 'Çıkış yap' : 'Yine de çık',
            style: 'destructive',
            onPress: () => void run(signOutAndWipe),
          },
        ],
      );
    });
  }

  function confirmDelete() {
    Alert.alert(
      'Hesabın silinsin mi?',
      'Hesabın ve sunucudaki tüm ilerlemen kalıcı olarak silinir; bu cihazdaki ilerleme ve kelime defterin de silinir.',
      [
        { text: 'Vazgeç', style: 'cancel' },
        {
          text: 'Hesabı sil',
          style: 'destructive',
          onPress: () =>
            void run(async () => {
              try {
                await deleteAccountAndData();
                showToast('Hesabın silindi');
              } catch {
                showToast('Hesap silinemedi. Bağlantını kontrol edip tekrar dene.', { tone: 'error' });
              }
            }),
        },
      ],
    );
  }

  return (
    <Screen>
      <ScreenHeader title="Ayarlar" />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Section title="Öğrenme">
          <BlockRow label="Seviye" detail={`${settings.level} · ${LEVEL_INFO[settings.level].name}: yeni kelimeler bu seviyeden gelir.`}>
            <View style={styles.chips}>
              {LEARNER_LEVELS.map((level) => (
                <Chip key={level} label={level} selected={settings.level === level} onPress={() => update({ level })} />
              ))}
            </View>
          </BlockRow>
          <BlockRow label="Günlük hedef" detail={`Günde ${settings.dailyGoal} kelime, yaklaşık ${goalMinutes(settings.dailyGoal)} dakika.`}>
            <View style={styles.chips}>
              {DAILY_GOALS.map((goal) => (
                <Chip
                  key={goal}
                  label={String(goal)}
                  selected={settings.dailyGoal === goal}
                  onPress={() => {
                    update({ dailyGoal: goal });
                    void rescheduleReminders();
                  }}
                />
              ))}
            </View>
          </BlockRow>
          <BlockRow label="Hatırlatma" detail="Seçtiğin saatte; tekrar bekleyen kelime varsa sayısıyla.">
            <ReminderPicker />
          </BlockRow>
          <BlockRow label="Neden öğreniyorsun?" last>
            <View style={styles.chips}>
              {REASONS.map((reason) => {
                const selected = settings.reasons.includes(reason);
                return (
                  <Chip
                    key={reason}
                    label={REASON_LABELS[reason]}
                    tone="prose"
                    selected={selected}
                    onPress={() =>
                      update({
                        reasons: selected ? settings.reasons.filter((r) => r !== reason) : [...settings.reasons, reason],
                      })
                    }
                  />
                );
              })}
            </View>
          </BlockRow>
        </Section>

        <Section title="Kartlar">
          <SwitchRow
            label="Türkçe çeviriler"
            detail="Örnek cümlenin Türkçesi kartta görünür."
            value={settings.showTranslations}
            onChange={(showTranslations) => update({ showTranslations })}
          />
          <SwitchRow
            label="Otomatik telaffuz"
            detail="Kart açılınca kelime sesli okunur."
            value={settings.autoPronounce}
            onChange={(autoPronounce) => update({ autoPronounce })}
          />
          <SwitchRow
            label="Titreşim"
            detail="Kaydırma eşiğinde ve cevaplarda hafif bir titreşim."
            value={settings.haptics}
            onChange={(haptics) => update({ haptics })}
            last
          />
        </Section>

        {isBackendConfigured ? (
          <Section
            title="Hesap"
            footer={
              kind === 'email'
                ? undefined
                : 'Hesabın yokken de ilerlemen bu cihazda ve anonim olarak sunucuda saklanır; e-postanı eklersen başka cihazdan da devam edersin.'
            }>
            {kind === 'email' ? (
              <Row label={auth.session?.user.email ?? 'Hesabın'} detail="E-posta ile kayıtlı" icon={Cloud} />
            ) : (
              <Row label="İlerlemeni kaydet" detail="E-postanla bağla" icon={Cloud} onPress={() => router.push('/account')} />
            )}
            <Row
              label="Şimdi eşitle"
              detail={synced ? `Son eşitleme: ${new Date(synced).toLocaleString('tr-TR')}` : 'Henüz eşitlenmedi'}
              icon={RefreshCw}
              onPress={() =>
                void run(async () => {
                  const result = await syncNow();
                  setSynced(lastSyncedAt());
                  showToast(result.ok ? 'Eşitlendi' : 'Eşitlenemedi; bağlantını kontrol et', {
                    tone: result.ok ? 'neutral' : 'error',
                  });
                })
              }
            />
            {kind === 'email' ? <Row label="Çıkış yap" icon={LogOut} onPress={confirmSignOut} /> : null}
            {kind !== 'none' ? (
              <Row label="Hesabı sil" icon={Trash2} destructive onPress={confirmDelete} last />
            ) : null}
          </Section>
        ) : null}

        <Section title="Veri">
          <Row
            label="Görsel önbelleğini temizle"
            detail="Kart fotoğrafları gerektiğinde yeniden indirilir."
            icon={ImageOff}
            onPress={() =>
              void run(async () => {
                await Promise.all([Image.clearDiskCache(), Image.clearMemoryCache()]);
                showToast('Görsel önbelleği temizlendi');
              })
            }
          />
          {kind !== 'email' ? (
            <Row label="İlerlemeyi sıfırla" icon={RotateCcw} destructive onPress={confirmReset} last />
          ) : (
            <Row
              label="İlerleme"
              detail="Sıfırlamak için hesabını silebilirsin; ilerlemen hesabına bağlı."
              icon={Database}
              last
            />
          )}
        </Section>

        <Section title="Hakkında">
          <Row
            label="Kelime bildir"
            detail="Hatalı bir çeviri, örnek ya da görsel gördüysen kelimenin ayrıntısındaki “Kelime bildir”e dokun. Her bildirimi okuyoruz."
            icon={MessageSquareWarning}
          />
          <Row label="Sürüm" detail={Constants.expoConfig?.version ?? '—'} last={!__DEV__} />
          {__DEV__ ? (
            <>
              <Row label="Örnek veri (geliştirici)" icon={Code} onPress={() => router.push('/dev/seed')} />
              <Row label="Tasarım sistemi (geliştirici)" icon={Code} onPress={() => router.push('/dev/tokens')} last />
            </>
          ) : null}
        </Section>

        {busy ? (
          <Text variant="caption" color="text3" center>
            İşleniyor…
          </Text>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing[6], paddingBottom: spacing[7] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2] },
});
