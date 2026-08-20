import { ScrollView, StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Chip';
import { Divider } from '@/components/ui/Divider';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorView } from '@/components/ui/ErrorView';
import { Bookmark } from '@/components/ui/Icon';
import { ProgressRing } from '@/components/ui/ProgressRing';
import { Screen } from '@/components/ui/Screen';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Skeleton } from '@/components/ui/Skeleton';
import { Text } from '@/components/ui/Text';
import { showToast } from '@/components/ui/Toast';
import { palette, radius, spacing, type ColorToken } from '@/theme/tokens';
import { typography, type TypeVariant } from '@/theme/typography';
import { useTheme } from '@/theme/useTheme';

/**
 * Design-system preview. Not a product screen — this is the acceptance gate for
 * step 2: open it in light and dark and every token, face and primitive must
 * read correctly. Reachable at /dev/tokens.
 */
export default function TokensScreen() {
  const { c, scheme } = useTheme();

  const colorTokens = Object.keys(palette.dark) as ColorToken[];
  const typeVariants = Object.keys(typography) as TypeVariant[];

  return (
    <Screen>
      <ScreenHeader title="Tasarım sistemi" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Text variant="caption" color="text3">
          Aktif tema: {scheme}
        </Text>

        {/* The real thing this step exists to prove: the card's typography
            stack, including an IPA line that must not render tofu. */}
        <Section title="Kelime kartı tipografisi">
          <Card elevated>
            <View style={styles.row}>
              <Chip label="B2" />
              <Chip label="Adjective" />
            </View>
            <Text variant="display" style={styles.tight}>
              Reluctant
            </Text>
            <Text variant="ipa" color="text3">
              /rɪˈlʌktənt/
            </Text>
            <Text variant="body" color="text" style={styles.gap}>
              Gönülsüz, isteksiz
            </Text>
            <Text variant="example" color="text" style={styles.gap}>
              “She was reluctant to leave the city.”
            </Text>
            <Text variant="bodySm" color="text2">
              Şehirden ayrılmak konusunda isteksizdi.
            </Text>
          </Card>
          <Text variant="caption" color="text3">
            IPA satırı Noto Sans ile çizilir. Diğer iki ailede ɪ ve ʌ glifleri yok.
          </Text>
          <Card>
            <Text variant="ipa">/θɪŋk/ /ʃɛər/ /ˈmɛʒər/ /ˈdʒɛntl̩/ /ɔːl/ /ðɪs/ /ɡuːs/</Text>
          </Card>
        </Section>

        <Section title="Renkler">
          {colorTokens.map((token) => (
            <View key={token} style={styles.swatchRow}>
              <View
                style={[styles.swatch, { backgroundColor: c[token], borderColor: c.line }]}
              />
              <Text variant="bodySm" style={styles.swatchName}>
                {token}
              </Text>
              <Text variant="caption" color="text3">
                {c[token]}
              </Text>
            </View>
          ))}
        </Section>

        <Section title="Tip ölçeği">
          {typeVariants.map((variant) => (
            <View key={variant} style={styles.typeRow}>
              <Text variant="label" color="text3">
                {variant} · {typography[variant].fontSize}
              </Text>
              <Text variant={variant} numberOfLines={1}>
                {variant === 'ipa' ? '/rɪˈlʌktənt/' : 'Vocabulary · Kelime'}
              </Text>
            </View>
          ))}
        </Section>

        <Section title="Boşluk (4pt ızgara)">
          {(Object.keys(spacing) as unknown as (keyof typeof spacing)[]).map((step) => (
            <View key={String(step)} style={styles.swatchRow}>
              <View style={{ width: spacing[step], height: 14, backgroundColor: c.accent }} />
              <Text variant="caption" color="text3">
                {String(step)} → {spacing[step]}pt
              </Text>
            </View>
          ))}
        </Section>

        <Section title="Yarıçap">
          <View style={styles.row}>
            {(Object.keys(radius) as (keyof typeof radius)[]).map((key) => (
              <View key={key} style={styles.radiusItem}>
                <View
                  style={{
                    width: 56,
                    height: 56,
                    borderRadius: radius[key],
                    backgroundColor: c.surface2,
                    borderColor: c.line,
                    borderWidth: StyleSheet.hairlineWidth,
                  }}
                />
                <Text variant="caption" color="text3">
                  {key}
                </Text>
              </View>
            ))}
          </View>
        </Section>

        <Section title="Butonlar">
          <Button label="Bugüne başla" onPress={() => showToast('Birincil eylem')} />
          <Button label="İkincil" variant="secondary" />
          <Button label="Hayalet" variant="ghost" />
          <Button label="Yükleniyor" loading />
          <Button label="Devre dışı" disabled />
          <Button label="Tam genişlik · lg" size="lg" fullWidth />
        </Section>

        <Section title="Çipler">
          <View style={styles.row}>
            {['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].map((level) => (
              <Chip key={level} label={level} selected={level === 'B2'} onPress={() => {}} />
            ))}
          </View>
          <View style={styles.row}>
            <Chip label="Seyahat" tone="prose" onPress={() => {}} />
            <Chip label="İş İngilizcesi" tone="prose" onPress={() => {}} />
          </View>
        </Section>

        <Section title="İlerleme ve yükleme">
          <View style={styles.row}>
            <ProgressRing progress={0.7}>
              <Text variant="numberSm">7/10</Text>
            </ProgressRing>
            <ProgressRing progress={1} size={72}>
              <Text variant="numberSm">10</Text>
            </ProgressRing>
          </View>
          <Skeleton height={28} width="60%" />
          <Skeleton height={16} />
          <Skeleton height={16} width="80%" />
        </Section>

        <Section title="Bildirim">
          <Button
            label="Toast göster"
            variant="secondary"
            onPress={() => showToast('Kelime kaydedildi', { actionLabel: 'Geri al' })}
          />
          <Button
            label="Hata toast'ı"
            variant="secondary"
            onPress={() => showToast('Bağlantı yok', { tone: 'error' })}
          />
        </Section>

        <Section title="Boş ve hata durumları">
          <Card style={styles.stateBox}>
            <EmptyState
              icon={Bookmark}
              title="Henüz kayıtlı kelime yok"
              description="Kartın sağ üstündeki kalbe dokunarak kelime kaydet."
              actionLabel="Öğrenmeye başla"
            />
          </Card>
          <Card style={styles.stateBox}>
            <ErrorView message="Hikâye oluşturulamadı. İnternet bağlantını kontrol et." onRetry={() => {}} />
          </Card>
        </Section>

        <Divider />
        <Text variant="caption" color="text3">
          Bu ekran ürünün parçası değil; 2. adımın kabul kapısı.
        </Text>
      </ScrollView>
    </Screen>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text variant="label" color="text3">
        {title}
      </Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingBottom: spacing[8], gap: spacing[6] },
  section: { gap: spacing[3] },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing[2] },
  tight: { marginTop: spacing[2] },
  gap: { marginTop: spacing[3] },
  swatchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[3] },
  swatch: { width: 40, height: 40, borderRadius: radius.thumb, borderWidth: StyleSheet.hairlineWidth },
  swatchName: { width: 90 },
  typeRow: { gap: spacing[1] },
  radiusItem: { alignItems: 'center', gap: spacing[1] },
  stateBox: { height: 260 },
});
